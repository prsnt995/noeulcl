
import {productCodes} from './lib/product-codes.mjs'
import {wingJson} from './lib/wing-claims.mjs'
import {sellerRequest} from './lib/market-transport.mjs'
import {createHmac} from 'node:crypto'
import {naver as fetchNaver} from './naver.mjs'
export {naver,naverRow} from './naver.mjs'
const env=process.env
const wingDay=t=>new Date(t+32400000).toISOString().slice(0,10)+'%2B09:00'
async function json(url,init){
 const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r.json()
}
const stores=new Map()
setInterval(()=>{for(const [sid,v] of stores)if(v.until<=Date.now())stores.delete(sid)},60000).unref()
const states={ACCEPT:0,INSTRUCT:1,DEPARTURE:2,DELIVERING:2,FINAL_DELIVERY:3,NONE_TRACKING:2}
export function coupangRow(s){
 if(!s.shipmentBoxId||!s.orderItems?.length||states[s.status]==null)throw Error()
 const items=s.orderItems
 const phone=String(s.receiver?.safeNumber||s.receiver?.receiverNumber||'').trim()
 const lines=items.map(x=>({...productCodes(x.externalVendorSku,x.sellerProductId,x.vendorItemId),product:String(x.productName||x.vendorItemName||''),option:String(x.vendorItemName||''),qty:Number(x.shippingCount)}))
 if(lines.some(x=>!x.product||!Number.isSafeInteger(x.qty)||x.qty<1))throw Error()
 return {channel:1,items:lines,orderNumber:String(s.orderId||s.shipmentBoxId),...(/^[+0-9() -]{8,24}$/.test(phone)?{phone}:{}),num:String(s.shipmentBoxId),date:s.orderedAt.slice(0,10),product:items.map(x=>x.vendorItemName||x.productName).join(' / '),option:String(s.orderId),tracking:s.invoiceNumber||'',qty:items.reduce((n,x)=>n+Number(x.shippingCount),0),price:items.reduce((n,x)=>n+Number(x.orderPrice),0),person:s.orderer?.name||'쿠팡',status:states[s.status]}
}
export async function coupang(credentials=env){
 const path='/v2/providers/openapi/apis/api/v5/vendors/'+encodeURIComponent(credentials.COUPANG_VENDOR_ID)+'/ordersheets'
 // Use the exact KR day format for both the HMAC input and the request URL.
 const rows=[],now=Date.now()
 const period='createdAtFrom='+wingDay(now-6*86400000)+'&createdAtTo='+wingDay(now)
 for(const status of Object.keys(states)){
 let nextToken
 for(let i=0;i<100;i++){
 const q=period+'&maxPerPage=50&status='+status+(nextToken?'&nextToken='+encodeURIComponent(nextToken):'')
 const date=new Date().toISOString().slice(2,19).replace(/[-:]/g,'')+'Z'
 const sig=createHmac('sha256',credentials.COUPANG_SECRET_KEY).update(date+'GET'+path+q).digest('hex')
 const Authorization='CEA algorithm=HmacSHA256, access-key='+credentials.COUPANG_ACCESS_KEY+', signed-date='+date+', signature='+sig
 const response=await sellerRequest('https://api-gateway.coupang.com'+path+'?'+q,{headers:{Authorization}})
 if(!response.ok){
  // Only forward fixed categories. Remote diagnostics may contain account details.
  const detail=await response.json().catch(()=>null)
  const message=typeof detail?.message==='string'?detail.message.slice(0,220):''
  const reason=response.status===400&&/invalid vendor|vendor.?id/i.test(message)?'coupangVendor':
   response.status===429?'remoteLimit':
   response.status===403&&/not allowed ip|ip (?:is )?not allowed/i.test(message)?'coupangIp':
   response.status===403?'coupangDenied':
   response.status===401&&/signature|signed-date/i.test(message)?'coupangSignature':
   response.status===401?'coupangAuth':
   response.status===400?'coupangQuery':'coupangRead'
  throw Object.assign(Error('HTTP '+response.status),{marketCode:reason})
 }
 const r=await wingJson(response).catch(()=>null)
 if(!Array.isArray(r?.data)||(r.code!=null&&String(r.code)!=='200'))throw Error('coupangData')
 rows.push(...r.data.map(coupangRow))
 nextToken=r.nextToken
 if(!nextToken)break
 if(i===99)throw Error()
 }
 }
 return rows
}
export async function sync(req,res,project,key,origin='http://127.0.0.1:5189'){
 const send=(code,data)=>res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
 if(req.method!=='POST'||req.headers.origin!==origin||!req.headers.authorization?.startsWith('Bearer '))return send(403,{})

 try{
 const u=await json(project+'/auth/v1/user',{headers:{apikey:key,Authorization:req.headers.authorization}})
 if(!u.id)return send(403,{})
 const session=JSON.parse(Buffer.from(req.headers.authorization.split('.')[1],'base64url')).session_id
 if(!session)return send(403,{})
 const sid=u.id+':'+session
 if(req.url!=='/naver/disconnect'&&await json(project+'/rest/v1/rpc/cl_can_use',{method:'POST',headers:{apikey:key,Authorization:req.headers.authorization,'Content-Type':'application/json'},body:'{}'})!==true)return send(403,{})
 const owner=u.id===env.NOEUL_OWNER_ID
 if(req.url==='/naver/disconnect'){
 stores.delete(sid)
 return send(200,[{status:'연결 해제'}])
 }
 let store=stores.get(sid)
 if(store?.until<=Date.now()){stores.delete(sid);store=null}
 if(req.url==='/naver/connect'){
 let raw=''
 for await(const chunk of req){raw+=chunk;if(raw.length>2048)return send(400,{})}
 const {client_id,secret}=JSON.parse(raw)
 if(typeof client_id!=='string'||!client_id.trim()||typeof secret!=='string'||!/^\$2[aby]\$(0[4-9]|1[0-2])\$[./A-Za-z0-9]{22}$/.test(secret))return send(200,[{status:'애플리케이션 ID와 시크릿을 확인하세요'}])
 store={client_id:client_id.trim(),secret,until:Date.now()+8*3600000}
 }
 if(!store&&owner&&env.NAVER_CLIENT_ID&&env.NAVER_CLIENT_SECRET)store={client_id:env.NAVER_CLIENT_ID,secret:env.NAVER_CLIENT_SECRET}
 const run=async(enabled,fn)=>{
 if(!enabled)return {status:'API 키 필요'}
 try{
 const rows=await fn()
 if(rows.some(r=>!r.product||!Number.isFinite(r.price)||!Number.isInteger(r.qty)||r.qty<1))return {status:'상품명·금액·수량 확인 필요'}
 return {status:'조회 완료 '+rows.length+'건',rows}
 }catch(e){return {status:e.safeStatus|| (e.message==='HTTP 401'||e.message==='HTTP 403'?'API 권한 및 허용 IP 확인':'조회 실패 · API 설정 확인')} }
 }
 const result=await run(store,()=>fetchNaver(store))
 if(req.url==='/naver/connect'){
 if(result.rows||store.token)stores.set(sid,store)
 return send(200,[result])
 }
 return send(200,[result,await run(owner&&env.COUPANG_VENDOR_ID&&env.COUPANG_ACCESS_KEY&&env.COUPANG_SECRET_KEY,coupang)])
 }catch{return send(502,{})}
}
