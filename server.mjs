import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {sync} from './markets.mjs'
// Only public client configuration may reach the browser.
const url=(process.env.SUPABASE_URL || '').trim().replace(/\/$/,'')
const key=(process.env.SUPABASE_PUBLISHABLE_KEY || '').trim()
if((url||key)&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(key))){
 throw Error('Set a valid Supabase URL and publishable key together, or omit both for local mode.')
}
const port=Number(process.env.NOEUL_PORT||5189)
const host='127.0.0.1:'+port
const modules=await Promise.all(['scope.mjs','webcsv.mjs','supabase.js','auth.js'].map(
 name=>readFile(new URL(name,import.meta.url),'utf8')
))
const clientCode='const [url,key]='+JSON.stringify([url,key])+';\n'+modules.join('\n;\n')
const types={'/':'text/html','/app.js':'text/javascript','/style.css':'text/css','/cloud.js':'text/javascript'}
createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',`default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ${url}; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`)
 if(['/sync','/naver/connect','/naver/disconnect'].includes(req.url)&&req.headers.host===host){
  if(!url)return res.writeHead(503).end()
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return res.writeHead(415).end()
  return sync(req,res,url,key,'http://'+host)
 }
 if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
 const route=req.url.split('?')[0]
 const type=Object.hasOwn(types,route)&&types[route]
 if(!type||req.headers.host!==host) return res.writeHead(404).end()
 try{
 const data=route==='/cloud.js'?clientCode:await readFile(new URL('.'+(route==='/'?'/index.html':route),import.meta.url))
 res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}).end(data)
 }catch{res.writeHead(503).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://'+host))
