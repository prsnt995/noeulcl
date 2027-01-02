const clean=v=>String(v??'').trim()
function hideName(value){
 const name=[...clean(value)]
 return name.length>2?name[0]+'*'.repeat(name.length-2)+name.at(-1):name.length===2?name[0]+'*':name.length?'*':''
}
function hidePhone(value){
 const phone=clean(value)
 const digits=phone.replace(/[^\d*]/g,'')
 if(!digits)return ''
 if(digits.length<9)return '****'
 return digits.slice(0,-8)+'-'+digits.slice(-8,-4)+'-****'
}
function senderText(profile){
 return {sender:[clean(profile.sender),hidePhone(profile.senderPhone)].filter(Boolean).join('   '),from:clean(profile.from).replace(/\s*\n\s*/g,' ')}
}
export function toLabel(o,prefs,channel,{orderLines,variantKey,cjNumber,senderDefaults,senderStoreId}){
 const saved=o.shippingLabel||{},dispatch=senderDefaults(prefs,o)
 const recipient=clean(saved.recipient||o.recipient||(o.imported&&['지그재그','네이버','쿠팡','노을 웹'].includes(o.person)?'':o.person))
 const phone=clean(saved.phone||o.recipientPhone||o.phone)
 const base=clean(saved.address||o.address)
 const extra=clean(o.addressDetail||o.detailAddress)
 const address=base&&extra&&!saved.address&&!base.includes(extra)?base+'\n'+extra:base
 const postal=clean(saved.postal||o.postal)
 const profile=dispatch.from?dispatch:saved.from?saved:dispatch
 const {sender,from}=senderText(profile)
 const number=+o.carrier===1?cjNumber(o.tracking):''
 const detail=address.split('\n').filter(Boolean)
 const emphasis=clean(detail.length>1?detail.at(-1):extra&&address.includes(extra)?extra:'')
 const stub=emphasis?'▶ '+emphasis:''
 const products=orderLines(o)
 const lines=products.map(x=>{
  const own=(prefs.inventory||[]).find(s=>s.keys?.includes(variantKey(o.channel,x)))
  return {name:clean(x.product),option:clean(x.option),type:clean(x.size),qty:+x.qty>0?'['+x.qty+'개]':'',
   sku:clean(x.sku||own?.sku||(products.length===1?o.sku:null)||x.productId),own:clean(own?.sku),location:clean(own?.location)}
 })
 const fields={
  recipient:hideName(recipient),phone:hidePhone(phone),address:[postal&&'['+postal+']',address].filter(Boolean).join(' '),
  sender,from,building:stub,stubAddr:stub,
  note:clean(saved.note||o.deliveryNote),order:[channel,o.alias,o.date,'주문번호 '+o.num].filter(Boolean).join(' · '),
  bill:number,stubNo:number,date:new Date(Date.now()+32400000).toISOString().slice(0,10).replaceAll('-','.'),page:'[ 1 / 1 ]'
 }
 const missing=[!recipient&&'받는 분',!phone&&'연락처',!address&&'주소',!from&&'발송지',!clean(profile.sender)&&'발송인',lines.some(l=>!l.name||!l.qty)&&'상품 정보'].filter(Boolean)
 const orderRef={channel:o.channel,claimConnection:o.claimConnection}
 const storeId=senderStoreId(prefs,orderRef)
 return {fields,lines,contact:{recipient,phone},title:channel+' · '+o.num,missing,orderRef,storeId,
  storeName:[channel,o.alias].filter(Boolean).join(' · ')}
}

export async function startWaybill(accountId){
if(!accountId)throw Error('로그인 필요')
const cloud=await import('./cloud.js')
const {preferences,loadCloud,channelScope,readyToPack,senderProfile,senderStoreId,senderDefaults,withSender}=cloud
const printSize=document.createElement('style')
document.head.append(printSize)
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const round=v=>Math.round(v*10)/10,clip=(v,a,b)=>Math.min(b,Math.max(a,v)),clone=t=>JSON.parse(JSON.stringify(t))
const fields=[
 // Code, name, sample text, left, top, width, height in mm, type size in pt, weight and alignment.
 ['bill','운송장 번호','0000–0000–0000',10.7,1.3,43,4.7,12.4,900],
 ['date','출력일','2027.01.03',54.5,1.3,25,4.7,11.2,700],
 ['page','출력 매수','[ 1 / 1 ]',108,1.3,14,4.7,10,700],
 ['count','출력 횟수','출력횟수 1',124,1.1,29,4.8,9.8,900],
 ['bc1','왼쪽 위 바코드','',3.5,8.4,31.7,11.5,0],
 ['prefix','분류 기호','H',38,10,9.5,10.3,24,900,'center'],
 ['route','분류 코드','X00',48,6.8,43,14.6,47,900,'center'],
 ['suffix','분류 보조 코드','−0',92,10.4,15.6,9.3,26,900,'center'],
 ['recipient','받는 분','김*연',5,20.3,40,3.7,9.8,900],
 ['phone','받는 분 연락처','010–0000–****',5,24,61,3.8,10.2,900],
 ['bc2','오른쪽 위 바코드','',93,21.6,57,6,0],
 ['address','받는 분 주소','경기도 예시시 노을로 00 (노을동, 샘플아파트)\n노을아파트 000동 000호 [노을동, 샘플아파트]',5,28,148.5,7.8,10.2,700],
 ['building','상세 주소 강조','▶  노을아파트  000동  000호',5,36.1,148,6.5,16,900],
 ['sender','보내는 분','노을스토어   02–0000–****',5,43.6,64,3.7,9.7,900],
 ['from','보내는 분 주소','경기도 예시시 노을로 00  1층',5,47.6,93,3.5,9.2,700],
 ['size','박스 규격','극소',83,43.6,14,3.8,10.1,900],
 ['fee','운임','0',109,43.6,15,3.8,10.1,900],
 ['pay','정산 구분','신용',137,43.6,16.5,3.8,10.1,900],
 ['item','상품명 · 품번 · 옵션 · 수량','1 ▶ 5542 브라운 M 롱  [1개]',3.3,52.9,151.3,11.4,10.3,900],
 ['note','배송 요청 사항','',3.3,65,151,9,9.5,700],
 ['order','판매처 · 주문 번호','스마트스토어 [노을스토어] [1/1]   2027–01–03   주문번호  SAMPLE–001',3.4,75.65,151.2,4.0,9.5,900],
 ['stubAddr','하단 상세 주소','▶  노을아파트  000동  000호',3.6,87.2,86,5.8,13.4,900],
 ['stubZone','하단 배송 구역','예시구역–X00–00구역',4.4,94,49,4.4,10.8,900],
 ['stubFee','하단 운임','0',67.5,94,6,4.5,11,900],
 ['stubPay','하단 정산 구분','신용',77.5,94,13,4.5,10.9,900],
 ['bc3','하단 바코드','',94,87.2,56,6.1,0],
 ['stubNo','하단 운송장 번호','000000000000',95,93.8,55,4.5,11.8,900,'center']
]
const source=Object.fromEntries(fields.map(([id,name,text,x,y,w,h,font,weight=700,align='left'])=>[id,{id,name,text,x,y,w,h,font,weight,align,visible:true,bar:font===0}]))
const safeKeys=['x','y','w','h','weight','font','align','visible']
function fresh(){return {width:160,height:100,rot:0,offsetX:0,offsetY:0,paper:'full',items:clone(source)}}
let cfg=fresh(),sel='route',tab='setup',zoom=1,drag=null,undo=[],redo=[],lastInput='',toastTimer
const recordKey='NoeulCL:dispatch:waybill:v1:'+accountId
const item=()=>cfg.items[sel]
const pointsToMm=25.4/72
const fnt='"Arial","Noto Sans KR","Malgun Gothic",sans-serif'
const measure=document.createElement('canvas').getContext('2d')
function resetItem(id,withText=false){
 const d=clone(source[id]),sx=cfg.width/160,sy=cfg.height/100
 d.x=round(d.x*sx);d.y=round(d.y*sy);d.w=round(d.w*sx);d.h=round(d.h*sy)
 if(!d.bar)d.font=clip(round(d.font*Math.min(sx,sy)),4,100)
 if(!withText)d.text=cfg.items[id].text
 else if(linked)d.text=id==='item'?productText():linked.fields[id]||''
 else if(commonSender.from&&['sender','from'].includes(id))d.text=senderText(commonSender)[id]
 return bound(d)
}
function bound(d){
 d.w=round(clip(d.w,1,cfg.width));d.h=round(clip(d.h,1,cfg.height))
 d.x=round(clip(d.x,0,cfg.width-d.w));d.y=round(clip(d.y,0,cfg.height-d.h))
 return d
}
function resize(w,h){
 const sx=w/cfg.width,sy=h/cfg.height
 cfg.width=w;cfg.height=h
 for(const d of Object.values(cfg.items)){
  d.x=round(d.x*sx);d.w=round(d.w*sx);d.y=round(d.y*sy);d.h=round(d.h*sy)
  if(!d.bar)d.font=clip(round(d.font*Math.min(sx,sy)),4,100)
  bound(d)
 }
}
function notify(s){
 clearTimeout(toastTimer);$('#msg').textContent=s;$('#msg').hidden=false
 toastTimer=setTimeout(()=>$('#msg').hidden=true,3100)
}
function remember(key=''){
 if(key&&key===lastInput)return
 lastInput=key
 undo.push(clone(cfg));if(undo.length>80)undo.shift()
 redo=[];historyButtons()
}
function historyButtons(){$('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length}
function step(a,b){
 if(!a.length)return
 b.push(cfg);cfg=a.pop();lastInput='';refresh()
}
const blue='#164b9d'
function background(){
 const zone=(x,y,label)=>`<rect x="${x}" y="${y}" width="32" height="34" rx="1" fill="${blue}"/><text x="${x+16}" y="${y+24}" fill="white" font-size="14" text-anchor="middle">${label}</text>`
 return `<g transform="scale(${cfg.width/160},${cfg.height/100})" font-family="Noto Sans KR, Malgun Gothic, sans-serif" font-weight="700" fill="${blue}">
 <path fill="#fffced" d="M338 66H1123V218H338Z M660 194H920V279H660Z M40 361H1557V427H40Z M790 430H1550V476H790Z M40 870H915V991H40Z"/>
 <path d="M1558 13H16V61H1558 M18 797H1553 M19 853H1558" fill="none" stroke="${blue}" stroke-width="4"/>
 <text x="24" y="48" font-size="18">운송장</text>
 <text x="1535" y="43" text-anchor="end" font-size="18">CJ대한통운</text>
 <rect x="11" y="221" width="34" height="110" rx="1" fill="${blue}"/><text x="28" y="272" font-size="22" fill="white" text-anchor="middle">받</text>
 <rect x="11" y="333" width="34" height="177" rx="1" fill="${blue}"/><text x="28" y="421" font-size="22" fill="white" text-anchor="middle">보</text>
 ${zone(788,436,'수량')}${zone(1047,436,'운임')}${zone(1325,436,'정산')}
 <text x="74" y="836" font-size="21" fill="#7592b2">친환경 용지</text>
 <text x="317" y="823" font-size="19">고객님께 소중한 상품을 안전하게 배송합니다.</text>
 <text x="317" y="845" font-size="19">개인정보 보호를 위해 배송 후 운송장을 폐기해 주세요.</text>
 <path fill="${blue}" d="M1285 800H1555V853H1285Z"/>
 <text x="1420" y="835" text-anchor="middle" fill="white" font-size="22">배송용지 견본</text>
 </g>`
}
function rules(){
 return `<g transform="scale(${cfg.width/160},${cfg.height/100})" stroke="#191919" stroke-width="2.6" fill="none">
 <path d="M41 431H1556 M21 519H1556 M21 755H1556"/>
 <path d="M390 202H459" stroke-width="2.3"/>
 </g>`
}
function barcode(d){
 // Broken, repeated graphic marks only. Never encode customer or routing data here.
 const w=d.w*10,h=d.h*10
 const size=Math.min(18,h*.36,w*.14)
 const band=h*.26
 let marks=''
 for(let x=0,i=0;x<w;i++){
  const bw=Math.min(w-x,[4,8,3,5,2,7][i%6])
  marks+='M'+x+' 0h'+bw+'v'+h+'h-'+bw+'Z'
  x+=bw+[4,3,3,6,3,5][i%6]
 }
 return `<path d="${marks}" fill="#101010"/>
 <rect y="${(h-band)/2}" width="${w}" height="${band}" fill="white"/>
 <text x="${w/2}" y="${h*.5+size*.32}" text-anchor="middle" font-size="${size*.83}" fill="#5c6065" font-weight="700">견본 · 인식 불가</text>`
}
function linesFor(d){
 if(!d.text)return {lines:[],size:0}
 const size=d.font*pointsToMm*10
 measure.font=d.weight+' '+size+'px '+fnt
 const lines=[]
 for(const p of d.text.split('\n')){
  let line=''
  for(const ch of p){
   if(line&&measure.measureText(line+ch).width>d.w*10-.6){lines.push(line);line=''}
   line+=ch
  }
  lines.push(line)
 }
 return {lines,size}
}
function textOf(d,issues){
 const {lines,size}=linesFor(d)
 const w=d.w*10,h=d.h*10
 if(!lines.length)return ''
 const lead=size*1.09
 const required=(lines.length-1)*lead+size*(/[\u3131-\ud7ff]/.test(d.text)?.98:.81)
 const tooTall=required>h+.75
 if(tooTall||lines.some(l=>measure.measureText(l).width>w+.5))issues.push(d.name)
 const xpos=d.align==='center'?w/2:d.align==='right'?w:0
 const anchor={left:'start',right:'end',center:'middle'}[d.align]
 const start=lines.length===1?(d.id==='item'?size*.88:h/2+size*(/[\u3131-\ud7ff]/.test(d.text)?.33:.345)):size*.83
 const stroked=d.weight===900
 return `<clipPath id="clip-${d.id}"><rect x="-1" y="-1" width="${w+2}" height="${h+2}"/></clipPath>
 <text text-anchor="${anchor}" clip-path="url(#clip-${d.id})" fill="#0b0c0c" font-weight="${d.weight}" font-size="${size}" stroke="${stroked?'#0b0c0c':'none'}" stroke-width="${stroked?size*.014:0}" style="white-space:pre">${lines.map((l,i)=>`<tspan x="${xpos}" y="${start+lead*i}">${escape(l)}</tspan>`).join('')}</text>`
}
function artwork(mode='edit'){
 const editing=mode==='edit', W=cfg.width*10,H=cfg.height*10,issues=[]
 const bg=cfg.paper==='full'||editing&&$('#showBg').checked
 const [shiftX,shiftY]=({0:[cfg.offsetX,cfg.offsetY],90:[cfg.offsetY,-cfg.offsetX],180:[-cfg.offsetX,-cfg.offsetY],270:[-cfg.offsetY,cfg.offsetX]})[cfg.rot]
 const dx=shiftX*10,dy=shiftY*10
 const coords=Object.values(cfg.items).filter(d=>d.visible)
 const body=coords.map(d=>{
  const w=d.w*10,h=d.h*10,picked=tab==='edit'&&d.id===sel
  if((d.bar||d.text)&&(d.x+shiftX<-.001||d.y+shiftY<-.001||d.x+d.w+shiftX>cfg.width+.001||d.y+d.h+shiftY>cfg.height+.001))issues.push(d.name)
  // Keep order lines out of the sample stamp area, including in print preview.
  const stamp=linked&&d.id==='item'&&d.y+d.h>cfg.height*.57&&d.y<cfg.height*.653
  const art=d.bar?barcode(d):textOf(stamp?{...d,w:Math.max(1,Math.min(d.w,cfg.width*.71-d.x))}:d,issues)
  const handle=Math.min(29,Math.max(12,W/74))
  return `<g transform="translate(${d.x*10} ${d.y*10})" ${editing?`data-field="${d.id}" class="field ${picked?'active':''}"`:''}>${art}${editing?`<rect class="area" width="${w}" height="${h}"/><title>${escape(d.name)}</title>${picked?`<rect class="handle" x="${w-handle/2}" y="${h-handle/2}" width="${handle}" height="${handle}" rx="4" fill="#eb5325" stroke="white" stroke-width="3"/>`:''}`:''}</g>`
 }).join('')
 const svg=`<defs><pattern id="demoBarcode" width="33" height="30" patternUnits="userSpaceOnUse"><path d="M0 0h5v30H0ZM10 0h2v30h-2ZM17 0h9v30h-9ZM29 0h1v30h-1Z" fill="#101010"/></pattern>
 <pattern id="guidegrid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M0 50V0H50" stroke-width="1.4" stroke="#7598bd" fill="none"/></pattern></defs>
 <rect width="100%" height="100%" fill="white"/>${bg?background():''}
 <g transform="translate(${dx} ${dy})" font-family="Arial, Noto Sans KR, Malgun Gothic, sans-serif" letter-spacing="0">${rules()}${body}</g>
 <g transform="scale(${W/1600},${H/1000})" pointer-events="none" font-family="Noto Sans KR, Malgun Gothic, sans-serif">
 ${editing&&linked&&cfg.items.route.visible&&!cfg.items.route.text?'<text x="694" y="150" font-size="30" fill="#66717b" text-anchor="middle">CJ 분류 코드 미연동</text>':''}
 <rect x="1150" y="570" rx="6" width="358" height="83" fill="white" fill-opacity=".94" stroke="#8a8d90" stroke-width="3"/>
 <text x="1329" y="625" font-weight="800" fill="#5c6065" font-size="36" text-anchor="middle">견본 · 발송 불가</text>
 </g>${editing&&$('#grid').checked?'<rect width="100%" height="100%" pointer-events="none" fill="url(#guidegrid)" opacity=".52"/>':''}`
 return {svg,issues:[...new Set(issues)]}
}


function layout(){
 const st=$('#stage'),m=$('#mat'),p=getComputedStyle(m)
 const w=st.clientWidth-parseFloat(p.paddingLeft)-parseFloat(p.paddingRight)
 const h=st.clientHeight-parseFloat(p.paddingTop)-parseFloat(p.paddingBottom)
 const k=Math.max(.5,Math.min(w/cfg.width,h/cfg.height))*zoom
 $('#frame').style.width=k*cfg.width+'px';$('#frame').style.height=k*cfg.height+'px'
 $('#dimY').style.width=k*cfg.height+'px'
 $('#fit').textContent=Math.round(zoom*100)+'%'
}
function printDims(){
 return cfg.rot%180?[cfg.height,cfg.width]:[cfg.width,cfg.height]
}
function render(){
 const {svg,issues}=artwork()
 $('#label').setAttribute('viewBox','0 0 '+cfg.width*10+' '+cfg.height*10)
 $('#label').innerHTML=svg
 $('#warning').textContent=issues.length?'인쇄 영역 확인 · '+issues.slice(0,3).join(', ')+(issues.length>3?' 외 '+(issues.length-3)+'개':'')+' — 크기와 위치를 조정하세요.':''
 $('#warning').hidden=!issues.length
 $('#dims').textContent=cfg.width+' × '+cfg.height+' mm · '+(cfg.paper==='full'?'양식 포함':'전용지')+' · '+cfg.rot+'°'
 $('#dimX span').textContent=cfg.width+' mm';$('#dimY span').textContent=cfg.height+' mm'
 const [w,h]=printDims()
 $('#roll').textContent='프린터 용지 '+w+' × '+h+' mm'+(cfg.rot?' · 인쇄할 때만 회전합니다.':' · 실제 크기 100%')
 printSize.textContent='@page{size:'+w+'mm '+h+'mm;margin:0}'
}
function pressed(el,active){el.classList.toggle('on',active);el.setAttribute('aria-pressed',active)}
function syncPanel(){
 renderOptions()
 for(const el of $$('[data-tab]'))el.setAttribute('aria-selected',el.dataset.tab===tab)
 $('#setup').hidden=tab!=='setup';$('#edit').hidden=tab!=='edit'
 for(const el of $$('[data-rot]'))pressed(el,+el.dataset.rot===cfg.rot)
 for(const el of $$('[data-size]'))pressed(el,el.dataset.size===[cfg.width,cfg.height].join(','))
 for(const id of ['width','height','paper','offsetX','offsetY'])$('#'+id).value=cfg[id]
 $('#guide').hidden=cfg.paper!=='stock'
 const d=item()
 $('#which').value=sel
 $('#counter').textContent=(Object.keys(source).indexOf(sel)+1)+' / '+fields.length
 for(const id of ['x','y','w','h','weight','font'])$('#'+id).value=d[id]
 $('#x').max=round(cfg.width-d.w);$('#y').max=round(cfg.height-d.h)
 $('#w').max=round(cfg.width-d.x);$('#h').max=round(cfg.height-d.y)
 $('#visible').checked=d.visible
 $('#content').value=d.text
 $('#typography').hidden=$('#contentLabel').hidden=d.bar
 $('#barcodeHelp').hidden=!d.bar
 for(const el of $$('[data-align]'))pressed(el,d.align===el.dataset.align)
 historyButtons()
}
function refresh(){syncPanel();render();layout()}
function choose(id=sel,to='edit'){
 sel=id;tab=to;lastInput='';syncPanel();render()
}
$('#which').innerHTML=fields.map(([id,name])=>'<option value="'+id+'">'+escape(name)+'</option>').join('')
$('#which').onchange=e=>choose(e.target.value)
function advance(dir){
 const keys=Object.keys(source)
 choose(keys[(keys.indexOf(sel)+dir+keys.length)%keys.length])
}
$('#next').onclick=()=>advance(1);$('#prev').onclick=()=>advance(-1)
$('#done').onclick=()=>choose(sel,'setup')
for(const b of $$('[data-tab]'))b.onclick=()=>choose(sel,b.dataset.tab)
for(const b of $$('[data-size]'))b.onclick=()=>{remember();resize(...b.dataset.size.split(',').map(Number));refresh()}
for(const b of $$('[data-rot]'))b.onclick=()=>{remember();cfg.rot=+b.dataset.rot;refresh()}
for(const b of $$('[data-align]'))b.onclick=()=>{remember();item().align=b.dataset.align;refresh()}
$('#paper').onchange=e=>{remember();cfg.paper=e.target.value;refresh()}
$('#showBg').onchange=render;$('#grid').onchange=render
$('#visible').onchange=e=>{remember();item().visible=e.target.checked;refresh()}
$('#weight').onchange=e=>{remember();item().weight=+e.target.value;refresh()}
$('#content').oninput=e=>{
 remember('text'+sel);item().text=e.target.value
 if(sel==='bill')cfg.items.stubNo.text=item().text.replace(/[\s\-–]/g,'')
 if(sel==='building')cfg.items.stubAddr.text=item().text
 if(sel==='pay')cfg.items.stubPay.text=item().text
 if(sel==='fee')cfg.items.stubFee.text=item().text
 render()
}
$('#content').onblur=()=>lastInput=''
$('#restore').onclick=()=>{remember();cfg.items[sel]=resetItem(sel,true);if(linked&&$('#showContact').checked&&['phone','recipient'].includes(sel))cfg.items[sel].text=linked.contact[sel];refresh()}
for(const el of $$('input[type=number]')){
 const id=el.id
 el.onchange=()=>{
  if(el.value===''||!Number.isFinite(+el.value)){syncPanel();return}
  remember()
  const v=round(clip(+el.value,Number(el.min),Number(el.max)))
  if(id==='width'||id==='height')resize(id==='width'?v:cfg.width,id==='height'?v:cfg.height)
  else if(id==='offsetX'||id==='offsetY')cfg[id]=v
  else{item()[id]=v;bound(item())}
  refresh()
 }
 el.onkeydown=e=>{if(e.key==='Enter')el.blur()}
}
$('#undo').onclick=()=>step(undo,redo);$('#redo').onclick=()=>step(redo,undo)
function setZoom(z){zoom=clip(z,0.5,3);layout()}
$('#minus').onclick=()=>setZoom(zoom-.125)
$('#plus').onclick=()=>setZoom(zoom+.125)
$('#fit').onclick=$('#expand').onclick=()=>setZoom(1)
const canvas=$('#label')
canvas.onpointerdown=e=>{
 if(e.button!==0||drag)return
 const g=e.target.closest('[data-field]')
 if(!g){choose(sel,'setup');return}
 e.preventDefault()
 document.activeElement?.blur()
 const rect=canvas.getBoundingClientRect()
 const action=e.target.classList.contains('handle')?'resize':'move'
 const id=g.dataset.field
 drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,rx:cfg.width/rect.width,ry:cfg.height/rect.height,action,changed:false,start:clone(cfg.items[id])}
 canvas.setPointerCapture(e.pointerId)
 choose(id)
}
canvas.onpointermove=e=>{
 if(!drag||e.pointerId!==drag.pointer)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(!drag.changed){
  if(Math.hypot(dx,dy)<2)return
  drag.changed=true;remember()
 }
 const d=item(),s=drag.start
 const adjust=(a,b)=>$('#grid').checked&&!e.altKey?Math.round((a+b)*2)/2:round(a+b)
 if(drag.action==='move'){
  d.x=adjust(s.x,dx*drag.rx);d.y=adjust(s.y,dy*drag.ry)
 }else{
  d.w=Math.min(adjust(s.w,dx*drag.rx),cfg.width-d.x);d.h=Math.min(adjust(s.h,dy*drag.ry),cfg.height-d.y)
 }
 bound(d);syncPanel();render()
}
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{if(drag?.pointer===e.pointerId)drag=null}
document.addEventListener('keydown',e=>{
 if($('#modal').open||e.target.closest('input,textarea,select'))return
 if(e.ctrlKey||e.metaKey){
  const letter=e.key.toLowerCase()
  if(letter==='z'||letter==='y'){e.preventDefault();(letter==='y'||e.shiftKey?$('#redo'):$('#undo')).click()}
  if(letter==='s'){e.preventDefault();$('#save').click()}
  if(letter==='p'){e.preventDefault();$('#print').click()}
  return
 }
 if(tab!=='edit')return
 if(e.key==='Escape'){choose(sel,'setup');return}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault();remember()
 const delta=e.shiftKey?1:.1,d=item()
 if(e.key==='ArrowRight')d.x+=delta
 if(e.key==='ArrowLeft')d.x-=delta
 if(e.key==='ArrowDown')d.y-=delta
 if(e.key==='ArrowUp')d.y+=delta
 bound(d);refresh()
})
const modal=$('#modal')
$('#cancel').onclick=$('#closeDialog').onclick=()=>modal.close()
function show(title,content,button,accept){
 $('#modalTitle').textContent=title;$('#modalBody').innerHTML=content
 $('#confirm').textContent=button;$('#confirm').disabled=false
 modal.querySelector('form').onsubmit=e=>{e.preventDefault();if(accept()!==false)modal.close()}
 modal.showModal()
}
$('#reset').onclick=()=>show('기본값 복원','<p>현재 편집한 문구와 위치를 처음 상태로 되돌립니다. 저장한 양식은 유지됩니다.</p>','복원',()=>{remember();resetSample();zoom=1;refresh()})
function safeData(){
 const {items,...setup}=cfg
 const style=Object.fromEntries(Object.entries(items).map(([k,d])=>[k,Object.fromEntries(safeKeys.map(id=>[id,d[id]]))]))
 return {...setup,items:style}
}
function restoreLayout(layout){
 if(!layout||!Number.isFinite(layout.width)||!Number.isFinite(layout.height)||layout.width<60||layout.width>300||layout.height<40||layout.height>300||![0,90,180,270].includes(layout.rot)||!['full','stock'].includes(layout.paper))throw Error()
 const out=fresh()
 out.settings=checkedSetup(layout.settings)
 for(const id of ['width','height','rot','paper','offsetX','offsetY'])out[id]=layout[id]
 for(const k of ['offsetX','offsetY'])if(!Number.isFinite(out[k])||Math.abs(out[k])>30)throw Error()
 for(const [id,d] of Object.entries(out.items)){
  const saved=layout.items[id]
  for(const v of ['x','y','w','h','font'])if(!Number.isFinite(saved[v])||saved[v]<0||saved[v]>300)throw Error()
  if(!['left','center','right'].includes(saved.align)||![400,700,900].includes(saved.weight)||typeof saved.visible!=='boolean')throw Error()
  if(saved.w<1||saved.h<1||saved.x+saved.w>out.width+.01||saved.y+saved.h>out.height+.01)throw Error()
  for(const v of safeKeys)d[v]=saved[v]
  d.text=cfg.items[id].text
 }
 if(!out.items.item.text||out.items.item.text.startsWith('1 ▶'))out.items.item.text=productText(out.settings)
 return out
}
function profiles(){
 try{const data=JSON.parse(localStorage.getItem(recordKey)||'[]');return Array.isArray(data)?data.filter(v=>typeof v?.name==='string'&&v.layout):[]}catch{return []}
}
function persist(list){
 try{localStorage.setItem(recordKey,JSON.stringify(list));return true}catch{notify('브라우저 저장소를 사용할 수 없습니다.');return false}
}
$('#save').onclick=()=>{
 const list=profiles()
 show('내 양식 저장','<label>양식 이름<input id="profileName" maxlength="40" required autocomplete="off" placeholder="예: CJ 전용지 1번"></label><p>현재 계정의 이 브라우저에 인쇄 설정과 항목 위치·크기만 저장합니다. 주소, 문구, 운송장 번호는 저장하지 않습니다.</p><p id="nameError" role="alert"></p>','저장',()=>{
  const name=$('#profileName').value.trim()
  if(!name)return false
  const found=list.find(v=>v.name===name)
  if(found&&!confirm('같은 이름의 양식을 덮어쓸까요?'))return false
  if(!persist([...list.filter(v=>v.name!==name),{name,layout:safeData()}])){$('#nameError').textContent='브라우저의 저장 권한을 확인해 주세요.';return false}
  notify('이 브라우저에 양식을 저장했습니다.')
 })
 $('#profileName').focus()
}
$('#load').onclick=()=>{
 const list=profiles()
 if(!list.length){notify('저장된 양식이 없습니다. 먼저 양식 저장을 눌러 주세요.');return}
 show('양식 불러오기','<label>저장된 양식<select id="saved">'+list.map((v,i)=>'<option value="'+i+'">'+escape(v.name)+'</option>').join('')+'</select></label><p>현재 입력한 문구는 그대로 두고 위치와 인쇄 설정을 적용합니다.</p><button type="button" id="deleteProfile">선택한 양식 삭제</button>','적용',()=>{
  try{
   const next=restoreLayout(list[+$('#saved').value].layout)
   remember();cfg=next;zoom=1;refresh();notify('저장한 양식을 적용했습니다.')
  }catch{notify('양식 파일을 확인해 주세요.')}
 })
 $('#deleteProfile').onclick=()=>{
  if(!confirm('선택한 양식을 삭제할까요?'))return
  list.splice(+$('#saved').value,1)
  if(persist(list)){modal.close();notify('양식을 삭제했습니다.')}
 }
}
function printArtwork(){
 if($('#print').disabled){$('#printing').replaceChildren();return false}
 const {svg,issues}=artwork('print'),[w,h]=printDims()
 const transform=printTransform()
 const root=$('#printing')
 root.style.width=w+'mm';root.style.height=h+'mm'
 const content=issues.length?'<text x="50%" y="50%" text-anchor="middle" font-size="26">견본 · 인쇄 영역을 먼저 확인하세요.</text>':svg.replaceAll('clip-','printed-clip-').replaceAll('printed-clip-path','clip-path')
 root.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w*10} ${h*10}"><g transform="${transform}">${content}</g></svg>`
 return !issues.length
}
$('#print').onclick=()=>{
 const issues=artwork('print').issues
 if(issues.length){
  const d=Object.values(cfg.items).find(t=>t.name===issues[0])
  if(d)choose(d.id)
  notify('표시 영역을 벗어난 항목을 먼저 조정하세요.');return
 }
 const [w,h]=printDims()
 show('테스트 인쇄',printerPreview()+`<p><b>${w} × ${h} mm · ${cfg.rot}° · ${cfg.paper==='full'?'파란 양식 포함':'검정 내용만'}</b></p>
 <p>프린터에 같은 크기의 용지를 선택하세요. 배율 100%, 여백 없음, 머리글·바닥글 끄기로 설정하세요.</p><p>인쇄물에 견본 표시가 남습니다. 이 라벨로 배송할 수 없습니다.</p>`,'인쇄 창 열기',()=>{
  modal.close()
  requestAnimationFrame(()=>window.print())
 })
}
window.addEventListener('beforeprint',printArtwork)
window.addEventListener('afterprint',()=>$('#printing').replaceChildren())

const productKeys=['name','option','type','qty','sku','own','location']
const productNames={name:'상품명',option:'옵션',type:'타입',qty:'수량',sku:'상품코드',own:'자사코드',location:'로케이션'}
function productSetup(){
 return {model:'d420',order:['sku',...productKeys.filter(k=>k!=='sku')],enabled:productKeys.slice(0,4),glyph:1,anonymous:false}
}
function checkedSetup(v){
 const defaults=productSetup()
 if(!v||!Array.isArray(v.enabled)||!Array.isArray(v.order)||v.order.length!==7||new Set(v.order).size!==7||v.order.some(k=>!productKeys.includes(k)))return defaults
 return {model:v.model==='other'?'other':'d420',order:v.order,enabled:defaults.order.filter(k=>v.enabled?.includes(k)),glyph:[1,1.24,1.46].includes(v.glyph)?v.glyph:1,anonymous:v.anonymous===true}
}
function productText(settings=cfg.settings){
 if(linked){
  return linked.lines.map((line,i)=>{
   const values=settings.anonymous?['상품',settings.enabled.includes('qty')&&line.qty]:
    settings.order.filter(k=>settings.enabled.includes(k)).map(k=>line[k])
   const text=values.filter(Boolean).join(' ')
   return text?(i+1)+' ▶ '+text:''
  }).filter(Boolean).join('\n')
 }
 const parts={name:$('#partName').value,option:$('#partOption').value,type:$('#partType').value,qty:'['+clip(Math.round(+$('#partQty').value),1,9999)+'개]',sku:'SKU-01',own:'NOEUL-01',location:'A-01'}
 const t=settings
 if(t.anonymous)return '1 ▶ 의류 '+(t.enabled.includes('qty')?parts.qty:'')
 const values=t.order.filter(k=>t.enabled.includes(k)).map(k=>parts[k]).filter(Boolean)
 return values.length?'1 ▶ '+values.join(' '):''
}
function fillItem(){
 const d=cfg.items.item
 d.text=productText()
 d.font=round(source.item.font*Math.min(cfg.width/160,cfg.height/100)*cfg.settings.glyph)
 d.visible=!!d.text
}
function renderOptions(){
 const t=cfg.settings
 $('#optionsTab').hidden=tab!=='options'
 $('#model').value=t.model;$('#anonymous').checked=t.anonymous
 $('#typeName').value=String(cfg.rot)
 $('#itemOrder').innerHTML=t.order.map((k,i)=>{
  const on=t.enabled.includes(k),n=t.order.slice(0,i+1).filter(a=>t.enabled.includes(a)).length
  return `<div><label class="${on?'':'off'}"><input data-option="${k}" type="checkbox" ${on?'checked':''}>${productNames[k]}</label>
  <b>${on?n:'–'}</b><button aria-label="${productNames[k]} 위로" data-index="${i}" data-dir="-1" ${i?'':'disabled'}>↑</button><button aria-label="${productNames[k]} 아래로" data-index="${i}" data-dir="1" ${i===6?'disabled':''}>↓</button></div>`
 }).join('')
 for(const el of $$('[data-glyph]'))pressed(el,+el.dataset.glyph===t.glyph)
 const wide=t.model==='d420'&&printDims()[0]>104
 $('#printerInfo').textContent=wide?'인쇄 폭이 104 mm를 초과합니다. 방향이나 너비를 변경하세요.':'인쇄 창에서 실제 프린터를 선택하세요. 기기 설정은 변경되지 않습니다.'
 $('#printerInfo').classList.toggle('warn',wide)
}
function optionAction(fn){
 remember();fn(cfg.settings);fillItem();refresh()
}
function initOptions(){
 $('#model').onchange=e=>{remember();cfg.settings.model=e.target.value;refresh()}
 $('#itemOrder').onchange=e=>optionAction(t=>{const k=e.target.dataset.option;t.enabled=e.target.checked?[...t.enabled,k]:t.enabled.filter(x=>x!==k)})
 $('#itemOrder').onclick=e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled)return
  const i=+b.dataset.index,j=i+Number(b.dataset.dir)
  if(j>=0&&j<productKeys.length)optionAction(t=>{[t.order[i],t.order[j]]=[t.order[j],t.order[i]]})
 }
 $('#typeName').onchange=e=>{remember();cfg.rot=+e.target.value;refresh()}
 $('#anonymous').onchange=e=>optionAction(t=>{t.anonymous=e.target.checked})
 for(const el of $$('[data-glyph]'))el.onclick=()=>optionAction(t=>{t.glyph=+el.dataset.glyph})
 for(const el of $$('.sampleInput input')){
  el.oninput=()=>{remember('sample'+el.id);fillItem();render()}
  el.onblur=()=>{lastInput='';if(el.id==='partQty')el.value=clip(Math.round(+el.value),1,9999)}
 }
 $('#paperBack').onclick=()=>choose(sel,'setup')
 $('#editProduct').onclick=()=>choose('item')
 let queued=false
 $('#auto').onchange=e=>{
  $('#sim').hidden=!e.target.checked
  queued=false
  $('#simResult').textContent='테스트 주문 1건으로 대기열을 확인하세요.'
 }
 $('#simulate').onclick=()=>{
  const state=$('#event').value
  $('#simResult').textContent=state==='stop'?'출력 보류 · 취소 요청을 확인하세요.':state==='pending'?'출력 보류 · 결제 전입니다.':state==='wait'?'대기 · CJ 운송장이 아직 발급되지 않았습니다.':queued?'중복 제외 · 이미 대기열에 넣은 견본입니다.':'모의 대기열 1건 · 실제 출력은 하지 않습니다.'
  if(state==='ready')queued=true
 }
}
// Order text is held in memory only. A new selection clears all field text and undo history.
let linked=null,commonSender=senderProfile()
function applySavedSender(prefs){
 commonSender=senderProfile(prefs.dispatch)
 const profile=senderDefaults(prefs,linked?.orderRef)
 const text=senderText(profile)
 if(linked){
  Object.assign(linked.fields,text)
  linked.missing=linked.missing.filter(key=>key!=='발송지'&&key!=='발송인')
  if(!profile.from)linked.missing.push('발송지')
  if(!profile.sender)linked.missing.push('발송인')
 }
 // A saved sender is independent of the editable layout and the customer's data.
 for(const state of [cfg,...undo,...redo]){
  state.items.sender.text=text.sender
  state.items.from.text=text.from
 }
 updateSource()
 refresh()
}
$('#senderSettings').onclick=async()=>{
 const button=$('#senderSettings')
 const current=linked
 button.disabled=true
 let initial
 try{initial=await preferences()||{}}
 catch{notify('발송지를 불러오지 못했습니다. 다시 시도하세요.');return}
 finally{button.disabled=false}
 if(current!==linked||modal.open||$('#pickOrder').disabled)return
 const storeId=current?.storeId||'',order=current?.orderRef
 if(storeId!==senderStoreId(initial,order)){
  notify('판매처 연결이 변경되었습니다. 주문을 다시 선택하세요.')
  return
 }
 const common=senderProfile(initial.dispatch)
 const custom=!!storeId&&Object.hasOwn(initial.senderByStore||{},storeId)
 const local=senderDefaults(initial,order)
 const choices=[
  storeId&&'<option value="store">'+escape(current.storeName)+' 전용</option>',
  !custom&&'<option value="all">모든 판매처 공통</option>',
  custom&&common.from&&'<option value="inherit">공통 발송지로 되돌리기</option>'
 ].filter(Boolean).join('')
 const content=`<div id="senderForm">
 <label>적용 범위<select id="senderScope">${choices}</select></label>
 <p id="senderHint"></p>
 <div class="senderPair">
  <label>보내는 분<input id="senderName" maxlength="30" placeholder="상호 또는 이름" autocomplete="off"></label>
  <label>발송인 연락처<input id="senderTel" type="tel" maxlength="20" placeholder="전화번호" autocomplete="off"></label>
 </div>
 <label>출고지 주소 <b>필수</b><textarea id="senderFrom" maxlength="100" required rows="2" autocomplete="off" placeholder="도로명 주소와 상세 주소를 입력하세요"></textarea></label>
 <p>내 계정에 저장되어 다음 주문부터 자동으로 입력됩니다. 반품지와 판매처 원본은 바뀌지 않습니다.</p>
 <p role="alert" id="senderError"></p></div>`
 let busy=false,scope=storeId?'store':'all'
 const stopDismiss=e=>{if(busy)e.preventDefault()}
 modal.addEventListener('cancel',stopDismiss)
 modal.addEventListener('close',()=>{
  modal.removeEventListener('cancel',stopDismiss)
  $('#modalBody').replaceChildren()
  modal.querySelector('form').onsubmit=null
 },{once:true})
 show('발송지 설정',content,'저장 및 적용',()=>{if(!busy)void saveSender();return false})
 const select=$('#senderScope'),name=$('#senderName'),tel=$('#senderTel'),from=$('#senderFrom')
 const inputs=[name,tel,from],error=$('#senderError')
 for(const el of inputs)el.oninput=()=>{error.textContent=''}
 const draft={store:{...local},all:{...common},inherit:{...common}}
 const read=()=>({sender:name.value.trim(),senderPhone:tel.value.trim(),from:from.value.trim()})
 function display(){
  const p=draft[scope]
  name.value=p.sender;tel.value=p.senderPhone;from.value=p.from
  for(const el of inputs)el.readOnly=scope==='inherit'
  error.textContent=''
  $('#senderHint').textContent=scope==='store'?'이 판매처의 주문에만 적용합니다.':scope==='all'?'전용 발송지가 없는 모든 판매처에 적용합니다.':'이 판매처의 전용 설정을 해제하고 공통 발송지를 사용합니다.'
 }
 select.onchange=()=>{draft[scope]=read();scope=select.value;display()}
 display()
 async function saveSender(){
  const value=read()
  if(!value.from){error.textContent='출고지 주소를 입력하세요.';from.focus();return}
  if(value.senderPhone&&!/^[+()0-9. -]{7,20}$/.test(value.senderPhone)){
   error.textContent='발송인 연락처를 확인하세요.';tel.focus();return
  }
  busy=true
  const controls=[...inputs,select,$('#confirm'),$('#cancel'),$('#closeDialog')]
  for(const el of controls)el.disabled=true
  $('#confirm').textContent='저장 중…'
  try{
   const latest=await preferences()||{}
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
   if(current!==linked||senderStoreId(latest,order)!==storeId||
      !same(senderDefaults(latest,order),local)||!same(senderProfile(latest.dispatch),common)||
      (!!storeId&&Object.hasOwn(latest.senderByStore||{},storeId))!==custom){
    error.textContent='다른 창에서 발송지나 판매처가 변경되었습니다. 창을 닫고 다시 확인하세요.'
    return
   }
   const next=withSender(latest,order,scope==='all'?'':storeId,scope==='inherit'?null:value)
   const stored=await preferences(next)
   if(!stored?.revision||!same(senderDefaults(stored,order),value))throw Error()
   applySavedSender(stored)
   modal.close()
   notify('발송지를 저장하고 라벨에 적용했습니다.')
  }catch{error.textContent='발송지를 저장하지 못했습니다. 연결을 확인한 후 다시 시도하세요.'}
  finally{
   busy=false
   for(const el of controls)el.disabled=false
   $('#confirm').textContent='저장 및 적용'
  }
 }
}

function displayContact(){
 if(!linked)return
 const show=$('#showContact').checked
 for(const key of ['recipient','phone'])cfg.items[key].text=show?linked.contact[key]:linked.fields[key]
 // Keep hidden contact values out of undo/redo after switching to masked display.
 for(const snapshot of [...undo,...redo]){
  snapshot.items.phone.text=cfg.items.phone.text
  snapshot.items.recipient.text=cfg.items.recipient.text
 }
 refresh()
}
$('#showContact').onchange=displayContact
function setOrder(label){
 if(!!linked!==!!label){
  if(label&&!cfg.settings.enabled.includes('sku'))cfg.settings.enabled.push('sku')
  if(!label)cfg.settings.enabled=cfg.settings.enabled.filter(k=>k!=='sku')
 }
 linked=label
 $('#receiverInfo').open=false
 $('#receiverInfo').hidden=!label
 $('#showContact').checked=false
 $('#fullName').textContent=label?.contact.recipient||'미제공'
 $('#fullPhone').textContent=label?.contact.phone||'미제공'
 $('#fullAddress').textContent=label?.fields.address||'미제공'
 $('#fullMemo').textContent=label?.fields.note||'없음'
 undo=[];redo=[];lastInput='';sel='item'
 for(const d of Object.values(cfg.items))d.text=linked?linked.fields[d.id]||'':source[d.id].text
 if(!linked){
  for(const [k,v] of Object.entries({Name:'5542',Option:'브라운 M',Type:'롱',Qty:'1'}))$('#part'+k).value=v
 }
 $('.sampleInput').hidden=!!linked
 $('#actualLines').hidden=!linked
 $('#actualLines').textContent=linked?'주문 상품 '+linked.lines.length+'종 · 원본 주문은 변경되지 않습니다.':''
 if(!linked&&commonSender.from)cfg.items.sender.text=senderText(commonSender).sender
 if(!linked&&commonSender.from)cfg.items.from.text=senderText(commonSender).from
 updateSource()
 $('#pickOrder').textContent=linked?'주문 변경':'주문 선택'
 cfg.items.item.text=productText()
 refresh()
}
function updateSource(){
 const label=linked
 $('.sourceStrip').classList.toggle('linked',!!linked)
 $('.sourceStrip').classList.toggle('incomplete',!!linked?.missing.length)
 $('#sourceTitle').textContent=linked?linked.title:'예시 주문'
 $('#sourceHelp').textContent=!linked?'주문을 선택하면 배송지와 상품 정보가 자동 입력됩니다.':
  linked.missing.length?'미입력 · '+linked.missing.join(', ')+' — 주문 정보를 확인하세요.':'주문 정보 자동 입력 · 이름과 연락처는 일부 가려집니다.'
 if(label?.verified)$('#sourceHelp').textContent='판매처 배송 정보 자동 입력'+(label.missing.length?' · 미입력 · '+label.missing.join(', '):'')
 if(label?.unverified){
  $('.sourceStrip').classList.add('incomplete')
  $('#sourceHelp').textContent='판매처 배송 정보 확인 실패 · 주문 동기화 후 다시 선택하세요.'
 }
 const hasSender=linked?!!linked.fields.from:!!commonSender.from
 $('#senderSettings').textContent=hasSender?'발송지 변경':'발송지 설정'
 $('#senderSettings').classList.toggle('needed',!!linked&&!hasSender)
}
async function fetchOrders(){
 const [orders,settings]=await Promise.all([loadCloud(),preferences()])
 const prefs=settings||{}
 commonSender=senderProfile(prefs.dispatch)
 const channels=['네이버','쿠팡','에이블리','지그재그','개인 ID','노을 웹',...(prefs.websites||[]).map(s=>s.name)]
 const entries=channelScope(channels,orders,'cloud',prefs,1,-1).scoped.filter(o=>o.id&&readyToPack(o)&&[0,1].includes(Number(+o.carrier||o.shippingLabel?.carrier||0)))
 return {prefs,channels,entries:entries.sort((a,b)=>clean(b.date).localeCompare(clean(a.date)))}
}
async function fillOrder(order,prefs,channels){
 const channel=order.channel
 const entry=channel<6?prefs.sellers?.[channel]:prefs.websites?.[channel-6]
 const provider=channel<6?channel:entry?.provider
 const makeLabel=o=>toLabel(o,prefs,channels[channel],cloud)
 if(!order.imported||![0,1,3].includes(provider))return setOrder(makeLabel(order))
 const btn=$('#pickOrder')
 btn.textContent='배송 정보 조회 중…';btn.disabled=true
 $('#sourceHelp').textContent='선택한 주문의 최신 배송 정보를 확인하고 있습니다.'
 document.querySelector('main').inert=true
 $('#print').disabled=true
 $('#label').style.visibility='hidden'
 try{
  if(!entry?.connectionId||entry.connectionId!==order.claimConnection)throw Error()
  const {delivery}=await cloud.websiteApi({action:'labelReceiver',id:order.id,version:order.version,channel,connectionId:entry.connectionId})
  if(!delivery?.recipient&&!delivery?.address)throw Error()
  // Prefer the verified destination as a unit. Do not mix in a previous recipient or buyer.
  const saved=order.shippingLabel||{}
  const next={...order,person:'',phone:'',recipient:'',recipientPhone:'',postal:'',address:'',addressDetail:'',detailAddress:'',deliveryNote:'',
   shippingLabel:{sender:saved.sender,senderPhone:saved.senderPhone,from:saved.from},...delivery}
  setOrder({...makeLabel(next),verified:true})
 }catch{
  const label=makeLabel({...order,person:'',phone:'',recipient:'',recipientPhone:'',address:'',addressDetail:'',detailAddress:'',postal:'',deliveryNote:'',shippingLabel:null})
  setOrder({...label,unverified:true})
 }finally{
  document.querySelector('main').inert=false
  $('#label').style.visibility=''
  $('#print').disabled=false
  btn.disabled=false
 }
}
async function chooseOrder(ref){
 const btn=$('#pickOrder')
 $('#senderSettings').disabled=true
 btn.disabled=true
 btn.textContent='조회 중…'
 try{
  const {entries,channels,prefs}=await fetchOrders()
  const link=o=>fillOrder(o,prefs,channels)
  if(ref){
   const matches=entries.filter(o=>o.id===ref.id)
   if(matches.length!==1)throw Error()
   await link(matches[0])
   return
  }
  show('출고 대기 주문 선택','<label>주문번호 · 상품명 · 판매처<input type="search" autocomplete="off" id="orderSearch" placeholder="주문 검색"></label><select id="orderSelect" size="6" aria-label="출고 대기 주문"></select><p id="matchCount"></p><p>선택한 주문의 정보로 현재 문구가 교체됩니다. 편집한 위치와 용지 설정은 유지됩니다.</p>','자동 입력',()=>{
   const value=$('#orderSelect').value
   if(!value)return false
   if(value==='sample')setOrder(null)
   else void link(entries[Number(value)])
  })
  const input=$('#orderSearch'),select=$('#orderSelect')
  const draw=()=>{
   const q=input.value.trim().toLowerCase()
   select.replaceChildren()
   let n=0
   entries.forEach((o,i)=>{
    const text=[channels[o.channel],o.alias,o.num,o.product,o.option,o.sku,o.date].filter(Boolean).join(' · ')
    if(!text.toLowerCase().includes(q))return
    if(n++<100)select.add(new Option(text,String(i)))
   })
   if(!q&&linked)select.add(new Option('예시 주문으로 돌아가기','sample'))
   $('#matchCount').textContent=n?'CJ 또는 택배사 미지정 · '+n+'건'+(n>100?' 중 최근 100건 표시':''):'일치하는 출고 대기 주문이 없습니다.'
   select.selectedIndex=-1
   $('#confirm').disabled=true
  }
  input.oninput=draw;select.onchange=()=>$('#confirm').disabled=!select.value
  modal.addEventListener('close',()=>{select.replaceChildren();input.oninput=select.onchange=null;modal.querySelector('form').onsubmit=null},{once:true})
  draw();input.focus()
 }catch{
  if(ref){
   $('#sourceHelp').textContent='선택한 주문을 불러올 수 없어 예시 주문을 표시합니다. 출고 상태와 계정을 확인하세요.'
   $('.sourceStrip').classList.add('incomplete')
  }else notify('주문을 불러오지 못했습니다. 다시 시도하세요.')
 }finally{
  btn.disabled=false
  $('#senderSettings').disabled=false
  btn.textContent=linked?'주문 변경':'주문 선택'
 }
}
$('#pickOrder').onclick=()=>chooseOrder()
function takeSelection(){
 const key='clWaybillSelection'
 try{
  const raw=sessionStorage.getItem(key)
  sessionStorage.removeItem(key)
  const ref=JSON.parse(raw)
  const age=Date.now()-ref?.at
  if(ref?.id&&ref.owner===accountId&&age>=0&&age<120000)return ref
 }catch{}
}


function samplePreset(){
 const setup=fresh()
 setup.settings=productSetup()
 setup.rot=90;setup.paper='stock'
 return setup
}
function resetSample(){
 cfg=samplePreset()
 resize(125,100)
 for(const [k,v] of Object.entries({Name:'5542',Option:'브라운 M',Type:'롱',Qty:'1'}))$('#part'+k).value=v
 if(linked){
  $('#showContact').checked=false
  cfg.settings.enabled.push('sku')
  for(const d of Object.values(cfg.items))d.text=linked.fields[d.id]||''
 }
 if(!linked&&commonSender.from){cfg.items.sender.text=senderText(commonSender).sender;cfg.items.from.text=senderText(commonSender).from}
 $('#auto').checked=false;$('#sim').hidden=true;$('#showBg').checked=true
 fillItem()
}
function printerPreview(){
 const [w,h]=printDims()
 const t=printTransform()
 const preview=artwork('print').svg.replaceAll('clip-','sample-clip-').replaceAll('sample-clip-path','clip-path')
 const tooWide=cfg.settings.model==='d420'&&w>104
 return `<p>${cfg.settings.model==='d420'?'BIXOLON SLP-D420':'기타 라벨 프린터'} · ${w} × ${h} mm</p>
 <div id="orientation"><svg width="${225*w/Math.max(w,h)}" height="${225*h/Math.max(w,h)}" viewBox="0 0 ${w*10} ${h*10}"><g transform="${t}">${preview}</g></svg></div>
 ${tooWide?'<p style="color:#bc3f17">인쇄 폭이 104 mm를 초과합니다. BIXOLON 사용 전 용지 방향을 조정하세요.</p>':''}`
}
function printTransform(){
 const [w,h]=printDims()
 return {0:'',90:'translate('+w*10+' 0) rotate(90)',180:'translate('+w*10+' '+h*10+') rotate(180)',270:'translate(0 '+h*10+') rotate(270)'}[cfg.rot]
}


initOptions()
const ref=takeSelection()
if(!ref){
 document.querySelector('main').inert=true
 try{commonSender=senderProfile((await preferences())?.dispatch)}
 catch{notify('기본 발송지를 불러오지 못했습니다. 발송지 설정에서 다시 확인하세요.')}
 finally{document.querySelector('main').inert=false}
}
resetSample()
updateSource()
if(ref){
 document.querySelector('main').inert=true
 $('#sourceHelp').textContent='주문 정보를 불러오는 중입니다.'
 try{await chooseOrder(ref)}finally{document.querySelector('main').inert=false}
}
window.addEventListener('pagehide',()=>{if(linked)document.body.replaceChildren()})
window.addEventListener('pageshow',e=>{if(e.persisted&&linked)location.reload()})
new ResizeObserver(layout).observe($('#stage'))
refresh()
}
