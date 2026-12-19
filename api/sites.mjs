import {config,download,normalize,seal,unseal,requireOK} from '../lib/sites.mjs'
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
 if(req.method!=='POST'||req.headers.origin!=='https://noeulcl.vercel.app'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return fail(403,'denied')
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
 }catch{return fail(503,'auth')}
 if(!allowed(user.id))return fail(429,'limit')
 let site,action
 try{
  const body=req.body
  requireOK(body&&JSON.stringify(body).length<6000)
  action=body.action
  requireOK(['test','sync'].includes(action))
  if(action==='test')site=config(body)
  else{
   requireOK(Number.isInteger(body.channel)&&body.channel>=6&&body.channel<16)
   const pref=new URL('/rest/v1/order_preferences',url)
   pref.searchParams.set('select','settings')
   pref.searchParams.set('owner_id','eq.'+user.id)
   const saved=await fetch(pref,{headers:{apikey,Authorization:auth},redirect:'error',signal:AbortSignal.timeout(5000)})
   requireOK(saved.ok)
   const [row]=await saved.json()
   const entry=row.settings.websites[body.channel-6]
   site=config(unseal(entry.token,user.id,key))
   requireOK(new URL(site.endpoint).hostname===entry.host)
  }
 }catch{return fail(400,'settings')}
 let data
 try{data=await download(site)}catch{return fail(422,'connection')}
 try{
  const rows=normalize(data)
  if(action==='test')return res.status(200).json({host:new URL(site.endpoint).hostname,count:rows.length,token:seal(site,user.id,key)})
  return res.status(200).json({rows})
 }catch{return fail(422,'format')}
}
