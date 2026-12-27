import {connect} from 'node:tls'
import {request} from 'node:https'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {gatewayIdentity} from './identity.mjs'

export const address='3.39.30.14'
const authority='egress.noeulcl.internal'
const hosts=new Map([['api.commerce.naver.com','N'],['api-gateway.coupang.com','C']])
const cap=12*1024*1024

function readExact(socket,size){
 return new Promise((resolve,reject)=>{
  function cleanup(){
   socket.off('readable',read)
   socket.off('end',fail)
   socket.off('close',fail)
   socket.off('error',fail)
  }
  function fail(){cleanup();reject(Error('Gateway closed'))}
  function read(){
   const bytes=socket.read(size)
   if(bytes!==null){cleanup();resolve(bytes)}
   else if(socket.destroyed||socket.readableEnded)fail()
  }
  socket.on('readable',read).once('end',fail).once('close',fail).once('error',fail)
  read()
 })
}

// The external certificate is verified before signing the one-use challenge.
// The inner TLS stream is verified against the marketplace's public hostname.
// The relay never receives plaintext API headers, request bodies or orders.
async function openChannel(host,key,signal){
 const market=hosts.get(host)
 if(!market)throw Error('Unsupported market')
 const ca=readFileSync(process.cwd()+'/ops/gateway-public.crt')
 const outer=connect({host:address,port:443,servername:authority,ca,minVersion:'TLSv1.3',rejectUnauthorized:true,signal})
 outer.on('error',()=>outer.destroy())
 try{
  await once(outer,'secureConnect',{signal})
  const challenge=await readExact(outer,32)
  outer.write(Buffer.concat([Buffer.from(market),gatewayIdentity(key).respond(challenge,market)]))
  if((await readExact(outer,1))[0]!==49)throw Error('Gateway rejected request')
  const inner=connect({socket:outer,servername:host,rejectUnauthorized:true,minVersion:'TLSv1.2',ALPNProtocols:['http/1.1'],signal})
  inner.on('close',()=>outer.destroy())
  inner.on('error',()=>outer.destroy())
  await once(inner,'secureConnect',{signal})
  return inner
 }catch(e){outer.destroy();throw e}
}

export async function sellerRequest(url,init={},viaGateway=process.env.VERCEL==='1'||process.env.VERCEL_ENV==='production'){
 const u=new URL(url)
 if(u.protocol!=='https:'||u.port||u.username||u.password||!hosts.has(u.hostname))throw Error('Unexpected marketplace')
 if(!viaGateway)return fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)})
 const signal=AbortSignal.timeout(22000)
 let socket
 try{
  socket=await openChannel(u.hostname,process.env.SITE_ENCRYPTION_KEY,signal)
  return await new Promise((resolve,reject)=>{
   const req=request(u,{createConnection:()=>socket,method:init.method||'GET',signal,
    headers:{...init.headers,Host:u.host,Connection:'close','Accept-Encoding':'identity',Accept:'application/json'}},res=>{
     const parts=[]
     let bytes=0
     res.on('error',reject)
     res.on('aborted',()=>reject(Error('Response aborted')))
     res.on('data',b=>{
      bytes+=b.length
      if(bytes>cap)res.destroy(Error('Response too large'))
      else parts.push(b)
     })
     res.once('end',()=>{
      const status=res.statusCode
      if(status>=300&&status<400)return reject(Error('Redirect not allowed'))
      resolve({status,ok:status>=200&&status<300,text:async()=>Buffer.concat(parts).toString('utf8'),json:async()=>JSON.parse(Buffer.concat(parts).toString('utf8'))})
     })
    })
   req.once('error',reject)
   req.end(init.body)
  })
 }finally{socket?.destroy()}
}

// Only used at production build time. No seller keys, test orders or mutations.
export async function verifyMarketRoutes(){
 const results=await Promise.allSettled([...hosts.keys()].map(async host=>{
  const signal=AbortSignal.timeout(12000)
  const socket=await openChannel(host,process.env.SITE_ENCRYPTION_KEY,signal)
  try{return socket.authorized===true}finally{socket.destroy()}
 }))
 return results.every(item=>item.status==='fulfilled'&&item.value===true)
}
