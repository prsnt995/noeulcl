import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'
import {startNoeul,verifyNoeulInvite,noeulSettings,noeulOrders,noeulRow} from './lib/noeul.mjs'
import {unseal} from './lib/sites.mjs'
import {withConnection} from './scope.mjs'
import handler from './api/sites.mjs'
import resolve from './api/noeul-pair.mjs'

const user={id:'a',email:'owner@example.invalid',email_confirmed_at:'yes'}
const item={order_number:'ORDER1',order_source:'website',order_status:'canceled',created_at:'2026-02-01T16:00:00Z',
 customer_phone:'010-0000-0000',total_amount:1234,items:[{product_name_ko:'팬츠',size:'M',length_type:'롱',color:'베이지',quantity:2}]}
test('Noeul approval tickets are short-lived, distinct from the API key and encrypted for one owner',t=>{
 const key=randomBytes(32)
 const pair=startNoeul(user,key)
 const site=unseal(pair.token,'a:seller:5',key)
 const preview=verifyNoeulInvite(pair.ticket,key)
 assert.equal(preview.email,user.email)
 assert.equal(preview.digest,createHash('sha256').update(site.secret).digest('hex'))
 assert.ok(!JSON.stringify([preview,pair]).includes(site.secret))
 assert.throws(()=>verifyNoeulInvite(pair.token,key))
 assert.throws(()=>unseal(pair.token,'somebodyelse:seller:5',key))
 assert.throws(()=>unseal(pair.token,'a:seller:0',key))
 assert.throws(()=>noeulSettings({...site,endpoint:'https://example.invalid'}))
 t.mock.method(Date,'now',()=>pair.expires+1)
 assert.throws(()=>verifyNoeulInvite(pair.ticket,key))
})
test('website order data uses channel 5 and Korean dates, ignoring no malformed or cross-source results',async t=>{
 const row=noeulRow(item)
 assert.deepEqual([row.channel,row.status,row.qty,row.price,row.date,row.items[0].option],[5,5,2,1234,'2026-02-02','베이지 롱'])
 for(const change of [{order_source:'other'},{order_status:'other'},{items:[]},{total_amount:-1}])assert.throws(()=>noeulRow({...item,...change}))
 const key=randomBytes(32),s=unseal(startNoeul(user,key).token,'a:seller:5',key)
 const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({page:1,count:2,rows:[item,item]}))
 await assert.rejects(noeulOrders(s))
 mock.mock.mockImplementation(async()=>Response.json({page:1,count:2,rows:[item]}))
 await assert.rejects(noeulOrders(s))
 mock.mock.mockImplementation(async url=>{
  const page=Number(new URL(url).searchParams.get('page'))
  return Response.json({page,count:101,rows:Array.from({length:page===1?100:1},(_,n)=>({...item,order_number:page+'-'+n}))})
 })
 assert.equal((await noeulOrders(s)).length,101)
})
test('only a verified NoeulCL account with store approval can test, save and sync its own website orders',async t=>{
 Object.assign(process.env,{SITE_ENCRYPTION_KEY:randomBytes(32).toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'fake'})
 let identity=user,allowed=false,prefs={},approved
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  const path=new URL(url).pathname
  if(path==='/auth/v1/user')return Response.json(identity)
  if(path==='/rest/v1/rpc/cl_can_use')return Response.json(true)
  if(path==='/rest/v1/order_preferences')return Response.json([{settings:prefs}])
  assert.equal(url,'https://www.noeul.me/api/v1/noeulcl/orders?page=1')
  assert.equal(init.method,'GET')
  assert.equal(init.redirect,'error')
  assert.equal(createHash('sha256').update(init.headers.Authorization.slice(7)).digest('hex'),approved)
  if(!allowed)return Response.json({},{status:403})
  return Response.json({page:1,count:1,rows:[item]})
 })
 const invoke=async(body,fn=handler,origin='https://www.noeulcl.com')=>{
  const res={setHeader(){},status(n){this.code=n;return this},json(payload){this.body=payload}}
  await fn({method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+'x'.repeat(32)},body},res)
  assert.ok(!JSON.stringify(res.body).includes('noeul_ro_'))
  return res
 }
 const r=await invoke({action:'startNoeul',channel:5})
 assert.equal(r.code,200)
 const {ticket,token}=r.body
 assert.equal((await invoke({ticket},resolve)).code,403)
 const details=await invoke({ticket},resolve,null)
 assert.equal(details.body.email,user.email)
 approved=details.body.digest
 const check={action:'test',channel:5,token}
 assert.equal((await invoke(check)).body.error,'noeulDenied')
 allowed=true
 const ok=await invoke(check)
 assert.equal(ok.code,200)
 assert.equal(ok.body.count,1)
 assert.equal(ok.body.host,'www.noeul.me')
 prefs=withConnection(prefs,5,{...ok.body,connectionId:'shop'})
 const sync={action:'sync',channel:5,connectionId:'shop'}
 assert.equal((await invoke(sync)).body.rows[0].channel,5)
 assert.equal((await invoke({...sync,action:'cancelNaver'})).code,400)
 identity={...user,id:'b'}
 assert.equal((await invoke(sync)).code,400)
 assert.equal((await invoke(check)).code,400)
})
