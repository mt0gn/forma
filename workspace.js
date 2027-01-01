'use strict'
const defaults={theme:'system',dots:false,grid:false,rulers:true,snap:true,tips:true,names:true,border:true,shadow:false,accent:'#0d99ff',density:'standard',base:'',sections:{},shape:'rect'}
const scheme=matchMedia('(prefers-color-scheme:dark)')
let prefs={...defaults},canvasColor='',quiet=false,scaled=false,repeat=null,rangeAnchor=null,lastInspect='',hoverId=null
try{Object.assign(prefs,JSON.parse(localStorage.getItem('forma.workspace.271')))}catch{}
function remember(){try{localStorage.setItem('forma.workspace.271',JSON.stringify(prefs))}catch{}}
function darkUI(){return prefs.theme==='dark'||prefs.theme==='system'&&scheme.matches}
function backdrop(){return canvasColor||prefs.base||(darkUI()?'#1e1e1e':'#f5f5f5')}
function chromeColors(){
 let root=document.body
 root.classList.toggle('dark',darkUI());root.classList.toggle('dense',prefs.density==='small')
 root.classList.toggle('dots',prefs.dots&&!quiet)
 root.style.setProperty('--paper',backdrop());root.style.setProperty('--accent',prefs.accent)
 tr.anchorStroke(prefs.accent);tr.borderStroke(prefs.accent);mark.stroke(prefs.accent);mark.fill(prefs.accent+'18')
 grid=prefs.grid;rulers=prefs.rulers;snap=prefs.snap
}
function setting(k,v){
 prefs[k]=v;remember();chromeColors();draw();view();syncTips()
}
function backdropPanel(){
 const colors=['#ffffff','#f5f5f5','#bfbfbf','#808080','#404040','#1e1e1e','#000000']
 return sec('캔버스',row('<label>작업 배경<input type="color" id="canvasTone" value="'+backdrop()+'"></label>','<label>HEX<input id="canvasHex" maxlength="7" value="'+backdrop()+'"></label>'),
 '<div id="tones">'+colors.map(v=>'<button data-tone="'+v+'" title="'+v+'" style="background:'+v+'"></button>').join('')+'</div>',
 row(btn('resetTone','기본색'),btn('canvasPrefs','환경설정')),
 '<small>프레임 밖 작업 배경 · PNG 제외</small>')
}
function updateTone(v){
 if(v&&!/^#[0-9a-f]{6}$/i.test(v))return panels()
 canvasColor=v;chromeColors();commit()
}
const flags={dots:'캔버스 도트',grid:'프레임 격자',rulers:'눈금자',snap:'스마트 스냅',tips:'도구 설명',border:'프레임 테두리',names:'프레임 이름',shadow:'프레임 그림자'}
function preferences(){
 const dlg=$('prefs')
 dlg.innerHTML='<h3>환경설정</h3>'+row('<label>테마<select id="theme"><option value="system">시스템</option><option value="light">라이트</option><option value="dark">다크</option></select></label>','<label>인터페이스<select id="density"><option value="standard">표준</option><option value="small">작게</option></select></label>')+
 row('<label>기본 작업 배경<input id="base" type="color"></label>','<label>선택 강조색<input id="accent" type="color"></label>')+
 '<p class="hint">작업 배경을 지정한 프로젝트는 해당 색을 유지합니다.</p><div class="checks">'+Object.entries(flags).map(([k,t])=>'<label><input type="checkbox" id="pref-'+k+'">'+t+'</label>').join('')+'</div>'+
 row(btn('resetPrefs','기본값 복원'),btn('prefsDone','완료'))
 for(let k of ['theme','density','base','accent']){
  $(k).value=prefs[k]||(darkUI()?'#1e1e1e':'#f5f5f5')
  $(k).onchange=e=>{setting(k,e.target.value);if(k==='theme'&&!prefs.base)$('base').value=darkUI()?'#1e1e1e':'#f5f5f5'}
 }
 for(let k in flags){let b=$('pref-'+k);b.checked=prefs[k];b.onchange=()=>setting(k,b.checked)}
 on('resetPrefs',()=>{prefs={...defaults,sections:{}};setting('theme','system');preferences()})
 on('prefsDone',()=>dlg.close());if(!dlg.open)dlg.showModal()
}
function focusView(){
 quiet=!quiet;document.body.classList.toggle('focusView',quiet)
 if(quiet){setTool('move');$('menu').hidden=true}
 chromeColors();ui.visible(!quiet);layer.listening(!quiet);render();view()
}
function syncTips(){
 for(const b of document.querySelectorAll('[title],[data-tip]')){
  if(b.title){b.dataset.tip=b.title;b.setAttribute('aria-label',b.title)}
  if(!prefs.tips)b.removeAttribute('title')
  else if(b.dataset.tip)b.title=b.dataset.tip
 }
}
function collapsible(section,open,kind){
 let h=section.querySelector('h3');if(!h)return
 let key=kind+'/'+(section.classList.contains('info')?'레이어':h.textContent)
 h.tabIndex=0;h.setAttribute('role','button')
 function show(v){section.classList.toggle('shut',!v);h.setAttribute('aria-expanded',String(v))}
 show(prefs.sections[key]??open)
 h.onclick=()=>{let v=section.classList.contains('shut');prefs.sections[key]=v;remember();show(v)}
 h.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();h.click()}}
}
function scrub(input){
 let label=input.closest('label');if(!label||!label.firstChild?.textContent)return
 let grip=document.createElement('span');grip.textContent=label.firstChild.textContent;label.firstChild.replaceWith(grip)
 grip.className='scrub';grip.title='좌우 드래그로 조절 · Shift 10배'
 grip.onpointerdown=e=>{
  if(e.button!==0)return
  e.preventDefault();grip.setPointerCapture(e.pointerId)
  let x=e.clientX,n=Number(input.value),changed=false
  grip.onpointermove=v=>{
   let dist=Math.round(v.clientX-x)
   if(!changed&&Math.abs(dist)<2)return
   changed=true;input.value=round(limit(n+dist*(+input.step||1)*(v.shiftKey?10:1),Number(input.min),Number(input.max)))
  }
  grip.onlostpointercapture=()=>{grip.onpointermove=null;if(changed)input.dispatchEvent(new Event('change'));else input.focus()}
 }
 grip.onclick=e=>e.preventDefault()
}
function gap(axis,value){
 if(value!==undefined)return arrange(axis,value,false)
 let {gaps,mean}=gapInfo(axis)
 return gaps.length&&gaps.every(v=>Math.abs(v-mean)<.05)?mean:''
}
function logColor(v){
 if(!/^#[0-9a-f]{6}$/i.test(v))return
 prefs.recent=[...new Set([v.toLowerCase(),...(prefs.recent||[])])].slice(0,8);remember()
}
function inspector(root,a,scroll){
 let o=a.at(-1),kind=a.length>1?'multi':o?.kind||'frame',key=d.uid+':'+sel.join(',')
 let sections=Array.from(root.querySelectorAll('section'))
 let find=t=>sections.find(s=>s.querySelector('h3')?.textContent===t)
 let priority=[],opened=[]
 if(!o){
  root.insertAdjacentHTML('afterbegin',backdropPanel())
  on('canvasPrefs',preferences);on('resetTone',()=>updateTone(''))
  $('canvasTone').oninput=e=>{document.body.style.setProperty('--paper',e.target.value);$('canvasHex').value=e.target.value}
  $('canvasTone').onchange=$('canvasHex').onchange=e=>updateTone(e.target.value)
  for(let b of $('tones').children)b.onclick=()=>updateTone(b.dataset.tone)
  opened=['캔버스','프레임','배경','시작하기']
 }else{
  if(kind==='text'){
   let text=find('텍스트')

   let color=$('f-fill').closest('.row')
   text.append(color,$('spanOpen'))
   let size=$('f-fs').parentElement
   $('f-font').insertAdjacentHTML('beforebegin','<div id="fontRow" class="row"></div>')
   $('fontRow').append($('f-font'),size)
   priority=['텍스트','텍스트 변형','효과','정렬','위치와 크기','글자 형태','타이포그래피','스타일']
   opened=['텍스트','텍스트 변형','효과','정렬','위치와 크기']
  }else if(kind==='image'){
   priority=['클리핑 마스크','이미지 자르기','위치와 크기','이미지 보정','색상과 초점']
   opened=['클리핑 마스크','이미지 자르기','위치와 크기']
  }else{
   priority=['클리핑 마스크','벡터 경로','정렬','위치와 크기','스타일','채우기 방식']
   opened=[...priority]
  }
  if(kind==='multi'){
   let alignment=find('정렬')
   alignment.insertAdjacentHTML('beforeend',row(...['x','y'].map(k=>'<label>'+(k==='x'?'가로':'세로')+' 간격<input id="gap-'+k+'" type="number" min="-50000" max="50000" value="'+gap(k)+'"></label>')))
   for(let k of ['x','y']){let el=$('gap-'+k);el.placeholder='혼합';el.onchange=e=>gap(k,+e.target.value)}
   for(let input of root.querySelectorAll('[id^="f-"]')){
    let k=input.id.slice(2);if(k==='hex')k='fill'
    if(!a.some(t=>t[k]!==o[k]))continue
    if(input.tagName==='SELECT')input.add(new Option('혼합','',true,true),0)
    else if(input.type==='color')input.parentElement.firstChild.textContent+=' · 혼합'
    else{input.value='';input.placeholder='혼합'}
   }
  }
  let layerBox=sections.find(s=>s.contains($('dup')))
  if(layerBox){layerBox.classList.add('info');if($('f-name'))layerBox.querySelector('h3').textContent='레이어 · '+o.name}
  for(let name of priority.reverse())if(find(name))root.prepend(find(name))
  if(layerBox)root.prepend(layerBox)
  if($('group'))find('정렬').append($('group').parentElement)
  if($('f-fill')){
   let b=document.createElement('button'),line=$('f-fill').closest('.row')
   b.innerHTML=svg('pick',15);b.title='스포이드 I';b.onclick=pickColor;line.append(b)
   if(prefs.recent?.length){
    let chips=document.createElement('div');chips.className='recent';chips.textContent='최근'
    for(let hex of prefs.recent){
     let chip=document.createElement('button');chip.style.backgroundColor=hex;chip.title=hex
     chip.onclick=()=>{logColor(hex);patch('fill',hex)};chips.append(chip)
    }
    line.after(chips)
   }
  }
 }
 designPanel(root,a,find)
 vectorPanel(root,a);opened.push('도형 편집');if(a.length===1&&vectorItem(o)){opened.push('효과')}
 layoutPanel(root,a);opened.push('자동 레이아웃','템플릿')
 opened.push('색상','클리핑 마스크');if(o?.gradient)opened.push('채우기 방식')
 for(let s of root.querySelectorAll('section'))collapsible(s,opened.includes(s.querySelector('h3').textContent),kind)
 root.querySelectorAll('input[type=number]').forEach(scrub)
 root.parentElement.scrollTop=lastInspect===key?scroll:0
 if(lastInspect!==key&&sel.length)document.querySelector('#left .layer.selected')?.scrollIntoView({block:'nearest'})
 lastInspect=key;syncTips()
}

function grouped(items){
 const ids=new Set(items.map(o=>o.id))
 for(let t of items)for(let g of t.path){
  const family=d.items.filter(o=>o.path.includes(g))
  if(family.every(o=>ids.has(o.id)||o.hide||o.lock))for(let o of family)ids.add(o.id)
 }
 return d.items.filter(o=>ids.has(o.id))
}
function transferGroup(f,keep=true){
 if(f===d)return
 let from=d,items=grouped(list()),ids=new Map()
 if(!items.length)return
 from.items=from.items.filter(o=>!items.includes(o))
 for(let t of items){
  if(keep){t.x+=from.left-f.left;t.y+=from.top-f.top}
  t.path=t.path.filter(g=>!from.items.some(o=>o.path.includes(g))).map(g=>{
   if(!ids.has(g)){let id=uid();ids.set(g,id);f.groups[id]=from.groups[g]||'그룹'}
   return ids.get(g)
  })
  remapMatte(t,ids);f.items.push(t)
 }
 activate(f);sel=items.map(o=>o.id);commit()
}
function repeatCopy(){
 let a=list();if(!a.length)return
 let matches=repeat&&repeat.ids===a.map(o=>o.id).join()
 let dx=matches?repeat.dx+a[0].x-repeat.x:20,dy=matches?repeat.dy+a[0].y-repeat.y:20
 copy(a,dx,dy)
}
function copyItems(items,dx=20,dy=20){
 if(!items.length)return
 let a=clones(grouped(items),dx,dy)
 add(a)
 const next=list()
 if(next.length)repeat={ids:next.map(o=>o.id).join(),dx,dy,x:next[0].x,y:next[0].y}
}
function enterGroup(up=false){
 let a=list(),first=a.at(-1);if(!first)return
 let family=first.path.map(g=>d.items.filter(o=>o.path.includes(g)&&!o.hide&&!o.lock))
 let index=family.findIndex(t=>t.length===a.length&&t.every(o=>sel.includes(o.id)))
 if(up){
  if(index===0)return select([])
  let t=index<0?family.at(-1):family[index-1]
  return select(t?.map(o=>o.id)||[],true,true)
 }
 if(index>=0){
  let id=first.path[index+1]
  return select(id?family[index+1].map(t=>t.id):[first.id],true,true)
 }
 if(first.kind==='text')edit(first)
 else if(first.kind==='pen')beginPathEdit(first)
 else if(first.kind==='image')cropEditor(first)
}
function renameSelection(){
 let a=list(),g=a[0]?.path.find(id=>a.every(o=>o.path.includes(id))&&d.items.filter(o=>o.path.includes(id)).length===a.length)
 if(!g)return rename(a[0]||d)
 let value=prompt('그룹 이름',d.groups[g]||'그룹');if(value?.trim()){d.groups[g]=value.trim();commit()}
}
let lastMarked={}
function toggleItems(k){
 let a=list()
 if(!a.length)a=d.items.filter(o=>lastMarked[k]?.includes(o.id))
 if(!a.length)return say('레이어를 선택하세요')
 let v=!a.every(o=>o[k]);lastMarked[k]=a.map(o=>o.id)
 for(let o of a)o[k]=v
 sel=v?[]:lastMarked[k];commit()
}
function updateTool(k){
 scaled=k==='scale'
 tr.keepRatio(scaled)
 tr.enabledAnchors(scaled?['top-left','top-right','bottom-left','bottom-right']:['top-left','top-center','top-right','middle-right','middle-left','bottom-left','bottom-center','bottom-right'])
 if(shapes.includes(k)){prefs.shape=k;remember()}
 for(let name of shapes)$('t-'+name).hidden=name!==prefs.shape
}
const shapes=['rect','line','arrow','ellipse','polygon','star']
function pickColor(){
 let targets=list(),board=d
 function apply(hex){
  if(board!==d)return
  logColor(hex)
  if(!targets.length)updateTone(hex)
  else{for(let t of targets)t[['line','image'].includes(t.kind)?'stroke':'fill']=hex;commit()}
  say(hex)
 }
 if(window.EyeDropper&&window.isSecureContext){
  new EyeDropper().open().then(r=>apply(r.sRGBHex)).catch(e=>{if(e.name!=='AbortError')fallback()})
 }else fallback()
 function fallback(){
  let el=$('stage');el.style.cursor='crosshair';say('캔버스에서 색상 선택 · Esc 취소')
  const stop=()=>{el.removeEventListener('pointerdown',sample,true);window.removeEventListener('keydown',cancel,true);setTool(tool)}
  const cancel=e=>{if(e.key==='Escape'){stop();e.stopImmediatePropagation()}}
  function sample(e){
   e.preventDefault();e.stopImmediatePropagation();let r=el.getBoundingClientRect()
   let c=document.createElement('canvas'),ctx=c.getContext('2d');c.width=c.height=1
   ctx.fillStyle=backdrop();ctx.fillRect(0,0,1,1)
   const pixels=layer.getCanvas()._canvas
   ctx.drawImage(pixels,Math.floor((e.clientX-r.left)*pixels.width/r.width),Math.floor((e.clientY-r.top)*pixels.height/r.height),1,1,0,0,1,1);stop()
   apply('#'+[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join(''))
  }
  window.addEventListener('keydown',cancel,true);el.addEventListener('pointerdown',sample,true)
 }
}
function toolsMenu(button,items){
 const r=button.getBoundingClientRect()
 context({clientX:r.left,clientY:r.top,preventDefault(){}},items.map(k=>[names[k],()=>$('t-'+k).click()]))
 $('menu').style.top=Math.max(4,r.top-$('menu').offsetHeight-8)+'px'
}
function commands(){
 let entries=[['색상 관리 · Colors / Palette',colorBook],...Object.keys(names).map(k=>[names[k]+'  ·  '+k,()=>$('t-'+k).click()]),['환경설정 · Preferences',preferences],['전체 보기 Shift+1',fitAll],['100% Shift+0',()=>zoom(1/z)],['선택 영역 Shift+2',fitSelected],['눈금자 Shift+R',()=>setting('rulers',!rulers)],['집중 모드 Ctrl+\\',focusView],['단축키 도움말',()=>$('help').click()],['내보내기 · Export',()=>$('png').click()]]
 if(sel.length)entries.unshift(...actions(),['이름 변경 Ctrl+R',renameSelection],['속성 복사 Ctrl+Alt+C',()=>styles(true)],['속성 붙여넣기 Ctrl+Alt+V',()=>styles(false)])
 effectCommands(entries)
 if($('letterEdit')){
  entries.push(['글자별 변형 · Transform glyphs',()=>$('letterEdit').click()])
  for(const [id,label] of [['letterPath','경로 텍스트 · Text on path'],['letterWarp','텍스트 변형 · Warp']]){
   entries.push([label,()=>{
    const el=$(id),section=el.closest('section')
    if(section.classList.contains('shut'))section.querySelector('h3').click()
    el.scrollIntoView({block:'center'});el.focus()
   }])
  }
 }
 entries.push(['현재 프레임을 템플릿으로 저장',saveTemplate])
 if(activeFlow(list()))entries.push(['자동 레이아웃 해제 · Alt Shift A',removeFlow])
 else if(list().length>1)entries.push(['자동 레이아웃 · Auto layout · Shift A',createFlow])
 if($('cropOpen'))entries.unshift(['자르기 · 크롭 · Crop',()=>$('cropOpen').click()])
 if(sel.length)entries.unshift(['좌우 반전 · Flip horizontal Shift+H',()=>flipLayers('flipX')],['상하 반전 · Flip vertical Shift+V',()=>flipLayers('flipY')]);if(canMask(list()))entries.unshift(['클리핑 마스크 · Mask',toggleMask])
 entries.unshift(['글꼴 검색 · Fonts',fontPicker]);if(sel.length)entries.unshift(['스타일 항목 선택 · Paste properties',styleOptions]);entries.unshift(['복구 지점 · Version history Ctrl+Alt+S',()=>versions()]);actionSearch(entries)
}
function workspace(){
 cornerRotation();layerSearch()
 chromeColors();scheme.onchange=()=>{chromeColors();render();view();panels()}
 const toolButtons=Object.fromEntries(Object.keys(names).map(k=>[k,$('t-'+k)]))
 $('tools').replaceChildren()
 for(let k of ['move','scale','frame',...shapes,'pen','text','image','pick','hand']){
  $('tools').append(toolButtons[k])
  if(k==='star'){let b=document.createElement('button');b.id='shapeMenu';b.title='도형 도구';b.innerHTML=svg('down',12);b.onclick=()=>toolsMenu(b,shapes);$('tools').append(b)}
 }
 on('t-pick',pickColor)
 on('settings',preferences);on('findAction',commands);on('wide',focusView)
 on('png',openOutput)
 on('export',()=>png())
 on('help',()=>ask('Forma 3.4.4a · 단축키',[
 'Ctrl+F 레이어 검색 · Ctrl+Alt+R 이름 일괄 변경', 'PageUp / PageDown 이전 / 다음 페이지',
 '색상 관리 · 선택 / 프레임 / 문서 범위에서 색상 교체 · ＋ 팔레트 저장',
 '채우기 방식 · 그라데이션 바를 눌러 색 추가 · 양 끝점을 끌어 방향 조절',
 '다중 선택 → 정렬 → 간격 핸들 · 분홍색 핸들을 끌어 간격 조절 · Esc 종료',
 'V 선택 · K 비례 크기 · H 이동 · F 프레임',
 '프레임 이름 선택 · Ctrl+D 복제 · Delete 삭제', 'T 클릭 자동 너비 · 드래그 고정 크기 · K 비례 확대',
 'R 사각형 · O 원 · L 선 · Shift+L 화살표 · T 텍스트',
 'P 펜 · 드래그 곡선 · Enter 열린 선 · Shift+Enter 닫기',
 'I 스포이드 · Ctrl+Shift+K 사진 가져오기',
 'Ctrl+K 명령 검색 · Ctrl+R 이름 변경 · Shift+R 눈금자',
 'Ctrl+클릭 내부 선택 · Enter 진입 · Shift+Enter 상위로',
 'Ctrl+G 그룹 · Ctrl+Shift+G 해제 · Ctrl+Alt+M 마스크 · Shift+H/V 좌우/상하 반전',
 'Ctrl+Shift+L 잠금 · Ctrl+Shift+H 숨김 · 레이어 아이콘으로 해제',
 'Alt 가리키기 거리 · Alt 드래그 복제 · Ctrl+D 반복 복제',
 '크기 조절 시 Shift 비율 유지 · Alt 중심 고정',
 'Ctrl+Alt+C / V 속성 복사 및 적용 · Ctrl+Z / Ctrl+Shift+Z 실행 취소 및 복구',
 'Shift+0 100% · Shift+1 전체 · Shift+2 선택 · 0 프레임',
 'Ctrl+\\ 또는 Tab 집중 모드 · Esc 나가기 · Space 드래그 이동',
 'Ctrl+S JSON 백업 · Ctrl+O 열기 · Ctrl+Alt+S 복구 지점 · Ctrl+Shift+E 내보내기',
 '브라우저가 일부 키를 먼저 처리할 때는 상단 검색과 패널을 사용하세요.'
 ].join('\n')))
 on('exitFocus',focusView)
 const hoverBox=new K.Rect({listening:false,visible:false});ui.add(hoverBox)
 for(let panel of [$('left'),$('menu')]){
  panel.addEventListener('mouseover',e=>{
   hoverBox.hide()
   let row=e.target.closest('[data-oid]')
   if(!row||e.buttons)return
   let rects=d.items.filter(t=>row.dataset.gid?t.path.includes(row.dataset.gid):t.id===row.dataset.oid)
    .map(t=>nodes[t.id]).filter(n=>n?.visible()).map(n=>n.getClientRect({relativeTo:layer}))
   if(!rects.length)return
   let x=Math.min(...rects.map(r=>r.x)),y=Math.min(...rects.map(r=>r.y))
   hoverBox.setAttrs({x,y,width:Math.max(...rects.map(r=>r.x+r.width))-x,height:Math.max(...rects.map(r=>r.y+r.height))-y,stroke:prefs.accent,strokeWidth:1/z,visible:true})
  })
  panel.onmouseleave=()=>hoverBox.hide()
 }
 document.addEventListener('pointerdown',()=>hoverBox.hide())
 new MutationObserver(()=>hoverBox.hide()).observe($('left'),{childList:true})
 stage.on('mousemove',e=>{
  if(e.evt.buttons||gesture||draft)return
  hoverId=e.target.id()
  if(e.evt.altKey&&sel.length)showDistances(hoverId);else distanceLines.destroyChildren()
 })
 stage.on('mouseleave',()=>{hoverId=null;distanceLines.destroyChildren()})
 window.addEventListener('keyup',e=>{if(e.key==='Alt')distanceLines.destroyChildren()})
 window.addEventListener('blur',()=>distanceLines.destroyChildren())
 window.addEventListener('keydown',e=>{if(e.key==='Alt'&&hoverId&&sel.length&&!typing())showDistances(hoverId)})
 tr.on('transformstart',()=>{if(scaled)tr.keepRatio(true)})
 document.addEventListener('keydown',e=>{
  if(e.isComposing)return
  if(e.key==='Escape'&&$('menu').hidden===false){$('menu').hidden=true;e.stopPropagation()}
 },true)
}

// Rotation zones sit just outside the four scale handles.
function cornerRotation(){
 const host=$('stage')
 let turn,near=false
 function pointAt(e){
  let rect=host.getBoundingClientRect()
  return {x:e.clientX-rect.left,y:e.clientY-rect.top}
 }
 function zone(e){
  if(!sel.length||quiet||space||tool!=='move'||e.pointerType==='touch'||tr.isTransforming())return false
  const p=pointAt(e),mid=tr.getAbsoluteTransform().point({x:tr.width()/2,y:tr.height()/2})
  for(let name of ['top-left','top-right','bottom-right','bottom-left']){
   let q=tr.findOne('.'+name).getAbsolutePosition(),dx=p.x-q.x,dy=p.y-q.y,dist=Math.hypot(dx,dy)
   if(dist>=9&&dist<=21&&dx*(q.x-mid.x)+dy*(q.y-mid.y)>0)return mid
  }
  return false
 }
 host.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  let center=zone(e);if(!center)return
  let p=pointAt(e)
  turn={center,start:Math.atan2(p.y-center.y,p.x-center.x),x:(center.x-X)/z,y:(center.y-Y)/z,items:list()}
  e.stopPropagation();e.preventDefault();host.setPointerCapture(e.pointerId)
 },true)
 host.addEventListener('pointermove',e=>{
  if(!turn){
   if(e.buttons)return
   if(zone(e)){host.style.cursor='alias';near=true}
   else if(near){host.style.cursor=tool==='move'?'default':'crosshair';near=false}
   return
  }
  let {center,start,x,y,items}=turn,p=pointAt(e)
  let deg=(Math.atan2(p.y-center.y,p.x-center.x)-start)*180/Math.PI
  if(e.shiftKey)deg=Math.round((deg+items[0].angle)/15)*15-items[0].angle
  let a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
  for(let o of items){
   let dx=o.x-x,dy=o.y-y
   nodes[o.id].setAttrs({x:x+dx*c-dy*s,y:y+dx*s+dy*c,rotation:(o.angle+deg)%360})
  }
  measure.hidden=false;measure.textContent=Math.round(nodes[items[0].id].rotation())+'°'
 },true)
 host.addEventListener('lostpointercapture',()=>{if(turn){turn=null;measure.hidden=true;sync();commit()}})
}
let layerQuery=''
function layerSearch(){
 let filter=document.createElement('input')
 filter.type='search';filter.id='layerSearch';filter.placeholder='레이어 검색';filter.setAttribute('aria-label','레이어 검색')
 $('left').before(filter)
 filter.oninput=()=>{layerQuery=filter.value.trim().toLowerCase();left()}
 filter.onkeydown=e=>{if(e.key==='Escape'){filter.value='';layerQuery='';left();filter.blur()}}
}
function selectChild(o){
 let a=list()
 let depth=o.path.findIndex(g=>a.every(t=>t.path.includes(g))&&a.length===d.items.filter(t=>t.path.includes(g)&&!t.hide&&!t.lock).length)
 let next=o.path[depth+1]
 select(depth>=0&&next?d.items.filter(t=>t.path.includes(next)).map(t=>t.id):[o.id],true,true)
}
function setupName(row,o,g){
 const name=row.querySelector('.grow')
 name.onmousedown=e=>{
  if(e.detail<2)return
  e.stopPropagation();e.preventDefault()
  const input=document.createElement('input')
  input.value=g?d.groups[g]||'그룹':o.name
  name.replaceChildren(input);row.draggable=false
  input.onkeydown=ev=>{if(ev.isComposing)return;if(ev.key==='Escape'){input.value='';input.blur()}else if(ev.key==='Enter')input.blur()}
  input.onclick=ev=>ev.stopPropagation()
  input.onblur=()=>{let v=input.value.trim();if(v){if(g)d.groups[g]=v;else o.name=v;commit()}else left()}
  input.focus();input.select()
 }
}
