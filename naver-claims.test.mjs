import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectNaver} from './naver.mjs'
import handler from './api/sites.mjs'
import {seal} from './lib/sites.mjs'
import {genSaltSync} from './bcrypt.mjs'
import {randomBytes,randomUUID} from 'node:crypto'

const order={num:'2026121900011111',orderNumber:'202612190000',price:45000,qty:2,product:'Tee',status:1}
const store={token:'mock',expires:Infinity}
function mock(t){
 const calls=[]
 const p={productOrderId:order.num,productName:'Tee',productOrderStatus:'PAYED',quantity:2,totalPaymentAmount:45000}
 const result={successProductOrderIds:[order.num]}
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls.push({url,body:JSON.parse(init.body)})
  if(url.endsWith('/query'))return Response.json({data:[{productOrder:p,order:{orderId:order.orderNumber,orderDate:'2026-12-19'}}]})
  assert.equal(url,'https://api.commerce.naver.com/external/v1/pay-order/seller/product-orders/'+order.num+'/claim/cancel/request')
  return Response.json({data:result})
 })
 return {calls,p,result}
}
test('Naver preview only reads, request sends exact item and quantity',async t=>{
 const {calls}=mock(t)
 const live=await inspectNaver(store,order)
 assert.equal(live.eligible,true)
 assert.equal(calls.length,1)
 await assert.rejects(live.cancel('INVALID','test'))
 assert.equal(await live.cancel('SOLD_OUT','test'),true)
 assert.deepEqual(calls[1].body,{cancelReason:'SOLD_OUT',cancelDetailedReason:'test',cancelQuantity:2})
})
test('prevent duplicate, shipped, changed or already claimed order requests',async t=>{
 const {p,calls}=mock(t)
 for(const extra of [{tracking:'123'},{naverAttempt:{}},{fulfillment:{}},{status:13}]){
  const live=await inspectNaver(store,{...order,...extra})
  await assert.rejects(live.cancel('SOLD_OUT','test'))
 }
 await assert.rejects(inspectNaver(store,{...order,price:5}))
 p.claimStatus='CANCEL_REQUEST'
 assert.equal((await inspectNaver(store,order)).eligible,false)
 p.claimStatus=null
 p.productOrderStatus='DELIVERING'
 assert.equal((await inspectNaver(store,order)).eligible,false)
 assert.ok(calls.every(c=>c.url.endsWith('/query')))
})
test('HTTP success alone never means cancellation or refund succeeded',async t=>{
 const {result}=mock(t)
 result.successProductOrderIds=[]
 assert.equal(await (await inspectNaver(store,order)).cancel('WRONG_ORDER','test'),false)
})
test('seller API reserves the owned order once, after a read-only check and explicit confirmation',async t=>{
 const key=randomBytes(32),id=randomUUID(),uid=randomUUID()
 Object.assign(process.env,{SITE_ENCRYPTION_KEY:key.toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'sample'})
 const token=seal({key:'sample',secret:genSaltSync(4)},uid+':seller:0',key)
 const entry={token,host:'api.commerce.naver.com',connectionId:randomUUID()}
 let saved={...order,id,version:1,channel:0,mode:1,imported:true},calls=0
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  const {pathname:path,searchParams:q}=new URL(url)
  if(path==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'ok'})
  if(path==='/rest/v1/rpc/cl_can_use')return Response.json(true)
  if(path==='/rest/v1/order_preferences')return Response.json([{settings:{sellers:{0:entry}}}])
  if(path==='/rest/v1/orders'){
   assert.equal(q.get('owner_id'),'eq.'+uid)
   assert.equal(q.get('id'),'eq.'+id)
   if(q.get('version')!=='eq.'+saved.version)return Response.json([])
   if(init.method==='PATCH')saved=JSON.parse(init.body).payload
   return Response.json([{payload:saved}])
  }
  if(path.endsWith('/oauth2/token'))return Response.json({access_token:'test'})
  if(path.endsWith('/query'))return Response.json({data:[{productOrder:{productOrderId:order.num,productName:order.product,quantity:2,totalPaymentAmount:order.price,productOrderStatus:'PAYED'},order:{orderId:order.orderNumber,orderDate:'2026-12-19'}}]})
  if(path.endsWith('/claim/cancel/request')){
   assert.ok(saved.naverAttempt)
   calls++
   return Response.json({data:{successProductOrderIds:[order.num]}})
  }
  throw Error('unexpected endpoint')
 })
 const request=async overrides=>{
  const body={id,version:1,channel:0,connectionId:entry.connectionId,reason:'SOLD_OUT',detail:'test',action:'cancelNaver',confirm:order.num,amount:order.price,qty:2,...overrides}
  const res={setHeader(){},status(n){this.code=n;return this},json(data){this.data=data}}
  await handler({method:'POST',headers:{origin:'https://www.noeulcl.com','content-type':'application/json',authorization:'Bearer '+'a'.repeat(32)},body},res)
  return res
 }
 assert.equal((await request({action:'inspectNaver'})).data.eligible,true)
 assert.equal((await request({confirm:''})).code,409)
 assert.equal((await request({connectionId:'wrong'})).code,400)
 assert.equal(calls,0)
 assert.equal((await request({})).data.accepted,true)
 assert.equal((await request({})).code,409)
 assert.equal((await request({version:2})).code,409)
 assert.equal(calls,1)
 assert.equal(saved.status,4)
})
