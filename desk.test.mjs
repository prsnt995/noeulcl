import test from 'node:test'
import assert from 'node:assert/strict'
import {readyToPack,pendingClaim,pickingList,renewalState} from './scope.mjs'
const first={id:'01',mode:1,status:0,channel:0,product:'팬츠',size:'M',option:'블랙',sku:'5542',qty:1}
test('packing excludes non-sales, prior fulfillment, holds and open marketplace cases',()=>{
 assert.ok(readyToPack(first))
 assert.ok(readyToPack({...first,status:1}))
 for(const change of [{mode:2},{status:6},{status:15},{fulfillment:{}},{marketClaims:[{pending:true}]}])assert.equal(readyToPack({...first,...change}),false)
 assert.ok(pendingClaim({...first,marketClaims:[{pending:true}]}))
 assert.ok(pendingClaim({...first,status:8}))
 assert.equal(pendingClaim({...first,status:9}),false)
})
test('two orders can represent three pieces of the same option',()=>{
 const list=pickingList([first,{...first,id:'02',qty:2}])
 assert.equal(list.orders,2)
 assert.equal(list.quantity,3)
 assert.equal(list.rows.length,1)
 assert.equal(list.rows[0].qty,3)
 assert.deepEqual(list.rows[0].codes,['품번 5542'])
 assert.equal(first.qty,1)
})
test('multi-line orders keep variants and stores separate and reject missing quantities',()=>{
 const list=pickingList([{...first,items:[first,{...first,size:'L',qty:2},{...first,option:'브라운'}]},{...first,channel:1}])
 assert.equal(list.quantity,5)
 assert.equal(list.rows.length,4)
 assert.equal(pickingList([{...first,qty:0}]),null)
 assert.equal(pickingList([{...first,qty:undefined}]),null)
})
test('seller-entered reminders include the full two weeks, today and overdue dates',()=>{
 const today='2027-01-01'
 assert.equal(renewalState('',today),null)
 assert.equal(renewalState('2027-02-30',today),null)
 assert.equal(renewalState('2027-01-16',today).due,false)
 assert.equal(renewalState('2027-01-15',today).due,true)
 assert.equal(renewalState(today,today).days,0)
 assert.equal(renewalState('2026-12-31',today).days,-1)
})
