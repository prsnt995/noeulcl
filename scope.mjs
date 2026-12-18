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
