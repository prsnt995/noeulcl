import {workerIdentity} from '../lib/worker-identity.mjs'
import {runJob} from '../lib/scheduled.mjs'

export default async function background(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const end=status=>res.status(status).end()
 const ticket=req.body?.ticket
 if(req.method!=='POST'||req.headers.origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')||
    typeof ticket!=='string'||!/^[0-9a-f]{64}$/.test(ticket)||Object.keys(req.body).length!==1)return end(403)
 const {SITE_ENCRYPTION_KEY:hex,SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:apikey}=process.env
 if(!/^[a-f0-9]{64}$/.test(hex||'')||!url||!apikey)return end(503)
 const {credential}=workerIdentity(hex)
 async function rpc(stage,code,packet){
  const r=await fetch(new URL('/rest/v1/rpc/cl_worker',url),{method:'POST',headers:{apikey,'Content-Type':'application/json'},
   body:JSON.stringify({stage,code,packet:{...packet,credential}}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8500)})
  if(!r.ok)throw Error('job')
  return r.json()
 }
 try{return end(await runJob(ticket,rpc,Buffer.from(hex,'hex'))?204:403)}
 catch{return end(503)}
}
