import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import handler from './api/sites.mjs'

const dispatch={carrier:1,contract:'EXAMPLE01',partner:'',sender:'테스트점',senderPhone:'010-0000-0000',from:'샘플로 1',returnAddress:'샘플로 2',fee:'3000'}
const credentials={access:randomBytes(20).toString('hex'),secret:randomBytes(32).toString('hex')}
function mock(t){
 const env={SITE_ENCRYPTION_KEY:randomBytes(32).toString('hex'),SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'test'}
 Object.assign(process.env,env)
 const db=new Map()
 const s={owner:randomUUID(),subscription:true,access:true,writes:0,reads:0,external:0}
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  const u=new URL(url)
  if(u.origin!==env.SUPABASE_URL){s.external++;throw Error('unexpected target')}
  if(u.pathname==='/auth/v1/user')return Response.json({id:s.owner,email_confirmed_at:'yes'},{status:s.access?200:401})
  if(u.pathname==='/rest/v1/rpc/cl_can_use')return Response.json(s.subscription)
  assert.equal(u.pathname,'/rest/v1/order_preferences')
  if(init.method!=='POST')assert.equal(u.searchParams.get('owner_id'),'eq.'+s.owner)
  const current=db.get(s.owner)
  if(!init.method||init.method==='GET'){s.reads++;return Response.json(current?[current]:[])}
  const body=JSON.parse(init.body)
  if(init.method==='POST'){
   assert.equal(body.owner_id,s.owner)
   if(current)return Response.json({},{status:409})
  }else{
   assert.equal(init.method,'PATCH')
   assert.equal(u.searchParams.get('settings->>revision'),current.settings.revision?'eq.'+current.settings.revision:'is.null')
   if(s.race)return Response.json([])
  }
  assert.ok(!init.body.includes(credentials.access)&&!init.body.includes(credentials.secret))
  db.set(s.owner,body);s.writes++
  return Response.json([body])
 })
 const call=async(operation,params={})=>{
  const res={setHeader(k,v){this.cache=v},status(n){this.code=n;return this},json(data){this.data=data}}
  await handler({method:'POST',body:{action:'courier',operation,...params},headers:{origin:'https://www.noeulcl.com','content-type':'application/json',authorization:'Bearer '+'a'.repeat(32)}},res)
  assert.match(res.cache,/no-store/)
  const raw=JSON.stringify(res.data)
  assert.ok(!raw.includes(credentials.access)&&!raw.includes(credentials.secret)&&!raw.includes('"token"'))
  assert.equal(s.external,0)
  return res
 }
 return {s,db,call}
}
test('Courier settings are account-bound, encrypted, read-only to carriers and preserve other preferences',async t=>{
 const {s,db,call}=mock(t)
 db.set(s.owner,{settings:{sellers:{3:{token:'unrelated'}},senderByStore:{example:{from:'다른 출고지'}}}})
 const before=await call('read')
 assert.equal(before.data.keyState,'empty')
 const first=await call('save',{dispatch,credentials,revision:null})
 assert.equal(first.code,200)
 assert.equal(first.data.keyState,'stored')
 assert.equal(first.data.connected,false)
 assert.equal(first.data.booking,false)
 assert.equal(first.data.automaticPrint,false)
 const original=s.owner,settings=db.get(original).settings
 assert.equal(settings.sellers[3].token,'unrelated')
 assert.ok(!JSON.stringify(settings).includes(credentials.secret))
 assert.equal(settings.senderByStore.example.from,'다른 출고지')
 assert.equal((await call('check')).data.keyState,'stored')
 s.owner=randomUUID()
 assert.equal((await call('read',{owner:original})).data.keyState,'empty')
 db.set(s.owner,structuredClone(db.get(original)))
 assert.equal((await call('check')).data.keyState,'unreadable')
 s.owner=original
 const revision=first.data.revision
 assert.equal((await call('save',{dispatch,revision:null})).code,409)
 assert.equal((await call('save',{dispatch,revision,credentials})).data.error,'confirmReplace')
 assert.equal((await call('save',{dispatch:{...dispatch,contract:'DIFFERENT'},revision})).data.error,'contractLocked')
 const second=await call('save',{dispatch:{...dispatch,carrier:2},revision})
 assert.equal(second.data.keyState,'stored')
 assert.equal(second.data.dispatch.carrier,2)
 assert.equal((await call('remove',{revision:second.data.revision})).code,400)
 const removed=await call('remove',{revision:second.data.revision,confirm:true})
 assert.equal(removed.data.keyState,'empty')
 assert.equal(removed.data.dispatch.contract,dispatch.contract)
 assert.equal(s.writes,3)
})
test('Courier settings block wrong sessions, stale writes, accidental removals and unapproved operations',async t=>{
 const {s,call}=mock(t)
 s.access=false
 assert.equal((await call('read')).code,401)
 s.access=true;s.subscription=false
 assert.equal((await call('check')).code,403)
 s.subscription=true
 assert.equal(s.reads,0)
 assert.equal((await call('book')).code,400)
 assert.equal((await call('save',{dispatch:{...dispatch,contract:''},revision:null,credentials})).code,400)
 assert.equal((await call('save',{dispatch,revision:null,credentials:{access:'',secret:''}})).code,400)
 assert.equal((await call('save',{dispatch:{...dispatch,carrier:2},revision:null,credentials})).code,400)
 assert.equal(s.writes,0)
 const created=await call('save',{dispatch,revision:null})
 assert.equal(created.code,200)
 assert.equal(created.data.senderReady,true)
 assert.equal(created.data.keyState,'empty')
 s.race=true
 assert.equal((await call('save',{dispatch,revision:created.data.revision})).code,409)
 assert.equal(s.writes,1)
})
