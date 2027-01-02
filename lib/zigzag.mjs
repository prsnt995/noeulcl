import {productCodes} from './product-codes.mjs'
import {zigzagClaims,claimStatus} from './claims.mjs'
import {createHmac} from 'node:crypto'

// Seller (GET-ORDER) protocol, distinct from the advertising agency protocol.
// https://zigzag.kr/_openapi/docs/authorization/ specifies SHA-1 for the MAC
// while requiring the literal HmacSHA256 identifier in the CEA header.
export const zigzagEndpoint='https://openapi.zigzag.kr/1/graphql'
const day=86400000
const koreaDate=t=>new Date(t+9*3600000).toISOString().slice(0,10)
const ymd=t=>koreaDate(t).replaceAll('-','')
const states={
 NEW_ORDER:0,SHIPMENT_PROCESS_REQUESTED:0,AWAITING_SHIPMENT:1,
 IN_TRANSIT:2,SHIPPED:3,CONFIRMED:3,CANCELLING:4,CANCEL_DEFERRED:4,
 CANCEL_AFTER_CONFIRMED_RETURN_COLLECTING:4,CANCEL_AFTER_CONFIRMED_RETURN_COLLECTED:4,
 CANCELLED:5,CANCELLED_BEFORE_TRANSFER:5,CANCELLED_AFTER_CONFIRMED:5,
 RETURN_COLLECTING:6,RETURN_COLLECTED:6,RETURN_DEFERRED:6,RETURNED:7,
 EXCHANGE_COLLECTING:8,EXCHANGE_COLLECTED:8,EXCHANGED:9,BEFORE_TRANSFER:10,
 // Keep held shipments out of the dispatch queue.
 SHIPPING_DEFERRED:15
}
function needed(ok){if(!ok)throw Error('zigzagData')}
function text(x){needed(typeof x==='string'&&x.trim());return x.trim()}
export function zigzagRow(item){
 const {order,order_item_product:p,order_item_number,status,quantity,total_amount,remaining_quantity,remaining_amount}=item
 needed(Object.hasOwn(states,status)&&Number.isSafeInteger(order?.date_created)&&order.date_created>0)
 needed(Number.isSafeInteger(quantity)&&quantity>0&&Number.isSafeInteger(total_amount)&&total_amount>=0)
 needed(Number.isSafeInteger(remaining_quantity)&&remaining_quantity>=0&&remaining_quantity<=quantity)
 needed(Number.isSafeInteger(remaining_amount)&&remaining_amount>=0)
 const partial=remaining_quantity>0&&remaining_quantity<quantity
 const qty=partial?remaining_quantity:quantity
 const price=partial?remaining_amount:total_amount
 const hold=item.claim_holding_quantity>0||(!remaining_quantity&&states[status]<2)
 const claims=zigzagClaims(item)
 return {channel:3,...productCodes(p.custom_product_code||p.product_no||p.product_code,p.product_id,p.custom_product_item_code||p.product_item_code||p.product_item_id),num:text(order_item_number),orderNumber:text(order.order_number),
  date:koreaDate(order.date_created),product:text(p.kr_name||p.name),option:String(p.kr_options||p.options||''),
  qty,price,...(partial?{remainingNet:true}:{}),person:'지그재그',tracking:String(item.invoice_number||''),
  status:claimStatus(claims,hold&&states[status]<2?15:states[status]),marketStatus:status,
  ...(Array.isArray(item.active_request_list)?{marketClaims:claims}:{})}
}
const fields='order_item_number order { order_number date_created } status quantity total_amount '+
 'remaining_quantity remaining_amount claim_holding_quantity invoice_number '+
 'order_item_product { product_id product_no product_code custom_product_code product_item_code custom_product_item_code product_item_id kr_name kr_options name options }'
const claimFields=' is_zigzin active_request_list { order_item_request_number date_requested type status '+
 'requested_quantity requested_reason requested_reason_category date_withdrawn collecting_type invoice_number '+
 'active_defer { date_created } exchange_request_info { product_info { name options } } '+
 'refunded_amount_detail { refunded_total_amount } }'
async function graph({key,secret},query,variables,signal){
 const stamp=Date.now()
 const mac=createHmac('sha1',secret).update(stamp+'.'+query.replace(/\s+/g,' ')).digest('hex')
 const Authorization='CEA algorithm=HmacSHA256, access-key='+key+', signed-date='+stamp+', signature='+mac
 const res=await fetch(zigzagEndpoint,{method:'POST',redirect:'error',signal,
  headers:{Authorization,'Content-Type':'application/json'},body:JSON.stringify({query,variables})})
 if(res.status===429)throw Error('remoteLimit')
 if(!res.ok)throw Error('zigzagAuth')
 const reply=await res.json()
 if(reply.errors?.length||!reply.data)throw Error('zigzagQuery')
 return reply.data
}
export async function zigzag(site,{requests=false,details=false,completed=false}={}){
 const now=Date.now(),rows=[],ids=new Set()
 const signal=AbortSignal.timeout(20000)
 const field=requests?'requested_order_item_list':'order_item_list'
 const date=requests?(completed?'date_request_completed':'date_requested'):'date'
 let total
 for(let page=0;page<50;page++){
  const query='query { '+field+'('+date+'_ymd_from: '+ymd(now-6*day)+', '+date+'_ymd_to: '+ymd(now)+
   ', limit_count: 100, skip_count: '+rows.length+') { total_count item_list { '+fields+(details?claimFields:'')+' } } }'
  const list=(await graph(site,query,{},signal))[field]
  needed(Array.isArray(list?.item_list)&&Number.isSafeInteger(list.total_count)&&list.total_count>=0)
  total??=list.total_count
  needed(total===list.total_count&&total<=5000&&list.item_list.length<=100)
  for(const item of list.item_list){
   const row=zigzagRow(item)
   needed(!ids.has(row.num))
   ids.add(row.num)
   rows.push(row)
  }
  if(rows.length===total)return rows
  needed(rows.length<total&&list.item_list.length)
 }
 throw Error('zigzagData')
}
export async function syncZigzag(site){
 const warnings=[]
 let rows
 try{rows=await zigzag(site,{details:true})}
 catch(err){
  if(!['zigzagQuery','zigzagData'].includes(err.message))throw err
  rows=await zigzag(site)
  warnings.push('details')
 }
 const orders=new Map(rows.map(r=>[r.num,r]))
 // A new claim can belong to an order placed before the regular order window.
 await Promise.all([false,true].map(async completed=>{
  try{
   for(const r of await zigzag(site,{requests:true,details:true,completed})){
    if(!orders.get(r.num)?.marketClaims)orders.set(r.num,r)
   }
  }catch{warnings.push(completed?'closed':'open')}
 }))
 return {rows:[...orders.values()],warnings}
}
const mutations={
 'return:collect':['markOrderItemListAsReturnCollecting','MarkOrderItemListAsReturnCollectingInput'],
 'exchange:collect':['markOrderItemListAsExchangeCollecting','MarkOrderItemListAsExchangeCollectingInput'],
 'return:reject':['rejectOrderReturn','RejectOrderReturnInput'],
 'exchange:reject':['rejectOrderExchange','RejectOrderExchangeInput'],
 'return:refund':['returnAndRefundOrderItemList','ReturnAndRefundOrderItemListInput']
}
export async function inspectZigzag(site,order){
 const query='query Review($ids: [String!]) { order_item_list(order_item_number_list: $ids) { total_count item_list { '+fields+claimFields+' } } }'
 const result=await graph(site,query,{ids:[order.num]},AbortSignal.timeout(12000))
 const list=result.order_item_list
 needed(list?.total_count===1&&list.item_list.length===1)
 const row=zigzagRow(list.item_list[0])
 needed(row.orderNumber===order.orderNumber&&row.num===order.num&&row.product===order.product&&row.price===order.price&&row.qty===order.qty)
 return {claims:row.marketClaims,async send(action,claim,reason){
  needed(row.marketClaims.includes(claim)&&claim.actions.includes(action))
  const [name,type]=mutations[claim.type+':'+action]
  const input={order_number:row.orderNumber,order_item_number_list:[row.num]}
  if(action==='reject')input.reason=reason
  const mutation='mutation Decide($input: '+type+'!) { '+name+'(input: $input) }'
  return (await graph(site,mutation,{input},AbortSignal.timeout(15000)))[name]===true
 }}
}

// Look up only the seller-selected order. Customer details never enter the scheduled feed.
export async function zigzagDelivery(site,order){
 const deliveryFields=fields.replace('order_number date_created','order_number date_created receiver { name mobile_tel postcode address1 address2 } shipping_memo')
 const query='query ShippingInfo($ids: [String!]) { order_item_list(order_item_number_list: $ids) { total_count item_list { '+deliveryFields+' } } }'
 const result=await graph(site,query,{ids:[order.num]},AbortSignal.timeout(12000))
 const list=result.order_item_list
 needed(list?.total_count===1&&list.item_list?.length===1)
 const raw=list.item_list[0],r=raw.order?.receiver
 needed(r&&!raw.claim_holding_quantity)
 return {row:zigzagRow(raw),recipient:r.name,recipientPhone:r.mobile_tel,postal:r.postcode,
  address:r.address1,addressDetail:r.address2,deliveryNote:raw.order.shipping_memo}
}
