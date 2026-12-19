import {cloud,authenticate,signInWorkspace} from './cloud.js'

const form=document.querySelector('#entryForm')
const message=form.querySelector('output')
const password=form.querySelector('#pw')
const toggle=form.querySelector('.eye')
const google=form.querySelector('.google')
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
 history.replaceState(null,'','/')
 const style=document.createElement('link')
 style.rel='stylesheet'
 style.href='/style.css'
 style.onload=async()=>{
  document.querySelector('#entryStyle').remove()
  document.body.className='desk'
  document.body.replaceChildren(document.querySelector('#workspaceTemplate').content)
  await import('./app.js')
 }
 style.onerror=()=>{message.textContent='화면을 불러오지 못했습니다. 새로고침해주세요.'}
 document.head.append(style)
}
if(cloud)openWorkspace()
