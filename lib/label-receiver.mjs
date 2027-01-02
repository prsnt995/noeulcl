import {readyToPack} from '../scope.mjs'
import {zigzagDelivery} from './zigzag.mjs'
import {naverDelivery} from '../naver.mjs'
import {wingOrderSheet} from './wing-claims.mjs'
import {coupangRow} from '../markets.mjs'

const check=value=>{if(!value)throw Error('verifyOrder')}
export function wingDelivery(sheet){
 const r=sheet.receiver
 check(r&&['ACCEPT','INSTRUCT'].includes(sheet.status))
 return {row:coupangRow(sheet),recipient:r.name,recipientPhone:r.safeNumber||r.receiverNumber,
  postal:r.postCode,address:r.addr1,addressDetail:r.addr2,deliveryNote:sheet.parcelPrintMessage}
}

// No local edits, claims or credentials are included in the result. Never cache recipient data.
export function verifiedReceiver(order,data){
 const {row}=data
 check([0,1].includes(row.status)&&!row.marketClaims?.some(c=>c.pending))
 for(const field of ['orderNumber','num','product','price','qty'])check(row[field]===order[field])
 check(!row.tracking||row.tracking===order.tracking)
 const result={}
 for(const [key,max] of Object.entries({recipient:100,recipientPhone:48,postal:24,address:350,addressDetail:250,deliveryNote:500})){
  const value=data[key]
  if(value==null)continue
  check(typeof value==='string'&&value.length<=max)
  result[key]=value.trim()
 }
 check(result.recipient||result.address)
 return result
}

export async function labelReceiver({body,user,site,provider,url,apikey,auth}){
 const {id,version,channel,connectionId}=body
 check(typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id)&&Number.isSafeInteger(version)&&version>=1)
 const target=new URL('/rest/v1/orders',url)
 target.searchParams.set('select','payload')
 for(const [key,value] of Object.entries({id,owner_id:user.id,version}))target.searchParams.set(key,'eq.'+value)
 const response=await fetch(target,{headers:{apikey,Authorization:auth},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)})
 check(response.ok)
 const records=await response.json()
 check(records?.length===1)
 const order=records[0].payload
 check(order?.id===id&&order.version===version&&order.channel===channel&&order.imported===true&&readyToPack(order))
 check(connectionId&&order.claimConnection===connectionId&&order.orderNumber&&order.num&&!order.naverAttempt)
 // An address label is available for any carrier. This read cannot issue a waybill.
 let delivery
 if(provider===3)delivery=await zigzagDelivery(site,order)
 else if(provider===0)delivery=await naverDelivery(site,order)
 else if(provider===1)delivery=wingDelivery(await wingOrderSheet(site,order.num))
 else throw Error('unsupported')
 return verifiedReceiver(order,delivery)
}
