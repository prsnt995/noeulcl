import {isNoeulProduction} from '../scope.mjs'
import {config,download,normalize,suggestMapping,seal,unseal,requireOK} from '../lib/sites.mjs'
import {naver,coupang} from '../markets.mjs'
function settings(body,channel){
 if(channel>=6)return config(body)
 const {key,secret,vendor}=body
 requireOK(typeof key==='string'&&/^[a-zA-Z0-9_-]{3,150}$/.test(key)&&typeof secret==='string')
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
  requireOK(['test','sync'].includes(action))
  channel=body.channel??6
  requireOK(Number.isSafeInteger(channel)&&([0,1].includes(channel)||channel>=6))
  provider=channel
  owner=channel<6?user.id+':seller:'+channel:user.id
  if(action==='test')site=settings(body,channel)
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
    requireOK(entry.provider===0||entry.provider===1)
    provider=entry.provider
    owner=user.id+':seller:'+provider
   }
   if(body.connectionId!=null)requireOK(body.connectionId===entry.connectionId)
   site=settings(unseal(entry.token,owner,key),provider)
   requireOK(new URL(site.endpoint).hostname===entry.host)
  }
 }catch{return fail(400,'settings')}
 let data
 try{
  if(provider===0)data=await naver({client_id:site.key,secret:site.secret,until:Date.now()+60000})
  else if(provider===1)data=await coupang({COUPANG_VENDOR_ID:site.vendor,COUPANG_ACCESS_KEY:site.key,COUPANG_SECRET_KEY:site.secret})
  else data=await download(site)
 }catch(err){return fail(422,provider<6?'seller':err.message==='siteAuth'?'siteAuth':'connection')}
 try{
  let suggested
  if(action==='test'&&provider>=6&&!site.mapping&&req.body.autoMap===true){
   suggested=suggestMapping(data)
   site=config({...site,mapping:suggested})
  }
  const rows=provider<6?data.map(row=>({...row,channel})):normalize(data,site.mapping)
  requireOK(rows.every(x=>x.product&&Number.isSafeInteger(x.qty)&&x.qty>0&&Number.isFinite(x.price)))
  if(action==='test')return res.status(200).json({host:new URL(site.endpoint).hostname,count:rows.length,suggested,token:seal(site,owner,key)})
  return res.status(200).json({rows})
 }catch{return fail(422,'format')}
}
