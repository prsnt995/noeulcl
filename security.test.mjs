import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:net'

test('local server exposes only public configuration and rejects unauthenticated writes',async t=>{
 const temp=createServer().listen(0,'127.0.0.1')
 await once(temp,'listening')
 const port=temp.address().port
 await new Promise(resolve=>temp.close(resolve))
 const origin='http://127.0.0.1:'+port
 const marker=randomUUID()
 const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{
 ...process.env,NOEUL_PORT:String(port),SUPABASE_URL:'https://example.supabase.co',
 SUPABASE_PUBLISHABLE_KEY:['sb','publishable','test'].join('_'),NAVER_CLIENT_SECRET:marker,COUPANG_SECRET_KEY:marker
 }})
 t.after(()=>child.kill())
 await once(child.stdout,'data')
 for(const path of ['/','/app.js','/cloud.js','/style.css']){
 const res=await fetch(origin+path)
 assert.equal(res.status,200)
 assert.equal(res.headers.get('cache-control'),'no-store')
 assert.match(res.headers.get('content-security-policy'),/frame-ancestors 'none'/)
 assert.equal((await res.text()).includes(marker),false)
 }
 for(const path of ['/.env','/.git/config','/config.mjs','/server.mjs','/markets.mjs','/schema.sql']){
 assert.equal((await fetch(origin+path)).status,404)
 }
 for(const path of ['/sync','/naver/connect','/naver/disconnect']){
 const post={method:'POST',headers:{origin,'content-type':'application/json'}}
 assert.equal((await fetch(origin+path,post)).status,403)
 post.headers.origin='https://example.invalid'
 post.headers.authorization='Bearer '+marker
 assert.equal((await fetch(origin+path,post)).status,403)
 }
})
