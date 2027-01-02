import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as scope from './scope.mjs'
import {toLabel} from './waybill.js'

const label=(order,settings={})=>toLabel({num:'TEST',channel:0,...order},settings,'테스트몰',scope)

test('CJ preview uses recipient, address, seller and all product lines without mutating the order',()=>{
 const order={person:'구매자',recipient:'김가을',recipientPhone:'010-0000-1234',postal:'00000',
  address:'예시로 1',addressDetail:'가동 101호',deliveryNote:'문 앞',items:[
   {sku:'P1',product:'팬츠',option:'브라운',size:'S',qty:2},
   {productId:'P2',product:'셔츠',size:'M',qty:1}
  ]}
 const backup=structuredClone(order)
 const {fields,lines,missing}=label(order,{dispatch:{sender:'테스트샵',from:'출고지'}})
 assert.equal(fields.recipient,'김*을')
 assert.equal(fields.phone,'010-0000-****')
 assert.equal(fields.address,'[00000] 예시로 1\n가동 101호')
 assert.equal(fields.sender,'테스트샵')
 assert.equal(fields.note,'문 앞')
 assert.deepEqual(lines.map(l=>[l.sku,l.option,l.type,l.qty]),[['P1','브라운','S','[2개]'],['P2','','M','[1개]']])
 assert.deepEqual(missing,[])
 assert.deepEqual(order,backup)
})
test('No invented CJ codes, fees or sample data for missing order fields',()=>{
 const {fields,missing}=label({carrier:2,tracking:'123456789012'})
 assert.ok(missing.includes('주소')&&missing.includes('연락처'))
 for(const key of ['recipient','phone','address','sender','bill','stubNo','route','fee','bc1'])assert.ok(!fields[key])
 assert.equal(label({carrier:'1',tracking:'1234-5678-9012'}).fields.bill,'123456789012')
})
test('Saved label overrides current order details without mixing old and new addresses',()=>{
 const {fields}=label({address:'이전 주소',addressDetail:'이전 상세',shippingLabel:{recipient:'이노을',address:'수정 주소',note:'경비실'}})
 assert.equal(fields.address,'수정 주소')
 assert.equal(fields.building,'')
 assert.equal(fields.note,'경비실')
 assert.equal(fields.recipient,'이*을')
})

test('Sending addresses follow the connected store, with a shared default across orders',()=>{
 const common={sender:'공통',senderPhone:'010-0000-1111',from:'기본 주소'}
 const specific={sender:'전용',senderPhone:'010-0000-2222',from:'전용 주소'}
 const opts={dispatch:{carrier:'1',fee:3100,returnAddress:'반품지'},sellers:{0:{connectionId:'shop-a'}},websites:[{connectionId:'shop-b'}]}
 const a={channel:0,claimConnection:'shop-a'},b={channel:6,claimConnection:'shop-b'}
 const prefs=scope.withSender(opts,null,'',{...common,recipient:'받는 분',address:'not for storage'})
 const set=scope.withSender(prefs,b,'shop-b',specific)
 assert.deepEqual(set.dispatch,{...opts.dispatch,...common})
 assert.deepEqual(scope.senderDefaults(set,a),common)
 assert.deepEqual(scope.senderDefaults(set,b),specific)
 assert.equal(label({...b,num:'NEXT'},set).fields.from,specific.from)
 assert.equal(label({...b,num:'NEXT'},set).fields.sender,'전용   010-0000-****')
 assert.equal(label({...a,num:'OTHER'},set).fields.from,common.from)
 const restored=scope.withSender(set,b,'shop-b',null)
 assert.deepEqual(scope.senderDefaults(restored,b),common)
 assert.equal(opts.senderByStore,undefined)
})

test('A reconnected store cannot inherit the previous store override in its slot',()=>{
 const a={channel:3,claimConnection:'old'}
 const first=scope.withSender({sellers:{3:{connectionId:'old'}}},a,'old',{from:'서울'})
 const next={...first,sellers:{3:{connectionId:'other'}}}
 assert.equal(scope.senderDefaults(next,a).from,'')
 assert.equal(scope.senderDefaults(next,{channel:3,claimConnection:'other'}).from,'')
 assert.throws(()=>scope.withSender(next,a,'old',{from:'다른 주소'}))
 assert.throws(()=>scope.withSender(first,a,'old',{from:'  '}))
 assert.throws(()=>scope.withSender(first,a,'old',{from:'a'.repeat(101)}))
})
