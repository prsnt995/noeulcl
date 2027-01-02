import {createHmac} from 'node:crypto'
import {sellerRequest} from './market-transport.mjs'
import {clean,count,ref,join} from './claims.mjs'
const kst=t=>new Date(t+9*3600000).toISOString().slice(0,10)
function check(value){if(!value)throw Error('coupangClaim')}
const states={RELEASE_STOP_UNCHECKED:4,RETURNS_UNCHECKED:6,VENDOR_WAREHOUSE_CONFIRM:6,REQUEST_COUPANG_CHECK:6,RETURNS_COMPLETED:7,
 RECEIPT:8,PROGRESS:8,SUCCESS:9,REJECT:null,CANCEL:null}

async function wing(site,path,query='',body){
 const method=body?'PATCH':'GET'
 const stamp=new Date().toISOString().slice(2,19).replace(/[-:]/g,'')+'Z'
 const sig=createHmac('sha256',site.secret).update(stamp+method+path+query).digest('hex')
 const Authorization='CEA algorithm=HmacSHA256, access-key='+site.key+', signed-date='+stamp+', signature='+sig
 const r=await sellerRequest('https://api-gateway.coupang.com'+path+(query?'?'+query:''),{
  method,headers:{Authorization,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})
 check(r.ok)
 const data=await wingJson(r)
 check(String(data.code)==='200')
 return data
}
const base=(site,version)=>'/v2/providers/openapi/apis/api/v'+version+'/vendors/'+encodeURIComponent(site.vendor)+'/'
export function wingCases(o,exchange,vendor){
 const id=ref(exchange?o.exchangeId:o.receiptId),orderNumber=ref(o.orderId)
 const raw=exchange?o.exchangeStatus:o.receiptStatus
 const items=exchange?o.exchangeItemDtoV1s:o.returnItems
 check(id&&orderNumber&&(!o.vendorId||o.vendorId===vendor)&&Object.hasOwn(states,raw)&&Array.isArray(items)&&items.length)
 const type=exchange?'exchange':['CANCEL','취소'].includes(o.receiptType)||raw==='RELEASE_STOP_UNCHECKED'?'cancel':'return'
 const status=type==='cancel'?(raw==='RETURNS_COMPLETED'?5:4):states[raw]
 const tracking=(o.returnDeliveryDtos||[]).map(t=>clean(t.deliveryInvoiceNo)).filter(Boolean).join(', ').slice(0,160)
 return items.map(item=>{
  const qty=count(exchange?item.quantity:item.cancelCount)
  const box=ref(exchange?item.originalShipmentBoxId:item.shipmentBoxId)
  const line=ref(exchange?item.exchangeItemId:item.vendorItemId)
  check(qty&&line)
  const canRefund=type==='return'&&['RETURN','반품'].includes(o.receiptType)&&raw==='VENDOR_WAREHOUSE_CONFIRM'&&o.preRefund===false&&
   items.length===1&&o.cancelCountSum===qty&&box&&/^\d+$/.test(id)&&count(Number(id))&&String(Number(id))===id
  return {type,id,orderNumber,box,line,status,raw,qty,tracking,requested:clean(o.createdAt),
   pending:status!=null&&status%2===0,actions:canRefund?['refund']:[],
   product:clean(exchange?item.orderItemName:item.vendorItemName||item.sellerProductName),
   reason:join(o.reasonCodeText||o.cancelReasonCategory2||o.reasonCode,exchange?o.reasonEtcDetail:o.cancelReason),
   payment:o.preRefund===true?'선환불 대상 · 쿠팡 확인':'',
   replacement:clean(item.targetItemName),collect:clean(o.returnDeliveryType)}
 })
}

export async function wingClaims(site){
 const now=Date.now(),from=kst(now-6*86400000),to=kst(now)
 const results=new Map(),warnings=[]
 async function read(filter){
  const swap=filter==='exchange'
  const path=base(site,swap?4:6)+(swap?'exchangeRequests':'returnRequests')
  const dates=swap?'createdAtFrom='+from+'T00:00:00&createdAtTo='+to+'T23:59:59':
   'createdAtFrom='+from+'&createdAtTo='+to+'&'+(filter==='cancel'?'cancelType=CANCEL':'status='+filter)
  const tokens=new Set()
  let token=''
  for(let page=0;page<25;page++){
   const data=await wing(site,path,dates+'&maxPerPage=50'+(token?'&nextToken='+encodeURIComponent(token):''))
   check(Array.isArray(data.data))
   for(const order of data.data){
    try{
     for(const row of wingCases(order,swap,site.vendor)){
      const key=[swap,row.id,row.box,row.line].join(':')
      const old=results.get(key)
      if(!old||old.raw==='RETURNS_UNCHECKED'||row.raw==='RETURNS_COMPLETED')results.set(key,row)
     }
    }catch{warnings.push(filter)}
   }
   if(!data.nextToken)return
   token=String(data.nextToken)
   check(!tokens.has(token))
   tokens.add(token)
  }
  throw Error('pageLimit')
 }
 // A denial on one feed must not discard valid orders or other claims.
 // RU is also returned by UC; query it explicitly to retain stop-shipment requests.
 for(const pair of [['UC','exchange'],['RU','CC'],['PR','cancel']]){
  await Promise.all(pair.map(filter=>read(filter).catch(()=>warnings.push(filter))))
 }
 return {claims:[...results.values()],warnings:[...new Set(warnings)]}
}

export async function inspectWing(site,order,id){
 check(/^\d{1,16}$/.test(id))
 const r=await wing(site,base(site,6)+'returnRequests/'+id)
 check(Array.isArray(r.data)&&r.data.length===1)
 const [claim]=wingCases(r.data[0],false,site.vendor)
 check(claim.id===id&&claim.box===order.num&&claim.orderNumber===order.orderNumber&&claim.actions.includes('refund'))
 return {claims:[claim],async send(action){
  check(action==='refund')
  const result=await wing(site,base(site,4)+'returnRequests/'+id+'/approval','',
   {vendorId:site.vendor,receiptId:Number(id),cancelCount:claim.qty})
  return result.message==='OK'
 }}
}

// Shipment IDs may exceed Number.MAX_SAFE_INTEGER. Preserve the original decimal digits.
export async function wingJson(response){
 if(!response.text)return response.json()
 return JSON.parse(await response.text(),(key,v,ctx)=>{
  if(/Id$/.test(key)&&typeof v==='number'&&!Number.isSafeInteger(v)){
   check(/^\d+$/.test(ctx?.source))
   return ctx.source
  }
  return v
 })
}

export async function wingOrderSheet(site,shipmentBoxId){
 check(/^\d{1,30}$/.test(shipmentBoxId))
 const result=await wing(site,base(site,5)+'ordersheets/'+shipmentBoxId)
 check(result.data&&String(result.data.shipmentBoxId)===shipmentBoxId)
 return result.data
}
