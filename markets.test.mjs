import test from 'node:test'
import assert from 'node:assert/strict'
import {naverRow,coupangRow,sync} from './markets.mjs'
test('Naver KST, line identifier and return',()=>{
 const r=naverRow({order:{orderDate:'2026-12-10T16:00:00Z'},productOrder:{productOrderId:'123456789012345678',productOrderStatus:'DELIVERED',claimStatus:'RETURN_REQUEST',quantity:1,totalPaymentAmount:35000}})
 assert.equal(r.date,'2026-12-11');assert.equal(r.status,6);assert.equal(r.num,'123456789012345678')
})
test('Coupang parcel and item totals',()=>{
 const r=coupangRow({orderId:99,shipmentBoxId:21,orderedAt:'2026-12-10T12:00:00',status:'DELIVERING',orderItems:[{vendorItemName:'A',shippingCount:2,orderPrice:5000},{vendorItemName:'B',shippingCount:1,orderPrice:8000}]})
 assert.equal(r.qty,3);assert.equal(r.price,13000);assert.equal(r.status,2)
})
test('Reject unauthenticated marketplace calls',async()=>{
 let code
 await sync({method:'POST',headers:{origin:'http://127.0.0.1:5189'}},{writeHead(n){code=n;return this},end(){}})
 assert.equal(code,403)
})
import fetchWebsiteOrders from './NoeulSync/orders.js'
test('Only Noeul website orders, one row per order, refunds distinct from returns',async()=>{
 const fixture={order_source:'website',order_number:'S1',created_at:'2026-12-17T15:00:00Z',total_amount:11000,items:[{quantity:1,product_name_ko:'셔츠'}],address:'private',customer_phone:'private'}
 const result=await fetchWebsiteOrders(async(path,opts)=>{
 assert.equal(opts.credentials,'same-origin')
 assert.ok(path.startsWith('/api/v1/admin/orders?source=website&'))
 const page=new URL(path,'https://www.noeul.me').searchParams.get('page')
 return Response.json({success:true,pagination:{totalPages:2},data:[{...fixture,order_status:'refunded'},{...fixture,order_status:'paid',order_source:'instagram'},...page==='2'?[{...fixture,order_number:'S2',order_status:'canceled'}]:[]]})
 })
 assert.deepEqual(result.rows.map(o=>o.status),[13,5])
 assert.equal(result.rows[0].date,'2026-12-18')
 assert.equal(JSON.stringify(result).includes('private'),false)
})
test('Admin access required',async()=>{
 for(const status of [401,403])assert.equal((await fetchWebsiteOrders(async()=>new Response(null,{status}))).rows,undefined)
})
test('Pending orders update to paid',async()=>{
 for(const [state,code] of [['pending_payment',10],['paid',0],['shipped',2],['delivered',3]]){
 const result=await fetchWebsiteOrders(async()=>Response.json({success:true,pagination:{totalPages:1},data:[{order_number:'S3',order_source:'website',order_status:state,created_at:'2026-12-18',total_amount:100}]}))
 assert.equal(result.rows[0].status,code)
 }
})
import {naver} from './markets.mjs'
test('Naver paginated order changes, duplicate removal and delivery',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
 const u=new URL(url)
 assert.equal(u.origin,'https://api.commerce.naver.com')
 if(u.pathname.endsWith('/oauth2/token'))return Response.json({access_token:'sample',expires_in:3600})
 if(u.pathname.endsWith('/last-changed-statuses')){
 calls++
 return Response.json({data:{lastChangeStatuses:[{productOrderId:'123'}],more:calls===1?{moreSequence:'2',moreFrom:'2026-12-19T00:00:00+09:00'}:undefined}})
 }
 assert.deepEqual(JSON.parse(opts.body).productOrderIds,['123'])
 return Response.json({data:[{order:{orderDate:'2026-12-18T17:00:00Z'},productOrder:{productOrderId:'123',productOrderStatus:'DELIVERING',productName:'니트',quantity:1,totalPaymentAmount:11000},delivery:{deliveryCompany:'CJGLS',trackingNumber:'0123'}}]})
 })
 const {genSaltSync}=await import('./bcrypt.mjs')
 const result=await naver({client_id:'sample',secret:genSaltSync(4)})
 assert.equal(calls,2);assert.equal(result.length,1);assert.equal(result[0].tracking,'0123');assert.equal(result[0].status,2)
})
test('Naver empty successful response vs errors',async t=>{
 const store={token:'sample',expires:Date.now()+100000}
 const f=t.mock.method(globalThis,'fetch',async()=>Response.json({timestamp:'2026-12-19T00:00:00+09:00',traceId:'sample'}))
 assert.deepEqual(await naver(store),[])
 f.mock.mockImplementation(async()=>Response.json({timestamp:'2026-12-19',traceId:'sample',code:'ERROR'}))
 await assert.rejects(naver(store))
})
import {channelScope} from './scope.mjs'
const scopeChannels=['Naver','Coupang','Ably','Zigzag','Personal','Noeul']
const scopeOrders=[{channel:5,mode:1,imported:true},{channel:2,mode:1},{channel:4,mode:2}]
test('Only added sites are shown, including one with no current orders',()=>{
 const result=channelScope(scopeChannels,scopeOrders,'cloud',{sites:{0:true},id2:'alias'},0,-1)
 assert.deepEqual(result.available,[0,5])
 assert.deepEqual(result.scoped,[scopeOrders[0]])
 assert.equal(channelScope(scopeChannels,scopeOrders,'cloud',{sites:{0:true}},0,0).scoped.length,0)
})
test('Disconnect hides existing orders and clears the removed selection',()=>{
 const result=channelScope(scopeChannels,scopeOrders,'cloud',{sites:{5:false,4:true}},0,5)
 assert.deepEqual(result.available,[4])
 assert.equal(result.tab,-1)
 assert.deepEqual(result.scoped,[scopeOrders[2]])
 assert.equal(scopeOrders.length,3)
})
test('Manual channels and mode filters work without changing channel IDs',()=>{
 const result=channelScope(scopeChannels,scopeOrders,'cloud',{sites:{4:true}},1,5)
 assert.deepEqual(result.available,[4,5])
 assert.deepEqual(result.scoped,[scopeOrders[0]])
 assert.deepEqual(channelScope(scopeChannels,[],'cloud',{},0,-1).available,[])
})
