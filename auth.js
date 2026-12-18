// server.mjs supplies public client settings in memory.
const client=url&&key&&location.protocol!=='file:'?self.supabase.createClient(url,key,{
 auth:{flowType:'pkce',storage:sessionStorage,detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}
}):null
const callback=location.search.includes('code=')||location.search.includes('error=')
export const cloud=Boolean(client&&(callback||sessionStorage.noeulLogin))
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
 const {data,error}=await client.from('orders').select('payload').order('id').range(records.length,records.length+499)
 if(error)throw error
 if(!data.length)return records
 records.push(...data.map(r=>r.payload))
 }
}
export async function saveCloud(n,old){
 n.version=(old?.version||0)+1
 const row={payload:n,version:n.version}
 const table=client.from('orders')
 const q=old?table.update(row).eq('id',n.id).eq('version',old.version):table.insert({...row,id:n.id})
 const {error}=await q.select('id').single()
 if(error)throw error
}
export async function preferences(value){
 if(!user)throw Error('로그인 필요')
 const table=client.from('order_preferences')
 const {data,error}=value?await table.upsert({owner_id:user.id,settings:value}).select('settings').single():await table.select('settings').maybeSingle()
 if(error)throw error
 return data?.settings
}
export async function logout(){
 try{await readMarkets('/naver/disconnect').catch(()=>{});await client.auth.signOut({scope:'local'})}finally{sessionStorage.removeItem('noeulLogin');location.replace(location.origin+'/')}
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
