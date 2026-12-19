import {user,billing,logout,isClAdmin} from './cloud.js'
import {html,stamp,won} from './plans.js'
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
<div class="scroll"><table><thead><tr><th>계정 / 이메일 인증</th><th>접속 / 마지막 로그인</th><th>이용 상태</th><th>이용 만료일 · KST</th><th>관리</th></tr></thead><tbody id="people"></tbody></table></div>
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
 return m.paid_until?'유료 이용 중':'무료 체험'
}
const actions={free:'무료 이용 부여',standard:'무료 이용 해제',block:'이용 정지',unblock:'정지 해제',approve:'입금 승인',reject:'신청 반려'}
const button=(action,i)=>`<button data-action="${action}" data-index="${i}" class="${action==='approve'?'buy':''}">${actions[action]}</button>`
function render(d){
 items=d
 const s=d.summary
 get('#summary').innerHTML=[['전체 회원',s.total+'명'],['접속 중',s.online+'명'],['유료 이용 중',s.paid+'명'],['기간 만료',s.expired+'명'],['승인 대기',d.pending+'건'],['누적 입금액',won(d.income)]].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('')
 get('#people').innerHTML=d.members.map((m,i)=>`<tr><td>${html(m.email)}<small>${m.verified?'인증 완료':'인증 대기'} · 가입 ${stamp(m.created_at)}</small></td>
 <td>${m.online?'🟢 접속 중':'오프라인'}<small>${stamp(m.last_sign_in_at)}</small></td>
 <td><span class="badge ${m.blocked||status(m)==='만료'?'warn':''}">${status(m)}</span></td><td>${m.admin||m.free?'—':stamp(m.until_at)}</td>
 <td>${m.admin?'관리자':button(m.free?'standard':'free',i)+' '+button(m.blocked?'unblock':'block',i)}</td></tr>`).join('')||'<tr><td colspan="5">검색 결과가 없습니다.</td></tr>'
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
  if(id!==seq)return
  msg.textContent=''
  render(data)
 }catch{
  if(id!==seq)return
  section.hidden=true
  msg.textContent='회원 정보를 불러올 수 없습니다. 관리자 계정과 연결 상태를 확인하세요.'
 }
}
function manage(task,index){
 const pay=['approve','reject'].includes(task),row=pay?items.payments[index]:items.members[index]
 if(!row||row.admin)return
 const approve=task==='approve'
 modal.innerHTML=`<h2>${actions[task]}</h2><p>${html(row.email)}</p>
 <form>${pay?'<b>'+html(row.payer)+' · '+row.term+'개월 · '+won(row.amount)+'</b>':''}
 ${approve?'<label>은행 거래번호<input name="reference" required maxlength="80" autocomplete="off"></label><p>남은 이용 기간에 더해집니다. 만료된 경우 승인일부터 시작합니다.</p><label><input type="checkbox" required> 위 금액의 실제 입금을 확인했습니다.</label>':'<p>이 계정에 선택한 작업을 적용할까요? 기존 주문과 설정은 유지됩니다.</p>'}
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
