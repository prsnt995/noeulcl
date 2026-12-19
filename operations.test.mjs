import test from 'node:test'
import assert from 'node:assert/strict'
import {channelScope,availableStock,variantKey,planDispatch} from './scope.mjs'
import {normalize} from './lib/sites.mjs'

const order={channel:55,mode:1,status:0,product:'Shirt',size:'M',qty:2}
const pick=(tracking,changes={})=>({order:{...order,...changes},carrier:'1',tracking})
const stock=[{sku:'A',keys:[variantKey(55,order)],units:3}]
test('50 custom channels can be selected and hidden individually',()=>{
 const channels=Array.from({length:56},(_,i)=>String(i))
 const sites=Object.fromEntries(channels.map(i=>[i,true]))
 const result=channelScope(channels,[order],'cloud',{sites},1,55)
 assert.equal(result.available.length,56)
 assert.deepEqual(result.scoped,[order])
 sites[55]=false
 assert.equal(channelScope(channels,[order],'cloud',{sites},1,55).visible.length,0)
})
test('dispatch validates the batch before applying any stock movements',()=>{
 assert.throws(()=>planDispatch([pick('1'),pick('2')],[],stock),/재고 부족/)
 assert.throws(()=>planDispatch([pick('1'),pick(' 1 ')],[],stock),/송장번호/)
 assert.throws(()=>planDispatch([pick('1',{channel:54})],[],stock),/매칭/)
 const sent=planDispatch([pick('1')],[],stock)
 assert.equal(availableStock(stock,sent).get('A'),1)
 assert.throws(()=>planDispatch([pick('2',sent[0])],sent,stock))
 assert.equal(stock[0].units,3)
})
test('imports recipient separately from purchaser for address labels',()=>{
 const [row]=normalize([{order_number:'13',product:'Shirt',customer_name:'A',recipient_name:'B',shipping_address:'Seoul',postal_code:'01234',date:'2026-01-01',total_amount:12,status:'paid'}])
 assert.equal(row.recipient,'B')
 assert.equal(row.address,'Seoul')
 assert.equal(row.postal,'01234')
 assert.equal(row.person,'A')
})
