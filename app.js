import {orderLines,maskedPhone,websiteApi,claimActions,recordClaim,mergedStatus,channelScope,parseWebsiteCsv,cloud,loadCloud,saveCloud,login,logout,authenticate,preferences,user,readMarkets} from './cloud.js'
const $=q=>document.querySelector(q)
const carriers=['택배사 선택','CJ대한통운','한진택배','롯데택배','우체국택배','로젠택배','기타']
const trackingSites=['','https://www.cjlogistics.com/ko/tool/parcel/tracking','https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillSch.do?mCode=MN038','https://www.lottegl.com/mobile/reservation/tracking/index','https://www.epost.go.kr/','https://www.ilogen.com/']
let prefs={}
const channels=['네이버','쿠팡','에이블리','지그재그','개인 ID','노을 웹']
const modes=['전체','판매 주문','개인 구매']
const states=['신규 주문','배송 준비','배송 중','배송 완료','취소 요청','취소 완료','반품 요청','반품 완료','교환 요청','교환 완료','결제 대기','결제 확인 중','환불 대기','환불 완료','결제 만료']
const paths=[
'M4 3h16v18H4z M8 8h8M8 12h8M8 16h5',
'M3 6l9-4 9 4v12l-9 4-9-4z M3 6l9 5 9-5M12 11v11M8 4l9 5',
'M2 5h13v12H7M3 17H2V5M15 9h4l3 4v4h-2M15 17h1 M7 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
'M4 10a8 8 0 1 1 2 8M4 4v6h6M12 8v5l3 2',
'M5 5l14 14M19 5L5 19',
'M9 5l-6 6 6 6M3 11h12a6 6 0 0 1 0 12',
'M3 7h18l-4-4M21 17H3l4 4',
'M3 4h18v16H3zM3 10h18M7 15h3',
'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6','M9 6l6 6-6 6','M6 12h12M12 6v12']
const icon=i=>`<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path d="${paths[i]}"/></svg>`
const tones=['#e45736:#fff0e9','#ab7314:#fff5d9','#356bce:#eaf2ff','#16805f:#e5f7ef','#c94152:#ffebef','#8152bf:#f3ebff']
const tone=i=>{let [a,b]=tones[i].split(':');return `color:${a};background:${b}`}
const brand=i=>i>=6?'<b class="brand webBrand">W</b>':`<b class="brand" style="background:${['#02bf59','#3975e9','#fc4966','#21212a','#9380c7','#eb593c'][i]}">${['N','C','A','Z','P','노'][i]}</b>`
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const day=(ago=0)=>new Date(Date.now()+32400000-86400000*ago).toISOString().slice(0,10)
const fmt=n=>Number(n).toLocaleString('ko-KR')
const options=(arr,v)=>arr.map((s,i)=>`<option value="${i}" ${i==v?'selected':''}>${esc(s)}</option>`).join('')
const demo=()=>Array.from({length:54},(_,i)=>({
 id:crypto.randomUUID(),mode:i%3===1?2:1,channel:i%5,date:day(Math.floor(i/4)),num:'NO-'+day(Math.floor(i/4)).slice(2).replaceAll('-','')+'-'+(528-i),
 product:['소프트 케이블 니트','데일리 와이드 데님','클래식 미니 숄더백','울 블렌드 가디건','코튼 오버핏 셔츠','플리츠 롱 스커트'][i%6],
 option:['오트밀 / FREE','중청 / M','블랙','로즈 / S','아이보리 / L','차콜 / M'][i%6],
 person:['김지우','모먼트','이수빈','박하은','오브제','윤서연'][i%6],price:[39000,42800,29000,56000,32000,38900][i%6],qty:1,status:[0,1,2,6,3,8,0,4,3,2,1,0,3,3,2,3,3,0,2,3,3,1,3,3][i%24],history:[]}))
let area=cloud?'cloud':localStorage.area==='local'?'local':'demo',orders=[],mode=0,tab=-1,group=0,page=0,shown=[]
const names=['전체 주문','신규 주문','배송 관리','처리 대기','취소 관리','반품 관리','교환 관리']
const groups=[states.map((_,i)=>i),[0],[1,2,3],[4,6,8,10,11,12],[4,5,14],[6,7,12,13],[8,9]]
const pageSize=50
const dialog=$('dialog')
function toast(s){$('output').textContent=s;$('output').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('output').hidden=true,3300)}
function scope(){return channelScope(channels,orders,area,prefs,mode,tab)}
function reset(){page=0;$('#query').value='';$('#status').value='-1';$('#period').value=0;render()}
function go(i){group=i;reset()}
async function load(){
 prefs=(cloud?await preferences():JSON.parse(localStorage.getItem('prefs-'+area)||'null'))||{}
 registerSites()
 const data=area==='cloud'?await loadCloud():JSON.parse(localStorage.getItem('orders-'+area)||'null')
 orders=data??(area==='demo'?demo():[])
 localStorage.area=area
 tab=-1;mode=0;go(0)
}
$('#status').innerHTML='<option value="-1">전체 상태</option>'+options(states)
$('#date').textContent=new Date().toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long',timeZone:'Asia/Seoul'})
$('#search').insertAdjacentHTML('afterbegin',icon(9))
$('#export').insertAdjacentHTML('afterbegin',icon(8))
$('#storage').insertAdjacentHTML('afterbegin',icon(7))
$('#add').innerHTML=icon(11)+'주문 등록'
function picture(p){
 let j=['니트','데님','백','가디건','셔츠','스커트'].findIndex(t=>p.includes(t))
 if(j<0)return '<span style="padding:11px;background:#f2f4f7;border-radius:8px">'+icon(1)+'</span>'
 const color=['#c9ac8a','#547393','#333135','#c78086','#e2d9c7','#656476'][j]
 return `<svg viewBox="0 0 48 48" style="background:${['#f3eee8','#e9edf2','#ebe8e4','#faeeee','#eeeae7','#edecef'][j]}"><g fill="${color}" stroke="#0002" stroke-width=".8">${j===1?'<path d="M14 5H34L39 43H26L24 17L22 43H9Z"/><path d="M14 9H34M24 9v7" fill="none"/>':j===2?'<path d="M14 24Q24 -6 34 24" fill="none" stroke="#383739" stroke-width="3"/><rect x="8" y="19" width="32" height="20" rx="6"/><path d="M9 23Q24 32 39 23" fill="none" stroke="#fff5"/><rect x="22" y="26" width="4" height="4" fill="#d2b177"/>':j===5?'<path d="M15 8H33L42 39Q24 44 6 39Z"/>':'<path d="M18 6Q24 14 30 6L38 10L45 35L38 38L33 22L34 41H14L15 22L10 38L3 35L10 10Z"/><path d="M18 6Q24 19 30 6M15 37H33M15 22L14 12M33 22L34 12" fill="none"/>'+(j===3||j===4?'<path d="M24 13V40" stroke="#fff9" stroke-dasharray="2 3" stroke-width="2"/>':'')}</g></svg>`
}
const buttons=(arr,current)=>arr.map((s,i)=>`<button data-i="${i}" class="${current===i?'active':''}">${s}</button>`).join('')
function bind(id,fun){$(id).onclick=e=>{const b=e.target.closest('[data-i]');if(b)fun(+b.dataset.i)}}
bind('#nav',go);bind('#cards',go);bind('#modes',i=>{mode=i;reset()});bind('#tabs',i=>{tab=i;page=0;render()})
function phoneFor(o){return o.phone||o.shippingLabel?.phone||''}
function itemSummary(o){
 return orderLines(o).map(x=>[x.product,x.option,x.size&&'사이즈 '+x.size,x.qty+'개'].filter(Boolean).join(' · ')).join(' / ')
}
function quickItems(o){
 const lines=orderLines(o)
 const names=[...new Set(lines.map(x=>x.product))]
 const short=names[0]+(names.length>1?' 외 '+(names.length-1)+'종':'')
 const options=lines.map(x=>[x.option,x.size].filter(Boolean).join(' ')||'미제공').map((v,i)=>lines.length===1?v:v+' ×'+lines[i].qty).join(' / ')
 return `<div class="quickItems" title="${esc(itemSummary(o))}"><strong>${esc(short)}</strong><span>${esc(options)}</span><b>${esc(o.qty)}개</b></div>`
}
function packing(o){
 return orderLines(o).map(x=>`<div class="product packing">${picture(x.product)}<div><strong>${esc(x.product)}</strong><small>${esc(x.size?'사이즈 '+x.size:'옵션 / 사이즈')}${x.option?' · '+esc(x.option):x.size?'':' · 미제공'}</small></div><b>${esc(x.qty)}개</b></div>`).join('')
}
function render(){
 const identity=prefs.name||user?.email||'내 계정'
 $('#googleEntry').textContent=cloud?identity.slice(0,2).toUpperCase():'Google 로그인'
 $('#googleEntry').classList.toggle('avatar',cloud)
 $('#googleEntry').setAttribute('aria-label',cloud?'내 프로필':'Google 로그인')
 $('#workspace').textContent={demo:'체험 모드',local:'내 기기',cloud:'클라우드 계정'}[area]
 $('#crumb strong').textContent=group?names[group]:'주문 관리'
 $('#account').textContent={demo:'체험 모드',local:'내 기기',cloud:prefs.name||user?.email||'내 계정'}[area]+' ⌄'
 $('#title').textContent=group?names[group]:'통합 주문 관리'
 $('#modes').innerHTML=buttons(modes,mode)
 const {available,visible,scoped:base,tab:selected}=scope()
 const source=selected<0?'전체 채널':channels[selected]
 $('#sourceName').textContent=source
 $('#sourceInfo').textContent=area==='demo'?'체험 데이터':selected<0?available.length+'개 채널 · '+visible.length+'건':connectionInfo(selected)
 $('#connections').onclick=()=>$('#shops').click()
 if(tab!==selected){tab=selected;page=0}
 $('#add').disabled=!available.length
 $('#add').title=available.length?'':'채널 관리에서 먼저 사이트를 추가하세요'
 const sets=groups.map(g=>base.filter(o=>g.includes(o.status)))
 $('#nav').innerHTML='<small>주문 관리</small>'+buttons(names.map((s,i)=>icon(i)+s+'<em>'+sets[i].length+'</em>'),group).replace('<button data-i="4"','<hr><small>클레임</small><button data-i="4"')
 $('#cards').innerHTML=names.slice(0,4).map((s,i)=>`<button data-i="${i}" class="${group===i?'active':''}">${s}<strong>${sets[i].length}<span>건</span></strong><i style="${tone([0,1,2,5][i])}">${icon(i)}</i>${bars(sets[i])}</button>`).join('')
 const all=sets[group]
 const totals=visible.filter(o=>groups[group].includes(o.status))
 $('#tabs').innerHTML=available.length?[-1,...available].map(i=>`<button data-i="${i}" class="${tab===i?'active':''}">${i===-1?'전체':brand(i)+esc(channels[i])}<em>${i===-1?totals.length:totals.filter(o=>o.channel===i).length}</em></button>`).join(''):'<button id="chooseSite">＋ 채널 추가</button>'
 if(!available.length)$('#chooseSite').onclick=()=>$('#shops').click()
 const q=$('#query').value.trim().toLowerCase(),st=+$('#status').value,d=+$('#period').value
 shown=all.filter(o=>(tab<0||o.channel===tab)&&(st<0||o.status===st)&&(!d||o.date>=day(d-1)&&o.date<=day())&&[o.num,o.orderNumber,o.product,o.person,phoneFor(o),o.tracking,o.option,o.size,o.alias,o.claim?.tracking,o.claim?.reason,o.claim?.replacement].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date))
 page=Math.min(page,Math.max(0,Math.ceil(shown.length/pageSize)-1))
 $('#export').disabled=!shown.length
 $('#list').innerHTML=shown.slice(page*pageSize,page*pageSize+pageSize).map((o,i)=>`<tr data-id="${page*pageSize+i}"><td><b>${esc(o.orderNumber||o.num)}</b>${o.orderNumber&&o.orderNumber!==o.num?'<small>'+(o.channel===0?'상품주문 ':'배송번호 ')+esc(o.num)+'</small>':''}<small>${esc(o.date.replaceAll('-','.'))}</small></td><td>${brand(o.channel)} &nbsp;${esc(channels[o.channel])}</td><td>${quickItems(o)}<div class="expandedItems">${packing(o)}</div></td><td><span class="who">${esc(o.person)}</span><small>${modes[o.mode]}</small><small class="phone">☎ ${maskedPhone(phoneFor(o))}</small></td><td>${fmt(o.price)}원</td><td><span class="tag" style="${tone([0,1,2,3,4,4,5,5,2,3,1,1,5,5,4][o.status])}">${states[o.status]}</span></td><td><button aria-label="주문 상세">${icon(10)}</button></td></tr>`).join('')||'<tr><td colspan="7" style="text-align:center;padding:50px">표시할 주문이 없습니다.</td></tr>'
 $('footer').innerHTML=`총 ${shown.length}건 · 페이지당 50건<div class="actions"><button data-i="-1" ${page?'':'disabled'}>이전</button>${page+1} / ${Math.ceil(shown.length/pageSize)||1}<button data-i="1" ${(page+1)*pageSize>=shown.length?'disabled':''}>다음</button></div>`
}
bind('footer',i=>{page+=i;render()})
$('#list').onclick=e=>{let row=e.target.closest('tr[data-id]');if(row)edit(shown[row.dataset.id])}
for(let id of ['#status','#period','#query'])$(id).oninput=()=>{page=0;render()}
$('#reset').onclick=()=>{tab=-1;go(0)}
function open(title,html){
 dialog.innerHTML='<div class="row"><h2>'+title+'</h2><button aria-label="닫기">'+icon(4)+'</button></div>'+html
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.showModal()
}
const fields={mode:'주문 구분',channel:'채널',date:'주문일',num:'주문번호',product:'상품명',option:'색상 / 옵션',size:'사이즈',phone:'연락처',qty:'수량',price:'총 결제 금액 (원)',person:'주문자 / 판매처',carrier:'택배사',tracking:'송장번호',alias:'채널 ID / 별칭',status:'주문 상태',memo:'처리 사유 / 교환 옵션 / 메모',url:'원본 주문 링크'}
function edit(old,delivery=false){
 const o=old??{id:crypto.randomUUID(),mode:mode||1,channel:tab<0?scope().available[0]:tab,date:day(),num:'NO-'+Date.now().toString().slice(-9),qty:1,status:0,history:[]}
 const selects={carrier:carriers,mode:modes,channel:channels,status:states}
 open(old?'주문 상세':'주문 등록',`<p>${area==='demo'?'체험 데이터입니다. 실제 주문은 저장 공간을 변경한 후 입력하세요. ':''}판매처에 주문이나 취소·반품·교환 요청이 전송되지 않습니다.</p>${old?'<div class="packDetail"><b>'+esc(channels[o.channel])+' · 주문번호 '+esc(o.orderNumber||o.num)+' · 총 '+esc(o.qty)+'개</b>'+packing(o)+'</div>'+claimPanel(old):""}<form>${Object.entries(fields).map(([k,label])=>{
 const prop={phone:'type="tel" autocomplete="off" placeholder="미제공"',alias:'autocomplete=off',date:'type=date required',price:'type=number required min=0 max=999999999999',qty:'type=number min=1 max=99999 required',num:'required',product:'required',person:'required',url:'type=url pattern="https://.+" placeholder="https://"'}[k]||''
 return `<label class="${['memo','url','status'].includes(k)?'wide':''}">${label}${selects[k]?`<select name="${k}">${options(selects[k],o[k]).replace(k==='mode'?'<option value="0"':'<!unused','<option hidden disabled value="0"')}</select>`:`<input name="${k}" maxlength="300" ${prop} value="${esc(k==='phone'?phoneFor(o):o[k]??(k==='alias'?prefs['id'+o.channel]:'')??'')}">`}</label>`
 }).join('')}<div class="wide" id="error" style="color:#ba3723"></div><button class="primary wide">저장하기</button></form>
 ${/^https:\/\//.test(o.url)?`<p><a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">판매처에서 주문 열기 ↗</a></p>`:''}
 ${o.history.length?'<details><summary>처리 이력 ('+o.history.length+')</summary>'+o.history.map(h=>'<p>'+esc(h)+'</p>').join('')+'</details>':''}`)
 const f=$('form')
 if(old){
  if($('#makeLabel'))$('#makeLabel').onclick=()=>labelForm(old)
  for(const b of dialog.querySelectorAll('[data-claim]'))b.onclick=()=>claimForm(old,+b.dataset.claim)
  if([4,5,6,7,8,9,12,13,14].includes(old.status)){
   f.elements.status.disabled=true
  }else{
   for(const opt of [...f.elements.status.options])if([4,5,6,7,8,9,12,13].includes(+opt.value)&&+opt.value!==old.status)opt.remove()
  }
 }
 for(const choice of [...f.elements.channel.options]){
 if(!scope().available.includes(+choice.value)||(old?.imported&&+choice.value!==old.channel))choice.remove()
 }
 if(old?.imported){
 f.elements.num.readOnly=true
 if(o.items?.length)for(const key of ['product','qty','size','option'])f.elements[key].readOnly=true
 for(const choice of [...f.elements.mode.options])if(+choice.value!==old.mode)choice.remove()
 }
 if(!old)f.elements.channel.onchange=()=>{f.elements.alias.value=prefs['id'+f.elements.channel.value]||''}
 if(delivery)f.elements.carrier.focus()
 $('form').onsubmit=async e=>{
 e.preventDefault()
 const f=e.target,n={...o,...Object.fromEntries(new FormData(f))}
 for(const k in fields)n[k]=String(n[k]??"").trim()
 for(const k of ['mode','channel','qty','price','status'])n[k]=Number(n[k])
 if(!n.num||!n.person||!n.product)return $('#error').textContent='필수 항목을 입력하세요.'
 if(orders.some(x=>x.id!==n.id&&x.channel===n.channel&&x.mode===n.mode&&x.num===n.num))return $('#error').textContent='같은 채널과 구분에 이미 등록된 주문번호입니다.'
 n.history=[new Date().toLocaleString('ko-KR')+' · '+states[n.status]+' '+(carriers[n.carrier]&&+n.carrier?carriers[n.carrier]:'')+' '+n.tracking+' '+n.memo,...o.history]
 let next=[n,...orders.filter(x=>x.id!==n.id)]
 f.querySelector('button').disabled=true
 try{
 if(area==='cloud'){if(syncBusy)throw Error();await saveCloud(n,old)}
 else localStorage.setItem('orders-'+area,JSON.stringify(next))
 orders=next;dialog.close();if(tab!==-1)tab=n.channel;if(mode&&mode!==n.mode)mode=0;go(0);toast('주문이 저장되었습니다.')
 }catch{f.querySelector('button').disabled=false;$('#error').textContent='저장 실패 · 저장 공간과 연결을 확인하세요.'}
 }
}
$('#add').onclick=()=>edit()
$('#export').onclick=()=>{
 const rows=[[...Object.values(fields),"최근 처리 사유","교환 옵션","클레임 송장"],...shown.map(o=>[...Object.keys(fields).map(k=>k==='phone'?maskedPhone(phoneFor(o)):k==='size'&&o.items?.length?o.items.map(x=>x.size).join(' / '):({carrier:carriers,channel:channels,mode:modes,status:states})[k]?.[o[k]]??o[k]),o.claim?.reason,o.claim?.replacement,o.claim?.tracking])]
 const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/^([\s]*[=+@-]|[\t\r\n])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.download=area+'-'+day()+'.csv';a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('#account').onclick=$('#storage').onclick=()=>{
 if(cloud)return profile()
 open('저장 공간',`<p>체험 주문과 실제 주문은 분리됩니다. 내 기기의 주문은 이 브라우저에만 저장되며 사이트 데이터 삭제 시 사라집니다. 공용 PC에서는 사용하지 마세요. CSV로 백업하세요.</p><button id="local">내 기기 · 실제 주문</button><button id="demo">체험 모드</button>${cloud?'<button id="logout">로그아웃</button>':'<p>Supabase 연결 설정은 프로젝트 안내를 확인하세요.</p>'}`)
 for(const key of ['local','demo'])$('#'+key).onclick=()=>{area=key;dialog.close();load()}
 if(cloud)$('#logout').onclick=logout
}
function profile(){
 open('내 계정',`<p>${cloud?esc(user.email):area==='demo'?'체험 모드 · 예시 데이터':'내 기기 · 이 브라우저에만 저장됩니다.'}</p>
 <form><label class="wide">표시 이름<input name="name" value="${esc(prefs.name)}" maxlength="40" required></label>
 <button class="primary wide">프로필 저장</button></form>
 <button id="signin">${cloud?'로그아웃':'Google 로그인'}</button>
 ${cloud?'':'<button id="choose">저장 공간 선택</button>'}`)
 $('#signin').onclick=cloud?logout:login
 if(!cloud)$('#choose').onclick=$('#storage').onclick
 savePreferences()
}
let preferenceQueue=Promise.resolve()
function updatePrefs(change){
 const task=preferenceQueue.then(async()=>{
 const next=change(prefs)
 if(cloud)await preferences(next)
 else localStorage.setItem('prefs-'+area,JSON.stringify(next))
 prefs=next
 registerSites()
 })
 preferenceQueue=task.catch(()=>{})
 return task
}
async function setSite(i,added){
 if(prefs.sites?.[i]===added)return
 await updatePrefs(p=>({...p,sites:{...p.sites,[i]:added}}))
}
function savePreferences(){
 $('form').onsubmit=async e=>{
 e.preventDefault()
 const values=Object.fromEntries(new FormData(e.target))
 const manual=[...e.target.querySelectorAll('[data-site]')].map(b=>[b.dataset.site,b.checked])
 try{
 await updatePrefs(p=>({...p,...values,sites:{...p.sites,...Object.fromEntries(manual)}}))
 dialog.close();render();toast('설정이 저장되었습니다.')
 }catch{e.target.querySelector('button').textContent='저장 실패 · 다시 시도'}
 }
}
$('#profile').onclick=profile
$('#googleEntry').onclick=()=>cloud?profile():login()
$('#shops').onclick=()=>{
 open('채널 관리',`<p>연동한 사이트와 직접 추가한 채널만 주문 목록에 표시됩니다. 수동 채널을 해제해도 기존 주문은 보관됩니다. 별칭 란에 비밀번호나 API 키를 입력하지 마세요. 판매자 API는 전용 연결 화면에서 설정하세요. 에이블리·지그재그·개인 구매는 수동 관리입니다.</p>
 <form>${channels.slice(0,6).map((c,i)=>`<label class="wide channel"><span>${brand(i)} ${c}</span><input name="id${i}" maxlength="60" placeholder="ID / 별칭" autocomplete="off" value="${esc(prefs['id'+i])}"><small>${cloud&&(i<2||i===5)?esc(location.protocol==='https:'?connectionInfo(i):marketState[i]):`<span style="display:flex;align-items:center;gap:4px"><input type="checkbox" style="width:16px;height:16px" data-site="${i}" aria-label="${c} 추가" ${scope().available.includes(i)?'checked':''}>추가</span>`}</small></label>`).join('')}
 <button class="primary wide">채널 정보 저장</button></form>`)
 if(location.protocol==='https:'){sellerPanel();sitePanel()}
 if(cloud&&bridgeAvailable()){
 const refresh=document.createElement('button')
 refresh.textContent='판매 주문 동기화'
 refresh.onclick=async()=>{refresh.disabled=true;await refreshMarkets();refresh.textContent=marketState.filter(Boolean).join(' · ');refresh.disabled=false}
 dialog.append(refresh)
 const nv=document.createElement('button')
 nv.textContent='네이버 스마트스토어 연결'
 nv.onclick=connectNaver
 dialog.append(nv)
 const web=document.createElement('button')
 web.textContent='노을 웹 자동 연동 · www.noeul.me'
 web.onclick=connectWeb
 dialog.append(web)
 }
 savePreferences()
}
$('#shipping').onclick=()=>{
 const items=scope().scoped.filter(printable)
 open('송장 관리',`<p>${modes[mode]} · ${items.length}건 · 송장번호를 복사해 택배사에서 조회하세요. 운송장 발급 및 배송 상태 변경은 자동으로 처리되지 않습니다.</p>
 <input id="findParcel" placeholder="주문번호, 상품명, 송장번호 검색" type="search">
 <div id="parcels"></div>`)
 function draw(){
 const query=$('#findParcel').value.toLowerCase()
 $('#parcels').innerHTML=items.map((o,i)=>{
 if(![o.num,o.tracking,o.product,o.person].join(' ').toLowerCase().includes(query))return ''
 const link=trackingSites[o.carrier]
 return `<div class="parcel"><div><strong>${esc(itemSummary(o))}</strong><small>${esc(o.num)} · ${states[o.status]}</small><small>${+o.carrier?carriers[o.carrier]:''} ${esc(o.tracking)||'송장 미등록'}</small></div>
 ${o.tracking?`<button data-copy="${i}">복사</button>${link?`<a href="${link}" target="_blank" rel="noopener noreferrer">조회 ↗</a>`:''}`:''}
 <button data-label="${i}">라벨 인쇄</button><button data-edit="${i}">${o.tracking?'수정':'송장 등록'}</button></div>`
 }).join('')||'<p>표시할 주문이 없습니다.</p>'
 }
 $('#findParcel').oninput=draw
 $('#parcels').onclick=async e=>{
 const b=e.target
 if(b.dataset.label!==undefined)labelForm(items[b.dataset.label])
 if(b.dataset.edit!==undefined)edit(items[b.dataset.edit],true)
 if(b.dataset.copy!==undefined){
 try{await navigator.clipboard.writeText(items[b.dataset.copy].tracking);b.textContent='복사됨'}catch{b.textContent='직접 복사'}
 }
 }
 draw()
}
function connectNaver(){
 if(location.protocol==='https:')return toast('네이버 연결은 PC 로컬 앱에서 진행하세요.')
 open('네이버 스마트스토어 연결',`<p><a target="_blank" rel="noopener noreferrer" href="https://apicenter.commerce.naver.com/ko">네이버 커머스API센터 ↗</a>에서 내 스토어 애플리케이션의 주문 조회 권한을 확인하세요. 개인 구매 내역은 지원하지 않습니다.</p>
 <p>최근 24시간에 변경된 판매 주문을 조회하고 내 Supabase에 저장합니다. 대시보드가 열려 있으면 5분마다 확인합니다. 네이버 비밀번호를 입력하지 마세요.</p>
 <form autocomplete="off"><label class="wide">애플리케이션 ID<input name="client_id" required maxlength="150" autocomplete="off"></label>
 <label class="wide">애플리케이션 시크릿<input name="secret" type="password" required maxlength="120" autocomplete="off"></label>
 <small class="wide">인증 정보는 로컬 서버 메모리에 최대 8시간 유지됩니다. 로그아웃 또는 서버 재시작 시 다시 연결하세요.</small>
 <button class="primary wide">연결 및 주문 가져오기</button></form>
 <p id="nvStatus" role="status"></p><button id="nvNow">지금 동기화</button><button id="nvOff">연결 해제</button>`)
 const form=$('form'),msg=$('#nvStatus')
 msg.textContent=marketState[0]
 async function act(path){
 if(syncBusy){msg.textContent='동기화 중입니다. 잠시 후 다시 시도하세요.';return}
 const credentials=path==='/naver/connect'?Object.fromEntries(new FormData(form)):undefined
 if(credentials){credentials.secret=credentials.secret.trim();form.reset()}
 msg.textContent='확인 중…'
 await refreshMarkets(path,credentials)
 msg.textContent=marketState[0]
 }
 form.onsubmit=e=>{e.preventDefault();act('/naver/connect')}
 $('#nvOff').onclick=()=>act('/naver/disconnect')
 $('#nvNow').onclick=()=>act('/sync')
}
const bridgeAvailable=()=>location.origin==='http://127.0.0.1:5189'
function bridge(type){
 return new Promise(resolve=>{
 const id=crypto.randomUUID()
 const finish=result=>{clearTimeout(timer);window.removeEventListener('message',receive);resolve(result||{status:'다시 연결하세요'})}
 function receive(e){
 if(e.origin===location.origin&&e.source===window&&e.data?.source==='noeul-extension'&&e.data.id===id)finish(e.data.data)
 }
 const timer=setTimeout(()=>finish({status:type==='ping'?'Chrome 확장 프로그램 필요':'연동 시간 초과'}),type==='ping'?800:60000)
 window.addEventListener('message',receive)
 window.postMessage({source:'noeul-app',type,id},location.origin)
 })
}
function updateWebStatus(status){
 marketState[5]=status
 for(const el of document.querySelectorAll('#webMsg,#directStatus'))el.textContent='노을 웹 · '+status
}
let fetchingWeb=false
async function syncWebsite(){
 if(!user||!cloud||fetchingWeb||!bridgeAvailable())return
 if(syncBusy){setTimeout(syncWebsite,2000);return}
 fetchingWeb=true
 try{
 if((await bridge('ping')).status!=='ok')return updateWebStatus('확장 프로그램 필요')
 updateWebStatus('확인 중…')
 const data=await bridge('read')
 if(!data.rows)return updateWebStatus(data.status)
 if(!Array.isArray(data.rows)||data.rows.some(r=>r.channel!==5||typeof r.num!=='string'||!Number.isInteger(r.status)||!states[r.status]||typeof r.product!=='string'||!Number.isSafeInteger(r.qty)||!Number.isSafeInteger(r.price)))return updateWebStatus('주문 형식 확인 필요')
 const count=await refreshMarkets('/direct',data.rows)
 updateWebStatus(count===undefined?'저장 실패 · 새로고침 후 확인':data.status+' · '+new Date().toLocaleTimeString('ko-KR'))
 }finally{fetchingWeb=false}
}
window.addEventListener('message',e=>{
 if(!bridgeAvailable()||!user||e.origin!==location.origin||e.source!==window||e.data?.source!=='noeul-extension')return
 if(e.data.id==='ready')syncWebsite()
 if(e.data.id==='status')updateWebStatus(e.data.data?.status||'다시 연결하세요')
})
async function connectWeb(){
 open('노을 웹 자동 연동',`<p>Google로 로그인한 www.noeul.me 관리자 탭에서 주문 연동을 승인하세요. 두 탭이 열려 있는 동안 5분마다 웹 주문을 확인합니다. 새로고침하거나 탭을 닫으면 다시 연결하세요.</p>
 <p>주문번호, 이름, 연락처, 상품별 사이즈와 수량, 금액, 상태 및 송장 정보가 내 Supabase 계정에 저장됩니다. 웹사이트 주문은 변경하지 않습니다.</p>
 <p id="webMsg" role="status"></p>
 <button class="primary" id="pairNoeul" disabled>관리자 탭 열고 연결하기</button>
 <button id="readWeb">지금 동기화</button><button id="stopWeb">연동 중지</button>
 <details id="installWeb"><summary>Chrome 확장 프로그램 설치</summary><p>Chrome에서 chrome://extensions 를 열고 개발자 모드를 켠 뒤 ‘압축해제된 확장 프로그램을 로드합니다’를 선택하고 프로젝트의 NoeulSync 폴더를 지정하세요. 이 대시보드를 새로고침하세요.</p></details>`)
 const pair=$('#pairNoeul')
 pair.dataset.owner=user.email
 $('#readWeb').onclick=syncWebsite
 $('#stopWeb').onclick=async()=>{
 const reply=await bridge('stop')
 updateWebStatus(reply.status)
 if(reply.status==='연결 해제'){await setSite(5,false);render()}
 }
 updateWebStatus(marketState[5])
 const connected=(await bridge('ping')).status==='ok'
 pair.disabled=!connected
 if(!connected&&$('#installWeb')){$('#installWeb').open=true;updateWebStatus('Chrome 확장 프로그램 필요')}
}
let syncBusy=false,marketState=['설정 필요','설정 필요','','','','로그인 필요']
async function refreshMarkets(path,credentials){
 if(syncBusy||!user||area!=='cloud'||dialog.querySelector('#backOrder')?.disabled&&dialog.open)return
 if(location.protocol==='https:'&&path!=='/custom'){
  marketState[0]='마켓 연동은 PC 로컬 앱에서 진행하세요.'
  marketState[1]=''
  return
 }
 syncBusy=true
 try{
 let count=0
 const results=path==='/custom'?[credentials]:path==='/direct'?[{channel:5,status:'직접 연동',rows:credentials}]:(await readMarkets(path,credentials)).slice(0,2)
 for(const [index,result] of results.entries()){
 const i=result.channel??index
 marketState[i]=result.status
 if(i<6&&Array.isArray(result.rows))await setSite(i,true)
 if(path==='/naver/disconnect'&&i===0&&result.status==='연결 해제')await setSite(i,false)
 for(const row of result.rows||[]){
 const old=orders.find(x=>x.mode===1&&x.channel===row.channel&&x.num===row.num)
 if(old&&!old.imported)continue
 const snapshot=JSON.stringify(row)
 if(old?.snapshot===snapshot)continue
 const n={id:crypto.randomUUID(),memo:'',url:'',carrier:'0',tracking:'',alias:prefs['id'+i]||'',...old,...row,mode:1,imported:true,snapshot}
 n.status=mergedStatus(old,row.status)
 if(!row.carrier||row.carrier==='0')n.carrier=old?.carrier||'0'
 if(old?.tracking&&!row.tracking)n.tracking=old.tracking
 n.history=[new Date().toLocaleString('ko-KR')+' · '+channels[i]+' 동기화 · '+states[n.status],...(old?.history||[])]
 await saveCloud(n,old)
 count++
 orders=[n,...orders.filter(x=>x.id!==n.id)]
 }
 }
 return count
 }catch(e){if(path==='/custom')throw Error('저장 실패 · 새로고침 후 다시 시도하세요.');if(path==='/direct')marketState[5]='저장 실패';else marketState[0]='동기화 실패 · 로그인 및 API 설정 확인'}
 finally{syncBusy=false;render()}
}
authenticate().then(load).then(()=>{
 if(cloud){
 if(location.protocol==='https:'){
  const pollSites=async()=>{
   if(document.hidden||dialog.open)return
   for(const index of [0,1,...connectedSites().map((_,j)=>j+6)]){
    const site=connection(index)
    if(!site)continue
    if(!site.token||dialog.open)continue
    await syncSite(index).catch(()=>{})
   }
  }
  pollSites()
  setInterval(pollSites,300000)
  return
 }
 const direct=document.createElement('button')
 direct.id='directStatus';direct.onclick=connectWeb
 $('#date').replaceWith(direct)
 const poll=async()=>{await syncWebsite();if(!syncBusy)await refreshMarkets()}
 poll();setInterval(poll,300000)
 }
}).catch(()=>login())

function claimLabel(action){
 return action===-1?'요청 철회':states[action]
}
function claimPanel(o){
 const actions=claimActions(o)
 const c=o.claim
 return `<div class="claims">
 ${printable(o)?'<button id="makeLabel" type="button">배송 라벨 인쇄</button>':""}<div class="row"><strong>클레임 관리</strong><span>${states[o.status]}</span></div>
 ${c?'<p>'+[c.stamp,claimLabel(c.action),c.reason,c.replacement,c.tracking].filter(Boolean).map(esc).join(' · ')+'</p>':''}
 ${actions.length?'<div class="claimActions">'+actions.map(a=>'<button type="button" data-claim="'+a+'">'+claimLabel(a)+'</button>').join('')+'</div>':'<p>현재 상태에서 처리할 추가 요청이 없습니다.</p>'}
 </div>`
}
function claimForm(o,action){
 const label=claimLabel(action)
 const extra=action===8?'<label class="wide">교환 상품 / 옵션<input name="replacement" maxlength="150" placeholder="예: 블랙 / L" required></label>':''
 const parcel=[6,7,8,9].includes(action)?'<label class="wide">'+(action===9?'재배송':'회수')+' 송장번호 (선택)<input name="tracking" maxlength="80"></label>':''
 open(label,`<div class="claims"><strong>${esc(o.product)}</strong><p>${esc(o.num)} · ${esc(o.option)} · ${esc(o.qty)}개</p>
 ${states[o.status]} → ${states[action===-1?o.claim.previous:action]}
 ${o.claim?'<p>이전 기록 · '+[o.claim.reason,o.claim.replacement,o.claim.tracking].filter(Boolean).map(esc).join(' · ')+'</p>':''}</div>
 <form><label class="wide">처리 사유<input name="reason" required maxlength="300" autocomplete="off" placeholder="처리 사유나 확인 내용을 입력하세요"></label>
 ${extra}${parcel}
 <div class="wide notice">이 대시보드에만 기록됩니다. 판매처 접수, 택배 수거, 결제 취소 및 환불은 별도로 진행하세요.</div>
 <div class="wide" role="alert" id="error"></div>
 <button type="button" id="backOrder">돌아가기</button><button class="primary" type="submit">${label} 기록</button></form>`)
 dialog.scrollTop=0
 const form=dialog.querySelector('form')
 $('#backOrder').onclick=()=>edit(o)
 form.elements.reason.focus()
 form.onsubmit=async e=>{
  e.preventDefault()
  const submit=form.querySelector('[type=submit]')
  if(submit.disabled)return
  const stamp=new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})
  let n
  try{n=recordClaim(o,action,Object.fromEntries(new FormData(form)),stamp)}
  catch(err){$('#error').textContent=err.message;return}
  n.history=[[stamp,label,n.claim.reason,n.claim.replacement,n.claim.tracking&&'송장 '+n.claim.tracking].filter(Boolean).join(' · '),...(o.history||[])]
  submit.disabled=true
  $('#backOrder').disabled=true
  dialog.querySelector('button').disabled=true
  dialog.oncancel=e=>e.preventDefault()
  try{
   if(syncBusy||!orders.includes(o))throw Error()
   const next=orders.map(item=>item===o?n:item)
   if(area==='cloud')await saveCloud(n,o)
   else localStorage.setItem('orders-'+area,JSON.stringify(next))
   orders=next
   dialog.close()
   go(action===-1?0:action<=5?4:[8,9].includes(action)?6:5)
   toast(label+' 기록이 저장되었습니다.')
  }catch{
   $('#error').textContent='저장하지 못했습니다. 연결과 최신 주문 상태를 확인한 후 새로고침하세요.'
  }finally{
   dialog.oncancel=null
   submit.disabled=false
   $('#backOrder').disabled=false
   dialog.querySelector('button').disabled=false
  }
 }
}

function printable(o){return [0,1,2,3,6,8,9].includes(o.status)}
function labelForm(o,draft){
 if(!printable(o))return
 const data=draft||{recipient:o.person,phone:phoneFor(o),carrier:o.carrier||0,tracking:o.tracking,...o.shippingLabel}
 const fields=[
  ['recipient','받는 분',30],['phone','연락처',20],['postal','우편번호',10],['tracking','송장번호',35],
  ['address','배송 주소 (상세 주소 포함)',120],['sender','보내는 분',30],['senderPhone','발송인 연락처',20],
  ['from','보내는 주소',100],['note','배송 요청 사항',60]]
 open('배송 라벨',`<p>${esc(o.num)} · ${esc(o.product)} · ${esc(o.qty)}개</p>
 <form id="labelForm">
 <label class="wide">택배사<select name="carrier" required>${options(carriers,data.carrier).replace('value="0"','value="" disabled')}</select></label>
 ${fields.map(([k,title,max])=>`<label class="${max>35?'wide':''}">${title}${['note','tracking'].includes(k)?' (선택)':''}<input name="${k}" maxlength="${max}" value="${esc(data[k])}" ${['note','tracking'].includes(k)?'':'required'} autocomplete="off"></label>`).join('')}
 <div class="wide notice">100 × 150 mm 주소 라벨입니다. 택배사 공식 운송장이나 집하 예약을 대신하지 않습니다. 인쇄만 하면 입력한 정보는 저장되지 않습니다.</div>
 ${area==='demo'?'':'<label class="wide remember"><input type="checkbox" name="remember" '+(draft?.remember?'checked':'')+'> 주소와 송장 정보를 이 주문에 저장</label>'}
 <div role="alert" id="error" class="wide"></div>
 <button type="button" id="backLabel">주문 상세</button><button class="primary">미리보기</button></form>`)
 dialog.scrollTop=0
 $('#backLabel').onclick=()=>edit(o)
 $('#labelForm').onsubmit=e=>{
  e.preventDefault()
  const d=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()]))
  if(!+d.carrier||fields.some(([k])=>!['note','tracking'].includes(k)&&!d[k]))return $('#error').textContent='필수 항목을 입력하세요.'
  previewLabel(o,d)
 }
}
function previewLabel(o,d){
 open('인쇄 미리보기',`<p>100 × 150 mm · 실제 크기 · 여백 없음 · 머리글/바닥글 끄기</p>
 <div class="paperScroll"><div class="labelPaper">
 <div class="labelHead"><b>${esc(carriers[d.carrier])}</b><span>${area==='demo'?'견본 · ':''}주소 라벨</span></div>
 <div class="labelTo"><small>받는 분 · ${esc(d.postal)}</small><b>${esc(d.recipient)}　${esc(d.phone)}</b><strong>${esc(d.address)}</strong></div>
 <div><small>보내는 분</small><b>${esc(d.sender)}　${esc(d.senderPhone)}</b>${esc(d.from)}</div>
 <div><small>상품 · ${esc(o.qty)}개</small>${esc(itemSummary(o))}</div>
 ${d.note?'<div>요청 · '+esc(d.note)+'</div>':''}
 <div class="labelFoot"><b>송장　${esc(d.tracking||'미등록')}</b>주문　${esc(o.num)}<small>택배사 공식 운송장이 아닙니다</small></div>
 </div></div>
 <p id="error" role="alert"></p><div class="claimActions"><button id="revise">수정</button><button class="primary" id="printNow">${d.remember?'저장 후 ':''}인쇄 / PDF</button></div>`)
 dialog.scrollTop=0
 $('#revise').onclick=()=>labelForm(o,d)
 const paper=$('.labelPaper'),print=$('#printNow')
 if(paper.scrollHeight>paper.clientHeight+1||paper.scrollWidth>paper.clientWidth+1){
  $('#error').textContent='라벨 크기를 초과했습니다. 입력 내용을 줄여주세요.'
  print.disabled=true
 }
 print.onclick=async()=>{
  print.disabled=true
  const close=dialog.querySelector('button')
  close.disabled=$('#revise').disabled=true
  dialog.oncancel=e=>e.preventDefault()
  try{
   if(d.remember){
    if(syncBusy||!orders.includes(o))throw Error()
    const {carrier,tracking,remember,...shippingLabel}=d
    const n={...o,carrier,tracking,shippingLabel,history:[new Date().toLocaleString('ko-KR')+' · 배송 라벨 저장',...o.history]}
    const next=orders.map(x=>x===o?n:x)
    if(area==='cloud')await saveCloud(n,o)
    else localStorage.setItem('orders-'+area,JSON.stringify(next))
    orders=next
    o=n
    d.remember=''
    print.textContent='인쇄 / PDF'
    render()
   }
   const copy=paper.cloneNode(true)
   copy.id='printSheet'
   document.body.append(copy)
   try{window.print()}finally{copy.remove()}
  }catch{$('#error').textContent='저장 또는 인쇄 실패 · 주문 상태와 연결을 확인하세요.'}
  finally{dialog.oncancel=null;close.disabled=$('#revise').disabled=print.disabled=false}
 }
}

function bars(rows){
 const counts=Array.from({length:7},(_,i)=>{const date=day(6-i);return rows.filter(o=>o.date===date).length})
 return '<div class="bars" title="최근 7일 · '+counts.join(' / ')+'건">'+counts.map(n=>'<b style="height:'+Math.max(2,Math.round(n*32/Math.max(1,...counts)))+'px"></b>').join('')+'</div>'
}
$('#quick').onclick=()=>$('#shipping').click()
$('#fold').onclick=()=>document.body.classList.toggle('folded')
const fitDesktop=matchMedia('(min-width:1000px)')
function wideList(on){
 document.body.classList.toggle('wideList',on&&fitDesktop.matches)
 $('#wideList').textContent=document.body.classList.contains('wideList')?'기본 화면 · Esc':'50건 한눈에'
 $('#wideList').setAttribute('aria-pressed',String(document.body.classList.contains('wideList')))
}
$('#wideList').onclick=()=>wideList(!document.body.classList.contains('wideList'))
fitDesktop.addEventListener('change',()=>wideList(false))
$('#density').onclick=()=>{
 const expanded=document.body.classList.toggle('expanded')
 $('#density').setAttribute('aria-pressed',String(expanded))
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open)wideList(false)})


document.addEventListener('keydown',e=>{
 if(dialog.open)return
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#query').focus()}
})

function connectedSites(){return cloud&&Array.isArray(prefs.websites)?prefs.websites:[]}
function registerSites(){
 channels.splice(6,channels.length,...connectedSites().map(site=>site.name))
}
const siteBusy=new Set()
async function syncSite(channel){
 const item=connection(channel)
 if(!item?.token||siteBusy.size||syncBusy)return
 siteBusy.add(channel)
 const update=value=>{
  marketState[channel]=value
  const el=document.getElementById('webState'+channel)
  if(el)el.textContent=value
 }
 update('주문 확인 중…')
 try{
  const {rows}=await websiteApi({action:'sync',channel})
  if(connection(channel)?.token!==item.token)return
  const count=await refreshMarkets('/custom',{channel,status:'저장 중',rows:rows.map(row=>({...row,channel}))})
  if(count===undefined)throw Error('잠시 후 다시 시도하세요.')
  update(new Date().toLocaleTimeString('ko-KR')+' · '+rows.length+'건 확인 · '+count+'건 반영')
  return count
 }catch(e){update(e.message);throw e}
 finally{siteBusy.delete(channel)}
}
function sitePanel(){
 const box=document.createElement('div')
 box.className='sitePanel'
 box.innerHTML=`<div class="row"><strong>내 웹사이트</strong><button class="primary" id="newSite">＋ 웹사이트 추가</button></div>
 <p>${cloud?'주문 조회 전용 · 대시보드를 보고 있을 때 5분마다 확인합니다.':'Google 로그인 후 내 쇼핑몰의 주문 API를 연결하세요.'}</p>`+
 connectedSites().map((s,j)=>`<div class="webItem"><div><strong>${esc(s.name)}</strong><small>${esc(s.host)}</small>
 <small id="webState${j+6}" role="status">${s.token?esc(marketState[j+6]||'연결됨'):'연결 해제 · 기존 주문 보관'}</small></div>
 ${s.token?'<button data-pull="'+j+'">동기화</button><button data-stop="'+j+'">해제</button>':'<button data-renew="'+j+'">다시 연결</button>'}</div>`).join('')
 dialog.append(box)
 $('#newSite').onclick=()=>cloud?siteForm():login()
 box.onclick=async e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.renew!==undefined)return siteForm(+b.dataset.renew)
  if(b.dataset.pull!==undefined){
   b.disabled=true
   try{await syncSite(+b.dataset.pull+6)}catch{}finally{b.disabled=false}
  }
  if(b.dataset.stop!==undefined){
   const j=+b.dataset.stop,site=connectedSites()[j]
   if(siteBusy.size)return toast('동기화 후 다시 시도하세요.')
   if(!confirm(site.name+' 연결을 해제할까요? 저장된 인증 정보를 삭제하고 기존 주문은 유지합니다.'))return
   b.disabled=true
   try{
    await updatePrefs(p=>({...p,websites:p.websites.map((v,i)=>i===j?{name:v.name,host:v.host}:v)}))
    marketState[j+6]=''
    render();$('#shops').click()
   }catch{b.disabled=false;b.textContent='다시 시도'}
  }
 }
}
function siteForm(existing){
 const previous=connectedSites()[existing]
 open('웹사이트 추가',`<p>본인이 관리하는 쇼핑몰의 <b>주문 조회 전용</b> API를 연결하세요. 홈페이지 주소나 로그인 비밀번호는 사용할 수 없습니다.</p>
 <form id="siteForm" autocomplete="off">
 <label class="wide">사이트 이름<input name="siteName" maxlength="32" required placeholder="내 쇼핑몰" value="${esc(previous?.name)}" ${previous?'readonly':''}></label>
 <label class="wide">주문 API 주소 (HTTPS)<input name="endpoint" type="url" maxlength="480" placeholder="https://shop.example.com/api/orders" required></label>
 <label class="wide">인증 방식<select name="method"><option value="bearer">Bearer Token</option><option value="api-key">X-API-Key + X-API-Secret (선택)</option><option value="basic">Basic Auth · API Key + Secret</option></select></label>
 <label class="wide">API Key / Token<input name="key" type="password" maxlength="512" autocomplete="new-password" required></label>
 <label class="wide" id="secretLine" hidden>API Secret<input name="secret" type="password" maxlength="512" autocomplete="new-password"></label>
 <details class="wide"><summary>지원하는 JSON 예시와 연결 방법</summary>
 <p>쇼핑몰 관리자에서 읽기 전용 키를 발급하세요. 공개 HTTPS GET 주소가 아래 형식으로 최근 주문을 최대 100건 반환해야 합니다. 페이지 이동, 쿼리 문자열 및 별도 서명 방식은 지원하지 않습니다.</p>
 <pre>{"orders": [{
 "order_number": "A-100",
 "date": "2026-12-19",
 "product": "셔츠",
 "size": "M",
 "color": "검정",
 "quantity": 1,
 "total_amount": 25000,
 "customer_name": "김예시",
 "status": "paid"
}]}</pre>
 <p>주문 상태 · paid, processing, shipped, delivered, cancel_requested, canceled, return_requested, returned, exchange_requested, exchanged, pending_payment, confirming, refund_pending, refunded, expired</p>
 <p>여러 상품은 items 배열에 product, size, color, quantity를 넣으세요. 선택 항목 · option, customer_phone, courier, tracking_number. 금액은 원 단위 정수입니다.</p></details>
 <div class="wide notice">테스트 시 입력한 주소로 인증 정보를 보냅니다. 도메인을 확인하세요. 연결 후 인증 정보는 암호화하여 저장합니다.</div>
 <div class="wide" id="testResult" role="status"></div>
 <button type="button" id="siteBack">채널 관리</button><button class="primary" id="siteTest">연결 테스트</button>
 <button class="primary wide" type="button" id="siteSave" disabled>연결하기</button></form>`)
 dialog.scrollTop=0
 const f=$('#siteForm'),el=f.elements,msg=$('#testResult'),test=$('#siteTest'),save=$('#siteSave')
 let result,revision=0
 $('#siteBack').onclick=()=>$('#shops').click()
 f.oninput=()=>{
  revision++
  result=null
  save.disabled=true
  msg.textContent=''
  $('#secretLine').hidden=el.method.value==='bearer'
  el.secret.required=el.method.value==='basic'
  if($('#secretLine').hidden)el.secret.value=''
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  const name=el.siteName.value.trim(),version=revision
  if(!name||connectedSites().some((s,i)=>i!==existing&&s.name===name)||channels.slice(0,6).includes(name))return msg.textContent='다른 사이트 이름을 입력하세요.'
  if(!previous&&connectedSites().length>=10)return msg.textContent='최대 10개의 웹사이트를 등록할 수 있습니다.'
  let url
  try{url=new URL(el.endpoint.value)}catch{}
  if(!url||url.protocol!=='https:'||url.search||url.hash||url.username||url.password||url.port||url.pathname==='/')return msg.textContent='쿼리 없이 HTTPS 주문 API 경로를 입력하세요.'
  if(previous&&previous.host!==url.hostname)return msg.textContent='기존 도메인으로 다시 연결하세요.'
  test.disabled=save.disabled=true
  msg.textContent='연결 확인 중…'
  try{
   const response=await websiteApi({action:'test',endpoint:url.href,method:el.method.value,key:el.key.value.trim(),secret:el.secret.value.trim()})
   if(version!==revision||!f.isConnected)return
   result={name,host:response.host,token:response.token}
   msg.textContent=response.host+' · 주문 '+response.count+'건 확인. 연결하기를 눌러 저장하세요.'
   save.disabled=false
   el.key.value=el.secret.value=''
  }catch(err){if(version===revision)msg.textContent=err.message}
  finally{test.disabled=false}
 }
 save.onclick=async()=>{
  if(!result||save.disabled)return
  const item=result,index=previous?existing:connectedSites().length
  save.disabled=test.disabled=true
  msg.textContent='연결 저장 중…'
  try{
   await updatePrefs(p=>{
    const websites=[...(p.websites||[])]
    websites[index]=item
    return {...p,websites,sites:{...p.sites,[index+6]:true}}
   })
  }catch{save.disabled=test.disabled=false;msg.textContent='저장 실패 · 새로고침 후 다시 시도하세요.';return}
  render()
  if(f.isConnected&&dialog.open)$('#shops').click()
  await syncSite(index+6).catch(()=>{})
 }
}

function connection(channel){
 return channel<6?prefs.sellers?.[channel]:connectedSites()[channel-6]
}
function connectionInfo(i){
 if(connection(i)?.token)return 'API 연결 · 5분 간격'
 if(i===5)return orders.some(o=>o.channel===5&&o.imported)?'PC 연동 · 저장된 주문':'PC 확장 프로그램'
 if(i===0||i===1)return orders.some(o=>o.channel===i&&o.imported)?'저장된 주문':'판매자 API 설정 필요'
 if(i>=6)return '연결 해제 · 저장된 주문'
 return '수동 등록'
}
function sellerPanel(){
 const panel=document.createElement('div')
 panel.className='sitePanel'
 panel.innerHTML='<strong>판매자 API</strong><p>네이버와 쿠팡의 최근 7일 주문을 조회합니다. PC 연동과 별도이며 판매처에서 허용한 서버 IP가 필요할 수 있습니다.</p>'+
 [0,1].map(i=>`<div class="webItem"><div>${brand(i)} <strong>${channels[i]}</strong><small role="status" id="webState${i}">${esc(connection(i)?.token?marketState[i]&&marketState[i]!=='설정 필요'?marketState[i]:connectionInfo(i):connectionInfo(i))}</small></div>
 ${connection(i)?.token?`<button data-run="${i}">동기화</button><button data-off="${i}">해제</button>`:`<button data-link="${i}">${channels[i]} 연결</button>`}</div>`).join('')
 dialog.append(panel)
 panel.onclick=async e=>{
  const b=e.target.closest('button')
  if(!b)return
  const i=Number(b.dataset.link??b.dataset.run??b.dataset.off)
  if(!cloud)return login()
  if(b.dataset.link!=null)return sellerForm(i)
  if(siteBusy.size||syncBusy){b.textContent='동기화 중';return}
  b.disabled=true
  try{
   if(b.dataset.run!=null){await syncSite(i);return}
   if(!confirm(channels[i]+' API 인증 정보를 삭제할까요? 기존 주문은 유지됩니다.'))return
   await updatePrefs(p=>({...p,sellers:{...p.sellers,[i]:null}}))
   marketState[i]='설정 필요'
   render();$('#shops').click()
  }catch{b.textContent='다시 시도'}
  finally{b.disabled=false}
 }
}
function sellerForm(i){
 const naver=i===0
 open(channels[i]+' 판매자 연결',`<p>본인 판매자 계정의 주문 조회용 API 정보만 입력하세요. 쇼핑몰 로그인 비밀번호는 사용하지 않습니다.</p>
 <form id="sellerForm" autocomplete="off">
 ${naver?'':'<label class="wide">Vendor ID<input name="vendor" maxlength="50" required></label>'}
 <label class="wide">${naver?'애플리케이션 ID':'Access Key'}<input name="key" type="password" required autocomplete="new-password" maxlength="150"></label>
 <label class="wide">${naver?'애플리케이션 시크릿':'Secret Key'}<input name="secret" type="password" autocomplete="new-password" required maxlength="256"></label>
 <div class="wide notice">${naver?'네이버 커머스API':'쿠팡 OPEN API'}에서 최근 7일간 주문을 조회합니다. 연결 시 인증 정보는 암호화하여 저장합니다. 주문번호, 상품, 옵션, 수량, 금액, 이름, 제공된 연락처와 배송 정보가 내 계정에 저장됩니다. 취소 및 환불은 전송하지 않습니다.</div>
 <div class="wide" id="sellerResult" role="status"></div>
 <button id="sellerBack" type="button">채널 관리</button><button class="primary" id="sellerTest">연결 테스트</button>
 <button class="wide primary" type="button" id="sellerSave" disabled>연결하기</button></form>`)
 const f=$('#sellerForm'),status=$('#sellerResult'),test=$('#sellerTest'),save=$('#sellerSave')
 let entry,seq=0
 $('#sellerBack').onclick=()=>$('#shops').click()
 f.oninput=()=>{entry=null;seq++;save.disabled=true;status.textContent=''}
 f.onsubmit=async e=>{
  e.preventDefault()
  const rev=seq
  save.disabled=test.disabled=true
  status.textContent='판매자 주문 조회 중…'
  try{
   const result=await websiteApi({action:'test',channel:i,...Object.fromEntries(new FormData(f))})
   if(seq!==rev||!f.isConnected)return
   entry={host:result.host,token:result.token}
   f.reset()
   status.textContent='인증 성공 · '+result.count+'건 조회. 연결하기를 눌러 저장하세요.'
   save.disabled=false
  }catch(err){status.textContent=err.message}
  finally{test.disabled=false}
 }
 save.onclick=async()=>{
  if(!entry||save.disabled)return
  const value=entry
  save.disabled=test.disabled=true
  try{
   await updatePrefs(p=>({...p,sellers:{...p.sellers,[i]:value},sites:{...p.sites,[i]:true}}))
  }catch{save.disabled=test.disabled=false;status.textContent='저장 실패 · 새로고침 후 다시 시도하세요.';return}
  render()
  if(f.isConnected&&dialog.open)$('#shops').click()
  await syncSite(i).catch(()=>{})
 }
}
