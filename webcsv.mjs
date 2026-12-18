export function parseWebsiteCsv(text){
 const rows=[]
 let line=[],v='',quoted=false
 const s=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n'
 for(let i=0;i<s.length;i++){
 const c=s[i]
 if(c==='"'){
 if(quoted&&s[i+1]==='"'){v+='"';i++}
 else quoted=!quoted
 }else if(!quoted&&(c===','||c==='\n')){
 line.push(v);v=''
 if(c==='\n'){if(line.some(Boolean))rows.push(line);line=[]}
 }else v+=c
 }
 if(quoted)throw Error()
 const [header,...data]=rows
 const keys=['주문번호 Order#','주문일시 Created','채널 Source','고객명 Customer','품목 Items','총액 Total','주문상태 Status','택배사 Courier','운송장 Tracking']
 const indices=keys.map(k=>header.indexOf(k))
 if(indices.includes(-1))throw Error()
 const orders=new Map()
 for(const row of data){
 if(row.length!==header.length)throw Error()
 const [num,created,source,person,product,total,state,courier,tracking]=indices.map(i=>row[i].trim())
 const status=new Map([['paid',0],['confirmed',0],['preparing',1],['processing',1],['shipped',2],['delivered',3],['canceled',5],['cancelled',5],['refund_pending',6],['refunded',7]]).get(state)
 if(source!=='website'||status===undefined)continue
 const date=new Date(created.replace(' ','T')+'Z')
 if(!num||!Number.isFinite(+date)||!/^\d+$/.test(total)||!Number.isSafeInteger(+total))throw Error()
 const qty=[...product.matchAll(/ x(\d+)(?= \||$)/g)].reduce((sum,m)=>sum+Number(m[1]),0)||1
 const carrier=String(Math.max(0,['','CJ대한통운','한진택배','롯데택배','우체국택배','로젠택배'].indexOf(courier)))
 orders.set(num,{channel:5,num,date:new Date(+date+32400000).toISOString().slice(0,10),product:product||'노을 웹 주문',person:person||'노을 웹',qty,price:+total,status,carrier,tracking,option:''})
 }
 return {rows:[...orders.values()],skipped:data.length-orders.size}
}
