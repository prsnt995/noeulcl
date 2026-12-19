import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {publicAddress,config,normalize,seal,unseal,headersFor} from './lib/sites.mjs'
import {orderLines,maskedPhone} from './scope.mjs'
import handler from './api/sites.mjs'
const example={endpoint:'https://shop.example.com/orders',method:'bearer',key:'sample'}
test('website connections limit hosts, paths and credentials',()=>{
 for(const endpoint of ['http://example.com/orders','https://localhost/orders','https://127.0.0.1/orders','https://example.com/orders?token=1','https://example.com/'])assert.throws(()=>config({...example,endpoint}))
 for(const ip of ['10.0.0.5','127.0.0.1','169.254.169.254','::1','100.64.2.1','192.168.0.1','172.20.2.2'])assert.equal(publicAddress(ip),false)
 assert.equal(publicAddress('1.1.1.1'),true)
 assert.equal(headersFor(config(example)).Authorization,'Bearer sample')
 assert.equal(headersFor(config({...example,method:'api-key'}))['X-API-Key'],'sample')
})
test('sealed credentials are scoped to their user',()=>{
 const key=randomBytes(32),token=seal(example,'one',key)
 assert.deepEqual(unseal(token,'one',key),example)
 assert.throws(()=>unseal(token,'two',key))
})
test('normalizes multi-product order and drops unrelated fields',()=>{
 const o={order_number:'ABC',date:'2026-12-19',customer_name:'test',total_amount:1000,status:'paid',items:[{product:'A',size:'M',quantity:2},{product:'B',size:'L',quantity:1}],address:'private'}
 const [r]=normalize({orders:[o]})
 assert.equal(r.qty,3)
 assert.equal(r.items[1].size,'L')
 assert.equal(r.address,undefined)
 assert.throws(()=>normalize([o,o]))
 assert.throws(()=>normalize([o,{...o,order_number:'C',status:'unknown'}]))
 assert.throws(()=>normalize({orders:[o],next:'more'}))
})
test('legacy lines and masked phones',()=>{
 const rows=orderLines({channel:5,imported:true,product:'Shirt / Socks',option:'Navy L 2개 / Red S 1개',qty:3})
 assert.deepEqual(rows.map(x=>x.qty),[2,1])
 assert.equal(rows[0].option,'Navy L')
 assert.equal(maskedPhone('01000001234'),'•••-••••-1234')
 assert.equal(maskedPhone(''),'미제공')
})
test('no unauthenticated website requests',async()=>{
 const res={setHeader(){},status(n){this.code=n;return this},json(){}}
 await handler({method:'POST',headers:{origin:'https://noeulcl.vercel.app','content-type':'application/json'}},res)
 assert.equal(res.code,401)
})
