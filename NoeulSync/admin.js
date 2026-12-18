async function setupNoeul(){
 const info=await chrome.runtime.sendMessage({type:'init'})
 if(!info?.email)return
 const host=document.createElement('div')
 host.style.cssText='position:fixed;bottom:24px;right:20px;z-index:2147483647;max-width:380px'
 const root=host.attachShadow({mode:'closed'})
 root.innerHTML='<section style="background:white;color:#202734;padding:20px;box-shadow:0 4px 30px #16243a44;border:1px solid #ddd;border-radius:14px;font:14px/1.6 sans-serif"><strong>Noeul Orders · 읽기 전용</strong><p></p><button style="padding:10px;background:#cf452a;color:white;border:none;border-radius:7px;cursor:pointer">주문 연동 승인</button></section>'
 const p=root.querySelector('p'),button=root.querySelector('button')
 p.textContent=info.email+' 계정의 로컬 대시보드와 Supabase에 웹 주문번호, 고객명, 상품, 금액, 상태와 송장 정보를 전송합니다. 두 탭을 열어 두면 5분마다 갱신합니다.'
 let approved=false
 chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(m.type!=='read'||!approved||location.href!=='https://www.noeul.me/admin/orders')return
 fetchWebsiteOrders(fetch).then(reply,()=>reply({status:'웹 주문 조회 실패'}))
 return true
 })
 button.onclick=async e=>{
 if(!e.isTrusted)return
 if(approved){approved=false;await chrome.runtime.sendMessage({type:'stop'});host.remove();return}
 approved=true
 const response=await chrome.runtime.sendMessage({type:'approve'})
 if(!response?.ok){approved=false;p.textContent='대시보드에서 다시 연결하세요.';return}
 p.textContent='연동 승인됨 · 대시보드에서 결과를 확인하세요.'
 button.textContent='연동 중지'
 }
 document.body.append(host)
}
setupNoeul()
