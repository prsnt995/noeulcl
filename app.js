import {billing,profitReport,costKey,alertCandidates,linkWingClaims,lineCodes,suggestSiteName,cjNumber,cjLink,matchCjLabels,isClAdmin,nextSyncBatch,orderedWrites,variantKey,availableStock,planDispatch,orderLines,maskedPhone,websiteApi,claimActions,recordClaim,mergeImport,channelScope,parseWebsiteCsv,cloud,loadCloud,saveCloud,login,logout,authenticate,preferences,user,readMarkets} from './cloud.js'
import {sellerChannels,salesSeries,withConnection,validQuery,connectionHealth,wingRetryDue,rememberLogin,loginRemembered} from './cloud.js'
import {senderDefaults,senderProfile,senderStoreId,withSender,addressLabelFields,needsLabelReceiver,readLabelReceiver,readyToPack,pickingList,pendingClaim,renewalState} from './cloud.js'
const $=q=>document.querySelector(q)
const carriers=['택배사 선택','CJ대한통운','한진택배','롯데택배','우체국택배','로젠택배','기타']
const trackingSites=['','https://www.cjlogistics.com/ko/tool/parcel/tracking','https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillSch.do?mCode=MN038','https://www.lottegl.com/mobile/reservation/tracking/index','https://www.epost.go.kr/','https://www.ilogen.com/']
let prefs={}
const claimFeeds=new Map()
const hostedChannels=[...sellerChannels,5]
const channels=['네이버','쿠팡','에이블리','지그재그','개인 ID','노을 웹']
const modes=['전체','판매 주문','개인 구매']
const states=['신규 주문','배송 준비','배송 중','배송 완료','취소 요청','취소 완료','반품 요청','반품 완료','교환 요청','교환 완료','결제 대기','결제 확인 중','환불 대기','환불 완료','결제 만료','출고 보류']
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
const brand=i=>i>=6&&sellerChannels.includes(connection(i)?.provider)?brand(connection(i).provider):i>=6?'<b class="brand webBrand">W</b>':`<b class="brand" style="background:${['#02bf59','#3975e9','#fc4966','#21212a','#9380c7','#eb593c'][i]}">${['N','C','A','Z','P','노'][i]}</b>`
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const day=(ago=0)=>new Date(Date.now()+32400000-86400000*ago).toISOString().slice(0,10)
const fmt=n=>Number(n).toLocaleString('ko-KR')
const options=(arr,v)=>arr.map((s,i)=>`<option value="${i}" ${i==v?'selected':''}>${esc(s)}</option>`).join('')
const demo=()=>Array.from({length:54},(_,i)=>({
 id:crypto.randomUUID(),mode:i%3===1?2:1,channel:i%5,date:day(Math.floor(i/4)),num:'NO-'+day(Math.floor(i/4)).slice(2).replaceAll('-','')+'-'+(528-i),
 product:['소프트 케이블 니트','데일리 와이드 데님','클래식 미니 숄더백','울 블렌드 가디건','코튼 오버핏 셔츠','플리츠 롱 스커트'][i%6],
 sku:'D-'+(101+i%6),option:['오트밀 / FREE','중청 / M','블랙','로즈 / S','아이보리 / L','차콜 / M'][i%6],
 person:['김지우','모먼트','이수빈','박하은','오브제','윤서연'][i%6],price:[39000,42800,29000,56000,32000,38900][i%6],qty:1,status:[0,1,2,6,3,8,0,4,3,2,1,0,3,3,2,3,3,0,2,3,3,1,3,3][i%24],history:[]}))
let area=cloud?'cloud':localStorage.area==='local'?'local':'demo',orders=[],mode=0,tab=-1,group=0,page=0,shown=[]
const names=['전체 주문','신규 주문','배송 관리','처리 대기','취소 관리','반품 관리','교환 관리','환불 관리']
const groups=[states.map((_,i)=>i),[0],[1,2,3],[4,6,8,10,11,12,15],[4,5,14],[6,7],[8,9],[12,13]]
names.push('처리할 요청','출고 대기','전체 클레임')
groups.push([],[],[4,5,6,7,8,9,14])
const pageSize=50
const dialog=$('dialog')
function toast(s){$('output').textContent=s;$('output').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('output').hidden=true,3300)}
function scope(){return channelScope(channels,orders,area,prefs,mode,tab)}
function reset(){page=0;$('#query').value='';$('#status').value='-1';$('#period').value=0;render()}
let view='orders',focusOrder=null
const picked=new Set()
function go(i){
 view=i===9?'pack':i===7?'refunds':[4,5,6,8,10].includes(i)?'claims':'orders'
 group=i
 focusOrder=null
 picked.clear()
 if(view==='pack'&&mode===2)mode=1
 reset()
}
function changeDesk(next){
 wideList(false)
 if(next==='revenue'||next==='channels'){
  view=next;group=0
  if(next==='revenue'&&mode===2)mode=1
  picked.clear();render()
 }else go(({pack:9,claims:8,refunds:7,orders:0})[next]??0)
 window.scrollTo(0,0)
}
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
function picture(p,option=''){
 p=String(p||'')
 let j=['니트','데님','백','가디건','셔츠','스커트'].findIndex(t=>p.includes(t))
 if(j<0&&/팬츠|바지|슬랙스|청바지/.test(p))j=1
 if(j<0)return '<span style="padding:11px;background:#f2f4f7;border-radius:8px">'+icon(1)+'</span>'
 const swatches=[['블랙|검정','#333640'],['브라운|갈색','#68493b'],['아이보리|크림','#ded3bf'],['흰색|화이트','#ebeae6'],['진청|네이비','#243d56'],['연청','#93aec9'],['중청','#55789b'],['카키','#797c62'],['베이지','#c6ae8c'],['그레이|회색','#999b9f']]
 const swatch=swatches.find(([pattern])=>new RegExp(pattern).test(option))
 if(j===1){
  const hue=swatch?.[1]||'#537698',bottom=/부츠컷/.test(p)?'L40 43H26L24 17L22 43H8L12 30':'L39 43H26L24 17L22 43H9'
  return '<svg viewBox="0 0 48 48" role="img" aria-label="팬츠 구분 아이콘" style="background:'+hue+'18"><path d="M14 5Q24 7 34 5L36 14'+bottom+'L12 14Z" fill="'+hue+'" stroke="#17203429"/><path d="M14 8Q24 10 34 8M20 9Q18 15 13 15M28 9Q30 15 35 15M24 9V16M17 16L13 42M31 16L35 42" fill="none" stroke="#ffffff66" stroke-width=".85"/></svg>'
 }
 const color=swatch?.[1]||['#c9ac8a','#547393','#333135','#c78086','#e2d9c7','#656476'][j]
 return `<svg viewBox="0 0 48 48" style="background:${['#f3eee8','#e9edf2','#ebe8e4','#faeeee','#eeeae7','#edecef'][j]}"><g fill="${color}" stroke="#0002" stroke-width=".8">${j===2?'<path d="M14 24Q24 -6 34 24" fill="none" stroke="#383739" stroke-width="3"/><rect x="8" y="19" width="32" height="20" rx="6"/><path d="M9 23Q24 32 39 23" fill="none" stroke="#fff5"/><rect x="22" y="26" width="4" height="4" fill="#d2b177"/>':j===5?'<path d="M15 8H33L42 39Q24 44 6 39Z"/>':'<path d="M18 6Q24 14 30 6L38 10L45 35L38 38L33 22L34 41H14L15 22L10 38L3 35L10 10Z"/><path d="M18 6Q24 19 30 6M15 37H33M15 22L14 12M33 22L34 12" fill="none"/>'+(j===3||j===4?'<path d="M24 13V40" stroke="#fff9" stroke-dasharray="2 3" stroke-width="2"/>':'')}</g></svg>`
}
const buttons=(arr,current)=>arr.map((s,i)=>`<button data-i="${i}" class="${current===i?'active':''}">${s}</button>`).join('')
function bind(id,fun){$(id).onclick=e=>{const b=e.target.closest('[data-i]');if(b)fun(+b.dataset.i)}}
bind('#queueTabs',go)
bind('#modes',i=>{mode=i;if(mode===2&&['pack','revenue'].includes(view))return go(0);reset()})
$('#market').onchange=e=>{tab=+e.target.value;page=0;render()}
function buyerLabel(o){
 const name=Array.from(String(o.person||'').trim())
 if(o.mode!==1||name.length<2||name.includes('*'))return esc(name.join(''))
 return esc(name[0]+'*'+(name.length>2?name.at(-1):''))
}
function phoneFor(o){return o.phone||o.shippingLabel?.phone||''}
function codesFor(o,x){return lineCodes(x,o.channel,prefs.inventory||[])}
function orderCodes(o){return [...new Set(orderLines(o).flatMap(x=>codesFor(o,x)))].join(' · ')}
function itemSummary(o){
 return orderLines(o).map(x=>[...codesFor(o,x),x.product,x.option,x.size&&'사이즈 '+x.size,x.qty+'개'].filter(Boolean).join(' · ')).join(' / ')
}
function quickItems(o){
 const lines=orderLines(o)
 const names=[...new Set(lines.map(x=>x.product))]
 const short=names[0]+(names.length>1?' 외 '+(names.length-1)+'종':'')
 const options=lines.map(x=>[x.option,x.size].filter(Boolean).join(' ')||'미제공').map((v,i)=>lines.length===1?v:v+' ×'+lines[i].qty).join(' / ')
 return `<div class="quickItems" title="${esc(itemSummary(o))}"><strong>${esc(orderLines(o).map(x=>codesFor(o,x)[0]).filter(Boolean).join(" / "))} ${esc(short)}</strong><span>${esc(options)}</span><b>${esc(o.qty)}개</b></div>`
}
function packing(o){
 return orderLines(o).map(x=>`<div class="product packing">${picture(x.product,x.option)}<div><strong>${esc(x.product)}</strong>${codesFor(o,x).length?'<small class="productCode">'+esc(codesFor(o,x).join(" · "))+"</small>":""}<small>${esc(x.size?'사이즈 '+x.size:'옵션 / 사이즈')}${x.option?' · '+esc(x.option):x.size?'':' · 미제공'}</small></div><b>${esc(x.qty)}개</b></div>`).join('')
}
let salesRange=7
function drawSales(base,source){
 const panel=$('#salesPanel')
 panel.hidden=view!=='revenue'||mode===2
 $('#earnings').hidden=panel.hidden
 if(panel.hidden)return
 const data=salesSeries(base,day(),salesRange)
 const peak=Math.max(...data.map(d=>d.value))
 const sum=data.reduce((n,d)=>n+d.value,0)
 const count=data.reduce((n,d)=>n+d.count,0)
 drawProfit(base,data,source)
 $('#salesTotal').textContent=fmt(sum)+'원 · '+fmt(count)+'건'
 $('#salesSource').textContent=source+' · '+data[0].date+' ~ '+data.at(-1).date
 for(const btn of panel.querySelectorAll('[data-range]')){
  const active=+btn.dataset.range===salesRange
  btn.classList.toggle('active',active)
  btn.setAttribute('aria-pressed',String(active))
  btn.onclick=()=>{salesRange=+btn.dataset.range;drawSales(base,source)}
 }
 const plot=$('#salesPlot'),read=$('#salesRead')
 const describe=d=>d.date+' · '+fmt(d.value)+'원 · '+fmt(d.count)+'건'
 plot.innerHTML=data.map((d,i)=>{
  const label=salesRange===12?Number(d.date.slice(-2))+'월':d.date.slice(5).replace('-','/')
  const tick=salesRange!==30||[1,7,13,19,25,28].includes(i)
  return `<button aria-label="${describe(d)}" data-point="${i}"><span style="height:${peak?d.value/peak*100:0}%"></span><small>${tick?label:''}</small></button>`
 }).join('')
 function show(i){
  plot.querySelector('.picked')?.classList.remove('picked')
  plot.children[i].classList.add('picked')
  read.textContent=describe(data[i])
 }
 for(const bar of plot.children){
  bar.onpointerenter=bar.onfocus=bar.onclick=()=>show(+bar.dataset.point)
 }
 if(count)show(data.findIndex(d=>d.value===peak))
 else read.textContent='이 기간에 집계된 판매 주문이 없습니다.'
}
function render(){
 const identity=prefs.name||user?.email||'내 계정'
 $('#googleEntry').textContent=cloud?identity.slice(0,2).toUpperCase():'Google 로그인'
 $('#googleEntry').classList.toggle('avatar',cloud)
 $('#googleEntry').setAttribute('aria-label',cloud?'내 프로필':'Google 로그인')
 $('#workspace').textContent={demo:'체험 모드',local:'내 기기',cloud:'클라우드 계정'}[area]
 $('#account').textContent={demo:'체험 모드',local:'내 기기',cloud:prefs.name||user?.email||'내 계정'}[area]+' ⌄'
 $('#modes').innerHTML=buttons(modes,mode)
 const {available,scoped:base,tab:selected}=scope()
 if(tab!==selected){page=0;tab=selected}
 const source=selected<0?'전체 채널':channels[selected]
 drawSales(base,source)
 $('#refundNote').hidden=group!==7
 const warnings=$('#feedWarnings')
 warnings.innerHTML=[...claimFeeds].filter(([i,s])=>available.includes(i)&&(selected<0||i===selected)&&connection(i)?.token&&s.id===connection(i)?.connectionId)
  .map(([i,s])=>(s.partial?'<p>'+esc(channels[i])+' · 일부 클레임 조회 실패. 출고 전 판매자 센터에서 확인하세요.</p>':'')+
  (s.missing.length?'<details><summary>'+esc(channels[i])+' · 주문과 연결되지 않은 요청 '+s.missing.length+'건 · 판매자 센터에서 확인</summary>'+s.missing.map(c=>'<p>'+esc(c.orderNumber+' · '+c.product+' · '+claimText(c))+'</p>').join('')+'</details>':'')).join('')
 warnings.hidden=!warnings.innerHTML
 paintHealth()
 paintTools()
 $('#add').disabled=!available.length
 $('#add').title=available.length?'':'채널 관리에서 먼저 사이트를 추가하세요'
 const inGroup=(o,i)=>i===8?pendingClaim(o):i===9?readyToPack(o):groups[i].includes(o.status)||(i===7&&(o.refundedAmount>0||o.marketClaims?.some(c=>c.refunded!=null)||o.claimAttempts?.some(a=>a.decision==='refund')))||(o.marketClaims||[]).some(c=>groups[i].includes(c.status))
 const sets=groups.map((g,i)=>base.filter(o=>inGroup(o,i)))
 const all=sets[group]
 renderDesk(base,sets,available)
 const q=$('#query').value.trim().toLowerCase(),st=+$('#status').value,d=+$('#period').value
 shown=all.filter(o=>(tab<0||o.channel===tab)&&(st<0||o.status===st||o.marketClaims?.some(c=>c.status===st))&&(!d||o.date>=day(d-1)&&o.date<=day())&&(!q||[o.num,o.orderNumber,itemSummary(o),...(o.marketClaims||[]).flatMap(c=>[c.id,c.reason,c.replacement,c.tracking]),o.product,o.person,phoneFor(o),o.tracking,o.option,o.size,o.alias,o.claim?.tracking,o.claim?.reason,o.claim?.replacement].join(' ').toLowerCase().includes(q))).sort((a,b)=>b.date.localeCompare(a.date))
 page=Math.min(page,Math.max(0,Math.ceil(shown.length/pageSize)-1))
 $('#export').disabled=!shown.length
 const current=shown.slice(page*pageSize,page*pageSize+pageSize)
 $('#list').innerHTML=current.map((o,i)=>`<tr data-id="${page*pageSize+i}"><td>${pickControl(o)}<b>${esc(o.orderNumber||o.num)}</b>${o.orderNumber&&o.orderNumber!==o.num?'<small>'+(([0,3].includes(o.channel)||[0,3].includes(connection(o.channel)?.provider))?'상품주문 ':'배송번호 ')+esc(o.num)+'</small>':''}<small>${esc(o.date.replaceAll('-','.'))}</small></td><td>${brand(o.channel)} &nbsp;${esc(channels[o.channel])}</td><td>${quickItems(o)}<div class="expandedItems">${packing(o)}</div></td><td><span class="who">${buyerLabel(o)}</span><small>${modes[o.mode]}</small><small class="phone">☎ ${maskedPhone(phoneFor(o))}</small></td><td>${fmt(o.price)}원</td><td><span class="tag" style="${tone([0,1,2,3,4,4,5,5,2,3,1,1,5,5,4,4][o.status])}">${states[o.status]}</span>${claimOrigin(o)}</td><td><button aria-label="주문 상세">${icon(10)}</button></td></tr>`).join('')||'<tr><td colspan="7" style="text-align:center;padding:50px">표시할 주문이 없습니다.</td></tr>'
 $('footer').innerHTML=`총 ${shown.length}건 · 페이지당 50건<div class="actions"><button data-i="-1" ${page?'':'disabled'}>이전</button>${page+1} / ${Math.ceil(shown.length/pageSize)||1}<button data-i="1" ${(page+1)*pageSize>=shown.length?'disabled':''}>다음</button></div>`
 renderInspector(current)
}
bind('footer',i=>{page+=i;render()})
$('#list').onclick=e=>{
 const row=e.target.closest('tr[data-id]')
 if(!row)return
 const order=shown[row.dataset.id]
 if(view==='orders'||e.target.closest('button'))return edit(order)
 if(view==='pack'){
  if(picked.has(order.id))picked.delete(order.id)
  else picked.add(order.id)
 }else focusOrder=order.id
 renderInspector(shown.slice(page*pageSize,page*pageSize+pageSize))
}
for(let id of ['#status','#period','#query'])$(id).oninput=()=>{page=0;render()}
$('#reset').onclick=()=>{tab=-1;reset()}
function open(title,html){
 dialog.classList.remove('ops')
 dialog.innerHTML='<div class="row"><h2>'+title+'</h2><button aria-label="닫기">'+icon(4)+'</button></div>'+html
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.showModal()
}
const fields={mode:'주문 구분',channel:'채널',date:'주문일',num:'주문번호',sku:'품번 (판매자 상품 코드)',product:'상품명',option:'색상 / 옵션',size:'사이즈',phone:'연락처',qty:'수량',price:'총 결제 금액 (원)',person:'주문자 / 판매처',recipient:'수취인',recipientPhone:'수취인 연락처',postal:'우편번호',address:'상세 주소',deliveryNote:'배송 요청 사항',carrier:'택배사',tracking:'송장번호',alias:'채널 ID / 별칭',status:'주문 상태',memo:'처리 사유 / 교환 옵션 / 메모',url:'원본 주문 링크'}
function edit(old,delivery=false){
 const o=old??{id:crypto.randomUUID(),mode:mode||1,channel:tab<0?scope().available[0]:tab,date:day(),num:'NO-'+Date.now().toString().slice(-9),qty:1,status:0,history:[]}
 const selects={carrier:carriers,mode:modes,channel:channels,status:states}
 open(old?'주문 상세':'주문 등록',`<p>${area==='demo'?'체험 데이터입니다. 실제 주문은 저장 공간을 변경한 후 입력하세요. ':''}일반 저장은 기록 전용입니다. 판매처로 전송하려면 별도 확인이 필요합니다.</p>${old?'<div class="packDetail"><b>'+esc(channels[o.channel])+' · 주문번호 '+esc(o.orderNumber||o.num)+' · 총 '+esc(o.qty)+'개</b>'+packing(o)+'</div>'+claimPanel(old):""}<form>${Object.entries(fields).map(([k,label])=>{
 const prop={phone:'type="tel" autocomplete="off" placeholder="미제공"',alias:'autocomplete=off',date:'type=date required',price:'type=number required min=0 max=999999999999',qty:'type=number min=1 max=99999 required',num:'required',product:'required',person:'required',url:'type=url pattern="https://.+" placeholder="https://"'}[k]||''
 return `<label class="${['memo','url','status'].includes(k)?'wide':''}">${label}${selects[k]?`<select name="${k}">${options(selects[k],o[k]).replace(k==='mode'?'<option value="0"':'<!unused','<option hidden disabled value="0"')}</select>`:`<input name="${k}" maxlength="300" ${prop} value="${esc(k==='phone'?phoneFor(o):o[k]??(k==='alias'?prefs['id'+o.channel]:'')??'')}">`}</label>`
 }).join('')}<div class="wide" id="error" style="color:#ba3723"></div><button class="primary wide">저장하기</button></form>
 ${/^https:\/\//.test(o.url)?`<p><a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">판매처에서 주문 열기 ↗</a></p>`:''}
 ${o.history.length?'<details><summary>처리 이력 ('+o.history.length+')</summary>'+o.history.map(h=>'<p>'+esc(h)+'</p>').join('')+'</details>':''}`)
 const f=$('form')
 if(old?.fulfillment){
  for(const name of ['product','qty','size','option','tracking','num'])f.elements[name].readOnly=true
  for(const name of ['carrier','channel','mode'])f.elements[name].disabled=true
 }
 if(old){
  if($('#naverCheck'))$('#naverCheck').onclick=()=>naverCheck(old)
  for(const button of dialog.querySelectorAll('[data-decision]'))button.onclick=()=>reviewDecision(old,old.marketClaims[Number(button.dataset.case)],button.dataset.decision)
  if($('#makeLabel'))$('#makeLabel').onclick=()=>labelForm(old)
  for(const b of dialog.querySelectorAll('[data-claim]'))b.onclick=()=>claimForm(old,+b.dataset.claim)
  if([4,5,6,7,8,9,12,13,14,15].includes(old.status)){
   f.elements.status.disabled=true
  }else{
   for(const opt of [...f.elements.status.options])if([4,5,6,7,8,9,12,13].includes(+opt.value)&&+opt.value!==old.status)opt.remove()
  }
 }
 for(const choice of [...f.elements.channel.options]){
 if(!scope().available.includes(+choice.value)||(old?.imported&&+choice.value!==old.channel))choice.remove()
 }
 if(old?.imported){
 f.elements.sku.readOnly=true
 if(o.items?.length)f.elements.sku.closest('label').remove()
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
 const rows=[[...Object.values(fields),"상품별 번호","판매처 요청","최근 처리 사유","교환 옵션","클레임 송장","확인된 환불액(기록)","결제 상태","누적 환불액(노을 웹)"],...shown.map(o=>[...Object.keys(fields).map(k=>k==='phone'?maskedPhone(phoneFor(o)):k==='recipientPhone'?maskedPhone(o[k]):k==='address'?'':k==='size'&&o.items?.length?o.items.map(x=>x.size).join(' / '):({carrier:carriers,channel:channels,mode:modes,status:states})[k]?.[o[k]]??o[k]),orderLines(o).map(x=>[x.product,...codesFor(o,x)].join(' · ')).join(' / '),(o.marketClaims||[]).map(claimText).join(' / '),o.claim?.reason,o.claim?.replacement,o.claim?.tracking,o.claim?.refundAmount,o.paymentStatus,o.refundedAmount])]
 downloadSheet(rows,area+'-'+day())
}
function downloadSheet(rows,name){
 const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/^([\s]*[=+@-]|[\t\r\n])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.download=name+'.csv';a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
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
 ${cloud&&location.protocol==='https:'?'<section class="deviceLogin"><p id="deviceNote" role="status">'+(loginRemembered()?'이 기기에서 로그인 유지 중 · 로그아웃하면 해제됩니다.':'본인만 사용하는 기기에서만 로그인 상태를 유지하세요.')+'</p>'+(loginRemembered()?'':'<button type="button" id="rememberHere">이 기기에서 로그인 유지</button>')+'</section>':''}
 <button id="signin">${cloud?'로그아웃':'Google 로그인'}</button>
 ${cloud?'':'<button id="choose">저장 공간 선택</button>'}`)
 const rememberHere=$('#rememberHere')
 if(rememberHere)rememberHere.onclick=async()=>{
  rememberHere.disabled=true
  const note=$('#deviceNote')
  try{
   await rememberLogin()
   note.textContent='이 기기에서 로그인 유지 중 · 로그아웃하면 해제됩니다.'
   rememberHere.remove()
  }catch(err){
   note.textContent=({
    'Login changed':'현재 탭의 계정을 다시 확인하려면 로그아웃 후 다시 로그인해 주세요.',
    'Other login':'이 브라우저에 다른 로그인이 저장되어 있습니다. 기존 계정에서 로그아웃한 후 다시 시도하세요.',
    'Login check':'현재 로그인 확인에 실패했습니다. 네트워크를 확인하고 다시 시도하세요.',
    'Missing session':'이 기기에서 로그인 연장에 필요한 정보가 없습니다. 다시 로그인해 주세요.',
    'Login storage unavailable':'이 기기의 사이트 데이터 저장이 허용되지 않았습니다.'
   })[err.message]||'로그인 저장 실패 · 이 기기의 사이트 데이터 저장 공간을 확인해 주세요.'
   rememberHere.disabled=false
  }
 }
 $('#signin').onclick=cloud?logout:login
 if(!cloud)$('#choose').onclick=$('#storage').onclick
 savePreferences()
}
let preferenceQueue=Promise.resolve()
function updatePrefs(change){
 const task=preferenceQueue.then(async()=>{
 const next=change(prefs)
 if(cloud){
  const stored=await preferences(next)
  if(!stored?.revision)throw Error('저장 확인 실패')
  Object.assign(next,stored)
 }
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
 const manual =[...e.target.querySelectorAll('[data-site]')].map(b=>[b.dataset.site,b.checked])
 try{
 await updatePrefs(p=>({...p,...values,sites:{...p.sites,...Object.fromEntries(manual)}}))
 dialog.close();render();toast('설정이 저장되었습니다.')
 }catch{e.target.querySelector('button').textContent='저장 실패 · 다시 시도'}
 }
}
$('#profile').onclick=profile
$('#googleEntry').onclick=()=>cloud?profile():login()
const apiKeyOptions='<option value="bearer">Bearer Token</option><option value="api-key">API 키 (X-API-Key)</option><option value="basic">키 + 시크릿 (Basic Auth)</option><option value="token">Authorization: Token</option><option value="header">직접 입력 · API 인증 헤더</option>'
$('#shops').onclick=()=>{
 open('채널 관리',`
 <div class="quickStores"><strong>스토어 추가</strong>
 <p>같은 마켓의 여러 판매자 계정을 연결할 수 있어요. 스토어마다 다른 이름과 해당 계정의 API 키를 사용하세요.</p>
 <div class="connectChoices">
 ${cloud&&location.protocol==='https:'?hostedChannels.map(i=>'<button type="button" data-fast="'+i+'">'+brand(i)+channels[i]+(i===5?(connection(i)?.token?' 관리':' 연결'):' 추가')+'</button>').join(''):''}
 </div>
 <div class="moreStores">
 ${cloud&&location.protocol==='https:'?'<button id="otherApi" type="button">＋ 기타 쇼핑몰 API</button>':''}
 <button type="button" id="otherManual">＋ 수동 판매처</button>
 </div></div>
 <div class="connectStart">
 <div class="apiQuickTitle"><strong>웹사이트 · 앱 API 연결</strong><span>HTTPS · JSON</span></div>
 <label for="quickEndpoint">주문 API 주소</label>
 <input id="quickEndpoint" type="url" maxlength="480" placeholder="https://shop.example.com/api/orders" autocomplete="off" autocapitalize="none" spellcheck="false">
 <small>HTTPS GET 방식의 JSON 주문 API를 지원합니다. 로그인 비밀번호는 입력하지 마세요.</small>
 <label for="quickMethod">인증 방식</label>
 <div class="quickMethodRow"><select id="quickMethod">${apiKeyOptions}</select>
 <button type="button" id="newSite" class="primary">API 설정 계속 →</button></div>
 <small id="quickHelp" role="status">주문 항목 자동 인식 · 계정별 암호화 저장</small>
 </div>
 <details class="aliases"><summary>기본 채널 표시 · 별칭 수정</summary><p>별칭에는 API 키나 비밀번호를 입력하지 마세요.</p>
 <form>${channels.slice(0,6).map((c,i)=>`<label class="wide channel"><span>${brand(i)} ${c}</span><input name="id${i}" maxlength="60" placeholder="ID / 별칭" autocomplete="off" value="${esc(prefs['id'+i])}"><small>${cloud&&(i<2||i===5||i===3&&location.protocol==='https:'&&connection(i)?.token)?esc(location.protocol==='https:'?connectionInfo(i):marketState[i]):`<span style="display:flex;align-items:center;gap:4px"><input type="checkbox" style="width:16px;height:16px" data-site="${i}" aria-label="${c} 추가" ${scope().available.includes(i)?'checked':''}>추가</span>`}</small></label>`).join('')}
 <button class="primary wide">채널 정보 저장</button></form></details>`)
 dialog.scrollTop=0
 $('#otherManual').onclick=manualSite
 if($('#otherApi'))$('#otherApi').onclick=()=>siteForm()
 for(const b of dialog.querySelectorAll("[data-fast]"))b.onclick=()=>{const i=Number(b.dataset.fast);i===5?noeulWebForm():sellerForm(i,!!connection(i)?.token)}
 if(location.protocol==='https:')sellerPanel()
 sitePanel()
 paintHealth()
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
function canPreviewCj(o){
 return cloud&&location.protocol==='https:'&&o.id&&readyToPack(o)&&[0,1].includes(Number(+o.carrier||o.shippingLabel?.carrier||0))
}
function previewCj(o){
 if(!canPreviewCj(o))return
 try{
  // Pass an internal row reference only, never address data or the public order number.
  sessionStorage.setItem('clWaybillSelection',JSON.stringify({owner:user.id,id:o.id,at:Date.now()}))
  location.assign('/waybill')
 }catch{toast('주문을 연결할 수 없습니다. 편집기에서 주문을 선택하세요.')}
}
function courierLink(){
 return cloud&&location.protocol==='https:'?'<a href="/courier" class="waybillLink">'+icon(2)+'<span><strong>택배사 설정</strong><small>계약 정보 · 발송지 · CJ API</small></span>'+icon(10)+'</a>':''
}
function waybillLink(o){
 if(o&&canPreviewCj(o))return '<button type="button" id="previewCj" class="waybillLink">'+icon(0)+'<span><strong>CJ 운송장 편집기</strong><small>저장된 주문 정보로 자동 입력</small></span><em>견본</em>'+icon(10)+'</button>'
 if(!cloud||location.protocol!=='https:')return ''
 return '<a href="/waybill" class="waybillLink">'+icon(0)+'<span><strong>CJ 운송장 편집기</strong><small>주문 자동 입력 · 용지 설정 · 테스트 인쇄</small></span><em>견본</em>'+icon(10)+'</a>'
}
$('#shipping').onclick=()=>{
 const items=scope().scoped.filter(printable)
 open('송장 관리',`<p>${modes[mode]} · ${items.length}건 · CJ는 조회를 누르면 해당 운송장으로 이동합니다. 다른 택배사는 번호를 복사해 조회하세요. 운송장 발급 및 배송 상태 변경은 자동으로 처리되지 않습니다.</p>
 ${waybillLink()}${courierLink()}
 <input id="findParcel" placeholder="주문번호, 상품명, 송장번호 검색" type="search">
 <div id="parcels"></div>`)
 function draw(){
 const query=$('#findParcel').value.toLowerCase()
 $('#parcels').innerHTML=items.map((o,i)=>{
 if(![o.num,o.tracking,o.product,o.person].join(' ').toLowerCase().includes(query))return ''
 const link=+o.carrier===1?cjLink(o.tracking)||trackingSites[1]:trackingSites[o.carrier]
 return `<div class="parcel"><div><strong>${esc(itemSummary(o))}</strong><small>${esc(o.num)} · ${states[o.status]}</small><small>${+o.carrier?carriers[o.carrier]:''} ${esc(o.tracking)||'송장 미등록'}</small></div>
 ${o.tracking?`<button data-copy="${i}">복사</button>${link?`<a href="${link}" target="_blank" rel="noopener noreferrer">조회 ↗</a>`:''}`:''}
 ${canPreviewCj(o)?'<button data-cj="'+i+'">CJ 미리보기</button>':''}
 <button data-label="${i}">주소 라벨</button><button data-edit="${i}">${o.tracking?'수정':'송장 등록'}</button></div>`
 }).join('')||'<p>표시할 주문이 없습니다.</p>'
 }
 $('#findParcel').oninput=draw
 $('#parcels').onclick=async e=>{
 const b=e.target
 if(b.dataset.cj!==undefined)previewCj(items[b.dataset.cj])
 if(b.dataset.label!==undefined)labelForm(items[b.dataset.label])
 if(b.dataset.edit!==undefined)edit(items[b.dataset.edit],true)
 if(b.dataset.copy!==undefined){
 try{await navigator.clipboard.writeText(items[b.dataset.copy].tracking);b.textContent='복사됨'}catch{b.textContent='직접 복사'}
 }
 }
 draw()
}
function connectNaver(){
 if(location.protocol==='https:')return sellerForm(0,!!connection(0)?.token)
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
let syncBusy=false,marketState=['설정 필요','설정 필요','','','',location.protocol==='https:'?'설정 필요':'로그인 필요']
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
 const n=mergeImport(old,row,prefs['id'+i]||'')
 if(!n)continue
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
  isClAdmin().then(allowed=>{
   if(!allowed)return
   const admin=document.createElement('button')
   admin.textContent='관리자'
   admin.onclick=()=>location.assign('/admin')
   $('#profile').after(admin)
  }).catch(()=>{})
  const pollSites=async(firstLoad=false)=>{
   const now=Date.now()
   if((document.hidden&&!firstLoad)||siteBusy.size||syncBusy||now<nextPull||navigator.onLine===false)return
   const queued=syncQueue.values().next().value
   if(queued!==undefined){
    syncQueue.delete(queued)
    return syncSite(queued).catch(()=>{})
   }
   if(dialog.open&&!dialog.querySelector('#webState1,#deviceNote'))return
   const ready=activeChannels().filter(i=>!jobFresh(jobFor(i))&&(i!==1||wingRetryDue(connection(i),lastAttempt.get(i),now)))
   const batch=nextSyncBatch(ready,lastAttempt,now,i=>i<6?i:connection(i)?.provider)
   if(!batch.length)return
   nextPull=now+6000*batch.length
   await Promise.allSettled(batch.map(index=>syncSite(index,true)))
  }
  const resume=()=>pollSites()
  checkServer().then(()=>pollSites(true))
  const monitor=()=>{if((!document.hidden||bellSettings().start)&&navigator.onLine!==false)checkServer()}
  setInterval(monitor,30000)
  document.addEventListener('visibilitychange',monitor)
  document.addEventListener('visibilitychange',resume)
  dialog.addEventListener('close',resume)
  window.addEventListener('online',resume)
  window.addEventListener('pageshow',resume)
  setInterval(resume,2000)
  setInterval(paintHealth,30000)
  return
 }
 const direct=document.createElement('button')
 direct.id='directStatus';direct.onclick=connectWeb
 $('#date').replaceWith(direct)
 const poll=async()=>{await syncWebsite();if(!syncBusy)await refreshMarkets()}
 poll();setInterval(poll,300000)
 }
}).catch(()=>login())

function pickupNumber(o){return o.pickup?.number||o.marketClaims?.find(c=>c.pending&&c.tracking)?.tracking||o.claim?.tracking}
function claimLabel(action){
 return action===-1?'요청 철회':states[action]
}
const actionTitle={reject:'요청 거부',collect:'수거 시작',collected:'교환 수거 완료',refund:'반품 승인 및 환불 요청'}
const claimStage={COLLECTING:'수거 중',COLLECT_DONE:'수거 완료',EXCHANGE_REDELIVERING:'교환 재배송 중',
 RETURN_COLLECTING:'반품 수거 중',RETURN_COLLECTED:'반품 수거 완료',EXCHANGE_COLLECTING:'교환 수거 중',EXCHANGE_COLLECTED:'교환 수거 완료',
 RELEASE_STOP_UNCHECKED:'출고 중지 요청',VENDOR_WAREHOUSE_CONFIRM:'반품 입고 완료',REQUEST_COUPANG_CHECK:'쿠팡 확인 중',REJECT:'교환 거부',CANCEL:'교환 철회'}
const collectLabel={SELLER_COLLECT_REQUIRED:'판매자 수거 필요',USER_ALREADY_SENT:'고객 발송',USER_WILL_SEND:'고객 발송 예정',NOT_REQUESTED:'미접수',
 COLLECT_REQUEST_TO_AGENT:'수거 지시 완료',COLLECT_REQUEST_TO_DELIVERY_COMPANY:'택배사 접수',COLLECT_WAITING:'수거 예정',DELIVERING:'수거 중',DELIVERED:'수거 완료',COLLECT_CANCELED:'수거 취소'}
function claimText(c){
 return [claimStage[c.raw]||states[c.status]||'판매처 확인',c.qty?c.qty+'개':'수량 미제공',c.reason,c.replacement,
  c.refunded!=null?'요청별 환불액 '+fmt(c.refunded)+'원':''].filter(Boolean).join(' · ')
}
function remoteClaims(o){
 const entry=connection(o.channel)
 const eligible=area==='cloud'&&o.mode===1&&o.imported&&entry?.token&&entry.connectionId&&entry.connectionId===o.claimConnection
 const receipts=(o.marketClaims||[]).map((c,i)=>{
  const attempted=o.claimAttempts?.find(a=>a.claimId===c.id&&a.stage===c.raw&&a.type===c.type)
  const buttons=eligible&&!attempted&&!c.stale?(c.actions||[]).filter(key=>Object.hasOwn(actionTitle,key)).map(key=>
   '<button type="button" data-case="'+i+'" data-decision="'+key+'">'+actionTitle[key]+' 검토</button>').join(''):''
  return '<div class="remoteClaim"><strong>'+esc(claimStage[c.raw]||states[c.status]||'판매처 확인')+
   ' · '+esc(c.qty?c.qty+'개':'수량 미제공')+'</strong><small>판매처 접수번호 '+esc(c.id||'미제공')+'</small>'+
   (c.product?'<p>'+esc(c.product)+'</p>':'')+'<p>사유 · '+esc(c.reason||'판매처 미제공')+'</p>'+
   (c.replacement?'<p>교환 옵션 · '+esc(c.replacement)+'</p>':'')+
   (c.collect||c.tracking?'<p>회수 · '+esc([collectLabel[c.collect]||c.collect,c.tracking].filter(Boolean).join(' · '))+'</p>':'')+
   (c.type!=='exchange'?'<p>환불 · '+esc(c.refunded!=null?'해당 요청 전체 '+fmt(c.refunded)+'원':c.payment||'확정액 미제공 · 판매처 확인')+'</p>':'')+
   (attempted?'<div class="notice">전송 이력이 있습니다. 중복 처리하지 말고 판매처 결과를 확인하세요.</div>':
    c.stale?'<div class="notice">최근 조회에서 확인하지 못했습니다. 판매처에서 확인하세요.</div>':
    buttons?'<div class="claimActions">'+buttons+'</div>':c.pending?'<small>판매자 센터에서 확인 및 처리해 주세요.</small>':'')+'</div>'
 }).join('')
 return receipts
}
async function reviewDecision(order,claim,decision){
 const entry=connection(order.channel)
 const base={channel:order.channel,id:order.id,version:order.version,connectionId:entry?.connectionId,claimId:claim.id,type:claim.type,decision}
 const charge=decision==='refund'
 const title=actionTitle[decision]
 const warning=charge?'판매처에서 실제 환불이 진행될 수 있습니다. 최종 금액은 판매처에서 결정하며 주문 금액과 다를 수 있습니다. 입고와 환불 내역을 먼저 확인하세요.':
  decision==='reject'?'고객의 요청을 실제로 거부합니다. 사유가 판매처에 전달됩니다.':
  decision==='collect'?'판매처에 수거 시작을 전송합니다. 택배 예약 여부는 판매처에서 확인하세요.':'실제로 상품을 받은 경우에만 수거 완료를 전송하세요.'
 open(title+' 검토','<div id="reviewResult" role="status">판매처에서 현재 요청을 확인하고 있습니다.</div><div id="reviewForm"></div>')
 const info=$('#reviewResult'),root=$('#reviewForm')
 dialog.scrollTop=0
 let live
 try{live=await websiteApi({...base,action:'reviewClaim'})}
 catch{info.textContent='처리할 수 없거나 상태가 변경되었습니다. 다시 동기화한 뒤 판매자 센터에서 확인하세요.';return}
 if(!root.isConnected)return
 const c=live.claim
 const line=c.line?orderLines(order).find(x=>String(x.variantId)===c.line):null
 const productCodes=line?codesFor(order,line).join(' · '):orderCodes(order)
 info.textContent=channels[order.channel]+' · '+order.orderNumber+' · 접수번호 '+c.id
 root.innerHTML='<div class="remoteClaim"><strong>'+esc(c.product||order.product)+'</strong><p>'+esc(productCodes)+'</p><p>'+esc(claimText(c))+'</p>'+
  '<p>주문 금액 '+fmt(live.price)+'원 · 요청 수량 '+esc(c.qty)+'개</p></div>'+
  '<form><div class="wide notice">'+warning+'</div>'+
  '<label class="wide">'+(decision==='reject'?'거부 사유':'처리 사유 (내부 기록)')+'<input maxlength="100" name="reason" autocomplete="off" required></label>'+
  '<label class="wide">확인을 위해 번호 '+esc(live.num)+' 입력<input name="confirm" autocomplete="off" required></label>'+
  '<label class="wide reviewAck"><input type="checkbox" name="ack" required> 요청 내용과 처리 결과를 확인했습니다.</label>'+
  '<div class="wide" id="decisionError" role="alert"></div><button type="button" id="backOrder">돌아가기</button>'+
  '<button type="submit" class="primary" disabled>실제 '+title+' 전송</button></form>'
 const f=root.querySelector('form')
 f.oninput=()=>{
  f.querySelector('[type=submit]').disabled=!(f.elements.reason.value.trim()&&f.elements.confirm.value.trim()===live.num&&f.elements.ack.checked)
 }
 $('#backOrder').onclick=()=>edit(order)
 f.onsubmit=async event=>{
  event.preventDefault()
  const error=$('#decisionError')
  const reason=f.elements.reason.value.trim(),confirm=f.elements.confirm.value.trim()
  if(!reason||confirm!==live.num||!f.elements.ack.checked){error.textContent='번호와 사유를 확인하세요.';return}
  if(syncBusy||siteBusy.size||!orders.includes(order)||connection(order.channel)?.token!==entry.token||Date.now()>=live.expiry){
   error.textContent='동기화 중이거나 확인 시간이 지났습니다. 주문을 다시 열어주세요.';return
  }
  const close=dialog.querySelector('button')
  close.disabled=true
  dialog.oncancel=e=>e.preventDefault()
  root.replaceChildren()
  info.textContent='판매처에 전송 중입니다.'
  syncBusy=true
  try{
   const r=await websiteApi({...base,action:'submitClaim',proof:live.proof,expiry:live.expiry,price:live.price,qty:c.qty,ack:true,confirm,reason})
   orders=orders.map(o=>o===order?r.payload:o)
   render()
   info.textContent=r.accepted?'판매처 요청 접수 · 실제 처리 결과와 환불 내역은 판매처에서 확인하세요.':'처리 결과 미확인 · 재전송하지 말고 판매처에서 확인하세요.'
  }catch{info.textContent='처리 결과 미확인 · 재전송하지 말고 판매처에서 확인 후 새로고침하세요.'}
  finally{syncBusy=false;close.disabled=false;dialog.oncancel=null;queueSync(order.channel)}
 }
}
function claimOrigin(o){
 if(o.refundedAmount>0)return '<small>누적 환불액 '+fmt(o.refundedAmount)+'원</small>'
 if(o.naverAttempt&&[0,1,4].includes(o.status))return '<small>네이버 확인 필요</small>'
 if(o.marketClaims?.length){
  const c=o.marketClaims.find(c=>c.pending)||o.marketClaims[0]
  return '<small class="claimSummary">'+esc(claimText(c))+'</small>'+(o.marketClaims.length>1?'<small>외 '+(o.marketClaims.length-1)+'건</small>':'')
 }
 if(![4,5,6,7,8,9,12,13].includes(o.status))return ''
 try{if(o.imported&&JSON.parse(o.snapshot).status===o.status)return '<small>연동 수신</small>'}catch{}
 return '<small>수동 기록</small>'
}
function storeClaims(o){
 const site=connection(o.channel)
 const provider=o.channel<6?o.channel:site?.provider
 const url=provider===0?'https://sell.smartstore.naver.com/':provider===1?'https://wing.coupang.com/':provider===3?'https://partners.kakaostyle.com/':provider===5?'https://www.noeul.me/admin/orders?search='+encodeURIComponent(o.num):null
 const check=area==='cloud'&&provider===0&&[0,1,4].includes(o.status)&&!o.marketClaims?.some(c=>c.pending)&&o.imported&&o.mode===1&&site?.token&&site.connectionId
 let source
 try{source=JSON.parse(o.snapshot).status}catch{}
 return `<div class="storeClaims"><b>${esc(channels[o.channel])} · 주문 금액 ${fmt(o.price)}원</b>
 <p>최근 수신 상태 · ${Number.isInteger(source)&&states[source]?states[source]:'확인 필요'}${o.naverAttempt?' · 네이버 취소 전송 이력 있음':''}</p>
 <p>${o.paymentStatus?'결제 상태 · '+esc(o.paymentStatus)+' · ':''}${o.refundedAmount>0?'누적 환불액 '+fmt(o.refundedAmount)+'원':'실제 환불액은 판매처에서 확인하세요.'} CJ 회수는 별도입니다.</p>
 <div class="claimActions">${check?'<button type="button" id="naverCheck">네이버 실시간 조회 · 취소</button>':''}
 ${url?'<a href="'+url+'" target="_blank" rel="noopener noreferrer">' + (provider===5?'노을 관리자에서 주문 조회 · 환불':'판매자 센터')+' ↗</a>':''}</div></div>`
}
async function naverCheck(o){
 const base={id:o.id,version:o.version,channel:o.channel,connectionId:connection(o.channel).connectionId}
 open('네이버 상품주문 확인',`<div class="claims"><strong>${esc(channels[o.channel])} · ${esc(o.num)}</strong><p>${esc(o.product)} · ${esc(o.option)} · ${esc(o.qty)}개 · ${fmt(o.price)}원</p></div>
 <p id="liveClaim" role="status">네이버 조회 중…</p><div id="realCancel"></div>`)
 const info=$('#liveClaim'),box=$('#realCancel')
 try{
  const live=await websiteApi({...base,action:'inspectNaver'})
  if(!info.isConnected)return
  info.textContent='네이버 현재 상태 · '+states[live.status]+' · 환불 여부는 판매자 센터에서 확인하세요.'
  if(!live.eligible){
   info.textContent+=' 취소 요청 중이거나 발송된 주문, 이전 전송 건은 판매자 센터에서 처리하세요.'
   return
  }
  box.innerHTML=`<form><label class="wide">취소 사유<select name="reason" required><option value="">선택</option>
  <option value="SOLD_OUT">상품 품절</option><option value="DELAYED_DELIVERY">배송 지연</option><option value="INCORRECT_INFO">상품 정보 상이</option>
  <option value="INTENT_CHANGED">구매 의사 취소</option><option value="COLOR_AND_SIZE">색상 및 사이즈 변경</option><option value="WRONG_ORDER">잘못 주문</option><option value="PRODUCT_UNSATISFIED">서비스 불만족</option></select></label>
  <label class="wide">상세 사유<input name="detail" maxlength="300" required></label>
  <div class="wide notice">위 상품주문 전체 수량을 실제로 취소 요청합니다. 네이버에서 결제 취소 또는 환불이 진행될 수 있습니다. 다른 상품주문은 포함되지 않습니다.</div>
  <label class="wide">미발송 확인 후 상품주문번호를 입력하세요<input name="confirm" autocomplete="off" required></label>
  <button class="wide primary" type="submit">네이버에 실제 취소 요청 전송</button></form>`
  const f=box.querySelector('form')
  f.onsubmit=async e=>{
   e.preventDefault()
   const fields=Object.fromEntries(new FormData(f))
   if(fields.confirm!==o.num||!fields.detail.trim()){info.textContent='상품주문번호와 사유를 확인하세요.';return}
   if(syncBusy||!orders.includes(o)){info.textContent='주문을 다시 조회하세요.';return}
   box.replaceChildren()
   info.textContent='전송 중…'
   const close=dialog.querySelector('button')
   close.disabled=true
   dialog.oncancel=e=>e.preventDefault()
   syncBusy=true
   try{
    const r=await websiteApi({...base,...fields,action:'cancelNaver',amount:o.price,qty:o.qty})
    orders=orders.map(item=>item===o?r.payload:item)
    render()
    queueSync(o.channel)
    info.textContent=r.accepted?'네이버 취소 요청 접수 · 환불 완료 여부는 판매자 센터에서 확인하세요.':'접수 미확인 · 재전송하지 말고 판매자 센터에서 확인하세요.'
   }catch{info.textContent='처리 결과 미확인 · 재전송하지 말고 판매자 센터에서 확인 후 새로고침하세요.'}
   finally{syncBusy=false;close.disabled=false;dialog.oncancel=null}
  }
 }catch{info.textContent='네이버 조회 실패 · 주문 동기화 후 판매자 센터에서 확인하세요.'}
}
function claimPanel(o){
 const actions=o.marketClaims?.some(c=>c.pending)?[]:claimActions(o).filter(a=>!(o.naverAttempt&&a===-1))
 const c=o.claim
 return `<div class="claims">
 ${printable(o)?'<button id="makeLabel" type="button">배송 라벨 인쇄</button>':""}<div class="row"><strong>클레임 관리</strong><span>${states[o.status]}</span></div>
 ${c?'<p>'+[c.stamp,claimLabel(c.action),c.reason,c.replacement,c.tracking].filter(Boolean).map(esc).join(' · ')+'</p>':''}
 ${remoteClaims(o)}
 ${storeClaims(o)}
 ${actions.length?'<div class="claimActions">'+actions.map(a=>'<button type="button" data-claim="'+a+'">'+claimLabel(a)+' 기록</button>').join('')+'</div>':(o.marketClaims?.some(c=>c.pending)?'<p>판매처 처리 후 동기화하면 상태가 갱신됩니다.</p>':'<p>현재 상태에서 처리할 추가 요청이 없습니다.</p>')}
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
 ${action===13?'<label class="wide">실제 환불액 (원)<input type="number" min="0" step="1" name="refundAmount" max="'+Number(o.price)+'" required></label><label class="wide">판매처에서 실제 환불 완료 확인 후 환불 거래번호 또는 확인 내역 입력<input name="refundProof" maxlength="120" pattern=".*\\S.*" required></label>':''}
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
  if(action===13){
   n.claim.refundAmount=Number(form.elements.refundAmount.value)
   n.claim.reason+=' · 환불 확인 '+fmt(n.claim.refundAmount)+'원 · '+form.elements.refundProof.value.trim()
  }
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
   go(action===-1?0:action>=12?7:action<=5?4:[8,9].includes(action)?6:5)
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
function prepareAddressLabel(o,form){
 const owner=user.id
 const box=form.querySelector('.labelStatus'),message=box.querySelector('span')
 const retry=box.querySelector('button'),submit=form.querySelector('.primary')
 const saveSender=form.querySelector('#rememberFrom')
 const current=()=>form.isConnected&&dialog.open&&owner===user?.id
 const recipientFields=['recipient','phone','postal','address','note']
 const touched=new Set()
 const changed=e=>touched.add(e.target.name)
 form.addEventListener('input',changed)
 form.addEventListener('change',changed)
 let busy=false,storeId=''
 const put=(key,value)=>{
  if(!touched.has(key))form.elements.namedItem(key).value=value??''
 }
 const report=(text,warning=false)=>{
  message.textContent=text
  box.classList.toggle('labelWarn',warning)
 }
 async function fill(){
  if(busy)return
  busy=submit.disabled=true
  form.setAttribute('aria-busy','true')
  retry.hidden=saveSender.hidden=true
  report('주문과 발송지 정보를 불러오고 있습니다.')
  try{
   let settings,settingsError=false
   try{
    // Another window may have saved a new sender since this dashboard was opened.
    settings=await preferences(undefined,{snapshot:true})||{}
   }catch{
    settingsError=true
    settings=prefs
   }
   if(!current())return
   const lookup=needsLabelReceiver(o,settings)||needsLabelReceiver(o,prefs)
   const base=addressLabelFields(o,settings,lookup?{}:undefined)
   if(!settingsError){
    for(const k of ['sender','senderPhone','from','carrier'])put(k,base[k])
    storeId=senderStoreId(settings,o)
    const matches=storeId===senderStoreId(prefs,o)&&(!o.claimConnection||o.claimConnection===storeId)
    if(!senderDefaults(settings,o).from&&matches&&settings.revision===prefs.revision){
     saveSender.textContent=storeId?'이 판매처 발송지로 저장':'공통 발송지로 저장'
     saveSender.hidden=false
    }
   }
   if(lookup){
    const delivery=await readLabelReceiver(o,settings,websiteApi)
    if(!current())return
    const verified=addressLabelFields(o,settings,delivery)
    for(const k of recipientFields)put(k,verified[k])
   }
   const missing=keys=>keys.some(k=>!form.elements.namedItem(k).value.trim())
   const issues=[]
   if(missing(recipientFields.slice(0,4)))issues.push('받는 분 정보 확인 필요')
   if(settingsError)issues.push('발송지 설정 조회 실패')
   else if(missing(['sender','senderPhone','from']))issues.push('발송인 정보 입력 필요')
   const loaded=lookup?'판매처 배송 정보 자동 입력':'주문 정보 자동 입력'
   report([loaded,...issues].join(' · '),!!issues.length)
   retry.hidden=!settingsError
  }catch{
   if(current()){
    report('배송 정보를 확인하지 못했습니다. 주문 상태와 판매처 연결을 확인하세요.',true)
    retry.hidden=false
   }
  }finally{
   busy=false
   if(current()){submit.disabled=false;form.removeAttribute('aria-busy')}
  }
 }
 retry.onclick=fill
 saveSender.onclick=async()=>{
  if(busy)return
  const profile=senderProfile(Object.fromEntries(new FormData(form)))
  if(!profile.from)return report('보내는 주소를 먼저 입력하세요.',true)
  busy=submit.disabled=saveSender.disabled=true
  try{
   await updatePrefs(p=>{
    if(!current()||storeId!==senderStoreId(p,o)||senderDefaults(p,o).from)throw Error()
    return withSender(p,o,storeId,profile)
   })
   if(current()){
    saveSender.hidden=true
    report('발송지를 저장했습니다. 다음 주문부터 자동으로 입력됩니다.')
   }
  }catch{if(current())report('발송지를 저장하지 못했습니다. 새로고침 후 다시 확인하세요.',true)}
  finally{busy=false;if(current())submit.disabled=saveSender.disabled=false}
 }
 void fill()
}

function labelForm(o,draft){
 if(!printable(o))return
 const auto=!draft&&area==='cloud'&&user&&location.protocol==='https:'
 const data=draft||addressLabelFields(o,prefs,auto&&needsLabelReceiver(o,prefs)?{}:undefined)
 const fields=[
  ['recipient','받는 분',100],['phone','연락처',48],['postal','우편번호',24],['tracking','송장번호',35],
  ['address','배송 주소 (상세 주소 포함)',601],['sender','보내는 분',30],['senderPhone','발송인 연락처',20],
  ['from','보내는 주소',100],['note','배송 요청 사항',500]]
 open('배송 라벨',`<p>${esc(o.num)} · ${esc(o.product)} · ${esc(o.qty)}개</p>
 ${waybillLink(o)}
 <form id="labelForm">
 ${auto?'<div class="wide labelStatus" role="status"><span></span><button type="button" hidden>다시 조회</button></div>':''}
 <label class="wide">택배사<select name="carrier" required>${options(carriers,data.carrier).replace('value="0"','value="" disabled')}</select></label>
 ${fields.map(([k,title,max])=>`<label class="${['address','from','note'].includes(k)?'wide':''}">${title}${['note','tracking'].includes(k)?' (선택)':''}<input name="${k}" maxlength="${max}" value="${esc(data[k])}" ${['note','tracking'].includes(k)?'':'required'} autocomplete="off"></label>`).join('')}
 ${auto?'<button class="wide" type="button" id="rememberFrom" hidden></button>':''}
 <div class="wide notice">100 × 150 mm 주소 라벨입니다. 택배사 공식 운송장이나 집하 예약을 대신하지 않습니다. 인쇄만 하면 입력한 정보는 저장되지 않습니다.</div>
 ${area==='demo'?'':'<label class="wide remember"><input type="checkbox" name="remember" '+(draft?.remember?'checked':'')+'> 주소와 송장 정보를 이 주문에 저장</label>'}
 <div role="alert" id="error" class="wide"></div>
 <button type="button" id="backLabel">주문 상세</button><button class="primary">미리보기</button></form>`)
 dialog.scrollTop=0
 $('#backLabel').onclick=()=>edit(o)
 if($('#previewCj'))$('#previewCj').onclick=()=>previewCj(o)
 if(auto)prepareAddressLabel(o,$('#labelForm'))
 $('#labelForm').onsubmit=e=>{
  e.preventDefault()
  if(e.target.querySelector('.primary').disabled)return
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
 const dates=new Map(Array.from({length:7},(_,i)=>[day(6-i),0]))
 for(const o of rows)if(dates.has(o.date))dates.set(o.date,dates.get(o.date)+1)
 const counts=[...dates.values()]
 return '<div class="bars" title="최근 7일 · '+counts.join(' / ')+'건">'+counts.map(n=>'<b style="height:'+Math.max(2,Math.round(n*32/Math.max(1,...counts)))+'px"></b>').join('')+'</div>'
}
$('#quick').onclick=()=>changeDesk('pack')
$('#quick').textContent='출고 · 배송'
$('#operations').onclick=()=>operations('pack')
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
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(['revenue','channels'].includes(view))go(0);$('#query').focus()}
})

function connectedSites(){return Array.isArray(prefs.websites)?prefs.websites:[]}
function registerSites(){
 channels.length=6
 for(const site of connectedSites())channels.push(site.name)
}
const siteBusy=new Set(),syncQueue=new Set(),lastAttempt=new Map(),codeLookups=new Set()
let nextPull=0
function activeChannels(){
 return [...hostedChannels,...connectedSites().map((_,i)=>i+6)].filter(i=>connection(i)?.token)
}
const checks=new Map()
function healthKey(i){
 const id=connection(i)?.connectionId
 return id&&user?.id?'sync-health:'+user.id+':'+id:null
}
function syncState(i){
 const item=connection(i)
 if(!item?.token)return {}
 if(checks.has(item.token))return checks.get(item.token)
 const key=healthKey(i)
 try{if(key)return {at:Number(localStorage.getItem(key))||0}}catch{}
 return {}
}
function healthBadge(i){
 const state=syncState(i)
 const job=jobFor(i)
 if(jobFresh(job)&&!['busy','queued','failed'].includes(state.phase))return job.state==='partial'?'<span class="apiHealth wait">일부 확인 필요</span>':'<span class="apiHealth ok">서버 연결 정상</span>'
 if(i===1&&connection(i)?.awaitingWing&&!['busy','queued','ok'].includes(state.phase))return '<span class="apiHealth wait">인증 대기</span>'
 const [color,text]=connectionHealth(!!connection(i)?.token,state)
 return '<span class="apiHealth '+color+'">'+text+'</span>'
}
function healthDetail(i){
 const s=syncState(i)
 const at=s.at?new Date(s.at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):''
 return healthBadge(i)+' '+esc(!connection(i)?.token?connectionInfo(i):s.message||(connection(i)?.awaitingWing?'키 암호화 저장 완료 · 주문 조회 미확인. 지금 확인을 눌러 재시도하세요.':'계정에 암호화 저장됨 · 자동 확인 예정'))+(at?'<br>이 기기 마지막 성공 · '+at+' KST':'')
}
function paintHealth(){
 if(area!=='cloud'||location.protocol!=='https:')return
 if(view==='channels')drawStores()
 for(const el of document.querySelectorAll('[id^=webState]')){
  const i=Number(el.id.slice(8))
  if(Number.isInteger(i))el.innerHTML=healthDetail(i)
 }
}
function setHealth(i,phase,message){
 const item=connection(i)
 if(!item?.token)return
 const at=phase==='ok'?Date.now():syncState(i).at
 checks.set(item.token,{phase,at,message})
 try{if(phase==='ok'&&healthKey(i))localStorage.setItem(healthKey(i),String(at))}catch{}
 paintHealth()
}
function queueSync(index){
 if(!connection(index)?.token||siteBusy.has(index))return
 syncQueue.add(index)
 marketState[index]='동기화 대기 중'
 setHealth(index,'queued',marketState[index])
}
const commitSync=orderedWrites()
async function syncSite(channel,scheduled=false){
 const item=connection(channel)
 if(!item?.token||siteBusy.has(channel))return
 if(!scheduled&&(siteBusy.size||syncBusy||Date.now()<nextPull))return queueSync(channel)
 syncQueue.delete(channel)
 lastAttempt.set(channel,Date.now())
 if(!scheduled)nextPull=Date.now()+6000
 siteBusy.add(channel)
 const update=(value,phase='busy')=>{
  marketState[channel]=value
  setHealth(channel,phase,value)
 }
 update('주문 확인 중…')
 try{
  const missingCodes=(channel===0||item.provider===0)?orders.filter(o=>o.mode===1&&o.channel===channel&&o.imported&&
   (!o.claimConnection||o.claimConnection===item.connectionId)&&!o.sku&&!o.productId&&/^\d{8,30}$/.test(o.num)&&
   !codeLookups.has(item.connectionId+':'+o.num)).slice(0,20).map(o=>o.num):[]
  const result=await websiteApi({action:'sync',channel,connectionId:item.connectionId,includeClaims:true,missingCodes})
  let rows=result.rows
  if(connection(channel)?.token!==item.token)return
  const count=await commitSync(async()=>{
   if(connection(channel)?.token!==item.token||syncBusy)return
   for(const codes of result.recovered||[]){
    const old=orders.find(o=>o.mode===1&&o.imported&&o.channel===channel&&o.num===codes.num&&!o.sku&&!o.productId)
    if(!old||!missingCodes.includes(old.num)||rows.some(r=>r.num===old.num))continue
    const updated={...old,...codes}
    await saveCloud(updated,old)
    orders=orders.map(o=>o===old?updated:o)
   }
   for(const num of missingCodes)codeLookups.add(item.connectionId+':'+num)
   let missing=[]
   if(Array.isArray(result.claims)){
    const linked=linkWingClaims(rows,orders,channel,result.claims,result.claimWarning,item.connectionId)
    rows=linked.rows
    missing=linked.unmatched
   }
   claimFeeds.set(channel,{partial:result.claimWarning,missing,id:item.connectionId})
   return refreshMarkets('/custom',{channel,status:'저장 중',rows:rows.map(row=>({...row,channel,claimConnection:item.connectionId}))})
  })
  if(connection(channel)?.token!==item.token)return
  if(count===undefined)throw Error('잠시 후 다시 시도하세요.')
  if(channel===1&&item.awaitingWing){
   await updatePrefs(p=>{
    if(p.sellers?.[1]?.token!==item.token)throw Error('쿠팡 연결이 변경되었습니다.')
    return {...p,sellers:{...p.sellers,1:{...p.sellers[1],awaitingWing:false}}}
   })
  }
  update(rows.length+'건 확인 · '+count+'건 반영'+(result.claimWarning?' · 클레임 일부 미확인':''),'ok')
  return count
 }catch(e){if(connection(channel)?.token===item.token)update(e.message,'failed');throw e}
 finally{siteBusy.delete(channel)}
}
function sitePanel(){
 const box=document.createElement('div')
 box.className='sitePanel'
 box.innerHTML=`<div class="row"> <strong>추가 스토어 · ${connectedSites().length}개</strong></div>
 <p>${cloud?'같은 사이트도 다른 이름으로 여러 계정을 연결할 수 있습니다. 로그인하면 저장된 채널을 자동으로 확인합니다. 대시보드가 보이면 약 5분마다 주문을 불러옵니다. 스토어 수와 API 요청 한도에 따라 더 걸릴 수 있습니다.':'Google 로그인 후 내 쇼핑몰의 주문 API를 연결하세요.'}</p>`+
 connectedSites().map((s,j)=>s.manual?manualRow(s,j):`<div class="webItem"><div>${brand(j+6)} <strong>${esc(s.name)}</strong><small>${s.provider==null?'':esc(channels[s.provider])+' · '}${esc(s.host)}</small>
 <small id="webState${j+6}" role="status">${s.token?esc(marketState[j+6]||'계정에 저장됨'):'연결 해제 · 기존 주문 보관'}</small></div>
 ${s.token?'<button data-pull="'+j+'">지금 확인</button><button data-stop="'+j+'">해제</button>':'<button data-renew="'+j+'">다시 연결</button>'}</div>`).join('')
 dialog.append(box)
 const endpoint=$('#quickEndpoint')
 $('#newSite').onclick=()=>{
  let url=endpoint.value.trim()
  if(/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(url))url='https://'+url
  if(url){
   try{
    const u=new URL(url)
    if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.pathname==='/'||!validQuery(u))throw Error()
   }catch{
    $('#quickHelp').textContent='HTTPS 주문 조회 경로를 확인하세요. 주소에 API 키를 넣지 마세요.'
    endpoint.focus()
    return
   }
  }
  siteForm(undefined,{url,method:$('#quickMethod').value})
 }
 endpoint.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#newSite').click()}}
 const manual=document.createElement('button')
 manual.textContent='＋ 수동 판매처 추가'
 manual.onclick=manualSite
 const actions=document.createElement('div')
 actions.className='storeActions'
 actions.append(manual)
 const active=activeChannels()
 if(active.length&&location.protocol==='https:'){
  const sync=document.createElement('button')
  sync.textContent='전체 동기화 · '+active.length
  sync.onclick=()=>{active.forEach(queueSync);sync.textContent='순차 동기화 대기 중'}
  actions.append(sync)
 }
 if(connectedSites().length){
  const search=document.createElement('input')
  search.type='search'
  search.placeholder='스토어 이름, 마켓 또는 도메인 검색 · '+connectedSites().length+'개'
  search.oninput=()=>{
   const q=search.value.trim().toLowerCase()
   box.querySelectorAll('.webItem').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(q))
  }
  actions.append(search)
 }
 box.prepend(actions)
 box.onclick=async e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.manual!==undefined){
   const channel=Number(b.dataset.manual)+6
   b.disabled=true
   try{await setSite(channel,!scope().available.includes(channel));render();$('#shops').click()}
   catch{b.disabled=false;toast('저장 실패')}
   return
  }
  if(b.dataset.renew!==undefined){
   const j=+b.dataset.renew,provider=connectedSites()[j].provider
   return provider==null?siteForm(j):sellerForm(provider,true,j)
  }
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
    await updatePrefs(p=>({...p,websites:p.websites.map((v,i)=>i===j?{name:v.name,host:v.host,provider:v.provider}:v)}))
    marketState[j+6]=''
    render();$('#shops').click()
   }catch{b.disabled=false;b.textContent='다시 시도'}
  }
 }
}
function fieldGuide(form,schema){
 const root=$('#fieldGuide')
 const {arrays,fields}=schema
 const candidates=arrays.filter(x=>!x.includes('[]'))
 const label={order_number:'주문번호',date:'주문일',total_amount:'결제 금액 (원)',status:'주문 상태',customer_name:'주문자',customer_phone:'주문자 전화',recipient_name:'수취인',recipient_phone:'수취인 전화',shipping_address:'배송 주소',postal_code:'우편번호',delivery_note:'배송 메모',courier:'택배사',tracking_number:'송장번호',product:'상품명',sku:'품번',product_id:'상품 ID',quantity:'수량',option:'옵션',color:'색상',size:'사이즈'}
 const line=['product','sku','product_id','quantity','option','color','size']
 let previous={}
 try{previous=JSON.parse(form.elements.mapping.value)||{}}catch{}
 const guesses={sku:['product_sku','product_code','productCode','품번','상품코드'],product_id:['productId','상품번호'],order_number:['orderNumber','order_id','orderId','number','id','주문번호'],date:['orderedAt','orderDate','created_at','createdAt','주문일'],customer_name:['customer.name','buyer.name','buyer_name','주문자'],total_amount:['amount','total','totalAmount','결제금액'],status:['state','orderStatus','주문상태'],product:['title','productName','product_name','name','상품명'],quantity:['qty','count','수량']}
 const selectPath=(key,title,paths,initial,empty='기본 필드')=>`<label>${title}<select data-field="${key}"><option value="">${empty}</option>${paths.filter(Boolean).map(x=>'<option '+(x===initial?'selected':'')+' value="'+esc(x)+'">'+esc(x)+'</option>').join('')}</select></label>`
 const subset=(arr,prefix)=>arr.filter(x=>x.startsWith(prefix)&&!x.slice(prefix.length).includes('[]')).map(x=>x.slice(prefix.length)).filter(Boolean)
 const prefix=x=>x?x+'[].':''
 root.hidden=false
 root.open=true
 root.innerHTML='<summary>주문 항목 연결</summary><p>응답 필드 이름만 표시합니다. 주문 목록과 상품 목록을 먼저 선택하고 아래 항목을 연결하세요.</p>'+selectPath('list','주문 목록',candidates,previous.list||candidates[0],'최상위 배열')+'<div id="orderPaths"></div><div id="itemPaths"></div><p>상태값이 다르면 한 줄에 하나씩 입력하세요. 예: 결제성공=paid</p><textarea rows="3" id="statusMap" aria-label="상태 연결" placeholder="결제성공=paid&#10;발송완료=shipped"></textarea><button type="button" id="usePaths">필드 적용 후 다시 테스트</button>'
 const get=k=>root.querySelector('[data-field="'+k+'"]').value
 const renderPaths=(keys,from)=>keys.map(k=>selectPath(k,label[k],from,previous[k]||(from.includes(k)?k:guesses[k]?.find(p=>from.includes(p))),k+' (기본)')).join('')
 function items(){
  $('#itemPaths').innerHTML=renderPaths(line,subset(fields,prefix(get('list'))+prefix(get('items'))))
 }
 function order(){
  const p=prefix(get('list')),nested=subset(arrays,p)
  $('#orderPaths').innerHTML=selectPath('items','상품 목록',nested,previous.items||nested[0],'주문에 상품 포함')+renderPaths(Object.keys(label).filter(k=>!line.includes(k)),subset(fields,p))
  root.querySelector('[data-field="items"]').onchange=items
  items()
 }
 root.querySelector('[data-field="list"]').onchange=order
 order()
 $('#statusMap').value=Object.entries(previous.statuses||{}).map(([k,v])=>k+'='+v).join('\n')
 $('#usePaths').onclick=()=>{
  const mapping=Object.fromEntries([...root.querySelectorAll('select')].filter(s=>s.value&&(s.dataset.field==="list"||s.value!==s.dataset.field)).map(s=>[s.dataset.field,s.value]))
  const pairs=$('#statusMap').value.split('\n').filter(x=>x.trim()).map(x=>x.split('=').map(y=>y.trim()))
  if(pairs.some(pair=>pair.length!==2||!pair[0]||!pair[1]))return toast('상태 연결은 기존값=변환값 형식입니다.')
  if(pairs.length)mapping.statuses=Object.fromEntries(pairs)
  form.elements.mapping.value=JSON.stringify(mapping)
  form.requestSubmit()
 }
 root.scrollIntoView({block:'nearest'})
}
function siteForm(existing,initial){
 const previous=connectedSites()[existing]
 open(previous?'웹사이트 다시 연결':'웹사이트 · 앱 연결',`
 <p class="connectIntro"><b>① 주문 주소 → ② 인증 → ③ 테스트 · 저장</b><br>공개 HTTPS GET · JSON 주문 API를 연결합니다. 읽기 전용 키를 사용하세요.</p>
 <form id="siteForm" autocomplete="off">
 <label class="wide">주문 API 주소<input name="endpoint" type="url" maxlength="480" placeholder="https://shop.example.com/api/orders" required autocapitalize="none" spellcheck="false">
 <small id="urlHint">홈페이지 대신 주문 목록을 보내는 HTTPS 주소가 필요해요.</small></label>
 <label class="wide">표시 이름<input name="siteName" maxlength="32" placeholder="주소에서 자동 입력 · 변경 가능" value="${esc(previous?.name)}" ${previous?'readonly':''}></label>
 <label class="wide">발급받은 키 종류<select name="method">${apiKeyOptions}</select></label>
 <label class="wide" id="headerLine" hidden>인증 헤더 이름<input name="header" maxlength="69" placeholder="예: X-Store-Token" autocomplete="off"><small>Key, Token, Auth, Authorization, Secret으로 끝나는 인증 헤더만 허용합니다.</small></label>
 <label class="wide"><span id="keyLabel">토큰</span><input name="key" type="password" maxlength="512" autocomplete="new-password" placeholder="토큰 붙여넣기" required></label>
 <label class="wide" id="secretLine" hidden><span id="secretTitle">API Secret</span><input name="secret" type="password" maxlength="512" autocomplete="new-password"></label>
 <div id="safeDomain" class="wide notice">테스트 시 입력한 주소로 키가 전송됩니다. 로그인 비밀번호는 입력하지 마세요.</div>
 <div class="wide" id="testResult" role="status"></div>
 <button type="button" id="siteBack">뒤로</button><button class="primary" id="siteTest">연결 테스트</button>
 <button class="primary wide" type="button" id="siteSave" disabled hidden>계정에 저장 · 주문 가져오기</button>
 <details class="wide" id="fieldGuide" hidden></details>
 <details class="wide" id="advancedSite"><summary>고급 설정 · 주문 항목 직접 연결</summary>
 <p>왼쪽은 주문 필드, 오른쪽은 내 API 경로입니다. list는 주문 배열, 나머지는 각 주문 기준입니다. items가 있으면 상품 필드는 각 품목 기준입니다. 날짜는 YYYY-MM-DD, 금액은 원 단위입니다.</p>
 <label>JSON 매핑<textarea name="mapping" rows="6" maxlength="1600" placeholder='{"list":"data.orders","order_number":"id","customer_name":"buyer.name","product":"title","total_amount":"amount","date":"created","status":"state","statuses":{"PAID":"paid"}}'></textarea></label>
 <button type="button" id="mapExample">예시 입력</button></details>
 <details class="wide"><summary>지원하는 JSON 예시와 연결 방법</summary>
 <p>최근 주문 최대 100건 · limit, per_page, status, sort, from, to 등 조회 조건을 사용할 수 있습니다. 예: /api/orders?limit=50. 주소에 인증 정보를 넣지 마세요. 자동 페이지 이동, 별도 서명과 OAuth 로그인은 지원하지 않습니다.</p>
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
 <p>여러 상품은 items 배열에 product, size, color, quantity를 넣으세요. 선택 항목 · option, customer_phone, recipient_name, recipient_phone, postal_code, shipping_address, delivery_note, courier, tracking_number. 금액은 원 단위 정수입니다.</p></details>
 </form>`)
 dialog.scrollTop=0
 if(!cloud){ $('#siteForm').querySelectorAll('input,button.primary').forEach(x=>x.disabled=true); $('#testResult').textContent='미리보기 · 운영 환경에서 로그인 후 연결할 수 있습니다.' }
 const f=$('#siteForm'),el=f.elements,msg=$('#testResult'),test=$('#siteTest'),save=$('#siteSave')
 let result,revision=0
 el.endpoint.addEventListener('input',()=>{if(!$('#fieldGuide').hidden){$('#fieldGuide').hidden=true;el.mapping.value=''}})
 $('#mapExample').onclick=()=>{
  if(!el.mapping.value.trim()){
   el.mapping.value=JSON.stringify(JSON.parse(el.mapping.placeholder),null,2)
   el.mapping.dispatchEvent(new Event('input',{bubbles:true}))
  }
 }
 $('#siteBack').onclick=()=>$('#shops').click()
 if(area==='demo'&&!cloud){
  el.siteName.disabled=false
  el.siteName.required=true
  el.endpoint.value='https://shop.example.com/api/orders'
  msg.textContent='체험 모드 · 이름을 입력하면 예시 주문 1건을 추가합니다. 외부 연결이나 인증 정보 저장은 없습니다.'
  test.textContent='예시 주문으로 체험'
  test.disabled=false
  save.hidden=true
  f.onsubmit=async e=>{
   e.preventDefault()
   const name=el.siteName.value.trim(),channel=channels.length
   if(!name||channels.includes(name))return msg.textContent='다른 이름을 입력하세요.'
   test.disabled=true
   try{
    const sample={...demo()[0],channel,id:crypto.randomUUID(),mode:1,status:0,date:day(),num:'DEMO-'+channel,tracking:'',carrier:'0',person:'김예시',alias:name,history:['API 체험 · 예시 주문']}
    await updatePrefs(p=>({...p,sites:{...p.sites,[channel]:true},websites:[...(p.websites||[]),{name,manual:true,sample:true}]}))
    const next=[sample,...orders]
    localStorage.setItem('orders-demo',JSON.stringify(next))
    orders=next
    tab=channel;mode=group=0;page=0;view='orders'
    render();$('#shops').click()
    dialog.scrollTop=dialog.scrollHeight
   }catch{msg.textContent='저장 실패';test.disabled=false}
  }
  return
 }
 if(initial){
  el.endpoint.value=initial.url
  el.method.value=initial.method
 }
 let customName=!!previous
 el.siteName.oninput=()=>{customName=!!el.siteName.value.trim()}
 function guide(){
  const value=el.endpoint.value.trim()
  if(!customName)el.siteName.value=suggestSiteName(value,channels)
  let url
  try{url=new URL(value)}catch{}
  const ok=url?.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.hash&&url.pathname!=='/'&&validQuery(url)
  $('#urlHint').textContent=!value?'홈페이지 대신 주문 목록을 보내는 HTTPS 주소가 필요해요.':ok?'사이트 주소 확인 · '+url.hostname:'주문 API 주소 전체를 붙여넣으세요. 키는 주소에 넣지 마세요.'
  $('#safeDomain').textContent=ok?'테스트 시 '+url.hostname+'에만 키를 보냅니다. 주소를 확인하세요. 연결 후 키는 암호화하여 저장합니다.':'테스트 시 입력한 주소로 키가 전송됩니다. 로그인 비밀번호는 입력하지 마세요.'
  $('#headerLine').hidden=el.method.value!=='header'
  el.header.required=el.method.value==='header'
  const keyLabel=['token','bearer'].includes(el.method.value)?'토큰':'API Key'
  $('#keyLabel').textContent=keyLabel
  el.key.placeholder=keyLabel+' 붙여넣기'
  $('#secretTitle').textContent=el.method.value==='basic'?'API Secret (필수)':'X-API-Secret (선택)'
  $('#secretLine').hidden=!['basic','api-key'].includes(el.method.value)
  el.secret.required=el.method.value==='basic'
  if($('#secretLine').hidden)el.secret.value=''
 }
 el.endpoint.onblur=()=>{
  const raw=el.endpoint.value.trim()
  if(/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(raw))el.endpoint.value='https://'+raw
  guide()
 }
 f.oninput=()=>{
  revision++
  result=null
  save.disabled=save.hidden=true
  test.hidden=false
  msg.textContent=''
  guide()
 }
 guide()
 if(initial?.url)(el.header.required?el.header:el.key).focus()
 f.onsubmit=async e=>{
  e.preventDefault()
  if(!cloud||test.disabled||result)return
  guide()
  const name=el.siteName.value.trim(),version=revision
  if(name.length===0||connectedSites().some((s,i)=>i!==existing&&s.name===name)||channels.slice(0,6).includes(name))return msg.textContent='다른 사이트 이름을 입력하세요.'
  let url
  try{url=new URL(el.endpoint.value)}catch{}
  if(!url||url.protocol!=='https:'||!validQuery(url)||url.hash||url.username||url.password||url.port||url.pathname==='/')return msg.textContent='HTTPS 주문 API 주소를 확인하세요. 키는 인증란에 입력하고 지원하지 않는 조회 조건은 삭제하세요.'
  if(previous&&previous.host!==url.hostname)return msg.textContent='기존 도메인으로 다시 연결하세요.'
  let mapping
  try{if(el.mapping.value.trim())mapping=JSON.parse(el.mapping.value)}
  catch{return msg.textContent='필드 매핑 JSON을 확인하세요.'}
  test.disabled=save.disabled=true
  msg.textContent='연결 확인 중…'
  try{
   const response=await websiteApi({action:'test',guide:true,header:el.header.value.trim(),mapping,autoMap:!mapping,endpoint:url.href,method:el.method.value,key:el.method.value==='bearer'?el.key.value.trim().replace(/^Bearer\s+/i,''):el.key.value.trim(),secret:el.secret.value.trim()})
   if(version!==revision||!f.isConnected||!dialog.open)return
   if(response.needsMapping){
    msg.textContent='응답을 받았습니다. 아래에서 주문 항목과 상태값을 연결하세요.'
    return fieldGuide(f,response.schema)
   }
   $('#fieldGuide').hidden=true
   result={name,host:response.host,token:response.token,connectionId:crypto.randomUUID(),savedAt:new Date().toISOString()}
   const detected=Object.entries(response.suggested||{})
   const titles={list:'주문 목록',items:'상품 목록',order_number:'주문번호',date:'주문일',total_amount:'결제금액',status:'주문상태',customer_name:'주문자',product:'상품명',quantity:'수량'}
   msg.textContent=name+' · '+response.host+' · 주문 '+response.count+'건 확인'+(detected.length?'\n자동 연결 항목을 확인하세요.\n'+detected.map(([k,v])=>titles[k]+' ← '+v).join(' · '):'')+(response.count?'':'\n주문이 없어 항목 형식은 확인하지 못했습니다.')
   save.disabled=save.hidden=false
   test.hidden=true
   save.focus()
   el.key.value=el.secret.value=''
  }catch(err){
   if(version===revision){
    msg.textContent=err.message
    if(err.message.includes('주문 데이터'))$('#advancedSite').open=true
   }
  }
  finally{test.disabled=false}
 }
 save.onclick=async()=>{
  if(!result||save.disabled)return
  const item=result,index=previous?existing:connectedSites().length
  save.disabled=test.disabled=true
  msg.textContent='연결 저장 중…'
  try{
   await saveConnection(f,index+6,item,previous)
  }catch{save.disabled=test.disabled=false;msg.textContent='저장 실패 · 새로고침 후 다시 시도하세요.'}
 }
}

function connection(channel){
 return channel<6?prefs.sellers?.[channel]:connectedSites()[channel-6]
}
function connectionInfo(i){
 if(i===1&&connection(i)?.awaitingWing)return '키 암호화 저장 완료 · 인증 대기'
 if(connection(i)?.manual)return '수동 등록'
 if(connection(i)?.token)return '계정에 저장됨 · API 자동 동기화'
 if(i===5&&location.protocol==='https:')return orders.some(o=>o.channel===5&&o.imported)?'API 미연결 · 기존 주문 보관':'관리자 승인 필요'
 if(i===5)return orders.some(o=>o.channel===5&&o.imported)?'PC 연동 · 저장된 주문':'PC 확장 프로그램'
 if(sellerChannels.includes(i))return orders.some(o=>o.channel===i&&o.imported)?'API 미연결 · 기존 주문만 표시':'판매자 API 설정 필요'
 if(i>=6)return '연결 해제 · 저장된 주문'
 return '수동 등록'
}
function noeulWebForm(){
 if(!cloud||!user)return login()
 if(connection(5)?.token)return $('#shops').click()
 const owner=user.id,slot='noeul:web:pending:'+owner
 open('노을 웹 연결',`<p class="connectIntro">www.noeul.me 관리자에서 승인하면 품번, 결제 상태와 확인된 환불액을 포함한 웹사이트 주문을 가져옵니다. 관리자 비밀번호를 이곳에 입력하지 마세요.</p>
 <form id="noeulForm">
 <div class="wide notice">연결할 계정　<strong>${esc(user.email)}</strong><br>주문번호, 수령인 이름, 연락처, 상품과 옵션, 수량, 금액, 상태와 송장 정보를 저장합니다. 결제나 주문을 변경할 수 없습니다.</div>
 <div class="wide"><a href="https://www.noeul.me/admin" target="_blank" rel="noopener noreferrer">쇼핑몰 관리자 로그인 ↗</a></div>
 <div id="noeulInfo" class="wide" role="status" aria-live="polite"></div>
 <button type="button" id="noeulStart" class="wide primary">연결 요청 만들기</button>
 <a id="noeulApprove" class="wide" hidden target="_blank" rel="noopener noreferrer">노을 관리자에서 승인하기 ↗</a>
 <button type="button" id="noeulBack">채널 관리</button>
 <button type="submit" class="primary" id="noeulConfirm" disabled>승인 확인 후 연결</button>
 <small class="wide">승인 링크는 15분간 유효합니다. 연결 후 90일 동안 대시보드가 활성화되면 약 5분마다 확인합니다. 관리자의 환경 설정에서 언제든 권한을 해제할 수 있습니다.</small>
 </form>`)
 const form=$('#noeulForm'),start=$('#noeulStart'),approve=$('#noeulApprove'),check=$('#noeulConfirm'),info=$('#noeulInfo')
 let pending
 const current=()=>form.isConnected&&dialog.open&&user?.id===owner
 const show=()=>{
  if(!pending?.token||!pending?.ticket)return
  const expired=pending.expires<=Date.now()
  approve.hidden=expired
  if(!expired)approve.href='https://www.noeul.me/admin/settings#noeulcl='+encodeURIComponent(pending.ticket)
  check.disabled=false
  start.hidden=!expired
  info.textContent=expired?'이미 승인했다면 승인 확인을 누르세요. 아직 승인하지 않았다면 요청을 다시 만드세요.':'관리자에서 계정을 확인하고 허용한 뒤 여기에서 승인 확인을 누르세요.'
 }
 try{pending=JSON.parse(sessionStorage.getItem(slot));show()}catch{}
 $('#noeulBack').onclick=()=>$('#shops').click()
 start.onclick=async()=>{
  start.disabled=true
  try{
   const invite=await websiteApi({action:'startNoeul',channel:5})
   if(!current())return
   pending=invite
   try{sessionStorage.setItem(slot,JSON.stringify(invite))}catch{}
   show()
  }catch(e){info.textContent=e.message}
  finally{start.disabled=false}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!pending?.token||check.disabled||!current())return
  check.disabled=start.disabled=true
  info.textContent='관리자 승인 및 주문 확인 중…'
  try{
   const result=await websiteApi({action:'test',channel:5,token:pending.token})
   if(!current())return
   if(result.host!=='www.noeul.me'||!result.token)throw Error('승인 확인 실패')
   await saveConnection(form,5,{host:result.host,token:result.token,connectionId:crypto.randomUUID(),savedAt:new Date().toISOString()})
   try{sessionStorage.removeItem(slot)}catch{}
  }catch(err){show();info.textContent=err.message}
  finally{check.disabled=start.disabled=false}
 }
}

function sellerPanel(){
 const panel=document.createElement('div')
 panel.className='sitePanel'
 panel.innerHTML='<strong>판매자 API</strong><p>마켓 주문은 최근 7일, 노을 웹은 자사몰 주문만 조회합니다. 네이버와 쿠팡에서 허용 IP 설정이 필요하면 노을의 고정 IP <b>3.39.30.14</b>를 등록하세요.</p>'+
 hostedChannels.map(i=>`<div class="webItem"><div>${brand(i)} <strong>${channels[i]}</strong><small role="status" id="webState${i}">${esc(connection(i)?.token?marketState[i]&&marketState[i]!=='설정 필요'?marketState[i]:connectionInfo(i):connectionInfo(i))}</small></div>
 ${connection(i)?.token?`<button data-run="${i}">지금 확인</button><button data-off="${i}">해제</button>`:`<button data-link="${i}">${channels[i]} 연결</button>`}</div>`).join('')
 const add=document.createElement('div')
 add.className='storeActions'
 for(const i of sellerChannels){
  const b=document.createElement('button')
  b.textContent='＋ '+channels[i]+' 스토어 추가'
  b.onclick=()=>cloud?sellerForm(i,true):login()
  add.append(b)
 }
 panel.append(add)
 dialog.append(panel)
 panel.onclick=async e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(add.contains(b))return
  const i=Number(b.dataset.link??b.dataset.run??b.dataset.off)
  if(!cloud)return login()
  if(b.dataset.link!=null)return i===5?noeulWebForm():sellerForm(i)
  if(b.dataset.off!=null&&(siteBusy.size||syncBusy))return toast('동기화 후 다시 시도하세요.')
  b.disabled=true
  try{
   if(b.dataset.run!=null){await syncSite(i);return}
   if(!confirm(channels[i]+' API 인증 정보를 삭제할까요? 기존 주문은 유지됩니다.'+(i===5?' 재연결 전 노을 관리자 환경 설정에서도 권한을 해제하세요.':'')))return
   await updatePrefs(p=>({...p,sellers:{...p.sellers,[i]:null}}))
   marketState[i]='설정 필요'
   render();$('#shops').click()
  }catch{b.textContent='다시 시도'}
  finally{b.disabled=false}
 }
}
async function saveConnection(form,target,value,previous){
 const controls=[...form.elements].filter(el=>!el.disabled)
 const close=dialog.querySelector('button')
 const prevent=e=>e.preventDefault()
 dialog.addEventListener('cancel',prevent)
 close.disabled=true
 controls.forEach(el=>el.disabled=true)
 try{
  await updatePrefs(p=>withConnection(p,target,value,previous))
  if(connection(target)?.connectionId!==value.connectionId||connection(target)?.token!==value.token)throw Error('저장 확인 실패')
 }finally{
  dialog.removeEventListener('cancel',prevent)
  close.disabled=false
  controls.forEach(el=>el.disabled=false)
 }
 render()
 if(form.isConnected&&dialog.open)$('#shops').click()
 if(target===1&&value.awaitingWing){
  lastAttempt.set(target,Date.now())
  setHealth(target,'waiting','키 암호화 저장 완료 · 인증 대기. 대시보드에서 최대 48시간 동안 30분 간격으로 재확인합니다. 직접 확인도 가능합니다.')
  toast('쿠팡 키 저장 완료 · 주문 조회 미확인')
  return
 }
 toast(channels[target]+' · 내 계정에 연결 저장 완료')
 await syncSite(target).catch(()=>toast('연결은 저장되었습니다. 채널 관리에서 동기화 상태를 확인하세요.'))
}
function sellerForm(i,additional=false,existing){
 const previous=connectedSites()[existing]
 const naver=i===0,zigzag=i===3
 const offerPending=i===1&&!additional&&!connection(1)?.token
 open(channels[i]+' 판매자 연결',`<p class="connectIntro">${naver?'네이버 커머스API센터에서 발급한 ID와 시크릿을 붙여넣으세요.':zigzag?'카카오스타일 파트너센터에서 발급한 스토어의 키를 입력하세요.':'쿠팡 Wing에서 발급한 Vendor ID와 Open API 키를 붙여넣으세요.'} 로그인 비밀번호는 입력하지 마세요. 인증 성공 후 내 계정에 암호화해 저장하고 주문을 가져옵니다. ${offerPending?'쿠팡 신규 키는 인증 대기 상태로 별도 저장할 수 있습니다.':''}</p>
 <div class="wide notice">${zigzag?'스토어 관리 → API 인증키 관리에서 권한을 확인하세요.<br>노을은 주문 조회만 합니다. 키에 상품·주문 변경 등 추가 권한이 있을 수 있습니다.':'API 호출 허용 IP　<strong>3.39.30.14</strong><br>판매처에서 IP 제한을 사용하는 경우 위 주소를 추가하세요. 본인 스토어의 API 키만 입력해 주세요.'}</div>
 <form id="sellerForm" autocomplete="off">
 ${additional?'<label class="wide">스토어 이름<input name="storeName" maxlength="32" required value="'+esc(previous?.name)+'" '+(previous?"readonly":"")+' placeholder="예: 본점 / 2호점"></label>':""}
 ${naver||zigzag?'':'<label class="wide">Vendor ID<input name="vendor" maxlength="50" required></label>'}
 <label class="wide">${naver?'애플리케이션 ID':'Access Key'}<input name="key" type="password" required autocomplete="new-password" maxlength="150"></label>
 <label class="wide">${naver?'애플리케이션 시크릿':'Secret Key'}<input name="secret" type="password" autocomplete="new-password" required maxlength="256"></label>
 <div class="wide notice">${naver?'네이버 커머스API':zigzag?'지그재그 Open API':'쿠팡 OPEN API'}에서 최근 7일간 주문을 조회합니다. 연결 시 인증 정보는 암호화하여 저장합니다. ${zigzag?'주문번호, 상품, 옵션, 수량, 금액, 상태와 운송장 번호가 저장됩니다. 수령인 이름, 전화번호, 주소는 가져오지 않습니다.':'주문번호, 상품, 옵션, 수량, 금액, 이름, 제공된 연락처와 배송 정보가 내 계정에 저장됩니다.'} 연결 시 취소 및 환불 요청은 전송하지 않습니다. 로그아웃해도 연결이 유지됩니다.</div>
 <div class="wide" id="sellerResult" role="status"></div>
 <button id="sellerBack" type="button">채널 관리</button><button class="primary" id="sellerTest">인증 · 계정에 저장</button>
 <button class="wide primary" type="button" id="sellerSave" disabled hidden>저장 다시 시도</button></form>`)
 const f=$('#sellerForm'),status=$('#sellerResult'),test=$('#sellerTest'),save=$('#sellerSave')
 let entry,seq=0
 $('#sellerBack').onclick=()=>$('#shops').click()
 f.oninput=()=>{entry=null;seq++;save.hidden=save.disabled=true;save.textContent='저장 다시 시도';test.hidden=false;status.textContent=''}
 f.onsubmit=async e=>{
  e.preventDefault()
  if(test.disabled||entry)return
  const name=f.elements.storeName?.value.trim()
  if(additional&&(!name||(!previous&&channels.includes(name))))return status.textContent='다른 스토어 이름을 입력하세요.'
  const rev=seq
  const values=Object.fromEntries(new FormData(f))
  const hold=e=>e.preventDefault()
  const close=dialog.querySelector('button')
  const lock=on=>{
   close.disabled=on
   for(const el of f.elements)if(el!==save)el.disabled=on
   if(on)dialog.addEventListener('cancel',hold)
   else dialog.removeEventListener('cancel',hold)
  }
  lock(true)
  save.disabled=test.disabled=true
  status.textContent='판매자 주문 조회 중…'
  try{
   const result=await websiteApi({action:'test',channel:i,...values,...(offerPending?{offerPending:true}:{})})
   if(seq!==rev||!f.isConnected||!dialog.open)return
   entry={host:result.host,token:result.token,connectionId:crypto.randomUUID(),savedAt:new Date().toISOString(),...(additional?{name,provider:i}:{})}
   f.elements.key.value=f.elements.secret.value=''
   if(result.pending){
    if(!offerPending){entry=null;throw Error('쿠팡 인증이 필요합니다.')}
    entry.awaitingWing=true
    status.textContent=result.message+'\n아직 연결되지 않았습니다. 신규 키가 맞으면 암호화 저장 후 대시보드를 열어 둔 동안 30분 간격으로 최대 48시간 재시도합니다. 이후에는 직접 확인하세요.'
    save.textContent='인증 대기 · 키 암호화 저장'
    save.hidden=save.disabled=false
    test.hidden=true
    return
   }
   status.textContent='인증 성공 · 내 계정에 저장 중…'
   lock(false)
   save.disabled=false;test.hidden=true
   await save.onclick()
  }catch(err){status.textContent=err.message}
  finally{lock(false)}
 }
 save.onclick=async()=>{
  if(!entry||save.disabled)return
  const value=entry,index=existing??connectedSites().length,target=additional?index+6:i
  save.disabled=test.disabled=true
  try{
   await saveConnection(f,target,value,previous)
  }catch{
   save.hidden=save.disabled=false
   status.textContent='저장 실패 · 다른 기기에서 설정을 변경했다면 새로고침 후 확인하세요.'
  }
 }
}

function manualRow(site,j){
 return `<div class="webItem"><strong>${esc(site.name)}</strong><small>${site.sample?"API 체험 · 예시 주문":"수동 등록"}</small><button data-manual="${j}">${scope().available.includes(j+6)?'숨기기':'표시'}</button></div>`
}
function manualSite(){
 open('수동 판매처 추가',`<p>어떤 판매처든 이름을 입력해 추가하세요. 수동 판매처의 주문은 직접 등록하며 자동으로 동기화되지 않습니다.</p>
 <form><label class="wide">판매처 이름<input name="store" list="stores" maxlength="32" required></label>
 <datalist id="stores">${['카페24','하프클럽','G마켓','옥션','11번가','SSG','쿠팡 슬레임','쿠팡 타비'].map(s=>'<option>'+s+'</option>').join('')}</datalist>
 <button class="primary wide">추가</button><span role="alert"></span></form>`)
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  const f=e.target,name=f.elements.store.value.trim()
  if(!name||channels.includes(name))return f.lastElementChild.textContent='판매처 이름을 확인하세요.'
  f.querySelector('button').disabled=true
  try{
   await updatePrefs(p=>({...p,sites:{...p.sites,[channels.length]:true},websites:[...(p.websites||[]),{name,manual:true}]}))
   render();$('#shops').click()
  }catch{f.lastElementChild.textContent='저장 실패';f.querySelector('button').disabled=false}
 }
}
function operations(view='pack',selection){
 if(view==='setup'&&cloud&&location.protocol==='https:'){location.assign('/courier');return}
 const stock=prefs.inventory||[], balances=availableStock(stock,orders)
 const cfg=prefs.dispatch||{}
 const sales=orders.filter(o=>o.mode===1)
 const active=sales.filter(o=>readyToPack(o)&&(!selection||selection.has(o.id)))
 const sent=sales.filter(o=>o.fulfillment&&[2,3].includes(o.status))
 const returns=sales.filter(o=>[6,7,8,9].includes(o.status))
 const menu={pack:'출고 준비',cj:'CJ CNPLUS',stock:'상품 매칭 · 재고',send:'송장 등록',pickup:'회수 관리',setup:'택배사 설정'}
 open('출고 · 회수 관리',`<div class="opsBar">${Object.entries(menu).map(([k,v])=>`<button data-view="${k}" class="${view===k?'primary':''}">${v}</button>`).join('')}</div>
 <div class="opsSummary"><div>출고 대기 <b>${active.length}</b></div><div>송장 등록 대기 <b>${sent.filter(o=>!o.fulfillment.sent).length}</b></div><div>회수 대상 <b>${returns.filter(o=>[6,8].includes(o.status)).length}</b></div></div>
 <div id="work"></div><p id="workMessage" role="alert"></p>`)
 dialog.classList.add('ops');dialog.scrollTop=0
 const work=$('#work'),msg=$('#workMessage')
 for(const b of dialog.querySelectorAll('[data-view]'))b.onclick=()=>operations(b.dataset.view)
 const field=(k,title,value='',type='text')=>`<label>${title}<input type="${type}" name="${k}" value="${esc(value)}" maxlength="150" autocomplete="off" ${type==='number'?'min="0" step="1" required':''}></label>`
 const courier=v=>`<select aria-label="택배사" name="carrier">${options(carriers,+v||+cfg.carrier||1)}</select>`
 const card=o=>`<div><small>${esc(channels[o.channel])} · ${esc(o.num)}</small><small class="productCode">${esc(orderCodes(o))}</small><strong>${esc(o.product)} × ${esc(o.qty)}</strong><small>${esc(o.option)} ${esc(o.size)}</small></div>`
 const empty='<p class="opsEmpty">해당 주문이 없습니다.</p>'
 const savePrefs=async change=>{
  try{await updatePrefs(change);operations(view);toast('저장되었습니다.')}catch{msg.textContent='저장 실패 · 연결을 확인해주세요.'}
 }
 async function commit(list,action){
  if(syncBusy||siteBusy.size||list.some(n=>!orders.some(o=>o.id===n.id&&o.version===n.version)))return msg.textContent='동기화 후 다시 열어주세요.'
  if(!list.length)return msg.textContent='주문을 선택하세요.'
  const stamp=new Date().toLocaleString('ko-KR')
  syncBusy=true
  dialog.querySelectorAll('button').forEach(b=>b.disabled=true)
  dialog.oncancel=e=>e.preventDefault()
  let count=0
  try{
   for(const n of list){
    const old=orders.find(o=>o.id===n.id)
    n.history=[stamp+' · '+action,...(old.history||[])]
    const next=orders.map(o=>o===old?n:o)
    if(cloud)await saveCloud(n,old)
    else localStorage.setItem('orders-'+area,JSON.stringify(next))
    orders=next;count++
   }
  }catch{ /* report partial completion below */ }
  finally{syncBusy=false;dialog.oncancel=null;render();operations(view)}
  $('#workMessage').textContent=count===list.length?action+' · '+count+'건 완료':count+'건 저장됨 · 나머지는 새로고침 후 확인해주세요.'
 }
 if(view==='cj'){
  const ready=active.filter(o=>!o.tracking)
  const linked=sales.filter(o=>+o.carrier===1&&cjLink(o.tracking))
  const pickups=returns.filter(o=>+o.carrier===1&&[6,8].includes(o.status))
  const choices=[...new Set(ready.map(o=>o.channel))]
  const trackingLink=(n,label)=>cjLink(n)?'<a target="_blank" rel="noopener noreferrer" href="'+cjLink(n)+'">'+label+' ↗</a>':''
  const note='안녕하세요. CJ대한통운 계약 고객입니다. 자사 주문관리 시스템 NoeulCL에서 배송 상태 조회, 운송장 발번 및 출력, 반품 회수 접수를 연동하고 싶습니다. 택배 시스템 연동 신청 절차, 개발 가이드와 테스트 환경, 인증 방식, 허용 IP 및 운영 승인 조건을 안내 부탁드립니다.'
  work.innerHTML=`<div class="cjHeader"><div><h3>CJ대한통운 · CNPLUS</h3><small>주관고객번호 ${cfg.contract?'등록됨':'미등록'} · 직접 API 미연결</small></div><div class="opsBar"><a href="https://loisparcelp.cjlogistics.com/index.do" rel="noopener noreferrer" target="_blank">CJ 기업고객 로그인 ↗</a><button id="cjSettings">계약 정보</button></div></div>
  <div class="opsBar"><button id="cjTrack">배송 조회 ${linked.length}건</button><button id="cjPick">반품 · 회수 ${pickups.length}건</button><button id="cjLabels">발급 송장 가져오기</button></div>
  <div id="cjArea"></div>
  <details class="cjGuide"><summary>자동 연동 신청 안내</summary><p>현재는 CJ에서 발급한 송장을 등록하고 공식 사이트에서 조회합니다. 자동 발번 및 회수 접수는 계약 담당자에게 API 연동을 신청하세요. CNPLUS 로그인 비밀번호는 입력하지 마세요.</p>
  <p>${note}</p><button id="copyCjGuide">담당자 문의 문구 복사</button></details>`
  const area=$('#cjArea')
  $('#copyCjGuide').onclick=async e=>{try{await navigator.clipboard.writeText(note);$('#copyCjGuide').textContent='복사됨'}catch{msg.textContent='문의 문구를 직접 복사하세요.'}}
  $('#cjSettings').onclick=()=>operations('setup')
  const select=id=>{
   msg.textContent=''
   for(const b of work.querySelectorAll('.opsBar button'))b.classList.toggle('primary',b.id===id)
  }
  $('#cjTrack').onclick=()=>{
   select('cjTrack')
   area.innerHTML=`<p>주문을 검색하거나 CJ 송장번호를 입력하세요. 조회 시 번호가 CJ대한통운에 전달됩니다. 배송 상태는 CJ 사이트에서 확인하세요.</p>
   <div class="opsBar"><input id="cjFind" type="search" placeholder="주문번호 · 상품명 · 송장번호" aria-label="CJ 배송 검색"><span id="cjGo"></span></div><div id="cjResults"></div>`
   $('#cjFind').oninput=()=>{
    const query=$('#cjFind').value.trim().toLowerCase()
    $('#cjGo').innerHTML=trackingLink(query,'번호로 조회')
    $('#cjResults').innerHTML=linked.filter(o=>[o.num,o.orderNumber,o.product,channels[o.channel],cjNumber(o.tracking),o.tracking].join(' ').toLowerCase().includes(query)).map(o=>`<div class="opsLine">${card(o)}<span>${esc(o.tracking)}</span>${trackingLink(o.tracking,'CJ 배송 조회')}</div>`).join('')||empty
   }
   $('#cjFind').oninput()
  }
  $('#cjPick').onclick=()=>{
   select('cjPick')
   area.innerHTML=`<p>네이버 등 판매처에서 자동 회수되었는지 먼저 확인하세요. 예약은 CJ 공식 페이지에서 직접 완료해야 합니다.</p>
   <button id="cjRecords">회수 상태 · 송장 기록</button>
   ${pickups.map(o=>`<div class="opsLine">${card(o)}<span>원송장 ${esc(o.tracking)}<br>${trackingLink(o.tracking,'원송장 조회')}</span>
   ${pickupNumber(o)?trackingLink(pickupNumber(o),'회수 조회')||'번호 확인 필요':+o.pickup?.stage>0?'회수 기록 있음':'<a href="https://www.cjlogistics.com/ko/tool/parcel/reservation-return" target="_blank" rel="noopener noreferrer">CJ 반품 예약 ↗</a>'}</div>`).join('')||empty}`
   $('#cjRecords').onclick=()=>operations('pickup')
  }
  $('#cjLabels').onclick=()=>{
   select('cjLabels')
   area.innerHTML=`<p>CNPLUS에서 발급한 주문번호와 운송장번호 두 열을 엑셀에서 복사하세요. 주문번호는 NoeulCL에 표시된 개별 주문번호와 일치해야 합니다. 송장만 저장하며 재고와 출고 상태는 변경하지 않습니다.</p>
   ${choices.length?'<label>판매처<select id="cjChannel">'+choices.map(i=>'<option value="'+i+'">'+esc(channels[i])+'</option>').join('')+'</select></label><textarea id="cjPaste" rows="5" maxlength="150000" aria-label="발급 송장 붙여넣기" placeholder="주문번호&#9;운송장번호"></textarea><button id="cjMatch">주문 매칭 확인</button><div id="cjPreview"></div>':'<p class="opsEmpty">송장 미등록 출고 대기 주문이 없습니다.</p>'}`
   if(!choices.length)return
   const reset=()=>{$('#cjPreview').replaceChildren();msg.textContent=''}
   $('#cjPaste').oninput=$('#cjChannel').onchange=reset
   $('#cjMatch').onclick=()=>{
    reset()
    try{
     const changes=matchCjLabels($('#cjPaste').value,orders,+$('#cjChannel').value)
     $('#cjPreview').innerHTML=changes.map(o=>'<div class="opsLine">'+card(o)+'<strong>'+esc(o.tracking)+'</strong></div>').join('')+'<button id="cjSave" class="primary">확인한 송장 '+changes.length+'건 저장</button>'
     $('#cjSave').onclick=()=>commit(changes,'CJ 발급 송장 등록')
    }catch(e){msg.textContent=e.message}
   }
  }
  $('#cjTrack').click()
  return
 }
 if(view==='setup'){
  work.innerHTML=`<h3>배송 기본 정보</h3><form><label>기본 택배사${courier(cfg.carrier)}</label>
  ${field('contract','CJ 주관고객번호',cfg.contract)}${field('partner','협력사 코드 (선택)',cfg.partner)}
  ${field('sender','보내는 분',cfg.sender)}${field('senderPhone','발송인 연락처',cfg.senderPhone)}
  ${field('from','출고지 주소',cfg.from)}${field('returnAddress','반품지 주소',cfg.returnAddress)}
  ${field('fee','기본 배송비 (원)',cfg.fee||0,'number')}
  <div class="wide notice">CJ대한통운 CNPLUS · 공식 API 미연결<br>계약 정보와 발송지 저장용입니다. 비밀번호나 API 비밀키는 입력하지 마세요. 운송장은 계약 시스템에서 발급하세요.</div>
  <button class="wide primary">내 배송 설정 저장</button></form>`
  work.querySelector('form').onsubmit=e=>{
   e.preventDefault();const dispatch=Object.fromEntries(new FormData(e.target))
   if(!+dispatch.carrier)return msg.textContent='택배사를 선택하세요.'
   savePrefs(p=>({...p,dispatch}))
  }
  return
 }
 const variants=new Map()
 for(const o of active)for(const line of orderLines(o)){
  const key=variantKey(o.channel,line)
  variants.set(key,[channels[o.channel],line.product,line.option,line.size].filter(Boolean).join(' · '))
 }
 const findSku=k=>stock.find(s=>s.keys.includes(k))
 if(view==='stock'){
  const keys=[...variants.keys()]
  work.innerHTML=`<p>판매처 상품과 옵션을 SKU에 연결하세요. 같은 SKU에 연결한 옵션은 재고를 공유합니다.</p>
  <form><label class="wide">상품 / 옵션<select name="variant"><option value="">재고만 조정</option>${keys.map((k,i)=>`<option value="${i}">${esc(variants.get(k))} · ${esc(findSku(k)?.sku||'미매칭')}</option>`).join('')}</select></label>
  <label>SKU<input name="sku" list="skuList" required maxlength="60"></label><datalist id="skuList">${stock.map(s=>'<option>'+esc(s.sku)+'</option>').join('')}</datalist>
  ${field('units','현재 재고 (개)',0,'number')}<button class="primary wide">매칭 및 재고 저장</button></form>
  ${stock.map(s=>`<div class="opsLine"><strong>${esc(s.sku)}</strong><span>연결 옵션 ${s.keys.length}개</span><b>재고 ${balances.get(s.sku)}개</b></div>`).join('')}`
  const f=work.querySelector('form'),el=f.elements
  el.sku.oninput=()=>el.units.value=balances.get(el.sku.value.trim())??0
  el.variant.onchange=()=>{el.sku.value=findSku(keys[el.variant.value])?.sku||'';el.sku.oninput()}
  f.onsubmit=e=>{
   e.preventDefault()
   const name=el.sku.value.trim(),key=keys[el.variant.value],units=Number(el.units.value)
   if(!name||!Number.isSafeInteger(units)||units<0)return msg.textContent='SKU와 재고를 확인해주세요.'
   const list=stock.map(s=>({...s,keys:s.keys.filter(k=>k!==key)}))
   let item=list.find(s=>s.sku===name)
   if(!item){item={sku:name,units:0,keys:[]};list.push(item)}
   item.units+=units-(balances.get(name)||0)
   if(key)item.keys.push(key)
   savePrefs(p=>({...p,inventory:list}))
  }
  return
 }
 if(view==='pack'){
  work.innerHTML=`<p>전체 판매처 · 재고를 확인한 뒤 실제 발급받은 송장번호를 입력하세요. 선택한 주문만 출고 처리합니다.</p>
  <div class="opsBar"><button id="sources">채널 · API 관리</button><button id="printLabels">주소 라벨 인쇄</button><button class="primary" id="dispatch">선택 일괄 출고완료</button></div>
  ${active.map((o,i)=>{
   const lines=orderLines(o).map(l=>{const s=findSku(variantKey(o.channel,l));return s?esc(s.sku)+' · '+(balances.get(s.sku)<l.qty?'재고 부족':'재고 '+balances.get(s.sku)):'상품 매칭 필요'})
   return `<div class="opsLine"><input type="checkbox" aria-label="주문 선택 ${i+1}">${card(o)}<div><small>${lines.join('<br>')}</small>${courier(o.carrier)}</div><input placeholder="송장번호" maxlength="35" value="${esc(o.tracking)}"></div>`
  }).join('')||empty}`
  if(selection){
   work.querySelector('p').textContent='선택한 주문 '+active.length+'건 · 택배사와 발급받은 송장번호를 확인하세요. 판매처 전송은 별도입니다.'
   for(const box of work.querySelectorAll('.opsLine input[type=checkbox]'))box.checked=true
  }
  $('#sources').onclick=()=>$('#shops').click()
  $('#printLabels').onclick=()=>$('#shipping').click()
  $('#dispatch').onclick=()=>{
   const selected=[...work.querySelectorAll('.opsLine')].flatMap((r,i)=>r.querySelector('input').checked?[{order:active[i],carrier:r.querySelector('select').value,tracking:r.lastElementChild.value}]:[])
   try{
    const plan=planDispatch(selected,orders,stock)
    if(plan.length&&!confirm(plan.length+'건을 배송 중으로 변경하고 재고를 차감합니다. 택배 예약과 판매처 송장 전송은 별도입니다.'))return
    commit(plan,'출고 완료')
   }catch(e){msg.textContent=e.message}
  }
  return
 }
 if(view==='send'){
  work.innerHTML=`<p>판매처별 CSV를 내려받아 판매처 양식에 맞춰 등록한 뒤 배송 중 상태를 확인하세요. 자동 전송되지 않습니다.</p>
  <div class="opsBar"><select aria-label="판매처">${[...new Set(sent.map(o=>o.channel))].map(i=>'<option value="'+i+'">'+esc(channels[i])+'</option>').join('')}</select>
  <button id="dispatchCsv">미등록 송장 CSV</button></div>
  ${sent.map((o,i)=>`<div class="opsLine">${card(o)}<span>${esc(carriers[o.carrier])} · ${esc(o.tracking)}</span>${o.fulfillment.sent?'등록 확인됨':'<button data-sent="'+i+'">등록 확인</button>'}</div>`).join('')||empty}`
  $('#dispatchCsv').onclick=()=>{
   const rows=sent.filter(o=>!o.fulfillment.sent&&o.channel===+work.querySelector('select').value)
   if(!rows.length)return msg.textContent='미등록 송장이 없습니다.'
   downloadSheet([['판매처','주문번호','상품주문번호','택배사','송장번호'],...rows.map(o=>[channels[o.channel],o.orderNumber||o.num,o.num,carriers[o.carrier],o.tracking])],'dispatch-'+day())
  }
  for(const b of work.querySelectorAll('[data-sent]'))b.onclick=()=>{
   const o=sent[b.dataset.sent]
   if(confirm('판매처에서 송장 등록과 배송 상태를 확인하셨나요?'))commit([{...o,fulfillment:{...o.fulfillment,sent:true}}],'판매처 송장 확인')
  }
  return
 }
 work.innerHTML=`<p>네이버 자동 회수가 접수된 경우 중복 신청하지 마세요. 실제 접수는 택배사에서 진행합니다.</p>
 <p>반품지 · ${esc(cfg.returnAddress||'미설정')} · <a href="https://www.cjlogistics.com/ko/tool/parcel/reservation-return" target="_blank" rel="noopener noreferrer">CJ 반품 예약 ↗</a></p>
 <input type="search" placeholder="주문번호 · 고객명 · 연락처 · 회수 송장">
 ${returns.map((o,i)=>`<form data-pick="${i}"><div class="wide">${card(o)}${states[o.status]} · ${esc(o.person)} · 원송장 ${esc(o.tracking||'미등록')}</div>
 <label>회수 상태<select name="stage">${options(['확인 필요','판매처 자동 접수','택배사 접수','회수 완료'],o.pickup?.stage)}</select></label>
 ${field('number','회수 송장번호',pickupNumber(o))}
 <button class="primary wide">회수 기록 저장</button></form>`).join('')||empty}`
 work.querySelector('input').oninput=e=>work.querySelectorAll('form').forEach((f,i)=>{
  const o=returns[i]
  f.style.display=[o.num,o.person,phoneFor(o),o.pickup?.number,o.claim?.tracking].join(' ').includes(e.target.value.trim())?'':'none'
 })
 for(const f of work.querySelectorAll('form'))f.onsubmit=e=>{
  e.preventDefault();const o=returns[f.dataset.pick],pickup=Object.fromEntries(new FormData(f))
  commit([{...o,pickup}],'회수 기록')
 }
}

function drawProfit(base,data,source){
 const start=data[0].date+(salesRange===12?'-01':'')
 const report=profitReport(base,prefs.profit,start,day())
 drawRevenue(base,report,start)
 const total=$('#netSales')
 total.textContent=report.count?fmt(report.profit)+'원':'—'
 total.classList.toggle('loss',report.profit<0)
 $('#netBreakdown').textContent=report.count
  ?'정산액 '+fmt(report.net)+'원 − 원가 '+fmt(report.cost)+'원 · '+fmt(report.count)+'건 계산 (실정산 '+report.actual+'건)'+(report.missing?' · 미입력 '+report.missing+'건 제외':'')
  :report.missing?'원가 또는 정산 정보가 없는 '+report.missing+'건은 계산에서 제외됩니다.':'선택 기간에 계산할 판매 주문이 없습니다.'
 $('#costOpen').onclick=()=>costEditor(report,source,start)
}
function costEditor(report,source,start){
 const amounts=prefs.profit||{}
 const units=new Map(),stores=new Set()
 for(const {o,lines} of report.entries){
  stores.add(o.channel)
  for(const x of lines)units.set(costKey(o.channel,x),[o.channel,x])
 }
 const input=(group,k,v,label,percent=false,negative=false)=>'<label>'+esc(label)+'<input data-field="'+group+'" data-key="'+esc(k)+'" type="number" inputmode="decimal" min="'+(negative?'-999999999':'0')+'" max="'+(percent?100:999999999)+'" step="'+(percent?'0.01':'1')+'" placeholder="미입력" value="'+esc(v)+'"></label>'
 const defaults=[...stores].map(i=>{
  const saved=amounts.stores?.[i]||{}
  return '<div class="moneyRow"><strong>'+esc(channels[i])+'</strong>'+input('bps',i,saved.bps!=null?saved.bps/100:'','수수료 (%)',true)+input('shipping',i,saved.shipping,'배송비 (원)')+'</div>'
 }).join('')
 const prices=[...units].map(([k,[channel,x]])=>'<div class="moneyRow"><div><small>'+esc(channels[channel])+' · '+esc(x.sku||x.productId||'')+'</small><strong>'+esc(x.product)+'</strong><small>'+esc([x.option,x.size].filter(Boolean).join(' '))+'</small></div>'+input('units',k,amounts.units?.[k],'개당 원가 (원)')+'</div>').join('')
 const paid=report.entries.map(({o,review,profit})=>'<div class="moneyRow"><div><small>'+esc(channels[o.channel])+' · '+esc(o.num)+'</small><strong>'+esc(o.product)+'</strong><small>'+(profit!=null?'이익 '+fmt(profit)+'원':review?'클레임 확인 후 실정산액 입력':'계산 대기')+'</small></div>'+input('settled',o.id,amounts.settled?.[o.id],'실정산액 (원)',false,true)+'</div>').join('')
 open('원가 · 정산 입력','<p>'+esc(source)+' · '+start+' ~ '+day()+'</p><p>예상 이익 = 결제액 − 확인된 환불액 − 수수료 − 배송비 − 상품 원가. 세금과 기타 경비는 별도입니다. 빈칸은 미입력이며, 비용이 없으면 0을 입력하세요.</p>'+
  (prices?'<form id="costForm"><details open><summary>채널별 비용</summary><p>수수료는 원 단위로 반올림하며 배송비는 주문 행마다 한 번씩 계산합니다. 채널별 비용과 상품 원가를 바꾸면 이전 주문도 다시 계산합니다.</p>'+defaults+'</details><details open><summary>상품 원가 · '+units.size+'개 옵션</summary>'+prices+'</details><details><summary>주문별 실정산액 · '+report.entries.length+'건</summary><p>수수료와 배송비, 환불이 모두 반영된 금액을 입력하면 채널별 비용 대신 이 금액에서 원가만 뺍니다. 묶음 배송은 각 주문에 나누어 입력하세요.</p>'+paid+'</details><div class="moneySave"><span role="alert"></span><button class="primary">저장하고 계산</button></div></form>':'<p>매출 기간이나 판매 채널을 변경해 주세요.</p>'))
 dialog.classList.add('ops')
 const form=$('#costForm')
 if(!form)return
 form.oninvalid=e=>{e.target.closest('details').open=true}
 form.addEventListener('invalid',form.oninvalid,true)
 form.onsubmit=async e=>{
  e.preventDefault()
  const fields=[...form.querySelectorAll('input')].map(el=>[el.dataset.field,el.dataset.key,el.value])
  form.querySelector('button').disabled=true
  try{
   await updatePrefs(previous=>{
    const profit=structuredClone(previous.profit||{stores:{},units:{},settled:{}})
    for(const [group,key,value] of fields){
     const shared=group==='shipping'||group==='bps'
     const target=shared?(profit.stores[key]??={}):profit[group]
     const name=shared?group:key
     if(value==='')delete target[name]
     else target[name]=group==='bps'?Math.round(+value*100):Number(value)
    }
    return {...previous,profit}
   })
   if(form.isConnected)dialog.close()
   render();toast('원가와 정산액을 저장했습니다.')
  }catch{form.querySelector('[role=alert]').textContent='저장 실패 · 새로고침 후 확인하세요.';form.querySelector('button').disabled=false}
 }
}

let schedule=null,checkingSchedule=false,refreshAfter='',loadedAfter='',bellAudio
const jobLabels={waiting:'대기',queued:'수집 대기',running:'수집 중',ok:'정상',partial:'일부 확인 필요',read:'판매처 조회 실패',save:'저장 실패',timeout:'시간 초과'}
function jobFor(i){
 return schedule?.enabled&&schedule.shops.find(j=>j.channel===i&&j.connection===connection(i)?.connectionId)
}
function jobFresh(j){
 return j?.success&&Date.now()-Date.parse(j.success)<420000&&!['read','save','timeout'].includes(j.state)
}
function shortKst(date){
 return date?new Date(date).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'첫 수집 대기'
}
function paintTools(){
 if(!cloud||!user||location.protocol!=='https:')return
 $('#autoTools').hidden=false
 const jobs=schedule?.shops||[]
 const fresh=jobs.filter(jobFresh)
 const last=jobs.map(j=>j.success).filter(Boolean).sort().at(-1)
 const count=jobs.filter(j=>['read','save','timeout','partial'].includes(j.state)).length
 $('#scheduleOpen').textContent=schedule?.enabled?'24시간 수집 중':'자동 수집 설정'
 $('#scheduleOpen').classList.toggle('on',!!schedule?.enabled)
 $('#scheduleState').textContent=!schedule?'서버 설정 확인 중':schedule.error?'서버 상태 확인 필요 · 화면 자동 수집 유지':
  schedule.enabled?(jobs.length?('최근 성공 '+fresh.length+'/'+jobs.length+'곳 · '+shortKst(last)+(count?' · 확인 필요 '+count+'곳':'')):'수집 가능한 스토어 없음'):'화면이 열려 있을 때 자동 수집'
 const device=bellSettings()
 $('#soundOpen').textContent=device.start?'새 주문 알림 켜짐':'새 주문 알림 설정'
 $('#soundOpen').classList.toggle('on',!!device.start)
 if(device.start)checkAlerts().catch(()=>{})
 else $('#newPaid').hidden=true
}
async function checkServer(requested=null){
 if(checkingSchedule&&requested===null)return
 const serial=++checkServer.serial
 checkingSchedule=true
 try{
  const status=await billing('cl_schedule',{requested})
  if(serial!==checkServer.serial)return
  schedule=status
  if(status.enabled){
   refreshAfter=status.shops.map(j=>[j.channel,j.success]).join('|')
   if(refreshAfter&&loadedAfter!==refreshAfter&&!dialog.open&&!siteBusy.size&&!syncBusy){
    const marker=refreshAfter
    const rows=await loadCloud()
    if(serial===checkServer.serial&&!dialog.open&&!siteBusy.size&&!syncBusy){
     const current=new Map(orders.map(o=>[o.id,o]))
     for(const row of rows)if(!current.has(row.id)||row.version>current.get(row.id).version)current.set(row.id,row)
     orders=[...current.values()]
     loadedAfter=marker
     render()
    }
   }
  }else loadedAfter=''
 }catch{
  if(serial===checkServer.serial)schedule={error:true,shops:[]}
 }finally{
  if(serial===checkServer.serial){checkingSchedule=false;paintTools();paintHealth()}
 }
}
checkServer.serial=0
$('#scheduleOpen').onclick=async()=>{
 const rows=(schedule?.shops||[]).map(j=>'<div class="moneyRow"><strong>'+esc(channels[j.channel])+'</strong><span>'+esc(jobLabels[j.state])+'</span><small>'+esc(shortKst(j.success))+'</small></div>').join('')
 open('24시간 주문 자동 수집','<p>노을CL을 닫거나 로그아웃해도 이 계정에 연결한 네이버, 쿠팡, 지그재그, 노을 웹의 주문과 지원되는 클레임을 서버에서 읽고 저장합니다. 새로 연결한 해당 판매처도 포함됩니다.</p><p>스토어별 약 5분 간격이며 요청 한도와 대기 건수에 따라 지연될 수 있습니다. 주문 변경, 환불, 재고 전송은 실행하지 않습니다. 다른 사이트는 화면에서 수집합니다.</p>'+
  (rows?'<p>최근 성공 시간 · 한국 시간</p>'+rows:'')+
  '<div class="moneySave"><span role="status"></span><button id="scheduleToggle" class="primary">'+(schedule?.error?'상태 다시 확인':schedule?.enabled?'서버 수집 끄기':'이 계정에서 켜기')+'</button></div>')
 const btn=$('#scheduleToggle')
 btn.onclick=async()=>{
  btn.disabled=true
  const enable=schedule?.error?null:!schedule?.enabled
  await checkServer(enable)
  if(!btn.isConnected)return
  if(schedule?.error){btn.previousElementSibling.textContent='상태를 확인하지 못했습니다.';btn.textContent='다시 확인';btn.disabled=false;return}
  dialog.close();toast(schedule.enabled?'서버 자동 수집이 켜졌습니다.':'서버 자동 수집이 꺼졌습니다.')
 }
}
function bellKey(){return 'noeul:notify:'+user.id}
function bellSettings(){
 try{return JSON.parse(localStorage.getItem(bellKey()))||{}}catch{return {}}
}
async function bellTone(){
 const Audio=window.AudioContext||window.webkitAudioContext
 if(!Audio)return false
 if(!bellAudio)bellAudio=new Audio()
 if(bellAudio.state!=='running')await bellAudio.resume()
 const ctx=bellAudio,osc=ctx.createOscillator(),gain=ctx.createGain()
 osc.frequency.value=830
 const now=ctx.currentTime
 gain.gain.setValueAtTime(0.0001,now)
 gain.gain.exponentialRampToValueAtTime(0.13,now+.012)
 gain.gain.exponentialRampToValueAtTime(0.0001,now+.32)
 osc.connect(gain).connect(ctx.destination)
 osc.start(now);osc.stop(now+.34)
 return true
}
function deviceLock(fn){
 return navigator.locks?navigator.locks.request(bellKey(),fn):Promise.resolve().then(fn)
}
async function checkAlerts(){
 await deviceLock(()=>{
  const device=bellSettings()
  if(!device.start)return
  const seen=device.seen||[]
  const recent=alertCandidates(orders,device.start,seen)
  if(!recent.length)return
  const ids=[...seen,...recent.map(o=>o.id)]
  // Keep the timestamp and ids only. No recipient, item or payment data on this device.
  const active=new Set(orders.filter(o=>[0,1].includes(o.status)).map(o=>o.id))
  device.seen=ids.filter(id=>active.has(id))
  localStorage.setItem(bellKey(),JSON.stringify(device))
  const msg='새 판매 주문 '+recent.length+'건'
  const show=$('#newPaid')
  show.hidden=false;show.textContent=msg+' 보기'
  show.onclick=()=>{show.hidden=true;mode=1;tab=-1;go(0);$('#period').value='0'}
  toast(msg)
  bellTone().catch(()=>{})
  if(device.desktop&&window.Notification?.permission==='granted'){
   try{new Notification('노을CL',{body:msg,tag:'noeul-paid'})}catch{}
  }
 })
}
$('#soundOpen').onclick=()=>{
 const device=bellSettings()
 open('새 주문 알림','<p>이 기기에서 노을CL 탭이 열려 있을 때 새 결제 주문을 소리와 화면으로 알립니다. 탭을 닫은 동안 수집된 신규 주문은 다시 열 때 확인합니다. 브라우저에서 소리를 차단하면 소리 테스트를 눌러 주세요.</p>'+
 '<label><input type="checkbox" id="desktopNotify" '+(device.desktop?'checked':'')+'> 브라우저 알림도 받기 · 주문 건수만 표시</label><p id="bellStatus" role="status"></p><div class="moneySave"><button id="testTone">소리 테스트</button>'+(device.start?'<button id="stopTone">끄기</button>':'')+'<button class="primary" id="startTone">'+(device.start?'설정 저장':'알림 켜기')+'</button></div>')
 $('#testTone').onclick=()=>bellTone().then(ok=>{if($('#bellStatus'))$('#bellStatus').textContent=ok?'테스트 소리를 재생했습니다.':'소리를 지원하지 않는 브라우저입니다.'}).catch(()=>toast('소리 재생 권한을 확인하세요.'))
 if($('#stopTone'))$('#stopTone').onclick=()=>{localStorage.removeItem(bellKey());dialog.close();paintTools()}
 $('#startTone').onclick=async()=>{
  const desktop=$('#desktopNotify').checked
  const btn=$('#startTone')
  btn.disabled=true
  bellTone().catch(()=>{})
  try{
   const allowed=desktop&&window.Notification&&await Notification.requestPermission()==='granted'
   await deviceLock(()=>localStorage.setItem(bellKey(),JSON.stringify({start:Date.now(),seen:[],...bellSettings(),desktop:!!allowed})))
   if(btn.isConnected)dialog.close()
   paintTools()
   toast(desktop&&!allowed?'브라우저 알림 권한 없음 · 소리와 화면 알림만 켭니다.':'새 주문 알림을 켰습니다.')
  }catch{btn.disabled=false;toast('기기 알림 설정을 확인해 주세요.')}
 }
}

// The six work areas share the existing order editor, sync state and seller permissions.
const deskNames={orders:'통합 주문',pack:'출고 · 배송',claims:'취소 · 반품 · 교환',refunds:'환불 관리',revenue:'매출 · 이익',channels:'판매처 연동'}
const deskIcons={orders:0,pack:2,claims:5,refunds:7,revenue:12,channels:13}
paths.push('M3 3v18h18 M7 16l5-6 4 3 5-8 M16 5h5v5','M4 4h16v16H4z M4 10h16 M10 10v10')
function deskButton(key,label,n){
 return `<button data-desk="${key}" ${view===key?'class="active" aria-current="page"':''}>${icon(deskIcons[key])}${label}${n==null?'':'<em>'+fmt(n)+'</em>'}</button>`
}
function deskCard(title,value,detail,action='',chart=''){
 return `<${action?'button '+action:'div'} class="deskCard"><span>${title}</span>${action?'<i>↗</i>':''}<strong>${value}</strong>${chart}<small>${detail}</small></${action?'button':'div'}>`
}
function renderDesk(base,sets,available){
 const ordersView=view==='orders',sales=view==='revenue',stores=view==='channels',dual=!ordersView&&!sales&&!stores
 document.body.dataset.view=view
 $('#title').textContent=deskNames[view]
 $('#crumb strong').textContent=deskNames[view]
 $('#deskGrid').hidden=sales||stores
 $('#deskGrid').classList.toggle('split',dual)
 $('#inspector').hidden=!dual
 $('#storeBoard').hidden=!stores
 $('#revenueBoard').hidden=!sales
 $('#cards').hidden=!ordersView
 $('#modes').hidden=stores
 $('#wideList').hidden=dual
 if(!ordersView)wideList(false)
 $('#quick').hidden=!ordersView
 $('#export').hidden=sales||stores
 $('#add').hidden=!ordersView
 const marketOptions='<option value="-1">전체 판매처</option>'+available.map(i=>`<option value="${i}">${esc(channels[i])}</option>`).join('')
 $('#market').innerHTML=marketOptions
 $('#market').value=String(tab)
 const actions=$('#deskActions')
 actions.hidden=ordersView
 actions.innerHTML=sales?'<select aria-label="매출 판매처" id="reportMarket">'+marketOptions+'</select><button data-act="cost" class="primary">원가 · 정산 입력</button>':
 stores?'<button data-act="allSync" '+(activeChannels().length&&location.protocol==='https:'&&cloud?'':'disabled')+'>전체 동기화</button><button data-act="settings" class="primary">＋ 판매처 추가</button>':
 view==='pack'?(cloud&&location.protocol==='https:'?'<button data-act="courier">택배사 설정</button>':'')+'<button data-act="labels">송장 관리</button><button data-act="ops" class="primary">출고 · 회수 도구</button>':
 view==='claims'?'<button data-act="pickup">회수 관리</button><button data-desk="refunds">환불 관리 →</button>':'<button data-desk="claims">← 취소 · 반품 · 교환</button>'
 if(sales){
  $('#reportMarket').value=String(tab)
  $('#reportMarket').onchange=e=>{tab=+e.target.value;page=0;render()}
 }
 const countByKey={orders:base.length,pack:sets[9].length,claims:sets[8].length}
 $('#nav').innerHTML='<small>주문 관리</small>'+Object.entries(deskNames).map(([k,label])=>
  (k==='revenue'?'<small>운영 도구</small>':'')+deskButton(k,label,countByKey[k])).join('')
 const connected=activeChannels()
 $('#storeSwitch').innerHTML=icon(13)+'<span>'+esc(tab===-1?'전체 판매처':channels[tab])+'</span>'+icon(10)
 $('#storeSwitch').onclick=()=>changeDesk('channels')
 $('#storeRail').innerHTML=connected.length?'<small>연결된 판매처</small>'+connected.map(i=>`<button data-market="${i}">${brand(i)}<span>${esc(channels[i])}</span></button>`).join(''):''
 const due=connected.filter(i=>renewal(i)?.due)
 $('#renewalNotice').hidden=stores||!due.length
 $('#renewalNotice').textContent='등록한 인증 일정 확인 필요 · '+due.length+'곳   →'
 $('#renewalNotice').onclick=()=>changeDesk('channels')
 if(stores&&!(area==='cloud'&&location.protocol==='https:'))drawStores()
 if(ordersView){
  const today=salesSeries(base,day(),7).at(-1)
  const recent=base.filter(o=>o.date===day()),newCount=sets[9].filter(o=>o.status===0).length
  const yesterday=base.filter(o=>o.date===day(1)).length
  const dif=recent.length-yesterday
  $('#cards').innerHTML=deskCard('오늘 주문',fmt(recent.length)+'<span>건</span>',dif?'어제보다 '+fmt(Math.abs(dif))+'건 '+(dif>0?'증가':'감소'):'어제와 동일','data-act="today"',bars(base))+
   deskCard('출고 대기',fmt(sets[9].length)+'<span>건</span>','신규 '+newCount+'건 · 배송 준비 '+(sets[9].length-newCount)+'건','data-desk="pack"',bars(sets[9]))+
   deskCard('처리할 클레임',fmt(sets[8].length)+'<span>건</span>','취소 · 반품 · 교환 요청','data-desk="claims"',bars(sets[8]))+
   (mode===2?deskCard('처리 대기',sets[3].length+'건','결제 · 클레임 · 보류','data-act="waiting"'):
   deskCard('오늘 매출','₩'+fmt(today.value),'판매 '+fmt(today.count)+'건 · 주문일 기준','data-desk="revenue"'))
 }
 const tabs=view==='claims'?[8,4,5,6,10]:view==='pack'?[9]:view==='refunds'?[7]:[0,1,2,3,8]
 $('#queueTabs').innerHTML=tabs.map(i=>`<button data-i="${i}" class="${i===group?'active':''}">${i===8&&ordersView?'클레임':names[i]} <b>${fmt(sets[i].length)}</b></button>`).join('')+
  (view==='pack'?'<button data-act="send">송장 등록 대기</button>':'')+
  (ordersView||view==='pack'?'<button class="endTab" data-act="settings">＋ 판매처</button>':'')
}
function pickControl(o){
 if(view!=='pack')return ''
 return `<input type="checkbox" class="pickBox" aria-label="${esc(o.orderNumber||o.num)} 선택" ${picked.has(o.id)?'checked':''}>`
}
function renderInspector(rows){
 const panel=$('#inspector')
 if(panel.hidden)return
 const visible=new Set(rows.map(o=>o.id))
 for(const id of picked)if(!visible.has(id))picked.delete(id)
 if(!visible.has(focusOrder))focusOrder=rows[0]?.id
 for(const row of $('#list').querySelectorAll('[data-id]')){
  const record=shown[row.dataset.id]
  const chosen=view==='pack'?picked.has(record.id):focusOrder===record.id
  row.classList.toggle('chosen',chosen)
  const check=row.querySelector('.pickBox')
  if(check)check.checked=chosen
  else{
   row.tabIndex=0
   row.onkeydown=e=>{if(e.target===row&&e.key==='Enter')row.click()}
  }
 }
 if(view==='pack'){
  const chosen=rows.filter(o=>picked.has(o.id))
  const result=pickingList(chosen,prefs.inventory)
  panel.innerHTML=`<div class="deskHeading"><h2>피킹 목록</h2><button data-act="selectAll" ${rows.length?'':'disabled'}>${chosen.length===rows.length&&rows.length?'선택 해제':'현재 페이지 선택'}</button></div>
   <div class="pickTotals"><div>주문<b>${chosen.length}건</b></div><div>옵션<b>${result?.rows.length??'—'}종</b></div><div>포장 수량<b>${result?fmt(result.quantity)+'개':'—'}</b></div></div>
   ${!result?'<p>수량을 확인한 뒤 다시 선택해 주세요.</p>':result.rows.map(x=>`<div class="pickLine">${picture(x.product,x.option)}<div><small>${esc(channels[x.channel])} · ${esc(x.codes.join(' · ')||'품번 미제공')}</small><b>${esc(x.product)}</b><small>${esc([x.option,x.size].filter(Boolean).join(' / ')||'옵션 미제공')}</small></div><strong>${x.qty}개</strong></div>`).join('')}
   <p>${chosen.length?'현재 페이지에서 선택한 주문만 포함됩니다. 송장과 재고를 확인한 뒤 출고하세요.':'목록에서 주문을 선택하면 옵션별로 포장 수량을 합산합니다.'}</p>
   <button class="primary blockBtn" data-act="pack" ${chosen.length&&result?'':'disabled'}>선택 ${chosen.length}건 · 송장 입력</button>`
  return
 }
 const o=rows.find(r=>r.id===focusOrder)
 if(!o){panel.innerHTML='<h2>상세 내역</h2><p>선택한 조건에 맞는 요청이 없습니다.</p>';return}
 const refund=view==='refunds'
 const amount=o.refundedAmount>0?o.refundedAmount:o.status===13?o.claim?.refundAmount:null
 const details=(o.marketClaims||[]).map(c=>'<li>'+esc(claimText(c))+'</li>').join('')
 panel.innerHTML=`<div class="deskHeading"><h2>${refund?'환불 금액 확인':'요청 상세'}</h2>${brand(o.channel)}</div>
  <p>${esc(channels[o.channel])} · ${esc(o.orderNumber||o.num)}</p>
  ${packing(o)}
  <dl><dt>주문 상태</dt><dd>${esc(states[o.status])}</dd><dt>주문 금액</dt><dd>${fmt(o.price)}원</dd>
  ${refund?'<dt>확인된 환불액</dt><dd>'+(Number.isSafeInteger(amount)?fmt(amount)+'원':'판매처 확인 필요')+'</dd>':''}
  ${o.claim?.reason?'<dt>요청 사유</dt><dd>'+esc(o.claim.reason)+'</dd>':''}
  ${pickupNumber(o)?'<dt>회수 송장</dt><dd>'+esc(pickupNumber(o))+'</dd>':''}</dl>
  ${details?'<h3>판매처 요청</h3><ul>'+details+'</ul>':''}
  ${o.history?.length?'<h3>최근 진행 내역</h3><ul>'+o.history.slice(0,5).map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>':''}
  <p>${refund?'판매처 전송과 환불 완료는 별개입니다. 실제 환불 내역을 먼저 확인하세요.':'판매처 처리 상태와 택배 회수 여부를 먼저 확인하세요.'}</p>
  <button class="primary blockBtn" data-act="review">주문 상세 · 처리 내역 확인</button>`
}


function drawRevenue(base,report,start){
 const byStore=new Map()
 const refunded=base.filter(o=>o.mode===1&&o.date>=start&&o.date<=day()).reduce((total,o)=>{
  const paid=o.refundedAmount>0?o.refundedAmount:o.status===13?o.claim?.refundAmount:null
  return total+(Number.isSafeInteger(paid)&&paid>0?paid:0)
 },0)
 let gross=0
 for(const {o} of report.entries){
  if(!Number.isFinite(o.price)||o.price<0)continue
  gross+=o.price
  byStore.set(o.channel,(byStore.get(o.channel)||0)+o.price)
 }
 const money=n=>'₩'+fmt(n)
 const value=n=>report.count?money(n):'—'
 $('#reportStats').innerHTML=deskCard('집계 매출',money(gross),'주문일 기준 · '+fmt(report.entries.length)+'건')+
  deskCard('확인된 환불액',refunded?money(refunded):'—','주문일 기준 · 금액 확인 건만')+
  deskCard('상품 원가',value(report.cost),'정산 계산 가능 '+report.count+'건')+
  deskCard('예상 이익',value(report.profit),report.missing?'미입력·검토 필요 '+report.missing+'건 제외':'정산액에서 원가 차감')
 $('#reportStores').innerHTML='<h2>판매처별 매출</h2><p>'+start+' ~ '+day()+'</p>'+
  ([...byStore].sort((a,b)=>b[1]-a[1]).map(([i,n])=>{
   const rate=gross?100*n/gross:0
   return `<div class="storeSales"><div>${brand(i)}<span>${esc(channels[i])}</span><b>${money(n)}</b><small>${Number(rate.toFixed(1))}%</small></div><div class="meter"><i style="width:${rate}%"></i></div></div>`
  }).join('')||'<p>집계된 매출이 없습니다.</p>')
 const estimates=report.count>report.actual
 $('#reportCosts').innerHTML=`<h2>이익 계산 내역</h2><div class="costSteps">${[
   ['추정 수수료',estimates?money(report.fees):'—'],['추정 배송비',estimates?money(report.shipping):'—'],
   ['정산액',value(report.net)],['− 상품 원가',value(report.cost)],['= 예상 이익',value(report.profit)]
  ].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')}</div>
  <p>집계 매출은 취소·반품·환불 상태를 제외한 주문 기준입니다. 확인된 환불액은 별도 표시하며, 추정 정산액에는 수수료와 배송비가 반영됩니다.</p>`
}
function renewal(i){
 const id=connection(i)?.connectionId
 return id&&connection(i)?.token?renewalState(prefs.renewals?.[id],day()):null
}
function editRenewal(i){
 const id=connection(i)?.connectionId
 if(!id||!connection(i)?.token)return
 open('인증 일정 등록',`<p>${esc(channels[i])} · 판매처에서 확인한 갱신일을 입력하세요. 14일 전부터 노을CL에 표시됩니다. 자동 갱신되지는 않습니다.</p>
 <form id="renewForm"><label class="wide">다음 인증일<input name="date" type="date" min="2000-01-01" max="2100-12-31" value="${renewal(i)?.date||''}"></label>
 <small class="wide">날짜를 비우고 저장하면 알림이 해제됩니다.</small><button class="primary wide">저장</button></form>`)
 $('#renewForm').onsubmit=async e=>{
  e.preventDefault()
  const f=e.target,date=f.elements.date.value
  f.querySelector('button').disabled=true
  try{
   await updatePrefs(p=>{
    if(connection(i)?.connectionId!==id||!connection(i)?.token)throw Error()
    const renewals={...p.renewals}
    if(date)renewals[id]=date
    else delete renewals[id]
    return {...p,renewals}
   })
   if(f.isConnected)dialog.close()
   render();toast('인증 일정을 저장했습니다.')
  }catch{f.querySelector('button').disabled=false;toast('저장하지 못했습니다. 연결 상태를 확인하세요.')}
 }
}
function drawStores(){
 const connected=activeChannels()
 const ids=[...new Set([...connected,...scope().available,...hostedChannels,...connectedSites().map((_,i)=>i+6),2])]
 const nearest=connected.map(renewal).filter(Boolean).sort((a,b)=>a.days-b.days)[0]
 const due=connected.filter(i=>renewal(i)?.due)
 const rows=ids.map(i=>{
  const api=connected.includes(i),shop=connection(i),provider=shop?.provider??i
  const state=syncState(i),job=api?jobFor(i):null
  const time=Math.max(Number(state.at)||0,Date.parse(job?.success)||0)
  const check=renewal(i)
  const kind=provider===0?'판매자 재인증':provider===5?'관리자 승인':provider===1?'API 키 갱신':'판매처 인증'
  const badge=api?healthBadge(i):'<small>'+(shop?.manual||i===4?'수동 등록':i===2?'수동 등록만 가능':'API 미연결')+'</small>'
  const calendar=api&&shop.connectionId?`<button data-renew="${i}" class="${check?.due?'isDue':''}">${check?check.date+(check.days<0?' · 경과':check.days===0?' · 오늘':' · D−'+check.days):'미등록 · 날짜 입력'}</button>`:'—'
  return `<div class="storeRow"><div>${brand(i)}<div><b>${esc(channels[i])}</b><small>${esc(prefs['id'+i]||'')}</small></div></div>
   <div>${badge}</div><div>${time?esc(shortKst(time)):'—'}</div><div>${api?kind:'—'}</div><div>${calendar}</div>
   <div><button data-store="${i}">${api?'상세 보기':'관리'}</button></div></div>`
 }).join('')
 const content=`<div id="storeStats">${deskCard('API 등록',connected.length+'곳','저장된 연결 기준')}${deskCard('자동 수집',schedule?.enabled?'24시간':cloud?'화면 수집':'로컬 모드',schedule?.error?'서버 설정 확인 필요':'연결 상태는 판매처별로 확인')}${deskCard('다음 인증 일정',nearest?.date||'미등록','직접 등록한 날짜 · 확인 필요 '+due.length+'곳')}</div>
 <div class="deskSheet"><h2>판매처별 연결 상태</h2><p>인증 일정은 직접 등록한 날짜입니다. 판매처에서 갱신한 후 다음 날짜를 수정하세요.</p>
 <div class="storeRow storeLabels"><div>판매처</div><div>연결 상태</div><div>최근 성공 (KST)</div><div>인증 방식</div><div>인증 일정</div><div>관리</div></div>${rows}</div>`
 const board=$('#storeBoard')
 const focused=board.contains(document.activeElement)?document.activeElement:null
 const focusKey=focused?.hasAttribute('data-renew')?'data-renew':'data-store'
 const id=focused?.getAttribute(focusKey)
 if(drawStores.lastContent!==content){
  drawStores.lastContent=content
  board.innerHTML=content
  if(id!=null)board.querySelector('['+focusKey+'=\"'+Number(id)+'\"]')?.focus({preventScroll:true})
 }
}
function manageStore(i){
 if(!connection(i)?.token)return $('#shops').click()
 const site=connection(i)
 open('판매처 상세',`<h3>${brand(i)} ${esc(channels[i])}</h3><div id="webState${i}">${healthDetail(i)}</div>
  <div class="storeActions"><button id="storeOrders">주문 보기</button><button id="storeManage">연동 관리</button>
  ${site.connectionId?'<button id="storeDate">인증 일정</button>':''}<button id="storeSync" class="primary">주문 동기화</button></div>`)
 $('#storeOrders').onclick=()=>{dialog.close();tab=i;mode=1;go(0)}
 $('#storeManage').onclick=()=>$('#shops').click()
 if($('#storeDate'))$('#storeDate').onclick=()=>editRenewal(i)
 $('#storeSync').onclick=()=>{
  if(site!==connection(i)||siteBusy.has(i)||syncBusy)return toast('현재 작업 후 다시 시도하세요.')
  queueSync(i);toast('동기화 대기열에 추가했습니다.')
 }
}
document.addEventListener('click',event=>{
 const btn=event.target.closest('button')
 if(!btn||btn.closest('dialog')||btn.disabled||!btn.closest('aside,main'))return
 const {desk,market,act,renew,store}=btn.dataset
 if(desk)return changeDesk(desk)
 if(market!=null){tab=+market;mode=1;go(0);return}
 if(renew!=null)return editRenewal(+renew)
 if(store!=null)return manageStore(+store)
 if(!act)return
 const rows=shown.slice(page*pageSize,page*pageSize+pageSize)
 switch(act){
  case 'today':group=0;$('#query').value='';$('#status').value=-1;$('#period').value=1;page=0;render();break
  case 'waiting':go(3);break
  case 'cost':$('#costOpen').click();break
  case 'allSync':if(cloud&&location.protocol==='https:'){activeChannels().forEach(queueSync);toast('스토어별로 순차 동기화합니다.')}break
  case 'settings':$('#shops').click();break
  case 'courier':operations('setup');break
  case 'labels':$('#shipping').click();break
  case 'ops':operations('pack');break
  case 'send':operations('send');break
  case 'pickup':operations('pickup');break
  case 'review':{const o=rows.find(r=>r.id===focusOrder);if(o)edit(o);break}
  case 'selectAll':{
   if(rows.every(r=>picked.has(r.id)))picked.clear()
   else for(const o of rows)picked.add(o.id)
   renderInspector(rows);break
  }
  case 'pack':{
   const selected=rows.filter(o=>picked.has(o.id)&&readyToPack(o)&&orders.includes(o))
   if(!selected.length||selected.length!==picked.size){render();return toast('주문 상태가 변경되었습니다. 다시 확인하세요.')}
   operations('pack',new Set(picked));break
  }
 }
})
