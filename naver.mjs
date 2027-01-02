import {sellerRequest} from './lib/market-transport.mjs'
import {productCodes} from './lib/product-codes.mjs'
import {naverClaims,claimStatus} from './lib/claims.mjs'
import {hash} from './bcrypt.mjs'
class ApiError extends Error {}
const kst=t=>new Date(t+32400000).toISOString().slice(0,-1)+'+09:00'
async function json(url,init){
 const r=await sellerRequest(url,init)
 if(!r.ok){
 const body=await r.json().catch(()=>({}))
 const code=[body.code,body.error,body.invalidInputs?.[0]?.name].filter(x=>typeof x==='string'&&/^[a-zA-Z0-9_.-]{1,40}$/.test(x)).join(' ')
 throw new ApiError('HTTP '+r.status+' '+code)
 }
 return r.json()
}
export function naverRow(data){
 const {productOrder:p,order:o,delivery}=data
 const status=({PAYMENT_WAITING:10,PAYED:p.placeOrderStatus==='OK'?1:0,DELIVERING:2,DELIVERED:3,PURCHASE_DECIDED:3,CANCELED:5,RETURNED:7,EXCHANGED:9})[p.productOrderStatus]
 const marketClaims=naverClaims(data)
 const claim=claimStatus(marketClaims,({CANCEL_REQUEST:4,RETURN_REQUEST:6,EXCHANGE_REQUEST:8})[p.claimStatus])
 if(!p.productOrderId||status==null&&claim==null)throw new ApiError('주문 상태 확인 필요')
 const phone=String(p.shippingAddress?.tel1||'').trim()
 return {channel:0,...productCodes(p.sellerProductCode,p.productId||p.originalProductId,p.optionManageCode),orderNumber:String(o.orderId||p.productOrderId),...(/^[+0-9() -]{8,24}$/.test(phone)?{phone}:{}),num:String(p.productOrderId),date:kst(Date.parse(o.orderDate)).slice(0,10),product:p.productName,option:p.productOption||'',qty:Number(p.quantity),price:Number(p.totalPaymentAmount),person:o.ordererName||'네이버',tracking:delivery?.trackingNumber||"",carrier:({CJGLS:"1",HANJIN:"2",HYUNDAI:"3",EPOST:"4",KGB:"5"})[delivery?.deliveryCompany]||"0",status:claim??status,marketClaims}
}
const root='https://api.commerce.naver.com/external/v1/'
const path=root+'pay-order/seller/product-orders/'
async function authorize(store){
 if(!store.token||Date.now()>=store.expires){
 const timestamp=Date.now(),client_id=store.client_id
 const sign=await hash(client_id+'_'+timestamp,store.secret)
 const body=new URLSearchParams({client_id,timestamp,client_secret_sign:Buffer.from(sign).toString('base64'),grant_type:'client_credentials',type:'SELF'})
 const token=await json(root+'oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:body.toString()})
 if(!token.access_token)throw new ApiError('토큰 누락')
 store.token=token.access_token
 store.expires=timestamp+Math.max(0,(Number(token.expires_in)||3600)-120)*1000
 }
 return {Authorization:'Bearer '+store.token,'Content-Type':'application/json'}
}

export async function inspectNaver(store,order){
 if(!/^\d{8,30}$/.test(order.num))throw Error('invalid id')
 const headers=await authorize(store)
 const {data}=await json(path+'query',{headers,method:'POST',body:JSON.stringify({productOrderIds:[order.num]})})
 if(!Array.isArray(data)||data.length!==1)throw Error('missing order')
 const row=naverRow(data[0]),p=data[0].productOrder
 if(row.num!==order.num||row.orderNumber!==order.orderNumber||row.qty!==order.qty||row.price!==order.price||row.product!==order.product)throw Error('order changed')
 const eligible=p.productOrderStatus==='PAYED'&&!p.claimStatus&&!row.tracking&&!order.tracking&&!order.fulfillment&&!order.naverAttempt&&[0,1,4].includes(order.status)&&Number.isSafeInteger(row.qty)&&row.qty>0&&Number.isSafeInteger(row.price)&&row.price>=0
 return {status:row.status,eligible,claims:row.marketClaims,async send(action,claim,detail){
  if(!row.marketClaims.includes(claim)||!claim.actions.includes(action))throw Error('ineligible')
  const type=claim.type
  const suffix=action==='refund'?'return/approve':action==='collected'?'exchange/collect/approve':type+'/reject'
  const request={method:'POST',headers}
  if(action==='reject')request.body=JSON.stringify({[type==='return'?'rejectReturnReason':'rejectExchangeReason']:detail})
  const result=await json(path+order.num+'/claim/'+suffix,request)
  return result.data?.successProductOrderIds?.includes(order.num)===true&&!result.data?.failProductOrderInfos?.length
 },async cancel(reason,detail){
  if(!eligible||!['SOLD_OUT','DELAYED_DELIVERY','INCORRECT_INFO','INTENT_CHANGED','COLOR_AND_SIZE','WRONG_ORDER','PRODUCT_UNSATISFIED'].includes(reason)||typeof detail!=='string'||!detail.trim()||detail.length>300)throw Error('invalid cancellation')
  const reply=await json(path+order.num+'/claim/cancel/request',{method:'POST',headers,body:JSON.stringify({cancelReason:reason,cancelDetailedReason:detail.trim(),cancelQuantity:row.qty})})
  return reply.data?.successProductOrderIds?.includes(order.num)===true&&!reply.data?.failProductOrderInfos?.length
 }}
}

export async function naver(store){
 let stage='인증'
 try{
 const headers=await authorize(store)
 stage='변경 주문'
 const ids=new Set(),now=Date.now()
 const days=store.until&&!store.initialized?7:1
 for(let d=0;d<days;d++){
 const end=now-d*86400000
 let from=kst(end-86399999),cursor
 if(d)await new Promise(resolve=>setTimeout(resolve,550))
 for(let i=0;i<100;i++){
 const q=new URLSearchParams({lastChangedFrom:from,lastChangedTo:kst(end),limitCount:300})
 if(cursor)q.set('moreSequence',cursor)
 const response=await json(path+'last-changed-statuses?'+q,{headers})
 const {data}=response
 if(response.timestamp&&response.traceId&&!response.error&&!response.code&&
   (Object.keys(response).every(k=>['timestamp','traceId'].includes(k))||data===null||data&&Object.keys(data).length===0))break
 if(!Array.isArray(data?.lastChangeStatuses))throw new ApiError('목록 형식 확인 · '+(data?Object.keys(data).filter(k=>/^[a-zA-Z]{1,30}$/.test(k)).join(',')||'빈 객체':'data 없음'))
 for(const item of data.lastChangeStatuses||[])ids.add(item.productOrderId)
 if(!data.more)break
 if(i===99)throw Error()
 from=data.more.moreFrom;cursor=data.more.moreSequence
 }
 }
 stage='주문 상세'
 const rows=[],all=[...ids]
 for(let i=0;i<all.length;i+=100){
 const result=await json(path+'query',{headers,method:'POST',body:JSON.stringify({productOrderIds:all.slice(i,i+100)})})
 if(!Array.isArray(result.data))throw new ApiError('상세 형식 확인')
 rows.push(...result.data.map(naverRow).filter(Boolean))
 }
 // Keep ordinary change polling independent of optional historical code lookups.
 if(Array.isArray(store.missingCodes)){
  const missing=store.missingCodes.filter(id=>!ids.has(id))
  if(missing.length){
   try{
    const r=await json(path+'query',{headers,method:'POST',body:JSON.stringify({productOrderIds:missing})})
    store.recovered=(r.data||[]).flatMap(({productOrder:p})=>{
     const num=String(p?.productOrderId)
     if(!missing.includes(num))return []
     const codes=productCodes(p.sellerProductCode,p.productId||p.originalProductId,p.optionManageCode)
     return Object.keys(codes).length?[{num,...codes}]:[]
    })
   }catch{store.recovered=[]}
  }
 }
 store.initialized=true
 return rows
 }catch(e){
 const err=new Error('Naver')
 err.safeStatus=stage+' · '+(e instanceof ApiError?e.message:e.name==='TimeoutError'?'시간 초과':e.name==='TypeError'?'연결 또는 응답 확인':'처리 오류')
 throw err
 }
}

export async function naverDelivery(site,order){
 if(!/^\d{8,30}$/.test(order.num))throw Error('invalid id')
 const headers=await authorize({client_id:site.key,secret:site.secret})
 const {data}=await json(path+'query',{headers,method:'POST',body:JSON.stringify({productOrderIds:[order.num]})})
 if(!Array.isArray(data)||data.length!==1)throw Error('missing order')
 const p=data[0].productOrder,r=p.shippingAddress
 if(!r||p.productOrderStatus!=='PAYED'||p.claimStatus)throw Error('order changed')
 return {row:naverRow(data[0]),recipient:r.name,recipientPhone:r.tel1,postal:r.zipCode,
  address:r.baseAddress,addressDetail:r.detailedAddress,deliveryNote:p.shippingMemo}
}
