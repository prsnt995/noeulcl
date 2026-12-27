// Only copy fields used by the seller. Never persist raw claim responses or pickup addresses.
export const clean=value=>typeof value==='string'?value.trim().slice(0,400):''
export const count=n=>Number.isSafeInteger(n)&&n>0?n:null
export const amount=n=>Number.isSafeInteger(n)&&n>=0?n:null
export const ref=n=>count(n)?String(n):typeof n==='string'&&/^[\w.-]{1,80}$/.test(n)?n:''
export const join=(...parts)=>parts.map(clean).filter(Boolean).join(' · ').slice(0,600)
export function claimStatus(cases,fallback){
 // A completed partial claim must not turn the entire remaining order into a return.
 const open=cases.find(c=>c.pending)
 return open?.status??fallback
}
const nstates={RETURN_REQUEST:6,EXCHANGE_REQUEST:8,CANCEL_REQUEST:4,CANCELING:4,
 EXCHANGE_REDELIVERING:8,RETURN_DONE:7,EXCHANGE_DONE:9,CANCEL_DONE:5}
const reasons={SIMPLE_INTENT_CHANGED:'단순 변심',INTENT_CHANGED:'구매 의사 변경',COLOR_AND_SIZE:'색상·사이즈 변경',
 WRONG_ORDER:'주문 실수',BROKEN:'상품 파손',BROKEN_AND_BAD:'파손·불량',WRONG_DELIVERY:'오배송',WRONG_OPTION:'옵션 오배송',
 INCORRECT_INFO:'상품 정보 상이',PRODUCT_UNSATISFIED:'상품 불만족',DELAYED_DELIVERY:'배송 지연',ETC:'기타'}
export function naverClaims(data){
 const p=data.productOrder
 const source=data.currentClaim??data
 const claims=[]
 for(const type of ['return','exchange','cancel']){
  const detail=source[type]
  const kind=type.toUpperCase()
  if(!detail&&p.claimType!==kind&&!p.claimStatus?.startsWith(kind+'_'))continue
  if(!data.currentClaim&&p.claimType&&p.claimType!==kind)continue
  const raw=detail?.claimStatus||p.claimStatus
  const state=['COLLECTING','COLLECT_DONE'].includes(raw)?({return:6,exchange:8})[type]:nstates[raw]
  if(!Number.isInteger(state)||![{return:6,exchange:8,cancel:4}[type],{return:7,exchange:9,cancel:5}[type]].includes(state))continue
  const id=ref(detail?.claimId??p.claimId),qty=count(detail?.requestQuantity)
  const reason=detail?.[type+'Reason']
  const valid=!!(data.currentClaim?.[type]&&id&&qty&&qty<=p.quantity&&p.claimStatus===raw&&p.claimType===kind&&(!p.claimId||String(p.claimId)===id))
  const actions=[]
  if(valid&&type==='return'&&raw==='COLLECT_DONE'&&(!detail.holdbackStatus||detail.holdbackStatus==='RELEASED'))actions.push('refund')
  if(valid&&type==='exchange'&&['EXCHANGE_REQUEST','COLLECTING'].includes(raw))actions.push('collected')
  if(valid&&['RETURN_REQUEST','EXCHANGE_REQUEST','COLLECTING','COLLECT_DONE'].includes(raw))actions.push('reject')
  claims.push({type,id,qty,raw,status:state,pending:state%2===0,actions,
   reason:join(reasons[reason]||reason,detail?.[type+'DetailedReason']),
   tracking:clean(detail?.collectTrackingNumber),collect:clean(detail?.collectStatus),
   payment:join(detail?.refundStandbyStatus,detail?.refundStandbyReason),
   requested:clean(detail?.claimRequestDate)})
 }
 return claims
}

const zstates={CANCEL_REQUESTED:4,CANCELLING:4,CANCELLED:5,CANCEL_AFTER_CONFIRMED_REQUESTED:4,
 CANCEL_AFTER_CONFIRMED_RETURN_COLLECTING:4,CANCEL_AFTER_CONFIRMED_RETURN_COLLECTED:4,CANCELLING_AFTER_CONFIRMED:4,CANCELLED_AFTER_CONFIRMED:5,
 RETURN_REQUESTED:6,RETURN_COLLECTING:6,RETURN_COLLECTED:6,RETURNED:7,
 EXCHANGE_REQUESTED:8,EXCHANGE_COLLECTING:8,EXCHANGE_COLLECTED:8,EXCHANGED:9}
export function zigzagClaims(item){
 const list=item.active_request_list??[]
 const out=[]
 for(const r of list){
  if(r.date_withdrawn)continue
  const raw=r.status,status=zstates[raw]
  if(!Number.isInteger(status))throw Error('zigzagData')
  const type=status<6?'cancel':status<8?'return':'exchange'
  const id=ref(r.order_item_request_number),qty=count(r.requested_quantity)
  const actions=[]
  // These mutations address an item, not a request ID. Do not act on ambiguous splits.
  if(id&&qty===item.quantity&&list.length===1&&!item.is_zigzin&&!r.active_defer&&r.type===type.toUpperCase()){
   if(['RETURN_REQUESTED','EXCHANGE_REQUESTED'].includes(raw))actions.push('collect','reject')
   if(raw==='RETURN_COLLECTED'&&item.status==='RETURN_COLLECTED')actions.push('refund')
  }
  const product=r.exchange_request_info?.product_info
  out.push({id,type,status,raw,qty,pending:status%2===0,actions,
   requested:count(r.date_requested),reason:join(r.requested_reason||r.requested_reason_category),
   collect:clean(r.collecting_type),tracking:clean(r.invoice_number),replacement:join(product?.name,product?.options),
   refunded:amount(r.refunded_amount_detail?.refunded_total_amount)})
 }
 return out
}
