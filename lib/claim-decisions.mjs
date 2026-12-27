import {createHmac,timingSafeEqual} from 'node:crypto'
import {inspectNaver} from '../naver.mjs'
import {inspectWing} from './wing-claims.mjs'
import {inspectZigzag} from './zigzag.mjs'
import {ref} from './claims.mjs'

const labels={refund:'반품 승인 및 환불 요청',collected:'교환 수거 완료',collect:'수거 시작',reject:'요청 거부'}
function requireValid(ok){if(!ok)throw Error('verifyOrder')}
function stamp(key,context){
 return createHmac('sha256',key).update('noeulcl:claim-review:v1\n'+JSON.stringify(context)).digest('hex')
}
// The two phases perform independent authenticated reads. The order version is reserved
// BEFORE the only possible write. A lost response leaves a visible lock, not an automatic retry.
export async function decideClaim({body,user,site,provider,key,url,apikey,auth},res){
 const fail=(code,error)=>res.status(code).json({error})
 const {id,version,channel,connectionId,claimId,decision,type,action}=body
 const preview=action==='reviewClaim'
 const target=new URL('/rest/v1/orders',url)
 const opts={headers:{apikey,Authorization:auth,'Content-Type':'application/json',Prefer:'return=representation'},redirect:'error'}
 let live,claim,order,lockId
 try{
  requireValid(typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id)&&Number.isSafeInteger(version)&&version>=1)
  requireValid(ref(claimId)&&typeof claimId==='string'&&Object.hasOwn(labels,decision)&&['return','exchange'].includes(type))
  for(const [k,v] of Object.entries({id,owner_id:user.id,version}))target.searchParams.set(k,'eq.'+v)
  const r=await fetch(target,{...opts,signal:AbortSignal.timeout(5000)})
  requireValid(r.ok)
  order=(await r.json())[0]?.payload
  requireValid(order?.id===id&&order.version===version&&order.imported===true&&order.mode===1&&order.channel===channel)
  requireValid(order.claimConnection===connectionId&&order.orderNumber&&order.num&&Number.isSafeInteger(order.price)&&order.price>=0)
  const matches=c=>c.id===claimId&&c.type===type
  const stored=order.marketClaims.filter(matches)
  requireValid(stored.length===1&&stored[0].pending&&!stored[0].stale&&stored[0].actions?.includes(decision))
  lockId=[connectionId,type,claimId,decision].join(':')
  requireValid(!order.claimAttempts?.some(a=>a.lockId===lockId||a.claimId===claimId&&a.type===type&&a.stage===stored[0].raw))
  if(provider===0)live=await inspectNaver({client_id:site.key,secret:site.secret},order)
  else if(provider===1)live=await inspectWing(site,order,claimId)
  else if(provider===3)live=await inspectZigzag(site,order)
  else throw Error()
  const current=live.claims.filter(matches)
  requireValid(current.length===1)
  claim=current[0]
  requireValid(claim.pending&&claim.actions.includes(decision)&&claim.qty>0&&claim.qty<=order.qty)
  if(provider===1){
   const lines=order.items?.filter(line=>String(line.variantId)===claim.line)
   requireValid(lines?.length===1&&claim.qty<=lines[0].qty)
  }
  for(const k of ['qty','raw','line','box','reason','replacement','requested','product','tracking','payment','collect']){
   requireValid(stored[0][k]===claim[k])
  }
  const expiry=preview?Date.now()+120000:body.expiry
  requireValid(Number.isSafeInteger(expiry)&&expiry>Date.now()&&expiry<=Date.now()+120000)
  const proof=stamp(key,[user.id,channel,provider,connectionId,site.key,id,version,order.num,order.orderNumber,order.price,order.qty,decision,claim,expiry])
  if(preview)return res.status(200).json({proof,expiry,claim,price:order.price,num:order.num})
  requireValid(typeof body.proof==='string'&&/^[0-9a-f]{64}$/.test(body.proof)&&timingSafeEqual(Buffer.from(proof,'hex'),Buffer.from(body.proof,'hex')))
  requireValid(body.confirm===order.num&&body.ack===true&&body.qty===claim.qty&&body.price===order.price)
  requireValid(typeof body.reason==='string'&&body.reason.trim()&&body.reason.length<=100&&!/[\u0000-\u001f]/.test(body.reason))
 }catch{return fail(409,'verifyOrder')}
 const at=new Date().toISOString(),reason=body.reason.trim()
 const attempt={lockId,claimId,type,decision,stage:claim.raw,qty:claim.qty,at,reason}
 const payload={...order,version:version+1,claimAttempts:[...(order.claimAttempts||[]),attempt],
  history:[at+' · '+labels[decision]+' 전송 시도 · '+claimId+' · '+claim.qty+'개 · '+reason,...(order.history||[])]}
 try{
  const saved=await fetch(target,{...opts,method:'PATCH',body:JSON.stringify({payload,version:payload.version}),signal:AbortSignal.timeout(5000)})
  if(!saved.ok||(await saved.json()).length!==1)return fail(409,'verifyOrder')
 }catch{return fail(409,'verifyOrder')}
 let accepted=false
 try{accepted=await live.send(decision,claim,reason)===true}catch{}
 return res.status(200).json({accepted,payload})
}
