import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,verify,createPublicKey} from 'node:crypto'
import {gatewayIdentity} from './lib/identity.mjs'
import {sellerRequest} from './lib/market-transport.mjs'
import handler from './api/sites.mjs'

test('market egress proof is bound to the challenge, production identity and marketplace',()=>{
 const signer=gatewayIdentity(randomBytes(32).toString('hex'))
 const publicKey=createPublicKey({key:Buffer.from(signer.publicKey,'base64'),format:'der',type:'spki'})
 const nonce=randomBytes(32)
 const check=(tag,n,proof)=>verify(null,Buffer.concat([Buffer.from('NoeulCL-v1/'+tag),n]),publicKey,proof)
 const sig=signer.respond(nonce,'N')
 assert.ok(check('N',nonce,sig))
 assert.ok(!check('C',nonce,sig))
 assert.ok(!check('N',randomBytes(32),sig))
 assert.throws(()=>signer.respond(nonce,'other'))
 assert.throws(()=>gatewayIdentity(''))
})
test('only exact HTTPS marketplace origins are routed',async()=>{
 for(const url of ['http://api.commerce.naver.com/','https://shop.example.com/','https://other@api-gateway.coupang.com/','https://api.commerce.naver.com:8443/']){
  await assert.rejects(sellerRequest(url,{},true),/Unexpected marketplace/)
 }
})

test('two simulated sellers can use only their own account-scoped store tokens',async t=>{
 const prev={...process.env}
 Object.assign(process.env,{SUPABASE_URL:'https://project.invalid',SUPABASE_PUBLISHABLE_KEY:'example',SITE_ENCRYPTION_KEY:randomBytes(32).toString('hex'),VERCEL_ENV:'test'})
 t.after(()=>{for(const k of ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SITE_ENCRYPTION_KEY','VERCEL_ENV'])if(prev[k]===undefined)delete process.env[k];else process.env[k]=prev[k]})
 let sessions={},saved={},visits=[]
 const call=async (uid,body)=>{
  const auth='Bearer '+uid.repeat(32)
  sessions[auth]=uid
  const res={setHeader(){},status(n){this.code=n;return this},json(data){this.data=data}}
  await handler({method:'POST',headers:{authorization:auth,origin:'https://www.noeulcl.com','content-type':'application/json'},body},res)
  return res
 }
 t.mock.method(globalThis,'fetch',async (target,opts)=>{
  const url=new URL(target),uid=sessions[opts.headers.Authorization]
  if(url.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'confirmed'})
  if(url.pathname==='/rest/v1/rpc/cl_can_use')return Response.json(true)
  if(url.pathname==='/rest/v1/order_preferences'){
   assert.equal(url.searchParams.get('owner_id'),'eq.'+uid)
   return Response.json([{settings:{sellers:{1:saved[uid]}}}])
  }
  if(url.hostname!=='api-gateway.coupang.com')throw Error('unexpected request')
  visits.push(url.pathname.split('/').at(-2))
  return Response.json({data:[]})
 })
 for(const uid of ['a','b']){
  const body={action:'test',channel:1,key:'access-'+uid,secret:'confidential-'+uid,vendor:'vendor-'+uid}
  const r=await call(uid,body)
  assert.equal(r.code,200)
  assert(!JSON.stringify(r.data).includes(body.secret))
  assert(!JSON.stringify(r.data).includes(body.key))
  saved[uid]={...r.data,connectionId:'store-'+uid}
 }
 for(const uid of ['a','b']){
  visits=[]
  const r=await call(uid,{action:'sync',channel:1,owner_id:uid==='a'?'b':'a',connectionId:'store-'+uid})
  assert.equal(r.code,200)
  assert.deepEqual([...new Set(visits)],['vendor-'+uid])
 }
 visits=[]
 saved.b=saved.a
 const wrong=await call('b',{action:'sync',channel:1,connectionId:'store-a'})
 assert.equal(wrong.code,400)
 assert.deepEqual(visits,[])
})
