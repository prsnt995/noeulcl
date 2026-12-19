export const prices={3:550000,6:1000000,12:1400000}
export function expiryInfo(member,now=Date.now()){
 if(member.admin||member.free)return {label:'무기한',soon:false}
 const ms=Date.parse(member.until_at)-now
 if(!Number.isFinite(ms))return {label:'기간 미설정',soon:false}
 if(ms<=0)return {label:'만료',soon:false}
 const days=Math.ceil(ms/86400000)
 return {label:ms<86400000?Math.ceil(ms/3600000)+'시간 남음':days+'일 남음',soon:days<=7}
}
export const won=n=>'₩'+Number(n).toLocaleString('ko-KR')
export const html=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const stamp=t=>t?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'}).format(new Date(t)):'—'
export function remaining(plan,now=Date.now()){
 return plan.admin||plan.free?Infinity:Math.max(0,Math.ceil((Date.parse(plan.until)-now)/86400000))
}
export function description(p){
 if(p.admin)return '관리자 · 평생 무료'
 if(p.blocked)return '계정 이용 정지'
 if(p.free)return '무료 이용'
 if(!p.allowed)return '이용 기간 만료'
 return (p.trial?'무료 체험':'이용권')+' · '+remaining(p)+'일 남음'
}
