import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import {zigzag,zigzagEndpoint,zigzagRow} from './lib/zigzag.mjs'
import {withConnection} from './scope.mjs'
import handler from './api/sites.mjs'

const creds={key:'test-id',secret:randomBytes(20).toString('hex')}
const item={order_item_number:'A',order:{order_number:'X',date_created:Date.parse('2026-02-01T15:03:00Z')},
 order_item_product:{kr_name:'팬츠',kr_options:'검정',name:'Pants'},quantity:2,total_amount:30000,
 remaining_quantity:2,remaining_amount:30000,claim_holding_quantity:0,status:'NEW_ORDER',
 order_item_receiver:{name:'private',contract_number:'private'}}
const reply=(item_list,total_count=item_list.length)=>Response.json({data:{order_item_list:{total_count,item_list}}})

test('Zigzag item mapping uses Korean dates and excludes recipient information',()=>{
 const row=zigzagRow(item)
 assert.deepEqual([row.channel,row.num,row.orderNumber,row.product,row.option,row.date,row.status,row.qty,row.price],[3,'A','X','팬츠','검정','2026-02-02',0,2,30000])
 assert.ok(!JSON.stringify(row).includes('private'))
 for(const [status,n] of Object.entries({IN_TRANSIT:2,SHIPPED:3,CANCELLING:4,CANCELLED:5,RETURNED:7,EXCHANGED:9,BEFORE_TRANSFER:10,SHIPPING_DEFERRED:15})){
  assert.equal(zigzagRow({...item,status}).status,n)
 }
 assert.equal(zigzagRow({...item,claim_holding_quantity:1}).status,15)
 const partial=zigzagRow({...item,remaining_quantity:1,remaining_amount:14000})
 assert.deepEqual([partial.price,partial.qty],[14000,1])
 assert.throws(()=>zigzagRow({...item,status:'OTHER'}))
 assert.throws(()=>zigzagRow({...item,quantity:0}))
})

test('Zigzag sends only signed order reads, pages reliably and fails closed',async t=>{
 let step=0
 const mock=t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(url,'https://openapi.zigzag.kr/1/graphql')
  assert.equal(init.redirect,'error')
  const {query}=JSON.parse(init.body)
  assert.match(query,/^query \{ order_item_list\(date_ymd_from: \d{8}, date_ymd_to: \d{8}/)
  assert.doesNotMatch(query,/mutation|order_item_receiver|address|contract_number|orderer|personal_clearance/i)
  assert.ok(query.includes('skip_count: '+step))
  assert.ok(!init.body.includes(creds.secret))
  const stamp=init.headers.Authorization.match(/signed-date=(\d+),/)[1]
  const signature=createHmac('sha1',creds.secret).update(stamp+'.'+query.replace(/\s+/g,' ')).digest('hex')
  assert.equal(init.headers.Authorization,'CEA algorithm=HmacSHA256, access-key=test-id, signed-date='+stamp+', signature='+signature)
  return reply([{...item,order_item_number:String(++step)}],2)
 })
 assert.deepEqual((await zigzag(creds)).map(r=>r.num),['1','2'])
 mock.mock.mockImplementation(async()=>reply([item],2))
 await assert.rejects(zigzag(creds),/zigzagData/)
 mock.mock.mockImplementation(async()=>reply([],1))
 await assert.rejects(zigzag(creds),/zigzagData/)
 mock.mock.mockImplementation(async()=>Response.json({errors:[{message:creds.secret}],data:{}}))
 await assert.rejects(zigzag(creds),/^Error: zigzagQuery$/)
 mock.mock.mockImplementation(async()=>reply([]))
 assert.deepEqual(await zigzag(creds),[])
})

test('Zigzag keys are sealed for one seller and one provider, even on extra stores',async t=>{
 Object.assign(process.env,{SITE_ENCRYPTION_KEY:randomBytes(32).toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'fake'})
 let user='actor',prefs={},calls=0
 t.mock.method(globalThis,'fetch',async url=>{
  const path=new URL(url).pathname
  if(path==='/auth/v1/user')return Response.json({id:user,email_confirmed_at:'yes'})
  if(path==='/rest/v1/rpc/cl_can_use')return Response.json(true)
  if(path==='/rest/v1/order_preferences')return Response.json([{settings:prefs}])
  assert.equal(url,zigzagEndpoint)
  calls++
  return reply([item])
 })
 const api=async body=>{
  const res={setHeader(){},status(n){this.code=n;return this},json(payload){this.body=payload}}
  await handler({method:'POST',body,headers:{origin:'https://www.noeulcl.com','content-type':'application/json',authorization:'Bearer '+'x'.repeat(32)}},res)
  assert.ok(!JSON.stringify(res.body).includes(creds.secret))
  assert.ok(!JSON.stringify(res.body).includes(creds.key))
  return res
 }
 const attempt={action:'test',channel:3,...creds,endpoint:'https://example.invalid/extra'}
 const r=await api(attempt)
 assert.equal(r.code,200)
 assert.equal(r.body.count,1)
 assert.equal(r.body.host,'openapi.zigzag.kr')
 const entry={...r.body,connectionId:'test-shop'}
 prefs=withConnection({},3,entry)
 const sync={action:'sync',channel:3,connectionId:entry.connectionId}
 assert.equal((await api(sync)).body.rows[0].channel,3)
 assert.equal((await api({...sync,connectionId:'wrong'})).code,400)
 assert.equal((await api({...sync,action:'cancelNaver'})).code,400)
 prefs=withConnection(prefs,6,{...entry,provider:3})
 assert.equal((await api({...sync,channel:6})).body.rows[0].channel,6)
 prefs.sellers[0]=entry
 assert.equal((await api({...sync,channel:0})).code,400)
 user='other'
 assert.equal((await api(sync)).code,400)
 assert.equal((await api({...attempt,key:'bad\nkey'})).code,400)
 assert.equal(calls,3)
})
