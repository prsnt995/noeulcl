export function channelScope(channels,orders,area,prefs,mode,selected){
 const available=channels.map((_,i)=>i).filter(i=>{
 if(area==='demo')return true
 if(prefs.sites?.[i]!==undefined)return prefs.sites[i]===true
 return orders.some(o=>o.channel===i&&(area==='local'||o.imported===true))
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
 return [{product:o.product,option:o.option,size:o.size,qty:o.qty}]
}
export function maskedPhone(value){
 const digits=String(value||'').replace(/\D/g,'')
 return digits.length>=8?'•••-••••-'+digits.slice(-4):'미제공'
}
