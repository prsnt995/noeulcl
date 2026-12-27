import {randomBytes} from 'node:crypto'
import {settings} from './connection.mjs'
import {unseal,requireOK} from './sites.mjs'
import {naver,coupang} from '../markets.mjs'
import {noeulOrders} from './noeul.mjs'
import {syncZigzag} from './zigzag.mjs'
import {wingClaims} from './wing-claims.mjs'
import {linkWingClaims,mergeImport,sellerChannels} from '../scope.mjs'

// Only native read endpoints are allowed. No custom URL, action or seller identifier
// comes from the HTTP caller. A fresh proof replaces the dispatch ticket at claim.
export async function readShop(job,key){
 const {channel,provider,owner,entry,recent}=job
 requireOK((channel===provider||channel>=6&&sellerChannels.includes(provider))&&[0,1,3,5].includes(provider))
 const site=settings(unseal(entry.token,owner+':seller:'+provider,key),provider)
 requireOK(new URL(site.endpoint).hostname===entry.host&&entry.connectionId)
 if(provider===0)return {rows:await naver({client_id:site.key,secret:site.secret,until:Date.now()+60000,initialized:recent===true})}
 if(provider===1){
  const rows=await coupang({COUPANG_VENDOR_ID:site.vendor,COUPANG_ACCESS_KEY:site.key,COUPANG_SECRET_KEY:site.secret})
  return {rows,...await wingClaims(site)}
 }
 if(provider===3)return syncZigzag(site)
 return {rows:await noeulOrders(site)}
}

export async function runJob(ticket,rpc,key,read=readShop){
 const proof=randomBytes(32).toString('hex')
 const job=await rpc('take',ticket,{proof})
 if(!job?.entry?.connectionId)return false
 const {channel,entry,alias}=job
 const connectionId=entry.connectionId
 let error='read'
 try{
  const {rows,claims,warnings}=await read(job,key)
  requireOK(Array.isArray(rows)&&rows.every(r=>r.product&&r.num&&Number.isSafeInteger(r.qty)&&r.qty>0&&Number.isFinite(r.price)&&r.price>=0))
  error='save'
  const fresh=new Map(rows.map(r=>[r.num,{...r,channel}]))
  const numbers=[...new Set([...fresh.keys(),...(claims||[]).map(c=>c.box)])]
  let changes=0,partial=!!warnings?.length
  for(let i=0;i<numbers.length;i+=80){
   const batch=numbers.slice(i,i+80)
   const prior=await rpc('previous',proof,{numbers:batch})
   requireOK(Array.isArray(prior))
   const known=new Map(prior.map(o=>[o.num,o]))
   let remote=batch.map(n=>fresh.get(n)).filter(Boolean)
   if(claims){
    const linked=linkWingClaims(remote,prior,channel,claims.filter(c=>batch.includes(c.box)),partial,connectionId)
    remote=linked.rows
    if(linked.unmatched.length)partial=true
   }
   const updates=[]
   for(const row of remote){
    const old=known.get(row.num)
    if(old?.claimConnection&&old.claimConnection!==connectionId){partial=true;continue}
    const next=mergeImport(old,{...row,channel,claimConnection:connectionId},alias||'')
    if(!next)continue
    next.version=(old?.version||0)+1
    next.history=[new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · 서버 자동 동기화',...(old?.history||[])]
    updates.push(next)
   }
   if(updates.length){
    const applied=await rpc('save',proof,{orders:updates})
    requireOK(Number.isSafeInteger(applied))
    if(applied!==updates.length)partial=true
    changes+=applied
   }
  }
  requireOK(await rpc('finish',proof,{state:partial?'partial':'ok',changes})===true)
  return true
 }catch{
  await rpc('finish',proof,{state:error}).catch(()=>{})
  return false
 }
}
