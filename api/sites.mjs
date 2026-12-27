import {decideClaim} from '../lib/claim-decisions.mjs'
import {wingClaims} from '../lib/wing-claims.mjs'
import {syncZigzag} from '../lib/zigzag.mjs'
import {startNoeul,noeulSettings,noeulOrders} from '../lib/noeul.mjs'
import {zigzag,zigzagEndpoint} from '../lib/zigzag.mjs'
import {isNoeulProduction,sellerChannels} from '../scope.mjs'
import {config,download,normalize,suggestMapping,seal,unseal,requireOK,fieldPaths} from '../lib/sites.mjs'
import {naver,coupang} from '../markets.mjs'
import {inspectNaver} from '../naver.mjs'
function settings(body,channel){
 if(channel===5)return noeulSettings(body)
 if(channel>=6)return config(body)
 const {key,secret,vendor}=body
 requireOK(typeof key==='string'&&/^[a-zA-Z0-9_-]{3,150}$/.test(key)&&typeof secret==='string')
 if(channel===3){
  requireOK(/^[!-~]{5,256}$/.test(secret))
  return {endpoint:zigzagEndpoint,key,secret}
 }
 if(channel===0){
  requireOK(/^\$2[aby]\$(0[4-9]|1[0-2])\$[./A-Za-z0-9]{22}$/.test(secret))
  return {endpoint:'https://api.commerce.naver.com/',key,secret}
 }
 requireOK(channel===1&&typeof vendor==='string'&&/^[A-Za-z0-9_-]{2,50}$/.test(vendor)&&/^[!-~]{5,256}$/.test(secret))
 return {endpoint:'https://api-gateway.coupang.com/',vendor,key,secret}
}
const limits=new Map()
function allowed(id){
 const now=Date.now()
 for(const [key,item] of limits)if(item.until<=now)limits.delete(key)
 if(!limits.has(id))limits.set(id,{until:now+60000,count:0})
 return ++limits.get(id).count<=12
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const fail=(code,error)=>res.status(code).json({error})
 if(req.method!=='POST'||!isNoeulProduction(req.headers.origin)||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return fail(403,'denied')
 const auth=req.headers.authorization
 if(!/^Bearer [\w.-]{20,8192}$/.test(auth||''))return fail(401,'login')
 const {SITE_ENCRYPTION_KEY:hex,SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:apikey}=process.env
 if(!/^[a-f0-9]{64}$/.test(hex||'')||!url||!apikey)return fail(503,'config')
 const key=Buffer.from(hex,'hex')
 let user
 try{
  const r=await fetch(new URL('/auth/v1/user',url),{headers:{apikey,Authorization:auth},redirect:'error',signal:AbortSignal.timeout(6000)})
  if(!r.ok)return fail(401,'login')
  user=await r.json()
  if(!user.id||!user.email_confirmed_at)return fail(401,'login')
  const access=await fetch(new URL('/rest/v1/rpc/cl_can_use',url),{method:'POST',headers:{apikey,Authorization:auth,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(5000)})
  if(!access.ok||await access.json()!==true)return fail(403,'subscription')
 }catch{return fail(503,'auth')}
 if(!allowed(user.id))return fail(429,'limit')
 let site,action,channel,owner,provider
 try{
  const body=req.body
  requireOK(body&&JSON.stringify(body).length<6000)
  action=body.action
  requireOK(['test','sync','startNoeul','inspectNaver','cancelNaver','reviewClaim','submitClaim'].includes(action))
  channel=body.channel??6
  requireOK(Number.isSafeInteger(channel)&&(sellerChannels.includes(channel)||channel===5||channel>=6))
  provider=channel
  owner=channel<6?user.id+':seller:'+channel:user.id
  if(action==='startNoeul'){
   requireOK(channel===5)
   return res.status(200).json(startNoeul(user,key))
  }
  if(action==='test')site=settings(channel===5?unseal(body.token,owner,key):body,channel)
  else{
   requireOK(body.channel===channel)
   const pref=new URL('/rest/v1/order_preferences',url)
   pref.searchParams.set('select','settings')
   pref.searchParams.set('owner_id','eq.'+user.id)
   const saved=await fetch(pref,{headers:{apikey,Authorization:auth},redirect:'error',signal:AbortSignal.timeout(5000)})
   requireOK(saved.ok)
   const [row]=await saved.json()
   if(channel>=6)requireOK(Array.isArray(row.settings.websites)&&channel-6<row.settings.websites.length)
   const entry=channel<6?row.settings.sellers[channel]:row.settings.websites[channel-6]
   if(channel>=6&&entry.provider!=null){
    requireOK(sellerChannels.includes(entry.provider))
    provider=entry.provider
    owner=user.id+':seller:'+provider
   }
   if(body.connectionId!=null)requireOK(body.connectionId===entry.connectionId)
   if(action!=='sync'){
    const decision=action==='reviewClaim'||action==='submitClaim'
    requireOK((decision?sellerChannels.includes(provider):provider===0)&&entry.connectionId&&entry.connectionId===body.connectionId)
   }
   site=settings(unseal(entry.token,owner,key),provider)
   requireOK(new URL(site.endpoint).hostname===entry.host)
  }
 }catch{return fail(400,'settings')}
 if(action==='reviewClaim'||action==='submitClaim'){
  return decideClaim({body:req.body,user,site,provider,key,url,apikey,auth},res)
 }
 if(action==='inspectNaver'||action==='cancelNaver'){
  const {id,version,confirm,reason,detail}=req.body
  if(typeof id!=='string'||!/^[-a-f0-9]{36}$/i.test(id)||!Number.isSafeInteger(version))return fail(400,'settings')
  const target=new URL('/rest/v1/orders',url)
  for(const [name,value] of Object.entries({id,owner_id:user.id,version}))target.searchParams.set(name,'eq.'+value)
  const opts={headers:{apikey,Authorization:auth,'Content-Type':'application/json',Prefer:'return=representation'},redirect:'error'}
  let order,live
  try{
   const r=await fetch(target,{...opts,signal:AbortSignal.timeout(5000)})
   requireOK(r.ok)
   order=(await r.json())[0]?.payload
   requireOK(order?.id===id&&order.mode===1&&order.channel===channel&&order.imported===true&&order.version===version)
   live=await inspectNaver({client_id:site.key,secret:site.secret},order)
  }catch{return fail(409,'verifyOrder')}
  if(action==='inspectNaver')return res.status(200).json({status:live.status,eligible:live.eligible})
  if(!live.eligible||confirm!==order.num||req.body.amount!==order.price||req.body.qty!==order.qty||typeof detail!=='string'||!detail.trim()||detail.length>300||!['SOLD_OUT','DELAYED_DELIVERY','INCORRECT_INFO','INTENT_CHANGED','COLOR_AND_SIZE','WRONG_ORDER','PRODUCT_UNSATISFIED'].includes(reason))return fail(409,'verifyOrder')
  // Reserve the order version before the external call. Never retry an ambiguous response.
  const at=new Date().toISOString()
  const payload={...order,status:4,version:version+1,naverAttempt:{at,reason,detail},history:[at+' · 네이버 취소 요청 확인 필요 · '+detail,...(order.history||[])]}
  try{
   const saved=await fetch(target,{...opts,method:'PATCH',body:JSON.stringify({payload,version:payload.version}),signal:AbortSignal.timeout(5000)})
   if(!saved.ok||(await saved.json()).length!==1)return fail(409,'verifyOrder')
   const accepted=await live.cancel(reason,detail)
   return res.status(200).json({accepted,payload})
  }catch{return fail(502,'uncertain')}
 }
 let data,claims,warnings,recovered
 const withClaims=action==='sync'&&req.body.includeClaims===true
 try{
  if(provider===0){
   const missing=withClaims&&Array.isArray(req.body.missingCodes)?req.body.missingCodes:[]
   const missingCodes=[...new Set(missing.filter(n=>typeof n==='string'&&/^\d{8,30}$/.test(n)))].slice(0,20)
   const store={client_id:site.key,secret:site.secret,until:Date.now()+60000,missingCodes}
   data=await naver(store)
   recovered=store.recovered
  }
  else if(provider===1)data=await coupang({COUPANG_VENDOR_ID:site.vendor,COUPANG_ACCESS_KEY:site.key,COUPANG_SECRET_KEY:site.secret})
  else if(provider===3&&withClaims){
   const result=await syncZigzag(site)
   data=result.rows
   warnings=result.warnings
  }
  else if(provider===3)data=await zigzag(site)
  else if(provider===5)data=await noeulOrders(site)
  else data=await download(site)
 }catch(err){
  if(provider===1){
   const reason=err.marketCode
   if(reason==='remoteLimit')return fail(429,reason)
   // A newly issued Wing key can be visible before order access is available.
   // Offer an encrypted draft only to an opted-in new client. Never return rows
   // or a successful test count for a rejected request.
   const pending=['coupangAuth','coupangIp','coupangDenied'].includes(reason)
   if(pending&&action==='test'&&channel===1&&req.body.offerPending===true&&
    /^A[0-9]{6,12}$/.test(site.vendor)&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(site.key)&&site.secret.length===40){
    return res.status(200).json({pending:true,reason,host:new URL(site.endpoint).hostname,token:seal(site,owner,key)})
   }
   if(pending||['coupangQuery','coupangSignature','coupangVendor'].includes(reason))return fail(422,reason)
   return fail(422,err.message==='coupangData'?'coupangData':'coupangRead')
  }
  if(provider===5){
   if(err.message==='remoteLimit')return fail(429,'remoteLimit')
   return fail(422,err.message==='noeulDenied'?'noeulDenied':'noeulRead')
  }
  if(provider===3){
   if(err.message==='remoteLimit')return fail(429,'remoteLimit')
   return fail(422,['zigzagQuery','zigzagAuth','zigzagData'].includes(err.message)?err.message:'connection')
  }
  if(provider===0&&err.safeStatus){
   if(err.safeStatus.includes('GW.IP_NOT_ALLOWED')){
    return fail(422,'naverIp')
   }
   if(err.safeStatus.includes('HTTP 429'))return fail(429,'remoteLimit')
   return fail(422,err.safeStatus.startsWith('인증')?'naverAuth':'naverOrders')
  }
  return fail(422,provider<6?'seller':['siteAuth','remoteLimit','notFound','redirect','notJson'].includes(err.message)?err.message:'connection')}
 try{
  let suggested
  if(provider>=6&&((!site.mapping&&action==='test'&&req.body.autoMap===true)||(action==='sync'&&site.detectOnSync))){
   suggested=suggestMapping(data)
   site=config({...site,mapping:suggested,detectOnSync:!fieldPaths(data).fields.length})
  }
  const rows=provider<6?data.map(row=>({...row,channel})):normalize(data,site.mapping)
  requireOK(rows.every(x=>x.product&&Number.isSafeInteger(x.qty)&&x.qty>0&&Number.isFinite(x.price)))
  if(action==='test')return res.status(200).json({host:new URL(site.endpoint).hostname,count:rows.length,suggested,token:seal(site,owner,key)})
  if(provider===1&&withClaims){
   const result=await wingClaims(site)
   claims=result.claims
   warnings=result.warnings
  }
  return res.status(200).json({rows,...(recovered?.length?{recovered}:{}),...(claims?{claims}:{}),...(warnings?.length?{claimWarning:true}:{})})
 }catch{
  if(action==='test'&&provider>=6&&req.body.guide===true){
   const schema=fieldPaths(data)
   if(schema.arrays.length&&schema.fields.length)return res.status(200).json({needsMapping:true,schema})
  }
  return fail(422,'format')
 }
}
