'use strict'
const fontCatalog=new Set(['Malgun Gothic','맑은 고딕','Batang','Gulim','Gungsuh','Dotum','Apple SD Gothic Neo','AppleGothic','Pretendard','Noto Sans KR','Noto Serif KR','NanumGothic','NanumMyeongjo','Arial','Arial Black','Georgia','Impact','Times New Roman','Consolas','Courier New','Segoe UI','Verdana','Tahoma','Helvetica','Trebuchet MS','Garamond','Cambria','Calibri'])
const fontStatus=new Map(),probe=document.createElement('canvas').getContext('2d')
let fontPreview=''
function availableFont(name){
 if(!fontStatus.has(name)){
  const width=f=>{probe.font='64px '+f;return probe.measureText('한글 AaMWi일곱 0123').width}
  fontStatus.set(name,['monospace','serif','sans-serif'].some(base=>width(JSON.stringify(name)+','+base)!==width(base)))
 }
 return fontStatus.get(name)
}
function usedFonts(){
 let map=new Map()
 function add(obj,key){
  const name=obj[key]
  if(!name||typeof name!=='string')return
  if(!map.has(name))map.set(name,[])
  map.get(name).push([obj,key])
 }
 for(let f of allFrames())for(let t of f.items)if(t.kind==='text'){
  add(t,'font')
  for(let m of Object.values(t.marks||{}))if(m)add(m,'family')
 }
 return map
}
function fontPicker(){
 const targets=list().filter(t=>t.kind==='text'),used=usedFonts()
 let fav=new Set(prefs.fontStars||[]),recent=prefs.lastFonts||[]
 const dlg=document.createElement('dialog')
 dlg.id='fontPicker'
 dlg.innerHTML='<div class="row"><strong>글꼴</strong><button id="localList">설치 글꼴 불러오기</button><button id="fontClose" aria-label="닫기">×</button></div><select id="fontTarget" aria-label="글꼴 적용 범위"></select><input id="fontSearch" type="search" placeholder="글꼴 검색 또는 이름 입력" aria-label="글꼴 검색"><div class="row" id="fontTabs"></div><div id="families"></div><small id="fontNote">가리켜 미리보기 · 클릭하여 적용</small>'
 document.body.append(dlg)
 let scope=$('fontTarget'),input=$('fontSearch'),box=$('families'),tabIndex=0,index=-1,rows=[]
 if(targets.length)scope.add(new Option('선택한 문자 '+targets.length+'개 · 기본 글꼴',''))
 for(let name of used.keys())scope.add(new Option('문서 전체 교체 · '+name+(availableFont(name)?'':' (확인 필요)'),name))
 if(!scope.length){dlg.remove();return say('텍스트 레이어를 먼저 추가하세요')}
 function stop(){if(fontPreview){fontPreview='';render()}}
 function close(){stop();dlg.close();dlg.remove()}
 dlg.oncancel=e=>{e.preventDefault();close()}
 dlg.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){e.stopPropagation();e.preventDefault();close()}}
 on('fontClose',close)
 function apply(name){
  const old=scope.value
  close()
  if(old){for(let [obj,k] of used.get(old))obj[k]=name}
  else for(let t of targets)t.font=name
  prefs.lastFonts=[name,...recent.filter(n=>n!==name)].slice(0,8);remember();commit()
 }
 function highlight(i){
  if(!rows.length)return
  index=(i+rows.length)%rows.length
  rows.forEach((r,j)=>r.classList.toggle('highlight',j===index))
  let r=rows[index];r.scrollIntoView({block:'nearest'})
  if(!scope.value&&fontPreview!==r.dataset.family){fontPreview=r.dataset.family;render()}
 }
 function refresh(){
  stop();box.replaceChildren();rows=[];index=-1
  let query=input.value.trim(),names=new Set([...recent,...fav,...used.keys(),...fontCatalog])
  if(query&&availableFont(query)&&![...names].some(n=>n.toLowerCase()===query.toLowerCase()))names.add(query)
  let pool=[names,fav,used.keys(),recent][tabIndex]
  for(let name of pool){
   if(!name.toLowerCase().includes(query.toLowerCase()))continue
   let ok=availableFont(name)
   if(!ok&&!used.has(name)&&!fav.has(name))continue
   let r=document.createElement('div'),b=document.createElement('button'),star=document.createElement('button')
   r.dataset.family=name;r.className='family'
   b.textContent=name+(ok?'':' · 확인 필요');b.title=name;b.style.fontFamily=JSON.stringify(name);b.disabled=!ok
   b.onclick=()=>apply(name)
   if(ok){let i=rows.push(r)-1;b.onmouseenter=()=>highlight(i)}
   star.textContent=fav.has(name)?'★':'☆';star.setAttribute('aria-label',name+' 즐겨찾기')
   star.onclick=()=>{fav.has(name)?fav.delete(name):fav.add(name);prefs.fontStars=[...fav];remember();refresh()}
   r.append(b,star);box.append(r)
  }
  if(!box.children.length)box.textContent='표시할 글꼴이 없어요.'
  $('fontNote').textContent=scope.value?'선택 시 모든 페이지의 해당 글꼴을 교체합니다. 숨김·잠금과 부분 서식 포함.':'가리켜 미리보기 · 클릭하여 적용 · 부분 서식 유지'
 }
 ;['전체','즐겨찾기','문서','최근'].forEach((title,i)=>{
  let b=document.createElement('button');b.textContent=title
  b.onclick=()=>{tabIndex=i;for(let t of $('fontTabs').children)t.classList.toggle('active',t===b);refresh();input.focus()}
  $('fontTabs').append(b)
 })
 box.onmouseleave=stop;scope.onchange=input.oninput=refresh
 input.onkeydown=e=>{
  if(e.isComposing)return
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();highlight(index<0?0:index+(e.key==='ArrowDown'?1:-1))}
  if(e.key==='Enter'){e.stopPropagation();e.preventDefault();rows[Math.max(0,index)]?.firstChild.click()}
 }
 on('localList',async()=>{
  try{
   const fonts=await window.queryLocalFonts()
   for(let f of fonts){fontCatalog.add(f.family);fontStatus.set(f.family,true)}
   if(dlg.open)refresh()
  }catch{if(dlg.open)$('fontNote').textContent='목록 접근 불가 · 설치한 글꼴 이름을 직접 입력하세요.'}
 })
 $('localList').hidden=!window.queryLocalFonts
 dlg.showModal();$('fontTabs').firstChild.click()
}
function reusePanel(a){
 let texts=a.filter(t=>t.kind==='text')
 if(texts.length){
  let b=document.createElement('button');b.id='browseFonts'
  let names=new Set(texts.map(t=>t.font))
  b.textContent=(names.size===1?texts[0].font:'혼합 글꼴')+'  ▾';b.title='글꼴 검색 및 미리보기'
  if($('fontRow')){$('f-font').hidden=true;$('fontRow').prepend(b)}
  else $('props').prepend(b)
  b.onclick=fontPicker
  for(let t of texts)for(let m of Object.values(t.marks||{}))if(m?.family)names.add(m.family)
  let missing=[...names].filter(n=>!availableFont(n))
  if(missing.length){
   let note=document.createElement('button');note.id='fontWarning';note.textContent='⚠ 설치 확인 필요 · '+missing.join(', ')
   note.title='대체 글꼴로 보일 수 있습니다. 원래 이름은 유지됩니다.'
   note.onclick=fontPicker;($('fontRow')||b).after(note)
  }
 }
 if(!a.length)return
 let b=document.createElement('button');b.id='styleOptions';b.textContent='스타일 항목 선택…';b.onclick=styleOptions
 $('pasteStyle').parentElement.after(b)
}
function styleOptions(){
 const styleParts=[
 ['채우기','fill gradient endColor direction radial axis fillAlpha endAlpha stops'],
 ['선','stroke sw strokeMode dashSize dashGap'],
 ['모서리','radius corners'],['불투명도 · 혼합','alpha blend'],
 ['그림자','shadow shade softness offsetX offsetY shadeAlpha'],
 ['문자',typeStyle.filter(k=>k!=='fx').join(' '),'text'],['텍스트 효과','fx','text'],['사진 보정',photoStyle.join(' '),'image']
]
 let a=list(),source=a.at(-1)
 if(!source)return
 let dlg=document.createElement('dialog');dlg.id='styleOptionsDialog'
 dlg.innerHTML='<h3>스타일 항목 선택</h3><p id="styleSource"></p><div id="styleChecks"></div><div class="row"><button id="styleClose">취소</button><button id="copyParts">선택 복사</button><button id="pasteParts">선택 적용</button></div>'
 document.body.append(dlg)
 $('styleSource').textContent='복사 원본 · '+source.name+' / 클립보드 · '+(styleClip?.name||'비어 있음')
 let checks=styleParts.map(([label,keys,kind])=>{
  let l=document.createElement('label'),c=document.createElement('input');c.type='checkbox'
  c.disabled=!!kind&&!a.some(t=>t.kind===kind)
  c.checked=!c.disabled&&(!styleClip||keys.split(' ').some(k=>styleClip.keys.includes(k)))
  l.append(c,label);$('styleChecks').append(l);return c
 })
 function selected(copy){
  return styleParts.flatMap(([,keys,kind],i)=>checks[i].checked&&(!kind||kind===(copy?source:styleClip?.kind))?keys.split(' ').filter(k=>copy||styleClip.keys.includes(k)):[])
 }
 function update(){$('copyParts').disabled=!selected(true).length;$('pasteParts').disabled=!styleClip||!selected(false).length}
 dlg.onchange=update;update()
 on('styleClose',()=>dlg.close())
 for(let copy of [true,false])on(copy?'copyParts':'pasteParts',()=>{dlg.close();styles(copy,selected(copy))})
 dlg.onclose=()=>dlg.remove();dlg.showModal()
}
