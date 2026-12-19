import {user,isClAdmin,clMembers,logout} from './cloud.js'

const get=q=>document.querySelector(q)
document.body.innerHTML=`<header><div class="wrap flex"><div class="logo">NOEUL <span>CL ADMIN</span></div>
<div class="links"><a href="/">주문 관리</a><button id="out">로그아웃</button></div></div></header>
<main class="wrap"><div class="flex"><div><h1>회원 관리</h1><p id="identity"></p></div>
<button id="reload">새로고침</button></div>
<p id="message" role="status">관리자 권한을 확인하고 있습니다.</p>
<section hidden>
<div class="stats"><div>등록 회원<strong id="total"></strong></div><div>관리자<strong>1명</strong></div><div>구독 제한<strong>사용 안 함</strong></div></div>
<article><div class="flex tools"><h2>회원 목록</h2><span>한국 시간 · KST</span></div>
<div class="scroll"><table><thead><tr><th>계정 이메일</th><th>권한</th><th>이메일 인증</th><th>가입일</th><th>마지막 로그인</th></tr></thead><tbody></tbody></table></div>
<div class="flex tools"><small>마지막 로그인은 현재 접속 여부와 다릅니다.</small><div class="links"><button id="prev">이전</button><span id="page"></span><button id="next">다음</button></div></div></article>
<p>결제 관리와 이용 기간 제한은 아직 적용되지 않았습니다.</p></section></main>`
get('#identity').textContent=user.email
get('#out').onclick=logout
const fmt=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'})
const date=t=>t?fmt.format(new Date(t)):'기록 없음'
let offset=0,seq=0
const clear=()=>{seq++;get('section').hidden=true;get('tbody').replaceChildren()}
async function load(start){
 clear()
 const id=seq,msg=get('#message')
 msg.textContent='권한 확인 중…'
 try{
  const allowed=await isClAdmin()
  if(seq!==id)return
  if(!allowed){msg.textContent='관리자 전용 페이지입니다. 현재 계정에는 접근 권한이 없습니다.';return}
  const members=await clMembers(start)
  if(seq!==id)return
  if(!members.length&&start)return load(0)
  offset=start
  const total=Number(members[0]?.total||0)
  for(const member of members){
   const tr=document.createElement('tr')
   for(const value of [member.member_email||'—',member.owner_account?'관리자':'회원',member.verified?'인증 완료':'인증 대기',date(member.joined),date(member.last_login)]){
    const td=document.createElement('td')
    td.textContent=value
    tr.append(td)
   }
   if(member.owner_account)tr.className='owner'
   get('tbody').append(tr)
  }
  get('#total').textContent=total+'명'
  get('#page').textContent=(offset/50+1)+' / '+Math.max(1,Math.ceil(total/50))
  get('#prev').disabled=!start
  get('#next').disabled=start+50>=total
  msg.textContent=''
  get('section').hidden=false
 }catch{if(seq===id)msg.textContent='회원 정보를 불러오지 못했습니다. 로그인과 권한을 확인해주세요.'}
}
get('#reload').onclick=()=>load(offset)
get('#prev').onclick=()=>load(Math.max(0,offset-50))
get('#next').onclick=()=>load(offset+50)
window.addEventListener('pagehide',clear)
window.addEventListener('pageshow',e=>{if(e.persisted)load(offset)})
document.addEventListener('visibilitychange',()=>document.hidden?clear():load(offset))
if(!document.hidden)load(0)
