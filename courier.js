import {websiteApi} from './cloud.js'

export async function startCourier(){
 const $=id=>document.getElementById(id)
 const form=$('courierForm'),f=form.elements
 const fields=['carrier','fee','sender','senderPhone','from','returnAddress','contract','partner']
 const notice=$('feedback')
 let saved,busy=false,dirty=false,prevAddress=''
 const keysOpen=()=>!$('keyBox').hidden
 function tell(message,kind=''){
  notice.hidden=!message
  notice.textContent=message
  notice.className=kind
 }
 function lock(state){
  busy=state
  $('settings').disabled=$('save').disabled=$('check').disabled=state||!saved
  $('save').textContent=state&&saved?'처리 중…':'설정 저장'
 }
 function keys(open){
  $('keyBox').hidden=!open
  $('editKey').setAttribute('aria-expanded',String(open))
  const hasKey=saved?.keyState!=='empty'
  $('editKey').textContent=open?'입력 취소':hasKey?'API 키 교체':'API 키 등록'
  $('removeKey').hidden=!hasKey||open
  for(const key of ['accessKey','apiSecret']){
   $(key).value=''
   $(key).disabled=!open
  }
  $('replaceKey').checked=false
  $('replaceRow').hidden=!hasKey
  if(open)$('accessKey').focus()
 }
 function same(){
  f.returnAddress.readOnly=$('same').checked
  if($('same').checked)f.returnAddress.value=f.from.value
 }
 function carrier(){
  const cj=f.carrier.value==='1'
  $('cjPanel').hidden=!cj
  $('other').hidden=cj
  if(!cj)keys(false)
 }
 function statuses(data,checked=false){
  const key={empty:'키 미등록',stored:'암호화 저장됨',changed:'계약 정보 불일치',unreadable:'키 확인 필요'}[data.keyState]||'확인 필요'
  $('keyStatus').textContent=key
  $('keyStatus').className='chip'+(data.keyState==='stored'?' good':'')
  const items=[['기본 발송지',data.senderReady],['반품지',data.returnReady],['CJ 계약 정보',data.contractReady],['CJ API 키',data.keyState==='stored',key]]
  $('checks').replaceChildren(...items.map(([name,ok,value])=>{
   const item=document.createElement('li'),state=document.createElement('strong')
   item.textContent=name
   state.textContent=value||(ok?'등록됨':'미입력')
   item.append(state)
   if(ok)item.className='good'
   return item
  }))
  if(checked)$('result').textContent='NoeulCL 서버에서 저장 상태를 확인했습니다. CJ 인증은 택배사 연동 규격이 필요합니다.'
 }
 function render(data){
  saved=data
  for(const name of fields)f.namedItem(name).value=data.dispatch[name]
  prevAddress=f.returnAddress.value
  $('same').checked=!!f.from.value&&f.from.value===prevAddress
  keys(false);same();carrier();statuses(data)
  dirty=false
 }
 function payload(){
  const data=Object.fromEntries(fields.map(name=>[name,f.namedItem(name).value.trim()]))
  data.carrier=Number(data.carrier)
  return data
 }
 async function act(operation){
  if(busy)return
  const body={action:'courier',operation}
  if(operation==='save'){
   body.dispatch=payload()
   body.revision=saved.revision
   if(keysOpen()){
    if(!body.dispatch.contract){f.contract.focus();return tell('주관고객번호를 입력하세요.','error')}
    if(!/^[!-~]{1,768}$/.test($('accessKey').value)||!/^[!-~]{0,768}$/.test($('apiSecret').value)){
     $('accessKey').focus();return tell('발급받은 API 키를 공백 없이 입력하세요.','error')
    }
    if(saved.keyState!=='empty'&&!$('replaceKey').checked){
     $('replaceKey').focus();return tell('기존 키를 교체하려면 확인란을 선택하세요.','error')
    }
    body.credentials={access:$('accessKey').value,secret:$('apiSecret').value}
    body.replace=$('replaceKey').checked
   }
  }else if(operation==='remove'){
   body.confirm=true;body.revision=saved.revision
  }
  lock(true)
  try{
   const data=await websiteApi(body)
   if(!data?.dispatch||data.connected!==false||typeof data.keyState!=='string')throw Error('설정 응답을 확인할 수 없습니다.')
   if(operation==='check'){
    statuses(data,true)
    if(data.revision!==saved.revision)return tell('다른 창의 변경 사항을 확인했습니다. 새로고침 후 다시 확인하세요.','error')
    return tell((dirty?'입력 중인 내용은 제외했습니다. ':'')+'저장 상태 점검 완료 · 택배사 API 인증은 아직 진행되지 않았습니다.')
   }
   render(data)
   if(operation==='save')tell('설정을 저장했습니다. 택배사 API는 아직 연결되지 않았습니다.','good')
   else if(operation==='remove')tell('CJ API 키를 삭제했습니다. 계약 정보와 주문은 유지됩니다.','good')
   else tell('')
  }catch(e){
   tell(e?.message||'설정을 처리하지 못했습니다. 잠시 후 다시 시도하세요.','error')
   if(!saved){
    const retry=document.createElement('button')
    retry.type='button';retry.textContent='다시 불러오기';retry.onclick=()=>act('read')
    notice.append(' ',retry)
   }
  }finally{
   if(body.credentials){
    delete body.credentials
    $('accessKey').value=$('apiSecret').value=''
    $('replaceKey').checked=false
   }
   lock(false)
   if(operation==='save'||operation==='remove')notice.scrollIntoView({block:'nearest'})
  }
 }
 $('same').onchange=()=>{
  if($('same').checked)prevAddress=f.returnAddress.value
  else f.returnAddress.value=prevAddress
  same()
 }
 f.from.oninput=same
 f.carrier.onchange=carrier
 $('editKey').onclick=()=>keys(!keysOpen())
 $('check').onclick=()=>act('check')
 form.oninput=()=>{dirty=true;if(notice.className!=='error')tell('')}
 form.onsubmit=e=>{e.preventDefault();if(saved)void act('save')}
 $('removeKey').onclick=()=>{
  if(dirty){tell('수정한 설정을 저장하거나 새로고침한 후 키를 삭제하세요.','error');notice.scrollIntoView({block:'nearest'});return}
  $('deleteBox').showModal()
 }
 $('cancelDelete').onclick=()=>$('deleteBox').close()
 $('deleteNow').onclick=()=>{$('deleteBox').close();void act('remove')}
 $('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('requestText').textContent);$('copy').textContent='문의 문구를 복사했습니다'}
  catch{$('requestText').closest('details').open=true;$('copy').textContent='위 문구를 직접 복사하세요'}
 }
 window.addEventListener('pagehide',()=>{keys(false);form.reset()})
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 await act('read')
}
