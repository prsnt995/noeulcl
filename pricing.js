import {cloud,user,logout,billing} from './cloud.js'
import {prices,won,html,stamp,description} from './plans.js'
const $=q=>document.querySelector(q)
const signed=cloud&&user
function demo(){
 const dialog=$('dialog')
 dialog.innerHTML='<div class="flex"><h2>주문 관리 미리보기</h2><button id="closeDemo">닫기</button></div><p>예시 주문 · 실제 배송되지 않습니다.</p><div class="plan"><b>네이버　DEMO-1001</b><p>코튼 셔츠 · 블루 / M · 2개</p><p id="step"></p><button class="buy" id="demoNext">상품 매칭</button></div>'
 const steps=['신규 주문 · 상품 매칭 필요','매칭 완료 · 재고 12개','포장 완료 · 주소 확인','출고 완료 · 남은 재고 10개']
 let i=0
 $('#step').textContent=steps[0]
 $('#demoNext').onclick=()=>{i=(i+1)%4;$('#step').textContent=steps[i];$('#demoNext').textContent=['상품 매칭','포장 확인','출고 처리','다시 보기'][i]}
 $('#closeDemo').onclick=()=>dialog.close()
 dialog.showModal()
}
export function pricing(plan){
 document.title='NoeulCL · 이용권'
 const pending=plan?.pending
 const readonly=plan?.admin||plan?.blocked||plan?.free
 document.body.innerHTML=`<header><div class="wrap flex"><div class="logo">NOEUL <span>CL</span></div><div class="links"><button id="demo">체험 화면</button>${signed?'<a href="/">주문 관리</a><button id="out">로그아웃</button>':'<a href="/">로그인</a>'}</div></div></header>
 <main class="wrap pricing"><div class="intro"><div class="eyebrow">NOEUL CL　 /　 요금 안내</div><h1>여러 쇼핑몰 주문을 한곳에서.</h1><p>네이버 · 쿠팡 · 자체 쇼핑몰 주문 수집부터 상품 매칭, 재고 확인, 출고와 반품 관리까지.</p>
 ${!signed?'<a class="buy" href="/">로그인하고 7일 무료 체험</a>':''}</div>
 ${plan?`<article class="tools"><b>${html(user.email)}　·　${description(plan)}</b><p>${plan.blocked?'관리자에게 문의해주세요.':readonly?'결제가 필요하지 않습니다.':'이용 만료 '+stamp(plan.until)+' KST · 만료 후에도 주문과 설정은 보관되며 재결제 후 다시 사용할 수 있습니다.'}</p>
 ${pending?'<h3>입금 확인 대기 · '+pending.term+'개월 '+won(pending.amount)+'</h3><p>입금자명 '+html(pending.payer)+' · 신청일 '+stamp(pending.requested)+'</p>':''}
 ${!plan.allowed&&!plan.blocked?'<button id="check">입금 승인 확인</button>':''}</article>`:''}
 <div class="tiers">${Object.entries(prices).map(([term,amount])=>`<article class="tier"><h2>${term}개월 이용권</h2><strong>${won(amount)}</strong><p>${term==='3'?'3개월 기본 이용권':'3개월권 대비 '+won(term/3*prices[3]-amount)+' 절약'}</p>
 ${readonly||pending?'':signed?'<button data-term="'+term+'" class="buy">'+(plan.allowed?'구매 · 연장':'다시 구매하기')+'</button>':'<a href="/">로그인 후 구매</a>'}</article>`).join('')}</div>
 <article class="tools"><h2>계좌이체 · 자동 결제 없음</h2><p>반드시 본인 이름으로 송금하고, 입금자명을 동일하게 입력하세요. 관리자가 입금을 확인하면 이용 기간이 적용됩니다. 이용 기간이 남아 있으면 만료일부터 연장됩니다.</p>
 ${plan?.bank&&!plan.blocked?'<b>'+html(plan.bank)+'</b>':''}<p>문의 · <a href="tel:01083615305">010-8361-5305</a></p></article></main><dialog></dialog>`
 $('#demo').onclick=demo
 if($('#out'))$('#out').onclick=logout
 if($('#check'))$('#check').onclick=()=>location.replace('/')
 if(pending&&!plan.allowed)setInterval(async()=>{
  if(document.hidden)return
  try{
   const current=await billing('cl_plan')
   if(current.allowed)location.replace('/')
   else if(!current.pending)location.reload()
  }catch{}
 },60000)
 document.querySelectorAll('[data-term]').forEach(b=>b.onclick=()=>order(Number(b.dataset.term),plan))
}
function order(term,plan){
 const d=$('dialog')
 d.innerHTML=`<h2>${term}개월 이용권 · ${won(prices[term])}</h2>
 <p>${plan.bank?html(plan.bank):'입금 계좌는 관리자에게 문의해주세요. 010-8361-5305'}</p>
 <p><b>반드시 본인 이름으로 송금해주세요.</b> 송금한 이름과 동일하게 입력하세요.</p><form><label>입금자명<input name="payer" required maxlength="50" autocomplete="off"></label>
 <label><input type="checkbox" required> 위 금액을 이체했습니다.</label>
 <p>실제 입금이 확인된 후에만 이용 기간이 연장됩니다.</p><p role="alert"></p>
 <div class="links"><button type="button">취소</button><button class="buy">입금 완료</button></div></form>`
 const f=d.querySelector('form')
 f.querySelector('[type=button]').onclick=()=>d.close()
 f.onsubmit=async e=>{
  e.preventDefault()
  const payer=f.elements.payer.value.trim()
  if(!payer)return
  f.querySelector('.buy').disabled=true
  try{await billing('cl_request',{months:term,depositor:payer});location.reload()}
  catch{f.querySelector('[role=alert]').textContent='신청 상태를 새로고침해서 확인해주세요. 중복 신청은 불가능합니다.';f.querySelector('.buy').disabled=false}
 }
 d.showModal()
}
