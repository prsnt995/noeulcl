import {randomUUID} from 'node:crypto'
import {seal,unseal} from './sites.mjs'

// Only NoeulCL settings are checked here. No parcel or login request is sent to a carrier.
const limits={contract:100,partner:100,sender:30,senderPhone:20,from:100,returnAddress:150}
const text=v=>typeof v==='string'?v.trim():''
function verify(ok,code='invalid'){if(!ok)throw Error(code)}
const ownerFor=id=>'noeulcl:courier:v1:'+id+':cj'
const codeFor=cfg=>JSON.stringify([cfg.contract,cfg.partner])
function readDispatch(settings){
 const dispatch=settings.dispatch||{}
 const fields=Object.fromEntries(Object.keys(limits).map(key=>[key,text(dispatch[key])]))
 const carrier=Number(dispatch.carrier)
 return {...fields,carrier:Number.isInteger(carrier)&&carrier>=1&&carrier<=6?carrier:1,fee:String(dispatch.fee||'0')}
}
function validate(fields){
 verify(fields&&typeof fields==='object'&&!Array.isArray(fields))
 verify(Number.isInteger(fields.carrier)&&fields.carrier>=1&&fields.carrier<=6)
 verify(typeof fields.fee==='string'&&/^\d{1,9}$/.test(fields.fee))
 for(const [name,max] of Object.entries(limits)){
  verify(typeof fields[name]==='string'&&fields[name].length<=max&&!/[\u0000-\u001f\u007f]/.test(fields[name]))
 }
 const result=readDispatch({dispatch:fields})
 verify(!result.senderPhone||/^[+()\d .-]{7,20}$/.test(result.senderPhone))
 return result
}
function credential(value){
 verify(typeof value==='string'&&/^[!-~]{1,768}$/.test(value),'invalidKey')
 return value
}
function inspect(settings,userId,key){
 const dispatch=readDispatch(settings)
 const record=settings.cjCredentials
 let keyState='empty'
 if(record){
  keyState='unreadable'
  try{
   const data=unseal(record.token,ownerFor(userId),key)
   credential(data.access)
   if(data.secret)credential(data.secret)
   keyState=data.contract===codeFor(dispatch)?'stored':'changed'
  }catch{}
 }
 return {dispatch,keyState,revision:settings.revision??null,
  connected:false,automaticPrint:false,booking:false,
  senderReady:Boolean(dispatch.sender&&dispatch.senderPhone&&dispatch.from),
  returnReady:Boolean(dispatch.returnAddress),contractReady:Boolean(dispatch.contract)}
}
function change(settings,body,userId,key){
 const {operation}=body
 verify(body.revision===(settings.revision??null),'conflict')
 const next={...settings,revision:randomUUID()}
 if(operation==='remove'){
  verify(settings.cjCredentials&&body.confirm===true)
  delete next.cjCredentials
  return next
 }
 verify(operation==='save')
 const dispatch=validate(body.dispatch)
 next.dispatch={...settings.dispatch,...dispatch,carrier:String(dispatch.carrier)}
 if(body.credentials!=null){
  verify(dispatch.carrier===1&&dispatch.contract,'needContract')
  if(settings.cjCredentials)verify(body.replace===true,'confirmReplace')
  const access=credential(body.credentials.access)
  const secret=body.credentials.secret===''?'':credential(body.credentials.secret)
  const token=seal({access,secret,contract:codeFor(dispatch)},ownerFor(userId),key)
  verify(token.length<4096,'invalidKey')
  next.cjCredentials={token}
  verify(inspect(next,userId,key).keyState==='stored','storage')
 }else if(settings.cjCredentials){
  verify(codeFor(readDispatch(settings))===codeFor(dispatch),'contractLocked')
 }
 return next
}

export async function courierSetup({user,body,key,url,apikey,auth},res){
 const fail=(status,error)=>res.status(status).json({error})
 try{
  verify(['read','check','save','remove'].includes(body.operation))
  const endpoint=new URL('/rest/v1/order_preferences',url)
  endpoint.searchParams.set('select','settings')
  endpoint.searchParams.set('owner_id','eq.'+user.id)
  const init={headers:{apikey,Authorization:auth},redirect:'error',cache:'no-store'}
  const saved=await fetch(endpoint,{...init,signal:AbortSignal.timeout(7000)})
  verify(saved.ok,'storage')
  const rows=await saved.json()
  verify(Array.isArray(rows)&&rows.length<=1,'storage')
  const settings=rows[0]?.settings??{}
  if(body.operation==='read'||body.operation==='check')return res.status(200).json(inspect(settings,user.id,key))
  const next=change(settings,body,user.id,key)
  const existing=rows.length===1
  if(existing){
   if(settings.revision!=null)verify(typeof settings.revision==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(settings.revision),'conflict')
   endpoint.searchParams.set('settings->>revision',settings.revision==null?'is.null':'eq.'+settings.revision)
  }else endpoint.searchParams.delete('owner_id')
  // Match the preference writer used by the dashboard. A racing update must never be overwritten.
  const write=await fetch(endpoint,{...init,signal:AbortSignal.timeout(8000),
   method:existing?'PATCH':'POST',headers:{...init.headers,'Content-Type':'application/json',Prefer:'return=representation'},
   body:JSON.stringify(existing?{settings:next}:{owner_id:user.id,settings:next})})
  verify(write.ok,write.status===409?'conflict':'storage')
  const result=await write.json()
  verify(result?.length===1&&result[0]?.settings?.revision===next.revision,'conflict')
  return res.status(200).json(inspect(result[0].settings,user.id,key))
 }catch(e){
  if(e.message==='conflict')return fail(409,'conflict')
  if(['invalid','invalidKey','needContract','contractLocked','confirmReplace'].includes(e.message))return fail(400,e.message)
  return fail(503,'storage')
 }
}
