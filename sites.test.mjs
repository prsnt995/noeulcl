import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {publicAddress,config,normalize,seal,unseal,headersFor,fieldPaths,suggestMapping as autoMap} from './lib/sites.mjs'
import {orderLines,maskedPhone,connectionHealth} from './scope.mjs'
import handler from './api/sites.mjs'
import {withConnection} from './scope.mjs'
test('account connections survive reload, keep unrelated settings and reject accidental replacement',()=>{
 const entry={connectionId:'seller-a',token:'sealed'}
 const settings=withConnection({sites:{3:true},name:'store'},0,entry)
 const restored=JSON.parse(JSON.stringify(settings))
 assert.equal(restored.sellers[0].token,'sealed')
 assert.equal(restored.sites[0],true)
 assert.equal(restored.sites[3],true)
 assert.throws(()=>withConnection(restored,0,entry))
 assert.throws(()=>withConnection(restored,1,{connectionId:'missing'}))
 const extra=withConnection(restored,6,{...entry,connectionId:'site'})
 assert.equal(extra.sellers[0].connectionId,'seller-a')
 assert.equal(extra.websites[0].connectionId,'site')
 assert.throws(()=>withConnection(extra,6,entry))
 assert.equal(withConnection(extra,6,entry,extra.websites[0]).websites[0],entry)
})
const example={endpoint:'https://shop.example.com/orders',method:'bearer',key:'sample'}
test('custom auth and filter parameters survive encrypted reconnection',()=>{
 const key=randomBytes(32)
 const entry=config({...example,endpoint:example.endpoint+'?limit=50&status=paid',method:'header',header:'X-Store-Token'})
 const saved=config(unseal(seal(entry,'owner',key),'owner',key))
 assert.equal(headersFor(saved)['X-Store-Token'],'sample')
 assert.equal(saved.endpoint,entry.endpoint)
 assert.equal(headersFor(config({...example,method:'token'})).Authorization,'Token sample')
 for(const header of ['Host','Cookie','Proxy-Authorization','X-Forwarded-Token','X-Key\r\nFoo'])assert.throws(()=>config({...example,method:'header',header}))
 for(const search of ['?api_key=secret','?limit=101','?redirect=http://example.com','?status=x&secret=y'])assert.throws(()=>config({...example,endpoint:example.endpoint+search}))
})
test('detects nested product lists, Korean dates and order status with won amounts',()=>{
 const data={result:{list:[{orderId:321,createdAt:'2026-12-19T16:20:00Z',buyer:{name:'Private'},total:'15,000.00',state:'결제 완료',lineItems:[{name:'상품',qty:'2'}]}]}}
 const [o]=normalize(data,autoMap(data))
 assert.deepEqual([o.date,o.qty,o.price,o.status,o.product],['2026-12-20',2,15000,0,'상품'])
 const schema=fieldPaths(data)
 assert.ok(schema.arrays.includes('result.list[].lineItems'))
 assert.ok(schema.fields.includes('result.list[].lineItems[].name'))
 assert.ok(!JSON.stringify(schema).includes('Private'))
 assert.ok(schema.fields.includes('result.list[].buyer.name'))
})
test('unfamiliar field names can be mapped without exposing the order',()=>{
 const body={feed:[{ref:'Q-4',day:'2026-12-19',seller:'Customer A',amount:49000,flag:'P1',lines:[{kind:'Blue',count:3}],secret:'private'}]}
 const paths=fieldPaths(body)
 assert.ok(paths.fields.includes('feed[].lines[].kind'))
 assert.ok(!JSON.stringify(paths).includes('secret'))
 const map={list:'feed',order_number:'ref',date:'day',customer_name:'seller',total_amount:'amount',status:'flag',statuses:{P1:'paid'},items:'lines',product:'kind',quantity:'count'}
 assert.equal(normalize(body,map)[0].qty,3)
 body.feed[0].amount='23.99'
 assert.throws(()=>normalize(body,map))
})
test('website connections limit hosts, paths and credentials',()=>{
 for(const endpoint of ['http://example.com/orders','https://localhost/orders','https://127.0.0.1/orders','https://example.com/orders?token=1','https://example.com/'])assert.throws(()=>config({...example,endpoint}))
 for(const ip of ['10.0.0.5','127.0.0.1','169.254.169.254','::1','100.64.2.1','192.168.0.1','172.20.2.2'])assert.equal(publicAddress(ip),false)
 assert.equal(publicAddress('1.1.1.1'),true)
 assert.equal(headersFor(config(example)).Authorization,'Bearer sample')
 assert.equal(headersFor(config({...example,method:'api-key'}))['X-API-Key'],'sample')
})
test('sealed credentials are scoped to their user',()=>{
 const key=randomBytes(32),token=seal(example,'one',key)
 assert.deepEqual(unseal(token,'one',key),example)
 assert.throws(()=>unseal(token,'two',key))
})
test('normalizes multi-product order and drops unrelated fields',()=>{
 const o={order_number:'ABC',date:'2026-12-19',customer_name:'test',total_amount:1000,status:'paid',items:[{product:'A',size:'M',quantity:2},{product:'B',size:'L',quantity:1}],address:'private'}
 const [r]=normalize({orders:[o]})
 assert.equal(r.qty,3)
 assert.equal(r.items[1].size,'L')
 assert.equal(r.address,undefined)
 assert.throws(()=>normalize([o,o]))
 assert.throws(()=>normalize([o,{...o,order_number:'C',status:'unknown'}]))
 assert.throws(()=>normalize({orders:[o],next:'more'}))
})
test('legacy lines and masked phones',()=>{
 const rows=orderLines({channel:5,imported:true,product:'Shirt / Socks',option:'Navy L 2개 / Red S 1개',qty:3})
 assert.deepEqual(rows.map(x=>x.qty),[2,1])
 assert.equal(rows[0].option,'Navy L')
 assert.equal(maskedPhone('01000001234'),'•••-••••-1234')
 assert.equal(maskedPhone(''),'미제공')
})
test('only the two production origins can reach API authentication',async()=>{
 for(const origin of ['https://www.noeulcl.com','https://noeulcl.vercel.app','https://www.noeulcl.com.example.org','http://www.noeulcl.com','https://noeul.me',undefined]){
  const res={setHeader(){},status(n){this.code=n;return this},json(){}}
  await handler({method:'POST',headers:{origin,'content-type':'application/json'}},res)
  assert.equal(res.code,['https://www.noeulcl.com','https://noeulcl.vercel.app'].includes(origin)?401:403)
 }
})
test('no unauthenticated website requests',async()=>{
 const res={setHeader(){},status(n){this.code=n;return this},json(){}}
 await handler({method:'POST',headers:{origin:'https://noeulcl.vercel.app','content-type':'application/json'}},res)
 assert.equal(res.code,401)
})

import {naverRow,coupangRow} from './markets.mjs'
test('market orders preserve parent numbers, line-level items, sizes and recipient numbers',()=>{
 const n=naverRow({order:{orderDate:'2026-10-01T12:00:00Z',orderId:'order-a'},productOrder:{productOrderId:'line-a',productName:'Top',productOption:'Red / XL',quantity:2,totalPaymentAmount:500,productOrderStatus:'PAYED',shippingAddress:{tel1:'01000001111'}}})
 assert.equal(n.orderNumber,'order-a')
 assert.equal(n.num,'line-a')
 assert.equal(orderLines(n)[0].option,'Red / XL')
 assert.equal(maskedPhone(n.phone),'•••-••••-1111')
 const c=coupangRow({orderId:'order-b',shipmentBoxId:'box-b',orderedAt:'2026-10-01',receiver:{safeNumber:'05000001111'},status:'ACCEPT',orderItems:[{productName:'Shirt',vendorItemName:'Red M',shippingCount:2,orderPrice:1000},{productName:'Shirt',vendorItemName:'Blue L',shippingCount:1,orderPrice:500}]})
 assert.equal(c.orderNumber,'order-b')
 assert.deepEqual(orderLines(c).map(x=>x.qty),[2,1])
 assert.equal(maskedPhone(c.phone),'•••-••••-1111')
})
test('test connection, encrypted settings and retrieval for a simulated seller',async t=>{
 const {genSaltSync}=await import('./bcrypt.mjs')
 const secret=genSaltSync(4)
 const env=process.env
 Object.assign(env,{SITE_ENCRYPTION_KEY:randomBytes(32).toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'sample'})
 let entry,canUse=true
 t.mock.method(globalThis,'setTimeout',(fn)=>{queueMicrotask(fn)})
 t.mock.method(globalThis,'fetch',async url=>{
  const path=new URL(url).pathname
  if(path==='/rest/v1/rpc/cl_can_use')return Response.json(canUse)
  if(path==='/auth/v1/user')return Response.json({id:'abc',email_confirmed_at:'ok'})
  if(path==='/rest/v1/order_preferences')return Response.json([{settings:{sellers:{0:entry},websites:Array(500).fill({...entry,provider:0,connectionId:"shop-500"})}}])
  if(path.endsWith('/oauth2/token'))return blocked?Response.json({code:'GW.IP_NOT_ALLOWED'},{status:403}):Response.json({access_token:'sample'})
  if(path.endsWith('/last-changed-statuses'))return Response.json({data:{lastChangeStatuses:[{productOrderId:'abc'}]}})
  if(path.endsWith('/query'))return Response.json({data:[{order:{orderDate:'2026-10-01T12:00:00Z'},productOrder:{productOrderId:'abc',productOrderStatus:'PAYED',productName:'Shirt',productOption:'M',quantity:2,totalPaymentAmount:1000}}]})
  throw Error()
 })
 const req={method:'POST',headers:{origin:'https://noeulcl.vercel.app','content-type':'application/json',authorization:'Bearer '+'s'.repeat(32)}}
 const res={setHeader(){},status(n){this.code=n;return this},json(body){this.body=body}}
 let blocked=true
 const attempt={action:'test',channel:0,key:'sample',secret}
 await handler({...req,body:attempt},res)
 assert.deepEqual(res.body,{error:'naverIp'})
 blocked=false
 await handler({...req,body:attempt},res)
 assert.equal(res.code,200)
 assert.equal(res.body.count,1)
 assert.ok(!JSON.stringify(res.body).includes(secret))
 entry=res.body
 await handler({...req,body:{action:'sync',channel:0}},res)
 assert.equal(res.code,200)
 assert.equal(res.body.rows[0].qty,2)
 await handler({...req,body:{action:'sync',channel:505,connectionId:'shop-500'}},res)
 assert.equal(res.code,200)
 assert.equal(res.body.rows[0].channel,505)
 canUse=false
 await handler({...req,body:{action:'sync',channel:0}},res)
 assert.equal(res.code,403)
 assert.equal(res.body.error,'subscription')
 canUse=true
 for(const [channel,connectionId] of [[506,'shop-500'],[505,'wrong'],[6.1,'shop-500']]){
  await handler({...req,body:{action:'sync',channel,connectionId}},res)
  assert.equal(res.code,400)
 }
})

test('custom nested fields work across encrypted connection saves',()=>{
 const mapping={list:'response.orders',order_number:'id',customer_name:'buyer.name',items:'lines',product:'title',quantity:'units',status:'state',statuses:{DONE:'paid'}}
 const key=randomBytes(32)
 const site=config(unseal(seal(config({...example,mapping}),'alex',key),'alex',key))
 const [row]=normalize({response:{orders:[{id:89,buyer:{name:'Alex'},date:'2026-01-01',total_amount:'3500',state:'DONE',lines:[{title:'A',units:'2'}]}]}},site.mapping)
 assert.equal(row.num,'89')
 assert.equal(row.person,'Alex')
 assert.equal(row.qty,2)
 assert.equal(row.status,0)
 assert.equal(row.price,3500)
 for(const mapping of [{price:'key'},{list:'__proto__.items'},{statuses:{X:'unknown'}},{list:3}]){
  assert.throws(()=>config({...example,mapping}))
 }
})
test('sync reaches every eligible channel before repeating',async()=>{
 const {nextSyncChannel}=await import('./scope.mjs')
 const ids=Array.from({length:500},(_,i)=>i+6)
 const last=new Map()
 for(let i=0;i<ids.length;i++){
  const id=nextSyncChannel(ids,last,i*6000)
  assert.equal(id,ids[i])
  last.set(id,i*6000)
 }
 assert.equal(nextSyncChannel(ids,last,3000000),6)
 assert.equal(nextSyncChannel([505],last,3000000),undefined)
})

test('suggests unique store labels without exposing the URL path',async()=>{
 const {suggestSiteName}=await import('./scope.mjs')
 assert.equal(suggestSiteName('https://www.myshop.com/orders',[]),'myshop.com')
 assert.equal(suggestSiteName('https://myshop.com/orders',['MYSHOP.com','myshop.com 2']),'myshop.com 3')
 assert.equal(suggestSiteName('invalid',[]),'')
})
test('detects nested order keys and maps without exposing sample values',async()=>{
 const {suggestMapping}=await import('./lib/sites.mjs')
 const data={data:{orders:[{id:55,orderNumber:'ORDER12',orderDate:'2026-01-10',buyer:{name:'Private'},totalAmount:'5700',orderStatus:'paid',line_items:[{productName:'Tee',qty:'3'}]}]}}
 const m=suggestMapping(data)
 assert.equal(m.list,'data.orders')
 assert.equal(m.customer_name,'buyer.name')
 assert.ok(!JSON.stringify(m).includes('Private'))
 const [o]=normalize(data,m)
 assert.equal(o.num,'ORDER12')
 assert.equal(o.qty,3)
 assert.equal(o.product,'Tee')
 assert.equal(o.price,5700)
 assert.equal(o.person,'Private')
 assert.throws(()=>suggestMapping({results:[],data:[]}))
 assert.throws(()=>suggestMapping([{order_id:12,orderNumber:13}]))
 assert.throws(()=>normalize({orders:[],has_more:true},{}))
})

test('connection health requires a recent successful sync in this session',()=>{
 const status=(phase,age=0,saved=true)=>connectionHealth(saved,{phase,at:1},age+1)[0]
 assert.equal(status('ok',0,false),'off')
 assert.equal(status('failed'),'off')
 for(const phase of ['busy','queued',undefined])assert.equal(status(phase),'wait')
 assert.equal(status('ok',359999),'ok')
 assert.equal(status('ok',360000),'wait')
 assert.equal(status('ok',-1),'wait')
})

test('All four saved stores start on login without a manual channel selection',async()=>{
 const {nextSyncBatch}=await import('./scope.mjs')
 const ids=[0,1,3,5,6]
 const now=1700000000000
 const last=new Map()
 const startup=nextSyncBatch(ids,last,now)
 assert.deepEqual(startup,[0,1,3,5])
 for(const i of startup)last.set(i,now)
 assert.deepEqual(nextSyncBatch(ids,last,now),[6])
 last.set(6,now+24000)
 assert.deepEqual(nextSyncBatch(ids,last,now+299999),[])
 assert.deepEqual(nextSyncBatch(ids,last,now+300000),startup)
 assert.deepEqual(nextSyncBatch([3,5],new Map(),now),[3,5])
 assert.deepEqual(nextSyncBatch([],new Map(),now),[])
 assert.match(connectionHealth(true,{at:now-360000},now)[1],/자동/)
 assert.equal(connectionHealth(true,{phase:'failed'},now)[0],'off')
})

test('Concurrent responses commit one at a time and one failure does not block another store',async()=>{
 const {orderedWrites}=await import('./scope.mjs')
 const commit=orderedWrites()
 const log=[]
 const tasks=[0,1,3,5].map(i=>commit(async()=>{
  log.push('start'+i)
  await Promise.resolve()
  if(i===1)throw Error('seller unavailable')
  log.push('end'+i)
  return i
 }))
 const results=await Promise.allSettled(tasks)
 assert.deepEqual(log,['start0','end0','start1','start3','end3','start5','end5'])
 assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected','fulfilled','fulfilled'])
})

test('More than four stores remain visible and repeated seller channels are scheduled fairly',async()=>{
 const {storeOverview,nextSyncBatch}=await import('./scope.mjs')
 const stores=[0,1,3,5,...Array.from({length:501},(_,k)=>k+6)]
 assert.deepEqual(storeOverview(stores,[0,1,3,5,...stores]),stores)
 const seen=new Set(),last=new Map()
 const provider=i=>i<6?i:i%4===0?undefined:1
 let now=0
 while(seen.size<stores.length){
  const group=nextSyncBatch(stores,last,now,provider)
  assert.ok(group.length>0&&group.length<=4)
  for(const i of group){
   assert.ok(!seen.has(i))
   last.set(i,now)
   seen.add(i)
  }
  now+=6000*group.length
 }
 assert.equal(seen.size,505)
})
