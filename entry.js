import {cloud,authenticate,signInWorkspace} from './cloud.js'

const adminPath=location.pathname==='/admin'||location.pathname==='/admin/'
const adminLogin=adminPath||(cloud&&sessionStorage.getItem('clAdminReturn')==='1')
if(!adminLogin)sessionStorage.removeItem('clAdminReturn')
const form=document.querySelector('#entryForm')
const message=form.querySelector('output')
const password=form.querySelector('#pw')
const toggle=form.querySelector('.eye')
const google=form.querySelector('.google')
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
  await signInWorkspace(credentials)
 }catch{
  message.textContent=credentials?'이메일과 비밀번호를 확인해주세요.':'Google 로그인에 실패했습니다. 다시 시도해주세요.'
  busy(false)
 }
}
form.onsubmit=event=>{
 event.preventDefault()
 submit({email:form.querySelector('#email').value.trim(),password:password.value})
}
google.onclick=()=>submit()

async function openWorkspace(){
 busy(true)
 try{
  await authenticate()
 }catch{
  sessionStorage.removeItem('noeulLogin')
  history.replaceState(null,'','/')
  message.textContent='다시 로그인해주세요.'
  busy(false)
  return
 }
 sessionStorage.noeulLogin='yes'
 sessionStorage.removeItem('clAdminReturn')
 history.replaceState(null,'',adminLogin?'/admin':'/')
 const style=document.createElement('link')
 style.rel='stylesheet'
 style.href=adminLogin?'/admin.css':'/style.css'
 style.onload=async()=>{
  document.querySelector('#entryStyle').remove()
  if(adminLogin){
   document.body.replaceChildren()
   document.body.className='admin'
   document.title='NoeulCL · 관리자'
   try{await import('/admin.js')}catch{document.body.textContent='관리자 화면을 불러오지 못했습니다. 새로고침해주세요.'}
   return
  }
  document.body.className='desk'
  document.body.replaceChildren(document.querySelector('#workspaceTemplate').content)
  await import('./app.js')
 }
 style.onerror=()=>{message.textContent='화면을 불러오지 못했습니다. 새로고침해주세요.'}
 document.head.append(style)
}
if(cloud)openWorkspace()
