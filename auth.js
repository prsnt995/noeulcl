// server.mjs supplies public client settings in memory.
const callback=location.search.includes('code=')||location.search.includes('error=')
const loginKey=url?'sb-'+new URL(url).hostname.split('.')[0]+'-auth-token':''
function trustedStorage(){
 try{
  if(!isNoeulProduction(location.origin))return null
  const storage=window.localStorage
  storage.getItem(loginKey+'-noeul-device')
  return storage
 }catch{return null}
}
const workspaceStore=loginKey&&key&&location.protocol!=='file:'?createLoginStore(loginKey,sessionStorage,trustedStorage(),callback):null
const client=workspaceStore?self.supabase.createClient(url,key,{
 auth:{flowType:'pkce',storageKey:loginKey,storage:workspaceStore.storage,detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}
}):null
export function loginRemembered(){return Boolean(workspaceStore?.remembered())}
export const cloud=Boolean(client&&(callback||sessionStorage.noeulLogin||loginRemembered()))
if(client)window.addEventListener('storage',event=>{
 if((event.key===workspaceStore.saved||event.key===null)&&event.newValue===null&&workspaceStore.clearAfterRemoteLogout()){
  location.replace(location.origin+'/')
 }
})
export async function rememberLogin(){
 if(!user||!client||!isNoeulProduction(location.origin))throw Error('Login changed')
 const {data,error}=await client.auth.getUser()
 if(error||data.user?.id!==user.id)throw Error('Login check')
 workspaceStore.remember(user.id)
}
export let user=null
export async function authenticate(){
 if(!cloud)return
 const {data,error}=await client.auth.getUser()
 if(error||!data.user)throw Error('로그인 필요')
 user=data.user
}
export async function loadCloud(){
 const records=[]
 for(;;){
 const {data,error}=await client.from('orders').select('payload').eq('owner_id',user.id).order('id').range(records.length,records.length+499)
 if(error)throw error
 if(!data.length)return records
 records.push(...data.map(r=>r.payload))
 }
}
export async function saveCloud(n,old){
 n.version=(old?.version||0)+1
 const row={payload:n,version:n.version}
 const table=client.from('orders')
 const q=old?table.update(row).eq('owner_id',user.id).eq('id',n.id).eq('version',old.version):table.insert({...row,owner_id:user.id,id:n.id})
 const {error}=await q.select('id').single()
 if(error)throw error
}
let settingsVersion,hasSettings=false
export async function preferences(value,{snapshot=false}={}){
 if(!user)throw Error('로그인 필요')
 const table=client.from('order_preferences')
 let query=table.select('settings').eq('owner_id',user.id).maybeSingle()
 if(value){
  const settings={...value,revision:crypto.randomUUID()}
  if(hasSettings){
   let change=table.update({settings}).eq('owner_id',user.id)
   change=settingsVersion?change.eq('settings->>revision',settingsVersion):change.is('settings->>revision',null)
   query=change.select('settings').single()
  }else query=table.insert({owner_id:user.id,settings}).select('settings').single()
 }
 const {data,error}=await query
 if(error)throw error
 // A read-only dialog must not advance the revision of the dashboard settings it did not load.
 if(snapshot&&!value)return data?.settings
 hasSettings=Boolean(data)
 settingsVersion=data?.settings?.revision
 return data?.settings
}
export async function logout(){
 try{await readMarkets('/naver/disconnect').catch(()=>{});await client.auth.signOut({scope:'local'})}finally{workspaceStore.end();location.replace(location.origin+'/')}
}
export function login(){
 const d=document.querySelector('dialog')
 d.innerHTML='<h2>노을 로그인</h2><p>Google 계정으로 처음 로그인하면 내 주문 공간이 만들어집니다.</p><button id="google">Google 계정으로 계속</button><p id="message"></p><button id="back">닫기</button>'
 d.showModal()
 const msg=d.querySelector('#message')
 const google=d.querySelector('#google')
 if(!client){
 google.disabled=true
 msg.textContent='Google 로그인 준비 중 · Supabase 프로젝트 및 Google 설정이 필요합니다. 지금은 내 기기 또는 체험 모드를 이용하세요.'
 }else{
 if(cloud)document.querySelector('main').inert=true
 if(cloud)document.querySelector('aside').inert=true
 if(cloud)d.oncancel=e=>e.preventDefault()
 if(user)msg.textContent='주문을 불러올 수 없습니다. 연결과 데이터베이스 설정을 확인하세요.'
 if(location.search.includes('error'))msg.textContent='로그인 실패 · 다시 시도하세요.'
 google.onclick=async()=>{
 try{
 sessionStorage.noeulLogin='yes'
 const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/',queryParams:{prompt:'select_account'}}})
 if(error)throw error
 }catch{msg.textContent='로그인에 실패했습니다. 다시 시도하세요.'}
 }
 }
 const back=d.querySelector('#back')
 if(cloud)back.textContent=user?'로그아웃':'내 기기에서 사용'
 back.onclick=cloud?logout:()=>d.close()
}
export async function readMarkets(path="/sync",credentials){
 if(location.origin!=='http://127.0.0.1:5189'||!['/sync','/naver/connect','/naver/disconnect'].includes(path))throw Error('로컬 앱 전용')
 const {data}=await client.auth.getSession()
 if(!data.session)throw Error('로그인 필요')
 const res=await fetch(path,{method:'POST',body:credentials?JSON.stringify(credentials):undefined,headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token}})
 if(!res.ok)throw Error(({409:'서버에 판매자 계정 설정 필요',403:'판매자 권한 없음'})[res.status]||'서버 연결 실패')
 return res.json()
}

const coupangMessages={
 coupangIp:'쿠팡에서 IP를 허용하지 않았습니다 (403). Wing에 3.39.30.14가 등록되어 있는지 확인하세요.',
 coupangAuth:'쿠팡 키 인증 실패 (401). 신규 키는 권한 반영에 24시간 이상 걸릴 수 있습니다. 업체코드와 키를 확인하세요.',
 coupangDenied:'쿠팡 주문 접근 거절 (403). 권한, 허용 IP, 판매자 상태를 확인하세요. 최초 발급 시 권한 반영에 24시간 이상 걸릴 수 있습니다.',
 coupangSignature:'쿠팡 서명 확인 실패 (401). 키 쌍과 서버 시간을 확인하세요.',
 coupangVendor:'쿠팡에서 업체코드를 거절했습니다 (400). Wing의 업체코드와 판매자 등록 상태를 확인하세요.',
 coupangQuery:'쿠팡 주문 조회 요청이 거절되었습니다 (400). 업체코드와 조회 조건을 확인하세요.',
 coupangRead:'쿠팡 주문 조회에 실패했습니다. 잠시 후 다시 확인하세요.',
 coupangData:'쿠팡 주문 응답을 확인하지 못했습니다. 주문은 반영되지 않았습니다.'
}
export async function websiteApi(body){
 if(!user||!cloud||!isNoeulProduction(location.origin))throw Error('로그인 후 운영 사이트에서 이용하세요.')
 const {data}=await client.auth.getSession()
 if(!data.session)throw Error('다시 로그인하세요.')
 const response=await fetch('/api/sites',{method:'POST',redirect:'error',cache:'no-store',
 headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(body)})
 const result=await response.json().catch(()=>({}))
 if(body.action==='courier'){
  if(!response.ok)throw Error(({conflict:'다른 창에서 설정이 바뀌었습니다. 새로고침 후 다시 확인하세요.',invalid:'고객번호와 발송지 입력 내용을 확인하세요.',invalidKey:'발급받은 API 키 형식을 확인하세요.',needContract:'CJ 주관고객번호를 먼저 입력하세요.',contractLocked:'계약 정보를 변경하려면 등록된 키를 교체하거나 삭제하세요.',confirmReplace:'API 키 교체 여부를 확인하세요.',limit:'잠시 후 다시 시도하세요.',subscription:'이용권 상태를 확인하세요.',login:'다시 로그인하세요.'})[result.error]||'저장된 설정을 확인할 수 없습니다. 잠시 후 다시 시도하세요.')
  return result
 }
 if(body.channel===1||body.action==='sync'){
  if(!response.ok&&Object.hasOwn(coupangMessages,result.error))throw Error(coupangMessages[result.error])
  if(result.pending===true){
   if(!response.ok||body.action!=='test'||body.channel!==1||!body.offerPending||!result.token||!Object.hasOwn(coupangMessages,result.reason))throw Error('쿠팡 인증 결과를 확인하세요.')
   return {...result,message:coupangMessages[result.reason]}
  }
 }
 if(!response.ok)throw Error(({notFound:'주문 API 경로를 찾을 수 없습니다 (404).',notJson:'주문 목록을 JSON으로 반환하는 GET 주소인지 확인하세요.',redirect:'이동 전 주소입니다. 최종 HTTPS 주문 API 주소를 입력하세요.',remoteLimit:'판매처 요청 한도 초과 · 잠시 후 다시 시도하세요.',subscription:'이용권을 확인해주세요.',login:'다시 로그인하세요.',naverIp:'네이버가 서버 IP를 차단했습니다 (GW.IP_NOT_ALLOWED). 커머스API센터에서 API 호출 허용 IP에 3.39.30.14를 등록하세요.',naverAuth:'네이버 인증 실패 · 애플리케이션 ID와 시크릿, 앱 상태를 확인하세요.',naverOrders:'네이버 인증 성공 · 주문 조회 실패. 주문 권한과 응답을 확인하세요.',zigzagAuth:'지그재그 인증 실패 · 키와 주문 조회 권한을 확인하세요.',zigzagQuery:'지그재그 주문 조회 실패 · 주문 조회 권한과 입력한 키를 확인하세요.',zigzagData:'지그재그 주문 데이터가 변경되었거나 처리할 수 없는 형식입니다. 다시 확인하세요.',noeulDenied:'노을 웹 관리자 승인이 필요하거나 연결이 만료되었습니다.',noeulRead:'노을 웹 주문 조회에 실패했습니다. 잠시 후 다시 확인하세요.',seller:'판매자 API 연결 실패 · 키, 주문 조회 권한 및 허용 IP를 확인하세요.',limit:'요청이 많습니다. 1분 후 다시 시도하세요.',settings:'주소와 인증 정보를 확인하세요.',siteAuth:'인증 실패 · 키 종류와 주문 조회 권한을 확인하세요. 로그인 비밀번호는 사용할 수 없습니다.',connection:'주문 API에 연결할 수 없습니다. 홈페이지 주소가 아닌 HTTPS 주문 조회 주소인지 확인하세요.',format:'주문 데이터 형식, 중복 번호 또는 100건 제한을 확인하세요.'})[result.error]||'연결 서버를 확인하세요.')
 return result
}

export async function signInWorkspace(credentials){
 if(!client)throw Error('Missing configuration')
 if(credentials){
  const {data,error}=await client.auth.signInWithPassword(credentials)
  if(error||!data.session)throw Error('Login failed')
  sessionStorage.noeulLogin='yes'
  location.replace('/')
  return
 }
 const {error}=await client.auth.signInWithOAuth({
  provider:'google',options:{redirectTo:location.origin+'/',queryParams:{prompt:'select_account'}}
 })
 if(error)throw error
}


export async function registerWorkspace(email,password){
 if(!client||!isNoeulProduction(location.origin)||!email||password.length<8)throw Error('registration')
 const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/'}})
 if(error){
  if(error.status===429)throw Error('wait')
  throw Error('registration')
 }
 if(data.session){
  sessionStorage.noeulLogin='yes'
  location.replace('/')
  return true
 }
 return false
}

export async function isClAdmin(){
 if(!user||!cloud)return false
 const {data,error}=await client.rpc('cl_admin_status')
 if(error)throw error
 return data===true
}
export async function clMembers(offset=0){
 if(!user||!cloud)throw Error('로그인 필요')
 const {data,error}=await client.rpc('cl_admin_members',{start_at:offset})
 if(error||!Array.isArray(data))throw Error('조회 권한 확인 필요')
 return data
}

export async function billing(name,args={}){
 if(!user||!cloud)throw Error('로그인 필요')
 const {data,error}=await client.rpc(name,args)
 if(error)throw error
 return data
}
