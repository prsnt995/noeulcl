import test from 'node:test'
import assert from 'node:assert/strict'
import {claimActions,recordClaim,mergedStatus} from './scope.mjs'
const act=(o,a,extra={})=>recordClaim(o,a,{reason:'test',...extra},'time')
test('cancel, complete and track a refund without changing the original',()=>{
 const o={status:1}
 const request=act(o,4)
 assert.equal(o.status,1)
 assert.equal(act(request,-1).status,1)
 const done=act(act(act(request,5),12),13)
 assert.equal(done.status,13)
 assert.deepEqual(claimActions(done),[])
 assert.equal(mergedStatus(done,5),13)
})
test('return after shipping, withdrawal and completion',()=>{
 const request=act({status:2},6,{tracking:'123'})
 assert.equal(request.claim.tracking,'123')
 assert.equal(act(request,-1).status,2)
 assert.equal(act(request,7).status,7)
 assert.throws(()=>act(request,8))
 assert.throws(()=>act({status:2},4))
})
test('exchange requires options and reason, keeps replacement with new tracking',()=>{
 assert.throws(()=>act({status:3},8))
 assert.throws(()=>act({status:3},6,{reason:' '}))
 const request=act({status:3},8,{replacement:'Blue / M'})
 const done=act(request,9,{tracking:'789'})
 assert.equal(done.claim.replacement,'Blue / M')
 assert.equal(done.claim.tracking,'789')
 assert.equal(done.status,9)
})
test('sync respects a dashboard request but accepts final store updates',()=>{
 const o=act({status:0,channel:0},4)
 assert.equal(mergedStatus(o,1),4)
 assert.equal(mergedStatus(o,5),5)
 assert.equal(mergedStatus(o,13),13)
 assert.equal(mergedStatus(act(o,-1),1),1)
 assert.deepEqual(claimActions({status:14}),[])
})
