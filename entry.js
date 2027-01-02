import {cloud,user,authenticate,signInWorkspace,registerWorkspace,billing,rememberLogin} from './cloud.js'

const pricingPath=location.pathname==='/pricing'||location.pathname==='/pricing/'
const adminPath=location.pathname==='/admin'||location.pathname==='/admin/'
const adminLogin=adminPath||(cloud&&sessionStorage.getItem('clAdminReturn')==='1')
if(!adminLogin)sessionStorage.removeItem('clAdminReturn')
const editorPath=location.pathname==='/waybill'||location.pathname==='/waybill/'
const courierPath=location.pathname==='/courier'||location.pathname==='/courier/'
const editorReturn='clWaybillReturn'
const courierReturn='clCourierReturn'
function rememberEditor(){
 sessionStorage.removeItem(courierReturn)
 sessionStorage.removeItem(editorReturn)
 if(courierPath&&!adminLogin)sessionStorage.setItem(courierReturn,String(Date.now()))
 if(editorPath&&!adminLogin)sessionStorage.setItem(editorReturn,String(Date.now()))
}
const form=document.querySelector('#entryForm')
const message=form.querySelector('output')
const password=form.querySelector('#pw')
const toggle=form.querySelector('.eye')
const google=form.querySelector('.google')
const remember=form.querySelector('#staySignedIn')
function recordChoice(){
 rememberEditor()
 if(remember.checked)sessionStorage.setItem('clRememberLogin','yes')
 else sessionStorage.removeItem('clRememberLogin')
}
if(adminLogin)form.querySelector('h1').textContent='NOEUL · ADMIN'
function busy(value){
 for(const button of form.querySelectorAll('button'))button.disabled=value
}
toggle.onclick=()=>{
 password.type=password.type==='password'?'text':'password'
 toggle.setAttribute('aria-pressed',String(password.type==='text'))
}
async function submit(credentials){
 busy(true)
 message.textContent=''
 try{
  if(adminLogin)sessionStorage.setItem('clAdminReturn','1')
  recordChoice()
  await signInWorkspace(credentials)
 }catch{
  sessionStorage.removeItem('clRememberLogin')
  message.textContent=credentials?'이메일과 비밀번호를 확인해주세요.':'Google 로그인에 실패했습니다. 다시 시도해주세요.'
  busy(false)
 }
}
const register=form.querySelector('#register')
const title=form.querySelector('h1'),mainAction=form.querySelector('.primary')
const originalTitle=title.textContent
let signingUp=false
register.hidden=adminLogin
function changeMode(active){
 signingUp=active
 title.textContent=active?'회원가입':originalTitle
 mainAction.textContent=active?'인증 메일 받기':'로그인'
 register.textContent=active?'이미 계정이 있으신가요? 로그인':'처음이신가요? 회원가입'
 password.autocomplete=active?'new-password':'current-password'
 password.minLength=active?8:0
 password.placeholder=active?'비밀번호 8자 이상':'비밀번호를 입력해 주세요'
 google.lastChild.textContent=active?'Google로 가입하기':'Google로 로그인'
 message.textContent=''
}
register.onclick=()=>{password.value='';changeMode(!signingUp)}
form.onsubmit=async event=>{
 event.preventDefault()
 const email=form.querySelector('#email').value.trim()
 if(!signingUp){submit({email,password:password.value});return}
 busy(true)
 message.textContent='인증 메일을 요청하고 있습니다.'
 try{
  recordChoice()
  if(await registerWorkspace(email,password.value))return
  password.value=''
  changeMode(false)
  message.textContent='가입 인증 메일을 확인해 주세요. 이미 가입하셨다면 로그인해 주세요.'
 }catch(err){
  sessionStorage.removeItem('clRememberLogin')
  message.textContent=err.message==='wait'?'잠시 후 다시 요청해 주세요.':'가입 요청에 실패했습니다. 이메일과 비밀번호를 확인해 주세요.'
 }finally{busy(false)}
}
google.onclick=()=>submit()

async function showPricing(plan){
 history.replaceState(null,'','/pricing')
 const css=document.createElement('link')
 css.rel='stylesheet'
 css.href='/admin.css'
 document.head.append(css)
 const {pricing}=await import('./pricing.js')
 document.querySelector('#entryStyle')?.remove()
 pricing(plan)
}
async function openWorkspace(){
 const codeCallback=new URLSearchParams(location.search).has('code')
 busy(true)
 try{
  await authenticate()
 }catch{
  sessionStorage.removeItem('noeulLogin')
  sessionStorage.removeItem('clRememberLogin')
  history.replaceState(null,'',editorPath&&!adminLogin?'/waybill':courierPath&&!adminLogin?'/courier':'/')
  message.textContent=codeCallback?'인증 후 원래 창에서 이메일과 비밀번호로 로그인해 주세요.':'다시 로그인해주세요.'
  busy(false)
  return
 }
 if(sessionStorage.getItem('clRememberLogin')==='yes'){
  sessionStorage.removeItem('clRememberLogin')
  try{await rememberLogin()}catch{
   window.alert('이 기기에 로그인을 저장하지 못했습니다. 현재 탭에서만 로그인됩니다.')
  }
 }
 sessionStorage.noeulLogin='yes'
 sessionStorage.removeItem('clAdminReturn')
 const courierAt=Number(sessionStorage.getItem(courierReturn))
 sessionStorage.removeItem(courierReturn)
 const returnAt=Number(sessionStorage.getItem(editorReturn))
 sessionStorage.removeItem(editorReturn)
 if(!adminLogin&&!pricingPath&&!editorPath&&!courierPath&&courierAt>0&&Date.now()-courierAt>=0&&Date.now()-courierAt<600000){
  location.replace('/courier')
  return
 }
 if(!adminLogin&&!pricingPath&&!editorPath&&!courierPath&&returnAt>0&&Date.now()-returnAt>=0&&Date.now()-returnAt<600000){
  location.replace('/waybill')
  return
 }
 history.replaceState(null,'',adminLogin?'/admin':editorPath?'/waybill':courierPath?'/courier':'/')
 let plan
 if(!adminLogin){
  try{
   plan=await billing('cl_plan')
   if(pricingPath||!plan.allowed){await showPricing(plan);return}
  }catch{
   message.textContent='이용권을 확인할 수 없습니다. 새로고침해주세요.'
   busy(false)
   return
  }
 }
 const style=document.createElement('link')
 style.rel='stylesheet'
 style.href=adminLogin?'/admin.css':editorPath?'/waybill.css':courierPath?'/courier.css':'/style.css'
 style.onload=async()=>{
  document.querySelector('#entryStyle').remove()
  if(adminLogin){
   document.body.replaceChildren()
   document.body.className='admin'
   document.title='NoeulCL · 관리자'
   try{await import('/admin.js')}catch{document.body.textContent='관리자 화면을 불러오지 못했습니다. 새로고침해주세요.'}
   return
  }
  if(courierPath){
   try{
    const {startCourier}=await import('./courier.js')
    document.body.className='courier'
    document.title='NoeulCL · 택배사 설정'
    document.body.replaceChildren(document.querySelector('#courierTemplate').content)
    await startCourier()
   }catch{
    const back=document.createElement('a')
    back.href='/';back.textContent='택배사 설정을 열 수 없습니다. 주문 목록으로 돌아가기'
    document.body.replaceChildren(back)
    return
   }
  }else if(editorPath){
   try{
    const {startWaybill}=await import('./waybill.js')
    const page=document.querySelector('#waybillTemplate')
    document.body.className='waybill'
    document.title='NoeulCL · 운송장 편집기'
    document.body.replaceChildren(page.content)
    await startWaybill(user.id)
   }catch{
    const back=document.createElement('a')
    back.href='/';back.textContent='편집기를 불러오지 못했습니다. 주문 목록으로 돌아가기'
    document.body.replaceChildren(back)
    return
   }
  }else{
   document.body.className='desk'
   document.body.replaceChildren(document.querySelector('#workspaceTemplate').content)
   await import('./app.js')
  }
  const {remaining,description}=await import('./plans.js')
  const banner=document.createElement('a')
  banner.href='/pricing'
  banner.className='clPlan'
  if(!plan.admin&&!editorPath&&!courierPath)document.querySelector('main').prepend(banner)
  function display(p){
   const days=remaining(p)
   const warning=[7,3,1].includes(days)&&!p.pending?' · 만료 전 이용권을 갱신하세요':''
   banner.textContent=description(p)+warning+(p.pending?' · 입금 확인 대기':' · 이용권 관리 →')
   banner.classList.toggle('urgent',remaining(p)<=3)
  }
  display(plan)
  let checking=false
  async function check(){
   if(document.hidden||checking)return
   checking=true
   try{
    const current=await billing('cl_plan')
    if(!current.allowed||current.admin!==plan.admin)return location.reload()
    plan=current
    display(plan)
   }catch{if(remaining(plan)<=0)location.reload()}
   finally{checking=false}
  }
  setInterval(check,60000)
  document.addEventListener('visibilitychange',check)
  window.addEventListener('pageshow',e=>{if(e.persisted)check()})
 }
 style.onerror=()=>{message.textContent='화면을 불러오지 못했습니다. 새로고침해주세요.'}
 document.head.append(style)
}
if(cloud)openWorkspace()
else if(pricingPath)showPricing(null)
