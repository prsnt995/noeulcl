import {user,billing,logout,isClAdmin} from './cloud.js'
import {html,stamp,won,expiryInfo} from './plans.js'
const get=q=>document.querySelector(q)
document.body.innerHTML=`<header><div class="wrap flex"><div class="logo">NOEUL <span>CL ADMIN</span></div>
<div class="links"><a href="/pricing">요금 안내</a><a href="/">주문 관리</a><button id="out">로그아웃</button></div></div></header>
<main class="wrap"><div class="flex"><div><h1>회원 · 구독 관리</h1><p id="identity"></p></div>
<button id="reload">새로고침</button></div><p id="message" role="status">관리자 권한 확인 중…</p>
<section hidden><div class="stats" id="summary"></div>
<article><div class="flex tools"><h2>입금 요청 · 결제 내역</h2><small>계좌 입금 내역을 직접 확인한 후 승인하세요.</small></div>
<div class="scroll"><table><thead><tr><th>회원 / 신청일</th><th>입금자명</th><th>이용권</th><th>처리 상태</th><th>입금 확인 / 관리</th></tr></thead><tbody id="requests"></tbody></table></div>
<div id="paymentPages" class="links tools"></div></article>
<article><div class="flex tools"><h2>회원 목록</h2><form id="find" class="links"><input type="search" aria-label="이메일 검색" placeholder="이메일 검색" maxlength="160"><button>검색</button></form></div>
<div class="scroll"><table><thead><tr><th>계정 / 이메일 인증</th><th>접속 / 마지막 로그인</th><th>이용 상태</th><th>남은 기간 · 만료일 (KST)</th><th>관리</th></tr></thead><tbody id="people"></tbody></table></div>
<div id="memberPages" class="links tools"></div></article>
<article class="tools"><h2>월별 입금액 · 최근 6개월</h2><div class="chart"></div></article>
<p>접속 중은 최근 2분 이내 화면 활동 기준입니다. 이용 정지 또는 만료 시 주문과 설정은 보관됩니다.</p></section><dialog></dialog></main>`
get('#identity').textContent=user.email
get('#out').onclick=logout
const modal=get('dialog'),msg=get('#message'),section=get('section')
let start_at=0,payment_start=0,keyword='',seq=0,items
function pages(target,offset,n){
 get(target).innerHTML=n<=50?'':`<button data-step="-50" ${offset?'':'disabled'}>이전</button><span>${1+offset/50} / ${Math.ceil(n/50)}</span><button data-step="50" ${offset+50<n?'':'disabled'}>다음</button>`
}
function status(m){
 if(m.admin)return '관리자 · 평생 무료'
 if(m.blocked)return '이용 정지'
 if(m.free)return '무료 이용'
 if(Date.parse(m.until_at)<=Date.now())return '만료'
 return m.paid_until?'기간 이용 중':'무료 체험'
}
const actions={grant:'이용권 설정',free:'무료 이용 부여',standard:'무료 이용 해제',block:'접근 OFF',unblock:'접근 ON',approve:'입금 승인',reject:'신청 반려'}
function expiry(m){
 const info=expiryInfo(m)
 return `<b class="${info.soon?'soon':''}">${info.label}</b>${m.admin||m.free?'':'<small>'+stamp(m.until_at)+'</small>'}`
}
function controls(m,i){
 if(m.admin)return '관리자'
 return '<div class="memberControls">'+(m.verified&&!m.blocked?button('grant',i):'')+(m.free?button('standard',i):'')+button(m.blocked?'unblock':'block',i)+'</div>'
}
const button=(action,i)=>`<button data-action="${action}" data-index="${i}" class="${action==='approve'?'buy':''}">${actions[action]}</button>`
function render(d){
 items=d
 const s=d.summary
 get('#summary').innerHTML=[['전체 회원',s.total+'명'],['접속 중',s.online+'명'],['기간 이용 중',s.paid+'명'],['기간 만료',s.expired+'명'],['승인 대기',d.pending+'건'],['누적 입금액',won(d.income)]].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('')
 get('#people').innerHTML=d.members.map((m,i)=>`<tr><td>${html(m.email)}<small>${m.verified?'인증 완료':'인증 대기'} · 가입 ${stamp(m.created_at)}</small></td>
 <td>${m.online?'🟢 접속 중':'오프라인'}<small>${stamp(m.last_sign_in_at)}</small></td>
 <td><span class="badge ${m.blocked||status(m)==='만료'?'warn':''}">${status(m)}</span></td><td>${expiry(m)}</td>
 <td>${controls(m,i)}</td></tr>`).join('')||'<tr><td colspan="5">검색 결과가 없습니다.</td></tr>'
 get('#requests').innerHTML=d.payments.map((p,i)=>`<tr><td>${html(p.email)}<small>${stamp(p.requested)}</small></td><td>${html(p.payer)}</td><td>${p.term}개월 · ${won(p.amount)}</td><td>${({approved:'승인 완료',rejected:'반려',pending:'확인 대기'})[p.state]}<small>${stamp(p.reviewed)}</small></td><td>${p.state==='pending'?button('approve',i)+' '+button('reject',i):html(p.ref||'—')+(p.expires?'<small>만료 '+stamp(p.expires)+'</small>':'')}</td></tr>`).join('')||'<tr><td colspan="5">아직 입금 신청이 없습니다.</td></tr>'
 const max=Math.max(1,...d.chart.map(m=>m.total))
 get('.chart').innerHTML=d.chart.map(m=>`<div>${won(m.total)}<i style="height:${Math.max(2,m.total*96/max)}px"></i>${m.label}</div>`).join('')
 pages('#memberPages',start_at,s.matching)
 pages('#paymentPages',payment_start,d.transactions)
 section.hidden=false
}
async function load(){
 if(document.hidden||modal.open)return
 const id=++seq
 try{
  const data=await billing('cl_overview',{start_at,keyword,payment_start})
  if(id!==seq||modal.open)return
  msg.textContent=''
  render(data)
 }catch{
  if(id!==seq)return
  section.hidden=true
  msg.textContent='회원 정보를 불러올 수 없습니다. 관리자 계정과 연결 상태를 확인하세요.'
 }
}
function grant(row){
 modal.innerHTML=`<h2>이용권 설정</h2><p>${html(row.email)}</p>
 <div>현재 · ${status(row)} · ${expiry(row)}</div>
 <form><label>이용 기간<select name="term" required>
 <option value="">기간 선택</option><option value="3">3개월</option><option value="6">6개월</option>
 <option value="12">1년 (12개월)</option><option value="free" ${row.free?'disabled':''}>무료 · 무기한</option></select></label>
 <div class="termPreview" aria-live="polite">기존 이용권은 만료일부터 연장하고, 체험 중이거나 만료된 경우 지금부터 시작합니다.</div>
 <p>관리자 직접 부여는 입금 내역에 포함되지 않습니다. 입금 신청이 있으면 먼저 처리하세요.</p>
 <p role="alert"></p><div class="links"><button type="button">취소</button><button class="buy" disabled>적용하기</button></div></form>`
 const f=modal.querySelector('form'),select=f.elements.term,apply=f.querySelector('.buy'),preview=f.querySelector('.termPreview'),error=f.querySelector('[role=alert]')
 const request=(months,preview)=>billing('cl_grant_term',{member_id:row.id,months,expected_expiry:row.until_at,expected_free:row.free,preview})
 let revision=0
 f.querySelector('[type=button]').onclick=()=>modal.close()
 select.onchange=async()=>{
  const id=++revision,term=select.value
  apply.disabled=true
  error.textContent=''
  if(!term){preview.textContent='기간을 선택하세요.';return}
  if(term==='free'){
   preview.textContent='즉시 무료 이용 · 해제할 때까지 만료일 없음'
   apply.disabled=false
   return
  }
  preview.textContent='기간 확인 중…'
  try{
   const range=await request(Number(term),true)
   if(id!==revision)return
   preview.textContent=(row.free?'무료 이용 해제 · ':'')+'예상 기간 (KST) '+stamp(range.starts)+' → '+stamp(range.expires)
   apply.disabled=false
  }catch(e){
   if(id===revision)preview.textContent=e.message==='pending payment'?'입금 신청을 먼저 처리하세요.':'기간을 확인할 수 없습니다. 새로고침 후 다시 시도하세요.'
  }
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  if(apply.disabled)return
  const term=select.value
  for(const el of f.elements)el.disabled=true
  modal.oncancel=e=>e.preventDefault()
  try{
   if(term==='free')await billing('cl_manage',{task:'free',member_id:row.id,payment_id:null,reference:null})
   else await request(Number(term),false)
   modal.close()
   await load()
   if(!section.hidden)msg.textContent='이용권이 적용되었습니다.'
  }catch{
   error.textContent='처리 결과를 새로고침 후 확인하세요.'
   f.querySelector('[type=button]').disabled=false
  }finally{modal.oncancel=null}
 }
 modal.showModal()
}
function manage(task,index){
 const pay=['approve','reject'].includes(task),row=pay?items.payments[index]:items.members[index]
 if(!row||row.admin)return
 if(task==='grant')return grant(row)
 const approve=task==='approve'
 modal.innerHTML=`<h2>${actions[task]}</h2><p>${html(row.email)}</p>
 <form>${pay?'<b>'+html(row.payer)+' · '+row.term+'개월 · '+won(row.amount)+'</b>':''}
 ${approve?'<label>은행 거래번호<input name="reference" required maxlength="80" autocomplete="off"></label><p>남은 이용 기간에 더해집니다. 만료된 경우 승인일부터 시작합니다.</p><label><input type="checkbox" required> 위 금액의 실제 입금을 확인했습니다.</label>':'<p>'+(task==='block'?'접근을 정지해도 이용 기간은 계속 차감됩니다.':task==='unblock'?'정지를 해제합니다. 기간이 만료된 경우 이용권을 설정하세요.':'무료 이용을 해제하면 기존 만료일이 적용됩니다.')+' 주문과 설정은 유지됩니다.</p>'}
 <p role="alert"></p><div class="links"><button type="button">취소</button><button class="buy">${actions[task]}</button></div></form>`
 const f=modal.querySelector('form')
 f.querySelector('[type=button]').onclick=()=>modal.close()
 f.onsubmit=async e=>{
  e.preventDefault()
  for(const b of f.querySelectorAll('button'))b.disabled=true
  modal.oncancel=event=>event.preventDefault()
  try{
   await billing('cl_manage',{task,member_id:pay?row.account:row.id,payment_id:pay?row.id:null,reference:f.elements.reference?.value.trim()||null})
   modal.close()
   await load()
  }catch{
   f.querySelector('[role=alert]').textContent='처리 상태를 새로고침 후 확인하세요. 중복 거래번호, 처리된 신청, 정지 또는 무료 계정은 승인할 수 없습니다.'
   for(const b of f.querySelectorAll('button'))b.disabled=false
  }finally{modal.oncancel=null}
 }
 modal.showModal()
}
section.onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.action)manage(b.dataset.action,+b.dataset.index)
 if(b.dataset.step){
  if(b.parentElement.id==='paymentPages')payment_start+=Number(b.dataset.step)
  else start_at+=Number(b.dataset.step)
  load()
 }
}
get('#find').onsubmit=e=>{e.preventDefault();keyword=get('#find input').value.trim();start_at=0;load()}
get('#reload').onclick=load
function clear(){seq++;section.hidden=true;items=null;get('#requests').replaceChildren();get('#people').replaceChildren()}
window.addEventListener('pagehide',()=>{modal.close();clear()})
window.addEventListener('pageshow',e=>{if(e.persisted)load()})
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(!modal.open)clear()}else load()})
isClAdmin().then(ok=>{
 if(!ok){msg.textContent='현재 계정에는 관리자 권한이 없습니다.';return}
 load();setInterval(load,60000)
}).catch(()=>{msg.textContent='권한을 확인할 수 없습니다.'})
