if(location.href==='http://127.0.0.1:5189/'){
 const emit=(id,data)=>window.postMessage({source:'noeul-extension',id,data},location.origin)
 document.addEventListener('click',async e=>{
 if(!e.isTrusted||e.target.id!=='pairNoeul')return
 const email=e.target.dataset.owner
 if(!email)return
 emit('status',await chrome.runtime.sendMessage({type:'start',email}))
 },true)
 chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(m.type==='ready'){emit('ready',{});reply(true)}
 })
 window.addEventListener('message',async e=>{
 const m=e.data
 if(e.origin!==location.origin||e.source!==window||m?.source!=='noeul-app')return
 if(m.type==='ping')return emit(m.id,{status:'ok'})
 if(!['read','stop'].includes(m.type))return
 try{emit(m.id,await chrome.runtime.sendMessage({type:m.type}))}
 catch{emit(m.id,{status:'확장 프로그램을 다시 로드하세요'})}
 })
}
