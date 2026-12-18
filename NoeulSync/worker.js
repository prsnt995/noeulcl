const home='http://127.0.0.1:5189/',admin='https://www.noeul.me/admin/orders'
const storage=chrome.storage.session
async function handle(m,s){
 if(!s.tab||s.frameId!==0||!s.documentId)return
 const {pair}=await storage.get('pair')
 if(s.url===home){
 if(m.type==='start'){
 const tab=await chrome.tabs.create({url:admin})
 await storage.set({pair:{home:s.tab.id,doc:s.documentId,web:tab.id,email:m.email}})
 return {status:'관리자 탭에서 승인하세요'}
 }
 if(pair?.home!==s.tab.id||pair.doc!==s.documentId)return {status:'연결 필요'}
 if(m.type==='stop'){await storage.remove('pair');return {status:'연결 해제'}}
 if(m.type==='read'){
 if(!pair.webDoc)return {status:'관리자 탭에서 승인하세요'}
 return chrome.tabs.sendMessage(pair.web,{type:'read'},{documentId:pair.webDoc})
 }
 }
 if(s.url!==admin||pair?.web!==s.tab.id)return
 if(m.type==='init')return {email:pair.email}
 if(m.type==='approve'){
 await storage.set({pair:{...pair,webDoc:s.documentId}})
 await chrome.tabs.sendMessage(pair.home,{type:'ready'},{documentId:pair.doc})
 return {ok:true}
 }
 if(m.type==='stop')await storage.remove('pair')
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 handle(m,s).then(reply,()=>reply({status:'다시 연결하세요'}))
 return true
})
chrome.tabs.onRemoved.addListener(async id=>{
 const {pair}=await storage.get('pair')
 if(pair&&(pair.home===id||pair.web===id))await storage.remove('pair')
})
