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
 return {channel:3,num:text(order_item_number),orderNumber:text(order.order_number),
  date:koreaDate(order.date_created),product:text(p.kr_name||p.name),option:String(p.kr_options||p.options||''),
  qty,price,person:'지그재그',tracking:String(item.invoice_number||''),
  status:hold&&states[status]<2?15:states[status],marketStatus:status}
}
function queryFor(now,offset){
 // Keep all filters inside the signed query. Never accept arbitrary client queries.
 return ('query { order_item_list(date_ymd_from: '+ymd(now-6*day)+', date_ymd_to: '+ymd(now)+
  ', limit_count: 100, skip_count: '+offset+') { total_count item_list { '+
  'order_item_number order { order_number date_created } status quantity total_amount '+
  'remaining_quantity remaining_amount claim_holding_quantity invoice_number '+
  'order_item_product { kr_name kr_options name options } } } }')
}
export async function zigzag({key,secret}){
 const now=Date.now(),rows=[],ids=new Set()
 const signal=AbortSignal.timeout(20000)
 let total
 for(let page=0;page<50;page++){
  const query=queryFor(now,rows.length),stamp=Date.now()
  const mac=createHmac('sha1',secret).update(stamp+'.'+query).digest('hex')
  const Authorization='CEA algorithm=HmacSHA256, access-key='+key+', signed-date='+stamp+', signature='+mac
  const res=await fetch(zigzagEndpoint,{method:'POST',redirect:'error',signal,
   headers:{Authorization,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{}})})
  if(res.status===429)throw Error('remoteLimit')
  if(!res.ok)throw Error('zigzagAuth')
  const reply=await res.json()
  if(reply.errors?.length)throw Error('zigzagQuery')
  const list=reply.data?.order_item_list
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
