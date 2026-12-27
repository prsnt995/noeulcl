import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {alertCandidates,costKey,mergeImport,profitReport} from './scope.mjs'
import {seal} from './lib/sites.mjs'
import {runJob,readShop} from './lib/scheduled.mjs'
import {workerIdentity} from './lib/worker-identity.mjs'
import background from './api/background.mjs'

const x={product:'A',option:'M',sku:'01',qty:2}
const y={product:'B',option:'L',sku:'02',qty:1}
const row={channel:1,product:'A / B',items:[x,y],num:'0005',price:50000,status:0,date:'2026-12-01',qty:3}
const order={...row,id:'first',mode:1,version:4,imported:true}
const costs={units:{[costKey(1,x)]:10000,[costKey(1,y)]:5000},stores:{1:{bps:1050,shipping:2500}}}
test('Profit sums item costs, bills one shipment, accounts for partial refunds and accepts zero',()=>{
 const p=profitReport([{...order,refundedAmount:10000}],costs)
 assert.deepEqual([p.net,p.cost,p.fees,p.shipping,p.profit,p.count],[33300,25000,4200,2500,8300,1])
 const free=profitReport([order],{...costs,stores:{1:{bps:0,shipping:0}}})
 assert.equal(free.profit,25000)
})
test('Missing costs are not zero. Settlements override all fees and can be negative',()=>{
 const uncertain=profitReport([order,{...order,channel:3},{...order,marketClaims:[{refunded:1500}]}],costs)
 assert.deepEqual([uncertain.count,uncertain.missing],[1,2])
 const manual=profitReport([order],{...costs,settled:{first:-2000}})
 assert.equal(manual.profit,-27000)
 assert.equal(manual.fees,0)
 assert.equal(profitReport([order],{settled:{first:39000}}).missing,1)
 assert.equal(profitReport([{...order,remainingNet:true,marketClaims:[{refunded:350}]}],costs).profit,17250)
})
test('Profit excludes purchases, cancellations, fully refunded orders and other periods',()=>{
 const rows=[{...order,mode:2},{...order,date:'2026-12-02'},...[4,5,6,7,10,11,12,13,14,15].map(status=>({...order,status}))]
 assert.deepEqual(profitReport(rows,costs,'2026-12-01','2026-12-01').entries,[])
})
test('Paid order arrives once, pending-to-paid qualifies, history and duplicate pulls stay silent',()=>{
 const earlier=Date.now()-100
 const n=mergeImport(null,row)
 const pending=mergeImport(null,{...row,status:10})
 const paid=mergeImport(pending,row)
 const changed=mergeImport({...n,memo:'private'},{...row,status:1})
 assert.equal(changed.memo,'private')
 assert.equal(changed.alertAt,n.alertAt)
 assert.equal(mergeImport(n,row),null)
 assert.deepEqual(alertCandidates([pending,n,paid,n,changed],earlier),[n,paid])
 assert.deepEqual(alertCandidates([pending,n,paid],earlier,[n.id,paid.id]),[])
 assert.deepEqual(alertCandidates([paid,{...n,status:5}],Date.now()+1000),[])
 assert.deepEqual(alertCandidates([{...n,status:4},{...paid,marketClaims:[{pending:true}]}],earlier),[])
 assert.deepEqual(alertCandidates([n],undefined),[])
})
const job={owner:'test',channel:1,provider:1,entry:{connectionId:'c-1'}}
test('A worker ticket is exchanged once. Saves compare versions and preserve local fulfillment.',async()=>{
 const stages=[]
 let proof
 const prior={...order,claimConnection:'c-1',status:2,carrier:'1',tracking:'x',fulfillment:{parts:[]},history:['old']}
 const rpc=async(stage,code,body)=>{
  stages.push(stage)
  if(stage==='take'){
   assert.equal(code,'ticket')
   proof=body.proof
   assert.match(proof,/^[a-f0-9]{64}$/)
   return job
  }
  assert.equal(code,proof)
  if(stage==='previous')return [prior]
  if(stage==='save'){
   const [n]=body.orders
   assert.equal(n.version,5)
   assert.equal(n.status,2)
   assert.equal(n.tracking,'x')
   assert.equal(n.history[1],'old')
   assert.equal(n.id,prior.id)
   return 1
  }
  assert.deepEqual(body,{state:'ok',changes:1})
  return true
 }
 assert.equal(await runJob('ticket',rpc,null,async()=>({rows:[row]})),true)
 assert.deepEqual(stages,['take','previous','save','finish'])
})
test('Invalid job never contacts a store. Bad channels and wrong owners cannot unseal a credential',async()=>{
 let calls=0
 assert.equal(await runJob('fake',async()=>null,null,()=>{calls++}),false)
 assert.equal(calls,0)
 const key=randomBytes(32)
 const entry={...job.entry,host:'api-gateway.coupang.com',token:seal({},'other:seller:1',key)}
 await assert.rejects(readShop({...job,entry},key))
 await assert.rejects(readShop({...job,provider:7,channel:7,entry},key))
})
test('Manual records and a reused channel cannot be overwritten. Conflicts are reported.',async()=>{
 for(const prior of [{...order,imported:false},{...order,claimConnection:'previous'},{...order,claimConnection:'c-1'}]){
  let writes=0,outcome
  const rpc=async(stage,code,body)=>{
   if(stage==='take')return job
   if(stage==='previous')return [prior]
   if(stage==='save'){writes++;return 0}
   outcome=body;return true
  }
  assert.equal(await runJob('a',rpc,null,async()=>({rows:[row]})),true)
  assert.equal(writes,prior.claimConnection==='c-1'?1:0)
  assert.equal(outcome.state,prior.imported?'partial':'ok')
  assert.equal(outcome.changes,0)
 }
})
test('Read errors are redacted. No caller-supplied channel or browser origin accepted.',async()=>{
 let final
 await runJob('test',async(stage,code,b)=>stage==='take'?job:(final=b),null,async()=>{throw Error('private')})
 assert.deepEqual(final,{state:'read'})
 const res={setHeader(){},status(code){assert.equal(code,403);return this},end(){return 'empty'}}
 const headers={'content-type':'application/json'}
 const body={ticket:'a'.repeat(64)}
 for(const req of [{method:'GET',headers,body},{method:'POST',headers:{...headers,origin:'https://www.noeulcl.com'},body},{method:'POST',headers,body:{...body,channel:1}}]){
  assert.equal(await background(req,res),'empty')
 }
})
test('Scheduling does not publish service credentials, arbitrary URLs, or a default opt in',()=>{
 const sql=readFileSync(new URL('./ops/scheduler.sql',import.meta.url),'utf8')
 assert.match(sql,/auth\.uid\(\)/)
 assert.match(sql,/j\.fingerprint and a\.connection=j\.connection/)
 assert.match(sql,/t\.expires>clock_timestamp\(\) for update/)
 assert.match(sql,/v\.verifier=encode\(sha256/)
 assert.match(sql,/body:=jsonb_build_object\(\x27ticket\x27,ticket\)/)
 assert.match(sql,/o\.version=\(p->>'version'\)::int-1/)
 assert.doesNotMatch(sql,/service_role|refresh_token|access_token|https:\/\/(?!www\.noeulcl\.com\/api\/background)/i)
})

test('The public worker verifier cannot authenticate a request. Only the private RPC sees the credential',async()=>{
 const hex=randomBytes(32).toString('hex'), {credential,verifier}=workerIdentity(hex)
 assert.notEqual(hex,credential)
 assert.notEqual(credential,verifier)
 assert.notEqual(credential,workerIdentity(verifier).credential)
 const env=process.env,request=global.fetch
 let calls=0
 try{
  process.env={...env,SITE_ENCRYPTION_KEY:hex,SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'dummy'}
  global.fetch=async (url,options)=>{
   calls++
   assert.equal(url.href,'https://example.invalid/rest/v1/rpc/cl_worker')
   assert.equal(JSON.parse(options.body).packet.credential,credential)
   return Response.json(null)
  }
  const res={setHeader(){},status(n){assert.equal(n,403);return this},end(...args){assert.deepEqual(args,[])}}
  await background({headers:{'content-type':'application/json'},method:'POST',body:{ticket:'1'.repeat(64)}},res)
  assert.equal(calls,1)
 }finally{global.fetch=request;process.env=env}
})
