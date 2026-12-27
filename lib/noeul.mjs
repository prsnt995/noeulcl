import {productCodes} from './product-codes.mjs'
import {createHash,randomBytes} from 'node:crypto'
import {requireOK,seal,unseal} from './sites.mjs'

const domain='https://www.noeul.me'
const endpoint=domain+'/api/v1/noeulcl/orders'
const inviteContext='noeulcl:www.noeul.me:invite:v1'
const states={pending_payment:10,confirming:11,paid:0,processing:1,shipped:2,delivered:3,canceled:5,refund_pending:12,refunded:13,expired:14}
const carriers=['','CJ대한통운','한진택배','롯데택배','우체국택배','로젠택배']
export function startNoeul(user,key) {
 requireOK(user?.id&&user.email_confirmed_at&&typeof user.email==='string'&&user.email.length<=254)
 const secret='noeul_ro_'+randomBytes(32).toString('hex')
 const digest=createHash('sha256').update(secret).digest('hex')
 const expires=Date.now()+15*60000
 // The administrator receives only an encrypted invitation, never the read credential.
 const ticket=seal({email:user.email,digest,expires},inviteContext,key)
 const token=seal({secret,endpoint},user.id+':seller:5',key)
 return {ticket,token,expires}
}
export function verifyNoeulInvite(ticket,key){
 requireOK(typeof ticket==='string'&&/^[a-zA-Z0-9_-]{80,1500}$/.test(ticket))
 const {email,digest,expires}=unseal(ticket,inviteContext,key)
 requireOK(Number.isSafeInteger(expires)&&expires>Date.now()&&/^[a-f0-9]{64}$/.test(digest)&&typeof email==='string')
 return {email,digest,expires}
}
export function noeulSettings(data) {
 requireOK(data?.endpoint===endpoint&&typeof data.secret==='string'&&/^noeul_ro_[a-f0-9]{64}$/.test(data.secret))
 return {endpoint,secret:data.secret}
}
export function noeulRow(o) {
 requireOK(o.order_source==='website'&&typeof o.order_number==='string'&&o.order_number.trim()&&Object.hasOwn(states,o.order_status))
 const phone=String(o.customer_phone||'').trim()
 const items=o.items.map(x=>({
  ...productCodes(x.product_number||x.product_sku,x.product_id,x.product_number&&x.product_sku!==x.product_number?x.product_sku:null),product:String(x.product_name_ko||x.product_sku||'').trim(),size:String(x.size||''),
  option:[x.color,x.length_type].filter(Boolean).join(' '),qty:Number(x.quantity)
 }))
 const price=Number(o.total_amount)
 requireOK(o.total_amount!=null&&Number.isSafeInteger(price)&&price>=0&&Number.isFinite(Date.parse(o.created_at)))
 requireOK(items.length&&items.every(x=>x.product&&Number.isSafeInteger(x.qty)&&x.qty>0))
 const refund=o.refunded_amount
 const refundedAmount=Number.isSafeInteger(refund)&&refund>0&&refund<=price?refund:null
 const paymentStatus=({paid:'결제 완료',refund_pending:'환불 대기',refunded:'환불 완료',review:'결제 확인 필요',failed:'결제 실패',canceled:'취소',confirming:'결제 확인 중',pending_payment:'결제 대기'})[o.payment_status]||''
 return {channel:5,paymentStatus,refundedAmount,num:o.order_number.trim(),date:new Date(Date.parse(o.created_at)+32400000).toISOString().slice(0,10),items,
  product:items.map(x=>x.product).join(' / '),option:items.map(x=>[x.option,x.size,x.qty+'개'].filter(Boolean).join(' ')).join(' / '),
  qty:items.reduce((n,x)=>n+x.qty,0),price,person:String(o.customer_name||'노을 웹'),
  phone:/^[+0-9() -]{8,24}$/.test(phone)?phone:'',tracking:String(o.tracking_number||''),
  carrier:String(Math.max(0,carriers.indexOf(o.courier_name))),status:states[o.order_status]}
}
export async function noeulOrders(site) {
 const {secret}=noeulSettings(site),rows=[],ids=new Set(),signal=AbortSignal.timeout(38000)
 let count
 for(let page=1;page<=100;page++){
  const r=await fetch(endpoint+'?page='+page,{method:'GET',headers:{Authorization:'Bearer '+secret},cache:'no-store',redirect:'error',signal})
  if(r.status===401||r.status===403)throw Error('noeulDenied')
  if(r.status===429)throw Error('remoteLimit')
  if(!r.ok)throw Error('connection')
  const data=await r.json()
  count??=data.count
  requireOK(Number.isSafeInteger(count)&&count>=0&&count<=10000&&data.count===count&&data.page===page&&Array.isArray(data.rows))
  requireOK(data.rows.length===Math.min(100,count-rows.length))
  for(const raw of data.rows){
   const row=noeulRow(raw)
   requireOK(!ids.has(row.num))
   ids.add(row.num)
   rows.push(row)
  }
  if(rows.length===count)return rows
 }
 throw Error('format')
}
