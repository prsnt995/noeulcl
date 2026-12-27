import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createLoginStore} from './scope.mjs'

const primary='sb-example-auth-token'
function memory(){
 const data=new Map()
 return {
  getItem:k=>data.get(k)??null,
  setItem:(k,v)=>data.set(k,v),
  removeItem:k=>data.delete(k),
  count:()=>data.size
 }
}
const fake=id=>JSON.stringify({user:{id},access_token:'test-access',refresh_token:'test-refresh',provider_token:'external',provider_refresh_token:'external'})

test('Tab-only login is the default and a shared computer does not remember it',()=>{
 const device=memory(),tab=memory()
 const first=createLoginStore(primary,tab,device)
 first.storage.setItem(primary,fake('alice'))
 first.storage.setItem(primary+'-code-verifier','temporary')
 assert.equal(device.count(),0)
 assert.equal(createLoginStore(primary,memory(),device).storage.getItem(primary),null)
 assert.throws(()=>first.remember('bob'))
 assert.equal(device.count(),0)
 first.remember('alice')
 assert.equal(device.count(),1)
 assert.equal(tab.getItem(primary),null)
 assert.equal(tab.getItem(primary+'-code-verifier'),'temporary')
 assert.ok(!device.getItem(first.saved).includes('external'))
 const next=createLoginStore(primary,memory(),device)
 assert.ok(next.remembered())
 assert.equal(JSON.parse(next.storage.getItem(primary)).user.id,'alice')
 assert.equal(next.storage.getItem(primary+'-code-verifier'),null)
 next.storage.setItem(primary,fake('alice'))
 assert.ok(!device.getItem(first.saved).includes('external'))
 const callback=createLoginStore(primary,memory(),device,true)
 assert.equal(callback.storage.getItem(primary),null)
 callback.storage.setItem(primary,fake('bob'))
 assert.throws(()=>callback.remember('bob'))
 callback.end()
 assert.equal(JSON.parse(next.storage.getItem(primary)).user.id,'alice')
 next.end()
 assert.equal(device.count(),0)
 assert.throws(()=>first.storage.setItem(primary,fake('alice')))
 assert.equal(first.clearAfterRemoteLogout(),true)
 assert.equal(first.storage.getItem(primary),null)
 assert.equal(createLoginStore(primary,memory(),device).remembered(),false)
})

test('An unavailable device store preserves the session in its original tab',()=>{
 for(const device of [null,{...memory(),setItem(){throw Error('quota')}}]){
  const tab=memory()
  const x=createLoginStore(primary,tab,device)
  x.storage.setItem(primary,fake('alice'))
  assert.throws(()=>x.remember('alice'))
  assert.equal(x.remembered(),false)
  assert.equal(x.storage.getItem(primary),fake('alice'))
  x.end()
  assert.equal(tab.count(),0)
 }
})

test('Bundled Supabase can reopen, refresh and sign out of a remembered login',async()=>{
 global.self=global
 const {AuthClient}=createRequire(import.meta.url)('./supabase.js')
 const device=memory()
 const user={id:'sample-user',email:'seller@example.invalid'}
 let refreshes=0
 const fetch=async (url,init)=>{
  const u=new URL(url)
  if(u.pathname==='/user')return Response.json(user)
  if(u.pathname==='/logout')return new Response(null,{status:204})
  if(u.pathname!=='/token')throw Error('Unexpected request')
  if(u.searchParams.get('grant_type')==='refresh_token'){
   assert.equal(JSON.parse(init.body).refresh_token,'mock-refresh-0')
   refreshes++
  }
  return Response.json({user,token_type:'bearer',access_token:'mock-access-'+refreshes,refresh_token:'mock-refresh-'+refreshes,expires_in:3600})
 }
 function start(){
  const store=createLoginStore(primary,memory(),device)
  const auth=new AuthClient({storage:store.storage,storageKey:primary,autoRefreshToken:false,persistSession:true,detectSessionInUrl:false,url:'https://example.invalid',fetch})
  return {store,auth}
 }
 const first=start()
 const login=await first.auth.signInWithPassword({email:user.email,password:'mock-password'})
 assert.equal(login.error,null)
 assert.equal(device.count(),0)
 first.store.remember(login.data.user.id)
 assert.ok(!device.getItem(first.store.saved).includes('mock-password'))
 const second=start()
 assert.equal((await second.auth.getUser()).data.user.id,user.id)
 assert.equal((await second.auth.refreshSession()).error,null)
 assert.equal(refreshes,1)
 assert.equal(JSON.parse(device.getItem(second.store.saved)).refresh_token,'mock-refresh-1')
 assert.equal((await second.auth.signOut({scope:'local'})).error,null)
 assert.equal(device.count(),0)
 assert.equal((await start().auth.getSession()).data.session,null)
})

test('Two tabs with the same seller reuse the verified device login without overwriting it',()=>{
 const device=memory()
 const a=memory(),b=memory()
 const x=createLoginStore(primary,a,device)
 const y=createLoginStore(primary,b,device)
 x.storage.setItem(primary,fake('seller'))
 y.storage.setItem(primary,fake('seller').replace('test-access','older-access'))
 x.remember('seller')
 y.remember('seller')
 assert.ok(y.remembered())
 assert.equal(b.getItem(primary),null)
 assert.equal(JSON.parse(y.storage.getItem(primary)).access_token,'test-access')
 const oldTab=memory()
 oldTab.setItem(primary,fake('seller').replace('test-access','older-access'))
 assert.ok(createLoginStore(primary,oldTab,device).remembered())
 assert.equal(oldTab.getItem(primary),null)
 const other=memory()
 other.setItem(primary,fake('another-seller'))
 assert.equal(createLoginStore(primary,other,device).remembered(),false)
 assert.equal(JSON.parse(other.getItem(primary)).user.id,'another-seller')
})
