async function fetchWebsiteOrders(request){
 const orders=new Map()
 const states=new Map(Object.entries({pending_payment:10,confirming:11,paid:0,processing:1,shipped:2,delivered:3,canceled:5,refund_pending:12,refunded:13,expired:14}))
 for(let page=1;page<=100;page++){
 const response=await request('/api/v1/admin/orders?source=website&pageSize=100&page='+page,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)})
 if(response.status===403||response.status===401)return {status:'관리자 로그인 및 권한 확인'}
 if(!response.ok)throw Error()
 const data=await response.json()
 if(!data.success||!Array.isArray(data.data)||!Number.isInteger(data.pagination?.totalPages))throw Error()
 for(const o of data.data){
 if(o.order_source!=='website')continue
 const amount=Number(o.total_amount),items=o.items||[]
 if(!o.order_number||!states.has(o.order_status)||!Number.isSafeInteger(amount)||amount<0)throw Error()
 const num=String(o.order_number)
 orders.set(num,{channel:5,num,date:new Date(Date.parse(o.created_at)+32400000).toISOString().slice(0,10),
 product:items.map(x=>x.product_name_ko||x.product_sku).join(' / ')||'노을 웹 주문',
 option:items.map(x=>[x.color,x.size,x.quantity+'개'].filter(Boolean).join(' ')).join(' / '),
 qty:items.reduce((n,x)=>n+Number(x.quantity),0)||1,price:amount,person:o.customer_name||'노을 웹',
 tracking:o.tracking_number||'',carrier:String(Math.max(0,['','CJ대한통운','한진택배','롯데택배','우체국택배','로젠택배'].indexOf(o.courier_name))),status:states.get(o.order_status)})
 }
 if(page>=data.pagination.totalPages)return {status:'연결됨 · '+orders.size+'건',rows:[...orders.values()]}
 }
 throw Error()
}
if(typeof module!=='undefined')module.exports=fetchWebsiteOrders
