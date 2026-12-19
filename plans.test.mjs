import test from 'node:test'
import assert from 'node:assert/strict'
import {prices,remaining,description,html} from './plans.js'

test('only offered prepaid terms are listed',()=>{
 assert.deepEqual(prices,{3:550000,6:1000000,12:1400000})
})
test('remaining trial days round up until exact expiration',()=>{
 const now=Date.parse('2026-12-19T00:00:00+09:00')
 for(const n of [7,3,1,0,-1]){
  const plan={until:new Date(now+n*86400000).toISOString()}
  assert.equal(remaining(plan,now),Math.max(0,n))
 }
 assert.equal(remaining({admin:true},now),Infinity)
 assert.equal(remaining({free:true},now),Infinity)
 assert.match(description({admin:true}),/관리자/)
 assert.match(description({blocked:true,free:true}),/정지/)
 assert.match(description({allowed:false}),/만료/)
})
test('depositor input renders as plain text',()=>{
 assert.equal(html('<x "a">&'),'&lt;x &quot;a&quot;&gt;&amp;')
})
