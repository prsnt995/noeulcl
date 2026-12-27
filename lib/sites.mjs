import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {resolve4} from 'node:dns/promises'
import {request} from 'node:https'
import {validQuery} from '../scope.mjs'
import {isIP} from 'node:net'

export function requireOK(ok){
 if(!ok)throw Error('invalid')
}
export function config(body){
 const {endpoint,key,secret='',method}=body
 requireOK(typeof endpoint==='string'&&endpoint.length<500)
 const u=new URL(endpoint)
 requireOK(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&u.pathname!=='/')
 requireOK(validQuery(u))
 requireOK(!isIP(u.hostname)&&u.hostname.length<=253&&/^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(u.hostname))
 requireOK(['bearer','api-key','basic','header','token'].includes(method))
 requireOK(typeof key==='string'&&/^[!-~]{1,512}$/.test(key)&&typeof secret==='string'&&/^[!-~]{0,512}$/.test(secret))
 requireOK(method==='basic'?secret.length&&!key.includes(':'):method==='api-key'||!secret)
 const site={endpoint:u.href,key,secret,method}
 if(method==='header'){
  requireOK(typeof body.header==='string'&&/^(?:[a-z][a-z0-9_-]{0,55})?(?:key|token|secret|auth|authorization)$/i.test(body.header))
  requireOK(!/^(?:proxy|sec-|x-forwarded|x-original|x-rewrite|x-http-method|cf-|x-vercel)/i.test(body.header))
  site.header=body.header
 }
 if(body.detectOnSync===true)site.detectOnSync=true
 if(body.mapping!=null){
  validateMapping(body.mapping)
  site.mapping=body.mapping
 }
 requireOK(Buffer.byteLength(JSON.stringify(site))<=3000)
 return site
}
export function publicAddress(ip){
 if(isIP(ip)!==4)return false
 const [a,b,c]=ip.split('.').map(Number)
 return !(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<=127||
 a===169&&b===254||a===172&&b>=16&&b<=31||
 a===192&&(b===168||b===0||b===88&&c===99)||
 a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113)
}
export function seal(data,owner,key){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 cipher.setAAD(Buffer.from(owner))
 return Buffer.concat([iv,cipher.update(JSON.stringify(data)),cipher.final(),cipher.getAuthTag()]).toString('base64url')
}
export function unseal(token,owner,key){
 requireOK(typeof token==='string'&&token.length<4096)
 const buf=Buffer.from(token,'base64url')
 const cipher=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12))
 cipher.setAAD(Buffer.from(owner))
 cipher.setAuthTag(buf.subarray(-16))
 return JSON.parse(Buffer.concat([cipher.update(buf.subarray(12,-16)),cipher.final()]).toString())
}
export function headersFor({method,key,secret,header}){
 const headers={Accept:'application/json'}
 if(method==='header')headers[header]=key
 else if(method==='token')headers.Authorization='Token '+key
 else if(method==='api-key'){
  headers['X-API-Key']=key
  if(secret)headers['X-API-Secret']=secret
 }else headers.Authorization=method==='basic'?'Basic '+Buffer.from(key+':'+secret).toString('base64'):'Bearer '+key
 return headers
}
export async function download(site){
 const u=new URL(site.endpoint)
 const addresses=await resolve4(u.hostname)
 requireOK(addresses.length&&addresses.every(publicAddress))
 // Pin the validated IPv4 address. TLS still verifies the original hostname.
 return new Promise((resolve,reject)=>{
  const req=request({hostname:addresses[0],servername:u.hostname,port:443,path:u.pathname+u.search,method:'GET',
   headers:{Host:u.hostname,...headersFor(site)},agent:false,signal:AbortSignal.timeout(9000)},res=>{
   res.on('error',reject)
   if(res.statusCode===401||res.statusCode===403){
    res.destroy()
    return reject(Error('siteAuth'))
   }
   if(res.statusCode===429||res.statusCode===404||res.statusCode>=300&&res.statusCode<400){
    res.destroy()
    return reject(Error(res.statusCode===429?'remoteLimit':res.statusCode===404?'notFound':'redirect'))
   }
   if(res.statusCode!==200||!/^application\/(?:[\w.-]+\+)?json\b/i.test(res.headers['content-type']||'')){
    res.destroy()
    return reject(Error('notJson'))
   }
   let size=0
   const chunks=[]
   res.on('data',chunk=>{
    size+=chunk.length
    if(size>1048576)return res.destroy(Error('size'))
    chunks.push(chunk)
   })
   res.on('end',()=>{
    try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}
    catch{reject(Error('format'))}
   })
  })
  req.on('error',reject)
  req.end()
 })
}
import {productCodes} from './product-codes.mjs'
const states=['paid','processing','shipped','delivered','cancel_requested','canceled','return_requested','returned','exchange_requested','exchanged','pending_payment','confirming','refund_pending','refunded','expired']
function str(s,optional=false){
 if(optional&&s==null)return ''
 requireOK(typeof s==='string'&&s.length<=300&&(optional||s.trim()))
 return s.trim()
}
const targetFields=new Set('list order_number date total_amount status customer_name customer_phone recipient_name recipient_phone postal_code shipping_address delivery_note tracking_number courier items product sku product_id quantity color option size'.split(' '))
function validateMapping(mapping){
 requireOK(mapping&&typeof mapping==='object'&&!Array.isArray(mapping))
 for(const [field,path] of Object.entries(mapping)){
  if(field==='statuses'){
   requireOK(path&&typeof path==='object'&&!Array.isArray(path)&&Object.values(path).every(v=>states.includes(v)))
  }else{
   requireOK(targetFields.has(field)&&typeof path==='string'&&path.length<=120&&path.split('.').every(k=>k&& !['__proto__','constructor','prototype'].includes(k)))
  }
 }
}
function readField(row,path){
 for(const key of path.split('.')){
  if(!row||typeof row!=='object'||!Object.hasOwn(row,key))return undefined
  row=row[key]
 }
 return row
}
function mapOrder(row,m){
 const lineKeys=['product','sku','product_id','quantity','color','option','size']
 const fields=(source,keys)=>Object.fromEntries(keys.map(k=>[k,readField(source,m[k]||k)]))
 const line=item=>{
  const part=fields(item,lineKeys)
  if(typeof part.quantity==='string'&&/^\d+$/.test(part.quantity))part.quantity=Number(part.quantity)
  return part
 }
 const out=fields(row,[...targetFields].filter(k=>k!=='list'&&!lineKeys.includes(k)))
 if(out.items!=null){
  requireOK(Array.isArray(out.items)&&out.items.length<=50)
  out.items=out.items.map(line)
 }else Object.assign(out,line(row))
 if(Number.isSafeInteger(out.order_number))out.order_number=String(out.order_number)
 if(typeof out.total_amount==='string'&&/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(out.total_amount))out.total_amount=Number(out.total_amount.replaceAll(',',''))
 if(typeof out.date==='string'&&/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?$/.test(out.date)){
  const local=out.date.replace(' ','T')
  const d=new Date(/Z|[+-]\d\d:\d\d$/.test(local)?local:local+'+09:00')
  out.date=new Date(d.getTime()+32400000).toISOString().slice(0,10)
 }
 if(m.statuses&&Object.hasOwn(m.statuses,out.status))out.status=m.statuses[out.status]
 else if(typeof out.status==='string'){
  const s=out.status.trim().toLowerCase().replace(/[ -]+/g,'_')
  const aliases=new Map([['결제완료','paid'],['배송준비중','processing'],['배송중','shipped'],['배송완료','delivered'],['취소완료','canceled'],['반품완료','returned'],['환불완료','refunded'],['취소요청','cancel_requested'],['반품요청','return_requested'],['환불대기','refund_pending']])
  out.status=aliases.get(s.replaceAll('_',''))||s
 }
 return out
}
export function normalize(data,mapping){
 if(mapping)validateMapping(mapping)
 const list=mapping?.list?readField(data,mapping.list):Array.isArray(data)?data:data?.orders
 requireOK(Array.isArray(list)&&list.length<=100&&!data.next&&!data.next_cursor&&!data.has_more)
 const ids=new Set()
 return list.map(raw=>{
  const o=mapping?mapOrder(raw,mapping):raw
  const num=str(o.order_number),date=str(o.date),price=o.total_amount
  const source=o.items??[o]
  requireOK(Array.isArray(source)&&source.length>0&&source.length<=50)
  const items=source.map(item=>{
   const qty=item.quantity??1
   requireOK(Number.isSafeInteger(qty)&&qty>0&&qty<=99999)
   return {...productCodes(item.sku||item.product_sku||item.product_code,item.product_id),product:str(item.product),size:str(item.size,true),option:[str(item.color,true),str(item.option,true)].filter(Boolean).join(' · '),qty}
  })
  const qty=items.reduce((n,x)=>n+x.qty,0)
  const status=states.indexOf(o.status==='cancelled'?'canceled':o.status)
  requireOK(!ids.has(num)&&status>=0&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&new Date(date).toISOString().slice(0,10)===date)
  requireOK(Number.isSafeInteger(qty)&&qty>0&&qty<=99999&&Number.isSafeInteger(price)&&price>=0&&price<=999999999999)
  ids.add(num)
  const carrier=str(o.courier,true)
  const phone=str(o.customer_phone,true)
  const shipping={}
  for(const [key,field] of Object.entries({recipient_name:"recipient",recipient_phone:"recipientPhone",postal_code:"postal",shipping_address:"address",delivery_note:"deliveryNote"})){
   if(o[key])shipping[field]=str(o[key])
  }
  return {num,date,items,...shipping,...(/^[+0-9() -]{8,24}$/.test(phone)?{phone}:{}),product:items.map(x=>x.product).join(' / '),person:str(o.customer_name),option:items.map(x=>[x.option,x.size].filter(Boolean).join(' ')).join(' / '),qty,price,status,
   tracking:str(o.tracking_number,true),carrier:String(Math.max(0,['','CJ대한통운','한진택배','롯데택배','우체국택배','로젠택배','기타'].indexOf(carrier)))}
 })
}

// Only return a bounded set of field paths. Do not expose sample values.
export function fieldPaths(data){
 const fields=[],arrays=[]
 let budget=150
 function scan(obj,prefix,depth){
  if(!obj||typeof obj!=='object'||depth>6||budget<=0)return
  if(Array.isArray(obj)){
   arrays.push(prefix)
   if(obj.length&&!Array.isArray(obj[0]))scan(obj[0],prefix?prefix+'[].':'',depth+1)
   return
  }
  for(const key of Object.keys(obj)){
   if(--budget<0)break
   if(!/^[a-zA-Z가-힣_][a-zA-Z가-힣0-9_-]{0,48}$/.test(key)||/^(constructor|prototype|__proto__)$|password|secret|token|api_?key/i.test(key))continue
   const path=prefix+(prefix&&!prefix.endsWith('.')?'.':'')+key
   if(path.length>120)continue
   if(obj[key]&&typeof obj[key]==='object')scan(obj[key],path,depth+1)
   else fields.push(path)
  }
 }
 scan(data,'',0)
 return {fields,arrays}
}
// Detect only known order fields. Never include customer values in a test response.
export function suggestMapping(data){
 const mapping={}
 let list=Array.isArray(data)?data:data?.orders
 if(!Array.isArray(list)){
  const paths=['data.orders','data.results','data.list','data.content','data.items','result.orders','result.list','response.orders','data','results','orderList','order_list','records','content','list'].filter(path=>Array.isArray(readField(data,path)))
  requireOK(paths.length===1)
  mapping.list=paths[0]
  list=readField(data,paths[0])
 }
 requireOK(list.length<=100)
 const choose=(source,key,paths)=>{
  if(!source.length||source.some(o=>readField(o,key)!=null))return
  const choices=paths.filter(p=>source.every(o=>readField(o,p)!=null))
  if(key==='order_number'&&choices.length>1&&choices.includes('id'))choices.splice(choices.indexOf('id'),1)
  requireOK(choices.length<=1)
  if(choices.length)mapping[key]=choices[0]
 }
 choose(list,'order_number',['orderNumber','order_id','orderId','number','id','주문번호'])
 choose(list,'date',['order_date','orderDate','orderedAt','date_created','created_at','createdAt','주문일','주문일시'])
 choose(list,'customer_name',['customerName','customer.name','buyer.name','buyer_name','주문자'])
 choose(list,'total_amount',['totalAmount','amount','total','total_price','paymentAmount','totalPaymentAmount','결제금액'])
 choose(list,'customer_phone',['customer.phone','buyer.phone','customerPhone','주문자연락처'])
 choose(list,'tracking_number',['trackingNumber','tracking_no','invoiceNumber','송장번호'])
 choose(list,'status',['order_status','orderStatus','state','주문상태'])
 choose(list,'items',['line_items','orderItems','order_items','lineItems','products'])
 const itemKey=mapping.items||'items'
 const lines=list.flatMap(o=>{
  const items=readField(o,itemKey)
  if(items==null)return [o]
  requireOK(Array.isArray(items)&&items.length<=50)
  return items
 })
 choose(lines,'product',['productName','product_name','title','상품명',...(mapping.items||list.some(o=>Array.isArray(o?.items))?['name']:[])])
 for(const alias of ['product_sku','product_code','productCode','품번','상품코드']){
  if(lines.length&&lines.every(x=>x.sku==null&&x[alias]!=null)){mapping.sku=alias;break}
 }
 choose(lines,'quantity',['qty','count','수량'])
 return mapping
}
