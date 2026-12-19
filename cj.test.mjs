import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cjLink,cjNumber,matchCjLabels} from './scope.mjs'
const orders=[{id:'a',mode:1,channel:0,num:'001',status:1},{id:'b',mode:1,channel:6,num:'001',status:0},{id:'c',mode:1,channel:6,num:'002',status:0}]
test('CJ tracking link includes only normalized digits',()=>{
 assert.equal(cjLink('1234-5678-9012'),'https://www.cjlogistics.com/ko/tool/parcel/tracking?gnbInvcNo=123456789012')
 for(const v of ['1234567890&x','1e12','',null,'010','a1234567890'])assert.equal(cjNumber(v),'')
})
test('CJ matching scopes by store and preserves order state',()=>{
 const result=matchCjLabels('주문번호\t송장번호\r\n001\t1234-5678-9012\r\n002\t123456789013',orders,6)
 assert.deepEqual(result.map(x=>x.id),['b','c'])
 assert.equal(result[0].tracking,'123456789012')
 assert.equal(result[0].status,0)
 assert.equal(result[0].fulfillment,undefined)
 assert.equal(orders[1].tracking,undefined)
})
test('CJ rejects duplicates, mismatches and completed orders before saving',()=>{
 const line='001,123456789012'
 for(const data of ['999,123456789012',line+'\n002,123456789012',line+'\n001,123456789099',line+',extra'])assert.throws(()=>matchCjLabels(data,orders,6))
 for(const change of [{status:2},{mode:2},{tracking:'1234567899'},{fulfillment:{}}])assert.throws(()=>matchCjLabels(line,[{...orders[1],...change}],6))
 assert.throws(()=>matchCjLabels(line,[...orders,{...orders[0],tracking:'1234-5678-9012',carrier:'1'}],6))
})
