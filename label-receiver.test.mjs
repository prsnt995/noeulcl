import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {zigzagEndpoint,zigzagRow} from './lib/zigzag.mjs'
import {verifiedReceiver,wingDelivery} from './lib/label-receiver.mjs'
import {seal} from './lib/sites.mjs'
import handler from './api/sites.mjs'

const receiver={name:'테스트 수령인',mobile_tel:'010-0000-0000',postcode:'00000',address1:'테스트로 0',address2:'예시 001호'}
const item={order_item_number:'X1',order:{order_number:'X',date_created:Date.now(),receiver,shipping_memo:'문 앞'},
 order_item_product:{kr_name:'팬츠',kr_options:'브라운'},quantity:2,total_amount:30000,
 remaining_quantity:2,remaining_amount:30000,claim_holding_quantity:0,status:'NEW_ORDER'}

test('Authenticated seller preview reads a single matching Zigzag recipient without storing the response',async t=>{
 const secret=randomBytes(24).toString('hex'),owner=randomUUID(),id=randomUUID(),connectionId=randomUUID()
 const key=randomBytes(32)
 Object.assign(process.env,{SITE_ENCRYPTION_KEY:key.toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test'})
 const site={key:'test-account',secret}
 const token=seal(site,owner+':seller:3',key)
 const entry={host:'openapi.zigzag.kr',token,connectionId,provider:3}
 const order={...zigzagRow(item),id,version:2,mode:1,channel:6,imported:true,claimConnection:connectionId}
 const body={action:'labelReceiver',channel:6,id,version:2,connectionId}
 let current=item,reads=0
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  const u=new URL(url)
  if(u.pathname==='/auth/v1/user')return Response.json({id:owner,email_confirmed_at:'yes'})
  if(u.pathname==='/rest/v1/rpc/cl_can_use')return Response.json(true)
  if(u.pathname==='/rest/v1/order_preferences')return Response.json([{settings:{websites:[entry]}}])
  if(u.pathname==='/rest/v1/orders'){
   assert.equal(init.method||'GET','GET')
   assert.equal(u.searchParams.get('owner_id'),'eq.'+owner)
   return Response.json(u.searchParams.get('id')==='eq.'+id?[{payload:order}]:[])
  }
  assert.equal(url,zigzagEndpoint)
  const {query,variables}=JSON.parse(init.body)
  assert.match(query,/^query ShippingInfo/)
  assert.deepEqual(variables.ids,['X1'])
  assert.doesNotMatch(query,/mutation|orderer|pickup_address/)
  reads++
  return Response.json({data:{order_item_list:{total_count:1,item_list:[current]}}})
 })
 async function run(data){
  const res={setHeader(k,v){this.cache=v},status(n){this.code=n;return this},json(v){this.data=v}}
  await handler({method:'POST',body:data,headers:{origin:'https://www.noeulcl.com','content-type':'application/json',authorization:'Bearer '+'a'.repeat(32)}},res)
  assert.match(res.cache,/no-store/)
  assert.ok(!JSON.stringify(res.data).includes(secret))
  return res
 }
 const success=await run(body)
 assert.equal(success.code,200)
 assert.deepEqual(success.data.delivery,{recipient:receiver.name,recipientPhone:receiver.mobile_tel,postal:'00000',address:'테스트로 0',addressDetail:'예시 001호',deliveryNote:'문 앞'})
 assert.equal((await run({...body,connectionId:'other'})).code,400)
 assert.equal((await run({...body,id:randomUUID()})).code,409)
 assert.equal((await run({...body,version:1})).code,409)
 assert.equal(reads,1)
 for(const change of [{status:'CANCELLED'},{order_item_number:'X2'},{claim_holding_quantity:1}]){
  current={...item,...change}
  const res=await run(body)
  assert.equal(res.code,409)
  assert.ok(!JSON.stringify(res.data).includes(receiver.name))
 }
 assert.ok(!JSON.stringify(order).includes(receiver.name))
})

test('Coupang uses safe contact, not purchaser details, and rejects changed shipments',()=>{
 const raw={shipmentBoxId:'12',orderId:'11',orderedAt:'2026-12-28',status:'INSTRUCT',orderer:{name:'주문자'},
  receiver:{name:'받는분',safeNumber:'050-0000-0000',receiverNumber:'private',addr1:'로 1',addr2:'가동',postCode:'00000'},
  orderItems:[{productName:'바지',vendorItemName:'바지',shippingCount:1,orderPrice:100}]}
 const mapped=wingDelivery(raw)
 const fields=verifiedReceiver(mapped.row,mapped)
 assert.equal(fields.recipient,'받는분')
 assert.equal(fields.recipientPhone,raw.receiver.safeNumber)
 assert.throws(()=>verifiedReceiver({...mapped.row,qty:2},mapped))
 assert.throws(()=>wingDelivery({...raw,status:'DEPARTURE'}))
})

test('Address dialog uses the verified recipient as a unit and preserves the selected store sender',async()=>{
 const {addressLabelFields,readLabelReceiver}=await import('./scope.mjs')
 const prefs={websites:[{provider:3,connectionId:'shop'}],senderByStore:{shop:{sender:'예시 상점',senderPhone:'02-0000-2222',from:'발송지 1'}}}
 const order={id:'test-a',num:'X1',version:3,mode:1,status:0,channel:6,imported:true,claimConnection:'shop',
  person:'지그재그',phone:'buyer',address:'old',shippingLabel:{recipient:'old',postal:'old',address:'old',note:'old'}}
 const pending=addressLabelFields(order,prefs,{})
 assert.equal(pending.recipient,'')
 assert.equal(pending.address,'')
 const delivery=await readLabelReceiver(order,prefs,async req=>{
  assert.deepEqual(req,{action:'labelReceiver',id:'test-a',channel:6,version:3,connectionId:'shop'})
  return {delivery:{recipient:'테스트',address:'예시로 1',addressDetail:'101동 101호',postal:'00000'}}
 })
 const result=addressLabelFields(order,prefs,delivery)
 assert.deepEqual(result,{carrier:1,tracking:'',sender:'예시 상점',senderPhone:'02-0000-2222',from:'발송지 1',
  recipient:'테스트',phone:'',postal:'00000',address:'예시로 1 101동 101호',note:''})
 let calls=0
 for(const change of [{status:5},{mode:2},{claimConnection:'unlinked'},{imported:false}]){
  await assert.rejects(()=>readLabelReceiver({...order,...change},prefs,()=>{calls++}))
 }
 assert.equal(calls,0)
})
test('Address labels preserve manual data and never use the marketplace name as a missing customer',async()=>{
 const {addressLabelFields}=await import('./scope.mjs')
 const local=addressLabelFields({person:'주문자',recipient:'수령인',recipientPhone:'010-0000-2222',
  address:'예시로 1 101호',detailAddress:'101호',deliveryNote:'문 앞',tracking:'ID-123',carrier:2},{})
 assert.equal(local.recipient,'수령인')
 assert.equal(local.address,'예시로 1 101호')
 assert.equal(local.note,'문 앞')
 assert.equal(local.carrier,2)
 assert.equal(local.tracking,'ID-123')
 assert.equal(addressLabelFields({imported:true,person:'지그재그'},{}).recipient,'')
})
