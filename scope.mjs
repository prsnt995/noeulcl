export const sellerChannels=Object.freeze([0,1,3])
export function connectionHealth(saved,state={},now=Date.now()){
 if(!saved)return ['off','미연결']
 if(state.phase==='busy')return ['wait','자동 확인 중']
 if(state.phase==='queued')return ['wait','확인 대기']
 if(state.phase==='failed')return ['off','동기화 실패']
 if(state.phase==='ok'&&now>=state.at&&now-state.at<360000)return ['ok','연결 정상']
 return ['wait','자동 확인 대기']
}

export function withConnection(prefs,target,entry,previous){
 if(!entry?.token||!entry.connectionId||!Number.isSafeInteger(target)||!sellerChannels.includes(target)&&target!==5&&target<6)throw Error('Invalid connection')
 const sites={...prefs.sites,[target]:true}
 if(target<6){
  if(prefs.sellers?.[target]?.token)throw Error('Already connected')
  return {...prefs,sellers:{...prefs.sellers,[target]:entry},sites}
 }
 const websites=[...(prefs.websites||[])]
 if(target-6>websites.length||websites[target-6]!==previous)throw Error('Connection changed')
 websites[target-6]=entry
 return {...prefs,websites,sites}
}

// "today" is the dashboard's Korean calendar date. Price is the order total.
export function salesSeries(orders,today,period){
 const monthly=period===12
 const buckets=new Map()
 for(let i=period-1;i>=0;i--){
  const d=new Date(today+'T00:00:00Z')
  if(monthly)d.setUTCMonth(d.getUTCMonth()-i,1)
  else d.setUTCDate(d.getUTCDate()-i)
  const date=d.toISOString().slice(0,monthly?7:10)
  buckets.set(date,{date,value:0,count:0})
 }
 for(const o of orders){
  if(o.mode!==1||![0,1,2,3,8,9].includes(o.status)||!o.date||o.date>today)continue
  const bucket=buckets.get(monthly?String(o.date).slice(0,7):o.date)
  const amount=Number(o.price)
  if(!bucket||!Number.isFinite(amount)||amount<0)continue
  bucket.value+=amount
  bucket.count++
 }
 return [...buckets.values()]
}

export function isNoeulProduction(origin){
 return origin==='https://www.noeulcl.com'||origin==='https://noeulcl.vercel.app'
}

export function channelScope(channels,orders,area,prefs,mode,selected){
 const available=channels.map((_,i)=>i).filter(i=>{
 if(area==='demo'&&i<6)return true
 if(prefs.sites?.[i]!==undefined)return prefs.sites[i]===true
 return area==='demo'||orders.some(o=>o.channel===i&&(area==='local'||o.imported===true))
 })
 const tab=available.includes(selected)?selected:-1
 const visible=orders.filter(o=>available.includes(o.channel)&&(!mode||o.mode===mode))
 const scoped=visible.filter(o=>tab===-1||o.channel===tab)
 return {available,tab,visible,scoped}
}

// Dashboard records only. No seller API or payment is triggered.
export function claimActions(order){
 const s=order.status
 if([0,1,10,11].includes(s))return [4]
 if([2,3,9].includes(s))return [6,8]
 if([4,6,8].includes(s))return [s+1,...(order.claim?.pending&&order.claim.action===s?[-1]:[])]
 if([5,7].includes(s))return [12]
 if(s===12)return [13]
 return []
}

export function recordClaim(order,action,input,stamp){
 if(!claimActions(order).includes(action))throw Error('현재 상태에서는 처리할 수 없습니다.')
 const reason=input.reason.trim(),replacement=(input.replacement||'').trim()
 if(!reason)throw Error('처리 사유를 입력하세요.')
 if(action===8&&!replacement)throw Error('교환할 상품 또는 옵션을 입력하세요.')
 const pending=[4,6,8].includes(action)
 const status=action===-1?order.claim.previous:action
 const claim={previous:order.status,pending,reason,replacement:action===9?order.claim?.replacement||replacement:replacement,
  tracking:(input.tracking||'').trim(),stamp,action}
 return {...order,status,claim}
}

export function mergedStatus(old,incoming){
 if(!old)return incoming
 if([13,14].includes(incoming))return incoming
 if(incoming===5&&![12,13].includes(old.status))return incoming
 if(old.claim&&old.claim.action!==-1&&old.status===old.claim.action){
  if([4,6,8,12].includes(old.status)&&incoming===old.status+1)return incoming
  if(incoming===12&&[4,5,6,7].includes(old.status))return incoming
  return old.status
 }
 return old.channel!==0&&old.status>=4&&old.status<=9&&incoming<4?old.status:incoming
}

export function orderLines(o){
 if(Array.isArray(o.items)&&o.items.length)return o.items
 const products=String(o.product||'').split(' / ')
 const opts=String(o.option||'').split(' / ')
 if(o.channel===5&&o.imported&&products.length===opts.length&&opts.every(x=>/\d+개$/.test(x))){
  const lines=products.map((product,i)=>({product,option:opts[i].replace(/\s*\d+개$/,'').trim(),qty:Number(opts[i].match(/(\d+)개$/)[1])}))
  if(lines.reduce((n,x)=>n+x.qty,0)===o.qty)return lines
 }
 return [{product:o.product,option:o.option,size:o.size,qty:o.qty,...(o.sku?{sku:o.sku}:{}),...(o.productId?{productId:o.productId}:{}),...(o.variantId?{variantId:o.variantId}:{})}]
}
export function maskedPhone(value){
 const digits=String(value||'').replace(/\D/g,'')
 return digits.length>=8?'•••-••••-'+digits.slice(-4):'미제공'
}

export function variantKey(channel,line){
 return JSON.stringify([channel,line.product,line.option,line.size].map(v=>String(v??'').trim()))
}
export function availableStock(stock,orders){
 const balances=new Map(stock.map(item=>[item.sku,item.units]))
 for(const order of orders)for(const part of order.fulfillment?.parts||[]){
  if(balances.has(part.sku))balances.set(part.sku,balances.get(part.sku)-part.qty)
 }
 return balances
}
export function planDispatch(selected,orders,inventory){
 const balances=availableStock(inventory,orders)
 const mappings=new Map(inventory.flatMap(s=>s.keys.map(k=>[k,s.sku])))
 const used=new Set(orders.filter(o=>o.fulfillment).map(o=>o.carrier+':'+o.tracking))
 return selected.map(({order,carrier,tracking})=>{
  const parts=[],needed=new Map()
  if(order.mode!==1||![0,1].includes(order.status)||order.fulfillment||order.marketClaims?.some(c=>c.pending))throw Error('출고 대상이 아닙니다.')
  if(!+carrier||!tracking.trim())throw Error('택배사와 송장번호를 입력하세요.')
  const ref=carrier+':'+tracking.trim()
  if(used.has(ref))throw Error('이미 사용한 송장번호입니다.')
  used.add(ref)
  for(const line of orderLines(order)){
   const sku=mappings.get(variantKey(order.channel,line))
   if(!sku)throw Error('상품 매칭 필요 · '+order.num)
   if(!Number.isSafeInteger(line.qty)||line.qty<1)throw Error('수량 확인 필요')
   needed.set(sku,(needed.get(sku)||0)+line.qty)
  }
  for(const [sku,qty] of needed){
   if(balances.get(sku)<qty)throw Error('재고 부족 · '+sku)
   balances.set(sku,balances.get(sku)-qty)
   parts.push({sku,qty})
  }
  return {...order,status:2,carrier,tracking:tracking.trim(),fulfillment:{parts,sent:false}}
 })
}

// The check button always remains available. Limit unattended Wing activation retries.
export function wingRetryDue(entry,last,now){
 if(!entry?.awaitingWing)return true
 const since=Date.parse(entry.savedAt)
 return now>=since&&now-since<48*3600000&&now-Math.max(since,last??0)>=1800000
}

// Limit concurrent reads, never the number of stores. Custom websites stay
// sequential and every saved connection gets its turn before a repeat.
export function nextSyncBatch(indexes,lastAttempt,now,provider=i=>i){
 const first=nextSyncChannel(indexes,lastAttempt,now)
 if(first===undefined)return []
 const hosted=i=>sellerChannels.includes(provider(i))||i===5
 if(!hosted(first))return [first]
 const group=[first]
 const remaining=indexes.filter(i=>i!==first&&hosted(i))
 while(group.length<4){
  const next=nextSyncChannel(remaining,lastAttempt,now)
  if(next===undefined)break
  group.push(next)
  remaining.splice(remaining.indexOf(next),1)
 }
 return group
}
export function storeOverview(active,visible){
 return [...new Set([...active,...visible])]
}
export function orderedWrites(){
 let tail=Promise.resolve()
 return run=>{
  const result=tail.then(run)
  tail=result.catch(()=>{})
  return result
 }
}
export function nextSyncChannel(indexes,lastAttempt,now){
 let oldest=Infinity,selected
 for(const i of indexes){
  const time=lastAttempt.get(i)??-Infinity
  if(time<oldest&&now-time>=300000){selected=i;oldest=time}
 }
 return selected
}

export function cjNumber(value){
 const digits=String(value??'').replace(/[-\s]/g,'')
 return /^\d{10,12}$/.test(digits)?digits:''
}
export function cjLink(value){
 const number=cjNumber(value)
 return number?'https://www.cjlogistics.com/ko/tool/parcel/tracking?gnbInvcNo='+number:''
}
export function matchCjLabels(text,orders,channel){
 const lines=text.trim().split(/\r?\n/).filter(x=>x.trim())
 const used=new Set(orders.filter(o=>+o.carrier===1).map(o=>cjNumber(o.tracking)).filter(Boolean))
 const ids=new Set(),changes=[]
 for(const [i,line] of lines.entries()){
  const parts=line.split(/\t|,/).map(s=>s.trim().replace(/^"(.*)"$/,'$1').trim())
  if(i===0&&/^(상품주문번호|주문번호)$/.test(parts[0])&&/^(운송장번호|송장번호)$/.test(parts[1])&&parts.length===2)continue
  const tracking=cjNumber(parts[1])
  const fail=reason=>{throw Error((i+1)+'행 · '+reason)}
  if(parts.length!==2||!parts[0]||!tracking)fail('주문번호와 CJ 송장번호 두 열을 확인하세요.')
  const matches=orders.filter(o=>o.mode===1&&o.channel===channel&&String(o.num)===parts[0])
  if(matches.length!==1)fail('선택한 판매처에 일치하는 주문이 없습니다.')
  const o=matches[0]
  if(o.fulfillment||![0,1].includes(o.status)||o.tracking||ids.has(o.id))fail('이미 등록된 주문이거나 출고 대기 주문이 아닙니다.')
  if(used.has(tracking))fail('이미 사용한 CJ 송장번호입니다.')
  ids.add(o.id)
  used.add(tracking)
  changes.push({...o,carrier:'1',tracking})
 }
 if(!changes.length)throw Error('등록할 주문이 없습니다.')
 return changes
}

export function suggestSiteName(value,used){
 let host
 try{host=new URL(value).hostname.replace(/^www\./,'')}catch{return ''}
 if(!host)return ''
 const names=new Set(used.map(s=>s.toLowerCase()))
 let suffix=''
 for(let i=2;names.has((host.slice(0,32-suffix.length)+suffix).toLowerCase());i++)suffix=' '+i
 return host.slice(0,32-suffix.length)+suffix
}

export function validQuery(u){
 for(const [k,v] of u.searchParams){
  if(!(/^(limit|per_page|page_size|pageSize|status|order|orderby|sort|from|to|after|before|date_from|date_to|created_at_min|created_at_max|updated_at_min|updated_at_max|format|fields|include|expand)$/.test(k)&&/^[a-zA-Z0-9_.,:+-]{1,160}$/.test(v)))return false
  if(['limit','per_page','page_size','pageSize'].includes(k))if(!(/^([1-9]\d?|100)$/.test(v)))return false
 }
 return true
}

// The SDK still owns refresh, PKCE and session validation. Never persist a
// password, PKCE verifier or provider tokens in the remembered login.
export function createLoginStore(primary,tab,device,callback=false){
 const saved=primary+'-noeul-device'
 // An earlier tab can still hold its own session after another tab opts in.
 // Only coalesce matching identities. The SDK verifies the selected session
 // against the auth server before the dashboard loads.
 function owner(record){try{return JSON.parse(record)?.user?.id}catch{return null}}
 const existing=!callback&&device?.getItem(saved)
 const current=tab.getItem(primary)
 const same=existing&&owner(existing)&&owner(existing)===owner(current)
 let keep=Boolean(existing&&(!current||same))
 if(keep&&current)tab.removeItem(primary)
 let closed=false
 function minimal(raw){
  const data=JSON.parse(raw)
  if(!data?.user?.id||!data.access_token||!data.refresh_token)throw Error('Missing session')
  delete data.provider_token
  delete data.provider_refresh_token
  return JSON.stringify(data)
 }
 function end(){
  closed=true
  if(keep)device.removeItem(saved)
  tab.removeItem(primary)
  tab.removeItem(primary+'-code-verifier')
  tab.removeItem('noeulLogin')
  tab.removeItem('clRememberLogin')
  keep=false
 }
 return {
  saved,
  remembered:()=>keep&&!closed,
  storage:{
   getItem(name){
    if(name!==primary)return tab.getItem(name)
    if(closed)return null
    return keep?device.getItem(saved):tab.getItem(name)
   },
   setItem(name,value){
    if(name!==primary)return tab.setItem(name,value)
    if(closed)throw Error('Session closed')
    if(!keep)return tab.setItem(name,value)
    // A delayed refresh must not resurrect a login cleared in another tab.
    if(!device.getItem(saved))throw Error('Session ended')
    device.setItem(saved,minimal(value))
   },
   removeItem(name){
    if(name===primary&&keep){
     device.removeItem(saved)
     keep=false
    }
    tab.removeItem(name)
   }
  },
  remember(id){
   if(closed||!device||!id)throw Error('Login storage unavailable')
   if(keep)return
   const raw=tab.getItem(primary)
   if(!raw||JSON.parse(raw)?.user?.id!==id)throw Error('Login changed')
   const active=device.getItem(saved)
   if(active){
    if(owner(active)!==id)throw Error('Other login')
    tab.removeItem(primary)
    keep=true
    return
   }
   const value=minimal(raw)
   device.setItem(saved,value)
   if(device.getItem(saved)!==value)throw Error('Login storage unavailable')
   keep=true
   tab.removeItem(primary)
  },
  end,
  clearAfterRemoteLogout(){
   if(!keep)return false
   // The sender already removed its record. Do not erase a later login.
   keep=false
   end()
   return true
  }
 }
}

// Match on the seller's channel, order number AND original shipment. Never create
// a sale from a return-only response or guess which parcel belongs to the buyer.
export function linkWingClaims(rows,existing,channel,cases,partial,connectionId){
 const key=x=>JSON.stringify([x.orderNumber,x.num])
 const recent=new Map(rows.map(r=>[key(r),r]))
 const saved=new Map(existing.filter(o=>o.mode===1&&o.imported&&o.channel===channel&&
  (!o.claimConnection||o.claimConnection===connectionId)).map(o=>[key(o),o]))
 const bound=new Map(),unmatched=[]
 for(const c of cases){
  const k=key({orderNumber:c.orderNumber,num:c.box})
  if(!recent.has(k)&&!saved.has(k)){unmatched.push(c);continue}
  if(!recent.has(k)){
   let source
   try{source=JSON.parse(saved.get(k).snapshot)}catch{}
   if(!source||key(source)!==k||source.channel!==channel){unmatched.push(c);continue}
   recent.set(k,source)
  }
  if(!bound.has(k))bound.set(k,[])
  bound.get(k).push(c)
 }
 const merged=[]
 for(const [k,row] of recent){
  const all=bound.get(k)||[]
  const old=saved.get(k)
  const ids=new Set(all.map(c=>[c.id,c.line,c.type==='exchange'].join(':')))
  for(const prior of old?.marketClaims||[]){
   if(ids.has([prior.id,prior.line,prior.type==='exchange'].join(':')))continue
   // An omitted receipt isn't proof of rejection or a completed refund.
   if(prior.pending)all.push({...prior,actions:[],stale:true})
   else all.push(prior)
  }
  const marketClaims=all.map(c=>partial&&c.pending?{...c,actions:[],stale:true}:c)
   .sort((a,b)=>Number(b.pending)-Number(a.pending)||String(b.requested).localeCompare(String(a.requested))||String(a.id).localeCompare(String(b.id)))
  const baseStatus=row.baseStatus??row.status
  const open=marketClaims.find(c=>c.pending)
  const closed=marketClaims.find(c=>c.status!=null&&c.qty===row.qty)
  merged.push({...row,baseStatus,marketClaims,status:open?.status??closed?.status??baseStatus})
 }
 return {rows:merged,unmatched}
}
export function lineCodes(line,channel,stock=[]){
 const mapped=stock.find(s=>s.keys?.includes(variantKey(channel,line)))?.sku
 const sku=line.sku||mapped
 return [sku&&'품번 '+sku,line.productId&&'상품 ID '+line.productId,line.variantId&&'옵션 ID '+line.variantId].filter(Boolean)
}

// Shared by interactive and scheduled imports. Preserve local decisions and dispatch history.
export function mergeImport(old,row,alias=''){
 if(old&&!old.imported)return null
 const snapshot=JSON.stringify(row)
 if(old?.snapshot===snapshot)return null
 const n={id:crypto.randomUUID(),memo:'',url:'',carrier:'0',tracking:'',alias,...old,...row,mode:1,imported:true,snapshot}
 n.status=mergedStatus(old,row.status)
 if(!row.remainingNet)delete n.remainingNet
 if(row.marketClaims){
  if(row.marketClaims.some(c=>c.pending)||old?.marketClaims?.some(c=>c.pending)&&!old.claim?.pending)n.status=row.status
 }
 if(row.claimConnection&&old?.claimConnection&&row.claimConnection!==old.claimConnection){
  delete n.claimAttempts
  if(!row.marketClaims)delete n.marketClaims
 }
 if(row.claimConnection&&!row.items){
  for(const field of ['sku','productId','variantId'])if(!row[field])delete n[field]
 }
 if(old?.fulfillment){
  if(!row.tracking){n.tracking=old.tracking;n.carrier=old.carrier}
  if(old.status===2&&[0,1].includes(row.status))n.status=2
  if(row.tracking&&row.tracking===old.tracking&&[2,3].includes(row.status))n.fulfillment={...old.fulfillment,sent:true}
 }
 if(!row.carrier||row.carrier==='0')n.carrier=old?.carrier||'0'
 if(!row.marketClaims&&old?.claimConnection===row.claimConnection&&old?.marketClaims?.some(c=>c.pending)){
  n.marketClaims=old.marketClaims.map(c=>({...c,actions:[],stale:true}))
  n.status=old.status
 }
 if(old?.tracking&&!row.tracking)n.tracking=old.tracking
 if([0,1].includes(n.status)&&(!old||[10,11].includes(old.status))&&!old?.alertAt)n.alertAt=Date.now()
 return n
}

export function costKey(channel,line){
 // Include the store and the option to keep different sellers' costs separate.
 return JSON.stringify([channel,line.sku||'',line.productId||'',line.variantId||'',variantKey(channel,line)])
}
export function profitReport(records,settings={},start='',end='9999-12-31'){
 const report={sales:0,cost:0,fees:0,shipping:0,net:0,profit:0,count:0,missing:0,actual:0,entries:[]}
 const won=n=>Number.isSafeInteger(n)&&n>=0
 for(const o of records){
  if(o.mode!==1||![0,1,2,3,8,9].includes(o.status)||!o.date||o.date<start||o.date>end)continue
  const rate=settings.stores?.[o.channel]||{}
  const actual=settings.settled?.[o.id]
  const manual=Number.isSafeInteger(actual)
  const lines=orderLines(o)
  let cost=0,complete=lines.length>0
  for(const x of lines){
   const amount=settings.units?.[costKey(o.channel,x)]
   if(!won(amount)||!won(x.qty)||!x.qty)complete=false
   else cost+=amount*x.qty
  }
  const refund=o.refundedAmount??0
  const sales=won(o.price)&&won(refund)&&refund<=o.price?o.price-refund:null
  // Request totals can span several items. Never deduct a shared refund per item.
  const review=o.status>=8||o.marketClaims?.some(c=>c.pending||!o.remainingNet&&(c.refunded>0||[5,7,13].includes(c.status)))
  const estimate=won(sales)&&!review&&won(rate.bps)&&rate.bps<=10000&&won(rate.shipping)
  const fees=estimate?Math.round(sales*rate.bps/10000):0
  const net=manual?actual:estimate?sales-fees-rate.shipping:null
  const profit=complete&&Number.isSafeInteger(net)&&Number.isSafeInteger(net-cost)?net-cost:null
  report.entries.push({o,lines,manual,net,profit,review})
  if(profit===null){report.missing++;continue}
  report.count++
  report.net+=net
  report.profit+=profit
  report.cost+=cost
  if(manual)report.actual++
  else{report.sales+=sales;report.fees+=fees;report.shipping+=rate.shipping}
 }
 return report
}

export function alertCandidates(list,enabledAt,seen=[]){
 if(!Number.isFinite(enabledAt)||enabledAt<=0)return []
 const known=new Set(seen)
 return list.filter(o=>o.imported&&o.mode===1&&[0,1].includes(o.status)&&!o.fulfillment&&
  !o.marketClaims?.some(c=>c.pending)&&o.alertAt>=enabledAt&&!known.has(o.id)&&known.add(o.id))
}

// Seller desk summaries use the same eligibility checks as dispatch.
export function readyToPack(o){
 return o.mode===1&&[0,1].includes(o.status)&&!o.fulfillment&&!o.marketClaims?.some(c=>c.pending)
}
export function pickingList(records,stock=[]){
 const variants=new Map()
 let quantity=0
 for(const o of records){
  for(const x of orderLines(o)){
   const codes=lineCodes(x,o.channel,stock)
   const id=JSON.stringify([o.channel,codes,x.product,x.option||'',x.size||''])
   const row=variants.get(id)||{channel:o.channel,codes,product:x.product,option:x.option,size:x.size,qty:0}
   const amount=Number(x.qty)
   if(!Number.isSafeInteger(amount)||amount<=0)return null
   row.qty+=amount
   quantity+=amount
   variants.set(id,row)
  }
 }
 return {orders:records.length,quantity,rows:[...variants.values()]}
}
export function pendingClaim(o){
 return [4,6,8].includes(o.status)||!!o.marketClaims?.some(c=>c.pending)
}
export function renewalState(date,today){
 const when=Date.parse(date+'T00:00:00Z')
 if(!Number.isFinite(when)||new Date(when).toISOString().slice(0,10)!==date)return null
 const days=(when-Date.parse(today+'T00:00:00Z'))/86400000
 return {date,days,due:days<=14}
}

// Tie a store address to the connected account, never to a reusable slot or display name.
export function senderStoreId(prefs,order){
 const index=order?.channel
 if(!Number.isSafeInteger(index)||index<0)return ''
 const entry=index<6?prefs.sellers?.[index]:prefs.websites?.[index-6]
 const id=entry?.connectionId
 if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return ''
 if(order.claimConnection&&order.claimConnection!==id)return ''
 return id
}
export function senderProfile(value){
 const text=key=>typeof value?.[key]==='string'?value[key].trim():''
 return {sender:text('sender'),senderPhone:text('senderPhone'),from:text('from')}
}
export function senderDefaults(prefs,order){
 const id=senderStoreId(prefs,order)
 const own=id&&Object.hasOwn(prefs.senderByStore||{},id)?prefs.senderByStore[id]:null
 return senderProfile(own||prefs.dispatch)
}
export function withSender(prefs,order,storeId,value){
 const profile=senderProfile(value)
 if(value!==null&&(!profile.from||profile.from.length>100||profile.sender.length>30||profile.senderPhone.length>20))throw Error('Invalid sender')
 if(!storeId){
  if(value===null)throw Error('Select a store')
  return {...prefs,dispatch:{...prefs.dispatch,...profile}}
 }
 if(storeId!==senderStoreId(prefs,order))throw Error('Store changed')
 const senderByStore={...prefs.senderByStore}
 if(value===null)delete senderByStore[storeId]
 else Object.defineProperty(senderByStore,storeId,{value:profile,enumerable:true,configurable:true,writable:true})
 return {...prefs,senderByStore}
}

// The address-label dialog and CJ editor must ask for the same, verified recipient.
export function needsLabelReceiver(order,prefs){
 const channel=order.channel
 const provider=channel<6?channel:prefs.websites?.[channel-6]?.provider
 return order.imported===true&&readyToPack(order)&&sellerChannels.includes(provider)
}
export async function readLabelReceiver(order,prefs,request){
 const connectionId=senderStoreId(prefs,order)
 if(!needsLabelReceiver(order,prefs)||!connectionId||connectionId!==order.claimConnection)throw Error('verifyOrder')
 const {delivery}=await request({action:'labelReceiver',id:order.id,version:order.version,channel:order.channel,connectionId})
 if(!delivery?.recipient&&!delivery?.address)throw Error('verifyOrder')
 return delivery
}
export function addressLabelFields(order,prefs,delivery){
 const saved=order.shippingLabel||{}
 const defaults=senderDefaults(prefs,order)
 const sender=defaults.from&&readyToPack(order)?defaults:saved.from?senderProfile(saved):defaults
 const text=v=>String(v??'').trim()
 // A verified delivery is one destination. Never fill gaps with a buyer, store alias or older address.
 const live=delivery!=null
 const source=live?delivery:order
 const person=text(order.person)
 const alias=order.imported&&['네이버','쿠팡','지그재그','에이블리','노을 웹'].includes(person)
 const base=text(source.address),detail=text(source.addressDetail||source.detailAddress)
 const address=base&&detail&&!base.includes(detail)?base+' '+detail:base
 return {...sender,
  carrier:+order.carrier||+saved.carrier||+prefs.dispatch?.carrier||1,tracking:text(order.tracking||saved.tracking),
  recipient:live?text(source.recipient):text(saved.recipient||order.recipient||(!alias?person:'')),
  phone:live?text(source.recipientPhone):text(saved.phone||order.recipientPhone||order.phone),
  postal:live?text(source.postal):text(saved.postal||order.postal),
  address:live?address:text(saved.address||address),
  note:live?text(source.deliveryNote):text(saved.note||order.deliveryNote)}
}
