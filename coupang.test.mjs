import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes,randomUUID} from 'node:crypto'
import {withConnection,wingRetryDue} from './scope.mjs'
import handler from './api/sites.mjs'

test('Coupang order reads distinguish a sealed draft from an authenticated connection',async t=>{
 Object.assign(process.env,{SITE_ENCRYPTION_KEY:randomBytes(32).toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'fake'})
 const credentials={vendor:'A00000000',key:randomUUID(),secret:randomBytes(20).toString('hex')}
 const attempt={action:'test',channel:1,...credentials}
 const seen=[]
 let requestSecret
 let actor='test',prefs={},status=401,detail='unknown key'
 t.mock.method(globalThis,'fetch',async (address,init)=>{
  const u=new URL(address)
  if(u.pathname==='/auth/v1/user')return Response.json({id:actor,email_confirmed_at:'yes'})
  if(u.pathname==='/rest/v1/rpc/cl_can_use')return Response.json(true)
  if(u.pathname==='/rest/v1/order_preferences')return Response.json([{settings:prefs}])
  assert.equal(u.origin,'https://api-gateway.coupang.com')
  assert.equal(u.pathname,'/v2/providers/openapi/apis/api/v5/vendors/'+credentials.vendor+'/ordersheets')
  assert.equal(init.method??'GET','GET')
  assert.equal(init.body,undefined)
  assert.equal(init.redirect,'error')
  assert.equal(u.searchParams.get('maxPerPage'),'50')
  assert.ok(init.headers.Authorization.includes('access-key='+credentials.key+','))
  const stamp=init.headers.Authorization.match(/signed-date=(.+?),/)[1]
  const digest=createHmac('sha256',requestSecret).update(stamp+'GET'+u.pathname+u.search.slice(1)).digest('hex')
  assert.ok(init.headers.Authorization.endsWith('signature='+digest))
  const from=u.searchParams.get('createdAtFrom'),to=u.searchParams.get('createdAtTo')
  assert.match(u.search,/createdAtFrom=[0-9-]{10}%2B09:00&createdAtTo=[0-9-]{10}%2B09:00&/)
  assert.equal(Date.parse(to.slice(0,10))-Date.parse(from.slice(0,10)),6*86400000)
  seen.push(u.searchParams.get('status'))
  return status===200?Response.json({code:200,data:[],nextToken:''}):Response.json({message:detail+' '+credentials.secret},{status})
 })
 const invoke=async body=>{
  requestSecret=body.secret??credentials.secret
  const res={setHeader(){},status(n){this.code=n;return this},json(payload){this.body=payload}}
  await handler({method:'POST',body,headers:{origin:'https://www.noeulcl.com','content-type':'application/json',authorization:'Bearer '+'x'.repeat(32)}},res)
  for(const value of Object.values(credentials))assert.ok(!JSON.stringify(res.body).includes(value))
  return res
 }
 assert.deepEqual((await invoke(attempt)).body,{error:'coupangAuth'})
 const draft={...attempt,offerPending:true}
 assert.deepEqual((await invoke({...draft,secret:'short'})).body,{error:'coupangAuth'})
 status=403;detail='Not allowed IP'
 const r=await invoke(draft)
 assert.equal(r.body.reason,'coupangIp')
 assert.equal(r.body.pending,true)
 assert.ok(r.body.token)
 assert.equal(r.body.count,undefined)
 assert.equal(r.body.rows,undefined)
 prefs=withConnection({},1,{host:r.body.host,token:r.body.token,connectionId:'one',awaitingWing:true})
 assert.throws(()=>withConnection(prefs,1,{token:r.body.token,connectionId:'another'}))
 const sync={action:'sync',channel:1,connectionId:'one'}
 assert.deepEqual((await invoke(sync)).body,{error:'coupangIp'})
 actor='other'
 assert.deepEqual((await invoke(sync)).body,{error:'settings'})
 actor='test'
 status=401;detail='Invalid signature'
 assert.deepEqual((await invoke(draft)).body,{error:'coupangSignature'})
 status=400;detail='Invalid vendor ID'
 assert.deepEqual((await invoke(draft)).body,{error:'coupangVendor'})
 status=429
 assert.deepEqual((await invoke(draft)).body,{error:'remoteLimit'})
 status=200;seen.length=0
 assert.deepEqual((await invoke(sync)).body,{rows:[]})
 assert.deepEqual(seen,['ACCEPT','INSTRUCT','DEPARTURE','DELIVERING','FINAL_DELIVERY','NONE_TRACKING'])
 const ok=await invoke(draft)
 assert.equal(ok.body.count,0)
 assert.ok(ok.body.token&&!ok.body.pending)
})

test('Wing activation retries are bounded and do not change normal polling',()=>{
 const now=Date.now()
 const entry={savedAt:new Date(now).toISOString(),awaitingWing:true}
 assert.equal(wingRetryDue(entry,undefined,now),false)
 assert.equal(wingRetryDue(entry,undefined,now+1800000),true)
 assert.equal(wingRetryDue(entry,now+1200000,now+1800000),false)
 assert.equal(wingRetryDue(entry,now,now+48*3600000),false)
 assert.ok(wingRetryDue({...entry,awaitingWing:false},now,now))
})

test('Three Coupang sellers keep separate keys, channels and overlapping order numbers',async t=>{
 Object.assign(process.env,{SITE_ENCRYPTION_KEY:randomBytes(32).toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test'})
 const stores=[1,6,7].map((channel,i)=>({channel,vendor:'A0000000'+i,key:randomUUID(),secret:randomBytes(20).toString('hex')}))
 const touched=[]
 let prefs={}
 t.mock.method(globalThis,'fetch',async(address,init)=>{
  const u=new URL(address)
  if(u.pathname==='/auth/v1/user')return Response.json({id:'three-shops',email_confirmed_at:'yes'})
  if(u.pathname==='/rest/v1/rpc/cl_can_use')return Response.json(true)
  if(u.pathname==='/rest/v1/order_preferences')return Response.json([{settings:prefs}])
  assert.equal(u.origin,'https://api-gateway.coupang.com')
  assert.equal(init.method??'GET','GET')
  const store=stores.find(s=>u.pathname.endsWith('/'+s.vendor+'/ordersheets'))
  assert.ok(store&&init.headers.Authorization.includes('access-key='+store.key+','))
  const stamp=init.headers.Authorization.match(/signed-date=(.+?),/)[1]
  const hash=createHmac('sha256',store.secret).update(stamp+'GET'+u.pathname+u.search.slice(1)).digest('hex')
  assert.ok(init.headers.Authorization.endsWith('signature='+hash))
  const rows=[]
  if(u.searchParams.get('status')==='ACCEPT'){
   touched.push(store.channel)
   rows.push({shipmentBoxId:100,orderId:200,status:'ACCEPT',orderedAt:'2026-12-10T12:00:00',orderItems:[{productName:'Shop '+store.channel,shippingCount:1,orderPrice:5000}]})
  }
  return Response.json({code:200,data:rows})
 })
 async function invoke(body){
  const res={setHeader(){},status(n){this.code=n;return this},json(payload){this.body=payload}}
  await handler({method:'POST',body,headers:{origin:'https://www.noeulcl.com','content-type':'application/json',authorization:'Bearer '+'x'.repeat(32)}},res)
  for(const store of stores)for(const value of [store.key,store.secret])assert.ok(!JSON.stringify(res.body).includes(value))
  return res
 }
 for(const {channel,...credentials} of stores){
  const result=await invoke({action:'test',channel:1,...credentials})
  assert.equal(result.body.count,1)
  const entry={token:result.body.token,host:result.body.host,connectionId:'shop-'+channel,name:'Shop '+channel,provider:1}
  prefs=withConnection(prefs,channel,entry)
 }
 assert.equal(prefs.websites.length,2)
 touched.length=0
 const actions=stores.map(({channel})=>({action:'sync',channel,connectionId:'shop-'+channel}))
 const synced=await Promise.all(actions.map(invoke))
 assert.deepEqual(touched.sort(),[1,6,7])
 assert.deepEqual(synced.map(r=>r.body.rows.map(x=>[x.channel,x.num,x.product])),stores.map(s=>[[s.channel,'100','Shop '+s.channel]]))
 assert.deepEqual((await invoke({...actions[1],connectionId:'shop-7'})).body,{error:'settings'})
})
