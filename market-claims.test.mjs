import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {genSaltSync} from './bcrypt.mjs'
import {seal,normalize} from './lib/sites.mjs'
import {wingJson,wingClaims,wingCases,inspectWing} from './lib/wing-claims.mjs'
import {syncZigzag,inspectZigzag,zigzagRow} from './lib/zigzag.mjs'
import {naverRow,inspectNaver} from './naver.mjs'
import {noeulRow} from './lib/noeul.mjs'
import {linkWingClaims,lineCodes,orderLines} from './scope.mjs'
import {coupangRow} from './markets.mjs'
import handler from './api/sites.mjs'

const wing={key:'dummy',secret:'unused',vendor:'A111111'}
const receipt={orderId:25,receiptId:65,receiptType:'RETURN',receiptStatus:'VENDOR_WAREHOUSE_CONFIRM',
 preRefund:false,cancelCountSum:1,cancelReason:'size',requesterAddress:'private',
 returnItems:[{vendorItemId:5,cancelCount:1,shipmentBoxId:610,stable:'private',vendorItemName:'hat'}]}
const box={channel:1,orderNumber:'25',num:'610',qty:2,price:10000,status:3}
const sampleZ={order:{order_number:'ZYX',date_created:Date.now()},order_item_number:'ZYX-1',
 status:'SHIPPED',order_item_product:{name:'shirt',custom_product_code:'0052',product_id:'100'},quantity:2,
 total_amount:10000,remaining_quantity:2,remaining_amount:10000,is_zigzin:false,
 active_request_list:[{type:'EXCHANGE',status:'EXCHANGE_REQUESTED',order_item_request_number:'R1',requested_quantity:2,
 requested_reason:'size',pickup_address:{private:'private'},exchange_request_info:{product_info:{name:'shirt',options:'M'}}}]}
function naverData(){
 return {order:{orderId:'20261221500',orderDate:'2026-12-21T00:00:00Z'},productOrder:{
 productOrderId:'202612215001',productName:'pants',quantity:2,totalPaymentAmount:38000,productOrderStatus:'DELIVERED',
 claimType:'RETURN',claimStatus:'COLLECT_DONE',claimId:'84',sellerProductCode:'5542',productId:'123456'},
 currentClaim:{return:{claimId:'84',claimStatus:'COLLECT_DONE',requestQuantity:1,returnReason:'COLOR_AND_SIZE',
 returnDetailedReason:'size',collectTrackingNumber:'1000000000',collectAddress:{phone:'private'}}}}
}
test('product numbers remain per line, preserve zeros and never replace order numbers',()=>{
 const n=naverRow(naverData())
 assert.deepEqual(lineCodes(orderLines(n)[0],0),['품번 5542','상품 ID 123456'])
 const row=noeulRow({order_source:'website',order_number:'A',created_at:'2026-12-21',order_status:'paid',total_amount:51000,
  payment_status:'paid',refunded_amount:12000,items:[{product_number:'05542',product_name_ko:'데님',product_sku:'05542-L',quantity:1},
   {product_number:'2603',product_name_ko:'데님',quantity:1}]})
 assert.deepEqual(row.items.map(x=>x.sku),['05542','2603'])
 assert.equal(row.items[0].variantId,'05542-L')
 assert.equal(row.refundedAmount,12000)
 assert.equal(row.price,51000)
 assert.equal(row.num,'A')
 const cp=coupangRow({status:'ACCEPT',shipmentBoxId:22,orderId:21,orderedAt:'2026-12-21',
  orderItems:[{externalVendorSku:'003',sellerProductId:5,vendorItemId:55,productName:'A',shippingCount:1,orderPrice:100}]})
 assert.deepEqual(lineCodes(cp.items[0],1),['품번 003','상품 ID 5','옵션 ID 55'])
 const [custom]=normalize([{order_number:'8',date:'2026-12-20',product:'Tee',customer_name:'A',sku:'099',total_amount:5,status:'paid'}])
 assert.equal(custom.items[0].sku,'099')
 assert.deepEqual(lineCodes({product:'style 7777'},1),[])
})
test('Naver uses current claim, supports partial quantity and excludes pickup addresses',async t=>{
 const o=naverData()
 const row=naverRow(o)
 assert.equal(row.status,6)
 assert.equal(row.marketClaims[0].qty,1)
 assert.equal(row.marketClaims[0].actions.includes('refund'),true)
 assert.ok(!JSON.stringify(row).includes('private'))
 o.productOrder.claimType='EXCHANGE'
 o.productOrder.claimStatus='EXCHANGE_REQUEST'
 o.currentClaim={exchange:{claimId:'84',claimStatus:'EXCHANGE_REQUEST',requestQuantity:1}}
 const sent=[]
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  if(url.endsWith('/query'))return Response.json({data:[o]})
  sent.push({url,body:JSON.parse(init.body)})
  return Response.json({data:{successProductOrderIds:[row.num]}})
 })
 const live=await inspectNaver({token:'demo',expires:Infinity},row)
 assert.equal(live.status,8)
 await assert.rejects(live.send('refund',live.claims[0],'no'))
 assert.equal(await live.send('reject',live.claims[0],'checked'),true)
 assert.deepEqual(sent[0].body,{rejectExchangeReason:'checked'})
 assert.ok(sent[0].url.endsWith('/claim/exchange/reject'))
})
test('Wing handles long IDs, paginates, deduplicates and keeps failures away from sales',async t=>{
 const id='123456789012345678'
 assert.equal((await wingJson(new Response('{"shipmentBoxId":'+id+'}'))).shipmentBoxId,id)
 const calls=[]
 t.mock.method(globalThis,'fetch',async (u,init)=>{
  const url=new URL(u),q=url.searchParams
  assert.equal(init.method,'GET')
  calls.push(url)
  if(q.get('status')==='PR')return Response.json({code:403},{status:403})
  if(url.pathname.endsWith('exchangeRequests'))return Response.json({code:200,data:[{exchangeId:87,orderId:44,
   exchangeStatus:'RECEIPT',exchangeItemDtoV1s:[{exchangeItemId:45,originalShipmentBoxId:111,quantity:2,targetItemName:'M'}]}]})
  return Response.json({code:200,data:q.has('status')?[receipt]:[],nextToken:q.get('status')==='UC'&&!q.has('nextToken')?'abc+==':''})
 })
 const feed=await wingClaims(wing)
 assert.deepEqual(feed.warnings,['PR'])
 assert.equal(feed.claims.length,2)
 assert.equal(calls.length,7)
 assert.ok(!JSON.stringify(feed).includes('private'))
 const other={...box,mode:1,imported:true,channel:8,snapshot:JSON.stringify({...box,channel:8})}
 assert.equal(linkWingClaims([],[other],1,feed.claims,false,'a').rows.length,0)
 const linked=linkWingClaims([box],[],1,feed.claims,true,'a')
 assert.equal(linked.rows.length,1)
 assert.equal(linked.unmatched.length,1)
 assert.equal(linked.rows[0].status,6)
 assert.equal(linked.rows[0].marketClaims[0].actions.length,0)
 assert.equal(linked.rows[0].price,10000)
 assert.equal(linkWingClaims([],[other],8,feed.claims,false,'a').rows[0].channel,8)
})
test('Wing approval rechecks warehouse and refuses pre-refund and multi-item receipts',async t=>{
 let sample=receipt,write
 t.mock.method(globalThis,'fetch',async (url,opts)=>{
  if(opts.method==='GET')return Response.json({code:'200',data:[sample]})
  write={url,method:opts.method,body:JSON.parse(opts.body)}
  return Response.json({code:'200',message:'OK'})
 })
 for(const patch of [{preRefund:true},{receiptStatus:'RETURNS_COMPLETED'},{orderId:66},{cancelCountSum:3},
    {returnItems:receipt.returnItems.concat(receipt.returnItems)}]){
   sample={...receipt,...patch}
   await assert.rejects(inspectWing(wing,box,'65'))
 }
 assert.equal(write,undefined)
 sample=receipt
 const live=await inspectWing(wing,box,'65')
 assert.equal(await live.send('refund'),true)
 assert.equal(write.method,'PATCH')
 assert.ok(write.url.endsWith('/returnRequests/65/approval'))
 assert.deepEqual(write.body,{vendorId:wing.vendor,receiptId:65,cancelCount:1})
 assert.deepEqual(wingCases({...receipt,receiptStatus:'RELEASE_STOP_UNCHECKED'},false,wing.vendor)[0].status,4)
})
test('Zigzag loads recent customer requests on older items and never treats shipping as refund',async t=>{
 const writes=[]
 t.mock.method(globalThis,'fetch',async (url,opts)=>{
  const {query,variables}=JSON.parse(opts.body)
  assert.doesNotMatch(query,/receiver|pickup_address/)
  if(query.startsWith('mutation')){
   writes.push({query,variables})
   return Response.json({data:{rejectOrderExchange:true}})
  }
  const field=query.includes('requested_order_item_list')?'requested_order_item_list':'order_item_list'
  const items=query.includes('date_requested_ymd_from')||variables.ids?[sampleZ]:[]
  return Response.json({data:{[field]:{total_count:items.length,item_list:items}}})
 })
 const result=await syncZigzag(wing)
 assert.deepEqual(result.warnings,[])
 const [row]=result.rows
 assert.equal(row.sku,'0052')
 assert.equal(row.status,8)
 assert.equal(row.marketClaims[0].replacement,'shirt · M')
 assert.ok(!JSON.stringify(row).includes('private'))
 assert.equal(writes.length,0)
 const live=await inspectZigzag(wing,row)
 assert.equal(await live.send('reject',live.claims[0],'no stock'),true)
 assert.deepEqual(writes[0].variables.input,{order_number:'ZYX',order_item_number_list:['ZYX-1'],reason:'no stock'})
 const partial=zigzagRow({...sampleZ,active_request_list:[{...sampleZ.active_request_list[0],requested_quantity:1}]})
 assert.deepEqual(partial.marketClaims[0].actions,[])
 const paid=zigzagRow({...sampleZ,status:'RETURNED',active_request_list:[{type:'RETURN',status:'RETURNED',refunded_amount_detail:{refunded_total_amount:2900},requested_quantity:2}]})
 assert.equal(paid.marketClaims[0].refunded,2900)
})

test('live review scopes to seller, binds decision, blocks altered requests and locks before refund',async t=>{
 const id=randomUUID(),uid=randomUUID(),connectionId=randomUUID(),key=randomBytes(32)
 Object.assign(process.env,{SITE_ENCRYPTION_KEY:key.toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'fake'})
 const token=seal({key:'sample',secret:genSaltSync(4)},uid+':seller:0',key)
 const site={token,connectionId,host:'api.commerce.naver.com',provider:0}
 const fixture=naverData()
 let saved={...naverRow(fixture),id,mode:1,version:3,channel:6,claimConnection:connectionId,imported:true}
 let external=0,reservations=0
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  const {pathname:path,searchParams:q}=new URL(url)
  if(path==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'now'})
  if(path==='/rest/v1/rpc/cl_can_use')return Response.json(true)
  if(path==='/rest/v1/order_preferences')return Response.json([{settings:{websites:[site]}}])
  if(path==='/rest/v1/orders'){
   assert.equal(q.get('owner_id'),'eq.'+uid)
   assert.equal(q.get('id'),'eq.'+id)
   if(q.get('version')!=='eq.'+saved.version)return Response.json([])
   if(init.method==='PATCH'){saved=JSON.parse(init.body).payload;reservations++}
   return Response.json([{payload:saved}])
  }
  if(path.endsWith('/oauth2/token'))return Response.json({access_token:'dummy'})
  if(path.endsWith('/query'))return Response.json({data:[fixture]})
  if(path.endsWith('/claim/return/approve')){
   assert.equal(saved.claimAttempts.length,1)
   assert.equal(init.body,undefined)
   external++
   throw Error('ambiguous result')
  }
  throw Error('unexpected')
 })
 const call=async extra=>{
  const body={action:'reviewClaim',channel:6,id,connectionId,version:3,claimId:'84',type:'return',decision:'refund',...extra}
  const res={setHeader(){},status(code){this.code=code;return this},json(data){this.data=data}}
  await handler({method:'POST',headers:{origin:'https://www.noeulcl.com','content-type':'application/json',authorization:'Bearer '+'x'.repeat(25)},body},res)
  return res
 }
 const preview=await call({})
 assert.equal(preview.code,200)
 const {proof,expiry}=preview.data
 const send={action:'submitClaim',proof,expiry,ack:true,price:saved.price,qty:1,confirm:saved.num,reason:'입고 확인'}
 assert.equal((await call({...send,connectionId:'other'})).code,400)
 for(const bad of [{ack:false},{confirm:''},{decision:'reject'},{price:1},{qty:2},{proof:''},{expiry:1}])
  assert.equal((await call({...send,...bad})).code,409)
 fixture.currentClaim.return.requestQuantity=2
 assert.equal((await call(send)).code,409)
 assert.equal(external+reservations,0)
 fixture.currentClaim.return.requestQuantity=1
 const result=await call(send)
 assert.equal(result.code,200)
 assert.equal(result.data.accepted,false)
 assert.equal(saved.status,6)
 assert.equal((await call({...send,version:4})).code,409)
 assert.equal(external,1)
 assert.equal(reservations,1)
})

test('older Naver lookup returns only requested line codes, never amounts, claims or names',async t=>{
 const store={token:'mock',expires:Infinity,missingCodes:['202612215001']}
 const {naver}=await import('./naver.mjs')
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(url.includes('/last-changed-statuses'))return Response.json({data:{lastChangeStatuses:[]}})
  assert.deepEqual(JSON.parse(init.body).productOrderIds,store.missingCodes)
  return Response.json({data:[naverData(),{productOrder:{productOrderId:'33333333',productId:'ignored'}}]})
 })
 assert.deepEqual(await naver(store),[])
 assert.deepEqual(store.recovered,[{num:'202612215001',sku:'5542',productId:'123456'}])
})
