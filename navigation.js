'use strict'
// Page descriptors keep frame order. Frames are serialized once in doc.frames.
let pages=[],page,views=new Map(),searchType='',searchEverywhere=false,filterMenu=false
function syncPage(){
 if(!page)return
 page.frames=boards;page.current=d.uid;page.color=canvasColor
}
function allFrames(){syncPage();return pages.flatMap(p=>p.frames)}
function documentState(camera=false){
 const frames=allFrames()
 if(camera)views.set(page.id,[X,Y,z])
 return {version:3,title:d.title,active:d.uid,canvasColor,palette,frames,pageId:page.id,
 pages:pages.map(p=>({id:p.id,name:p.name,current:p.current,color:p.color,ids:p.frames.map(f=>f.uid),view:camera?views.get(p.id):undefined}))}
}
function restorePages(v){
 const byId=new Map(boards.map(f=>[f.uid,f]))
 const saved=v.version===3?v.pages:null
 pages=saved?.map(p=>({id:p.id,name:p.name,current:p.current,color:hexColor(p.color)?p.color:'',frames:p.ids.map(id=>byId.get(id))}))||
 [{id:uid(),name:'페이지 1',frames:boards,current:d.uid,color:canvasColor}]
 for(let p of saved||[])if(Array.isArray(p.view)&&p.view.length===3&&p.view.every(Number.isFinite)&&p.view[2]>0)views.set(p.id,p.view)
 page=pages.find(p=>p.id===v.pageId)||pages[0]
 boards=page.frames;d=boards.find(f=>f.uid===page.current)||boards[0];d.title=v.title
 canvasColor=page.color;chromeColors()
}
function validatePages(doc){
 if(doc.version!==3)return
 const ids=new Set(doc.frames.map(f=>f.uid)),keys=new Set()
 if(!Array.isArray(doc.pages)||!doc.pages.length||ids.size!==doc.frames.length)throw Error()
 for(let p of doc.pages){
  if(typeof p.name!=='string'||typeof p.id!=='string'||keys.has(p.id)||!Array.isArray(p.ids)||!p.ids.length)throw Error()
  keys.add(p.id)
  for(let id of p.ids)if(typeof id!=='string'||!ids.delete(id))throw Error()
 }
 if(ids.size)throw Error()
}
function clearNavigation(){
 rangeAnchor=null;lastMarked={};repeat=paintTarget=spacingKey=null;selectedStop=0;sel=[]
 layerQuery='';searchType='';$('layerSearch').value='';$('typeFilter').value='';tab='layers'
}
function switchPage(next,record=false){
 if(next===page)return
 syncPage();views.set(page.id,[X,Y,z])
 let title=d.title;page=next;boards=page.frames;d=boards.find(f=>f.uid===page.current)||boards[0]
 d.title=title;canvasColor=page.color;clearNavigation();setTool('move');chromeColors()
 if(record)commit()
 else{history[pos]=JSON.stringify(state());draw();schedule()}
 $('pageRows').querySelector('.selected')?.scrollIntoView({block:"nearest"})
 if(views.has(page.id)){[X,Y,z]=views.get(page.id);view()}else fitAll()
}
function newPage(source){
 syncPage()
 const frames=source?structuredClone(source.frames):[prep(blank(),0)]
 const active=source?source.frames.findIndex(f=>f.uid===source.current):0
 for(let f of frames){
  f.uid=uid()
  let map=new Map(),groups={}
  for(let t of f.items){
   t.id=uid();t.path=t.path.map(g=>{if(!map.has(g))map.set(g,uid());groups[map.get(g)]=f.groups[g]||'그룹';return map.get(g)});remapMatte(t,map)
  }
  f.groups=groups
 }
 let num=pages.length+1
 while(pages.some(p=>p.name==='페이지 '+num))num++
 let p={id:uid(),name:source?source.name+' 복사본':'페이지 '+num,frames,current:frames[Math.max(0,active)].uid,color:source?source.color:canvasColor}
 pages.splice(pages.indexOf(source||page)+1,0,p);prefs.pagesClosed=false;switchPage(p,true)
}
function deletePage(p){
 if(pages.length<2)return
 ask('페이지 삭제',p.name+' 페이지와 프레임 '+p.frames.length+'개를 삭제할까요?',()=>{
  let i=pages.indexOf(p);pages.splice(i,1)
  if(page===p)switchPage(pages[Math.min(i,pages.length-1)],true);else commit()
 })
}
function inlinePage(p){
 let row=$('pageRows').children[pages.indexOf(p)]
 if(!row)return
 let input=document.createElement('input')
 input.value=p.name;row.replaceChildren(input);row.draggable=false;input.focus();input.select()
 input.onkeydown=e=>{if(e.isComposing)return;if(e.key==='Enter')input.blur();if(e.key==='Escape'){input.value='';input.blur()}}
 input.onblur=()=>{if(input.value.trim())p.name=input.value.trim();commit()}
}
function reorderPage(p,to){
 if(to<0||to>=pages.length)return
 pages.splice(pages.indexOf(p),1);pages.splice(to,0,p);commit()
}
function pageMenu(e,p){
 let i=pages.indexOf(p),entries=[['이름 변경',()=>inlinePage(p)],['페이지 복제',()=>newPage(p)]]
 if(i)entries.push(['위로',()=>reorderPage(p,i-1)])
 if(i<pages.length-1)entries.push(['아래로',()=>reorderPage(p,i+1)])
 if(pages.length>1)entries.push(['페이지 삭제',()=>deletePage(p)])
 context(e,entries)
}
function pagePanel(){
 syncPage()
 const el=$('pageRows'),scroll=el.scrollTop;el.replaceChildren()
 $('togglePages').textContent=(prefs.pagesClosed?'▸ ':'▾ ')+'페이지  '+pages.length+(prefs.pagesClosed?'  ·  '+page.name:'')
 el.hidden=!!prefs.pagesClosed
 for(let p of pages){
  let r=document.createElement('div'),b=document.createElement('button'),menu=document.createElement('button')
  r.className='pageRow'+(p===page?' selected':'');r.draggable=true
  b.textContent=p.name;b.title=p.name;b.onclick=e=>e.detail===2?inlinePage(p):switchPage(p)
  menu.textContent='•••';menu.title='페이지 옵션';menu.onclick=e=>pageMenu(e,p)
  r.oncontextmenu=e=>pageMenu(e,p)
  r.ondragstart=e=>e.dataTransfer.setData('text/page',p.id)
  r.ondragover=e=>{if(e.dataTransfer.types.includes('text/page')){e.preventDefault();r.classList.add('dropIn')}}
  r.ondragleave=()=>r.classList.remove('dropIn')
  r.ondrop=e=>{r.classList.remove('dropIn');let src=pages.find(t=>t.id===e.dataTransfer.getData('text/page'));if(src){e.preventDefault();reorderPage(src,pages.indexOf(p))}}
  r.append(b,menu);el.append(r)
 }
 el.scrollTop=scroll
}
function initNavigation(){
 $('frames').insertAdjacentHTML('beforebegin','<div id="pages"><div class="navHead"><button id="togglePages"></button><button id="addPage" title="새 페이지">＋</button></div><div id="pageRows"></div></div>')
 on('togglePages',()=>{prefs.pagesClosed=!prefs.pagesClosed;remember();pagePanel()})
 on('addPage',()=>newPage())
 $('layerSearch').insertAdjacentHTML('afterend','<div id="navFilters"><select id="typeFilter" aria-label="레이어 유형"><option value="">모든 유형</option><option value="text">텍스트</option><option value="image">이미지</option><option value="mask">마스크</option><option value="shape">도형</option><option value="pen">벡터</option><option value="locked">잠김</option><option value="hidden">숨김</option></select><button id="scopeLayers" title="모든 페이지에서 찾기">전체 페이지</button><button id="collapseTree" title="모두 접기 / 펼치기">⇅</button></div><div id="crumbs"></div>')
 $('typeFilter').onchange=e=>{searchType=e.target.value;left()}
 on('scopeLayers',()=>{searchEverywhere=!searchEverywhere;left()})
 on('collapseTree',()=>{
  let groups=new Set(d.items.flatMap(o=>o.path)),collapse=[...groups].some(g=>!folded.has(g))
  for(let g of groups)collapse?folded.add(g):folded.delete(g)
  left()
 })
 $('layerSearch').onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Escape'){layerQuery=searchType='';$('typeFilter').value='';e.target.value='';left();e.target.blur()}
  if(e.key==='Enter')$('left').querySelector('.jumpResult,.layer')?.click()
 }
 $('left').insertAdjacentHTML('afterend','<div id="treeEnd" hidden>최상위로 이동</div>')
 let end=$('treeEnd')
 end.ondragover=e=>{e.preventDefault();end.classList.add('dropIn')}
 end.ondragleave=()=>end.classList.remove('dropIn')
 end.ondrop=e=>{e.preventDefault();end.classList.remove('dropIn');if(e.dataTransfer.getData('text/layer'))dropLayers([],[],false);end.hidden=true}
 document.addEventListener('dragend',()=>{end.hidden=true;clearDrop()})
}

function matchesLayer(f,o){
 let match=!searchType||o.kind===searchType||searchType==='mask'&&(o.mask||o.matte)||searchType==='locked'&&o.lock||searchType==='hidden'&&o.hide||searchType==='shape'&&['rect','ellipse','line','arrow','star','polygon'].includes(o.kind)
 return match&&(!layerQuery||[o.name,o.kind==='text'?o.text:'',...o.path.map(g=>f.groups[g])].join(' ').toLowerCase().includes(layerQuery))
}
function breadcrumb(){
 let box=$('crumbs');box.replaceChildren()
 let a=list(),o=a.at(-1)
 function part(name,fn){let b=document.createElement('button');b.textContent=name;b.title=name;b.onclick=fn;box.append(b)}
 part(d.name,()=>{select([]);fit()})
 if(o){
  for(let g of o.path)if(a.every(t=>t.path.includes(g)))part(d.groups[g]||'그룹',()=>select(d.items.filter(t=>t.path.includes(g)).map(t=>t.id),true,true))
  if(a.length===1)part(o.name,fitSelected)
  else part(a.length+'개 선택',batchRename)
 }
 box.scrollLeft=box.scrollWidth
}
function showTree(el){
 breadcrumb()
 $('scopeLayers').classList.toggle('selected',searchEverywhere)
 if(searchEverywhere&&(layerQuery||searchType)){
  syncPage()
  for(let p of pages)for(let f of p.frames)for(let t of f.items.slice().reverse()){
   if(!matchesLayer(f,t))continue
   let b=document.createElement('button');b.className='jumpResult'
   b.innerHTML='<small>'+esc(p.name+' / '+f.name)+'</small><span>'+esc(t.name)+'</span>'
   b.onclick=()=>{
    switchPage(p);clearNavigation();if(f!==d)activate(f,true)
    t.path.forEach(g=>folded.delete(g));select([t.id],true,true)
    if(sel.length)fitSelected()
    else{fit();say(t.hide?'숨김 레이어입니다':'잠긴 레이어입니다');let row=Array.from($('left').children).find(r=>r.dataset.oid===t.id&&!r.dataset.gid);if(row){row.classList.add('dropIn');row.scrollIntoView({block:'nearest'})}}
   }
   el.append(b)
  }
 }else branch(el,d.items.filter(o=>matchesLayer(d,o)))
 if(!el.children.length)el.innerHTML='<div class="empty"><small>'+(layerQuery||searchType?'검색 결과 없음':'이미지를 끌어 놓거나<br>아래 도구로 그려 보세요.')+'</small></div>'
}
function clearDrop(){
 for(let b of $('left').querySelectorAll('.dropIn,.dropAbove,.dropBelow'))b.classList.remove('dropIn','dropAbove','dropBelow')
}
function bindTreeDrop(row,o,g,depth,ids){
 row.dataset.gid=g||''
 row.ondragstart=e=>{
  dragId=sel.includes(o.id)?[...new Set([...sel,...ids])]:ids
  e.dataTransfer.setData('text/layer',o.id);$('treeEnd').hidden=false
 }
 function zone(e){
  let r=row.getBoundingClientRect(),y=(e.clientY-r.top)/r.height
  return g&&y>.23&&y<.77?'dropIn':y<.5?'dropAbove':'dropBelow'
 }
 row.ondragover=e=>{
  if(!e.dataTransfer.types.includes('text/layer'))return
  e.preventDefault();clearDrop()
  if(!ids.every(id=>dragId.includes(id)))row.classList.add(zone(e))
 }
 row.ondragleave=e=>{if(!row.contains(e.relatedTarget))clearDrop()}
 row.ondrop=e=>{
  e.preventDefault();clearDrop();$('treeEnd').hidden=true
  if(!e.dataTransfer.getData('text/layer'))return
  let where=zone(e)
  dropLayers(ids,o.path.slice(0,depth+(where==='dropIn'?1:0)),where!=='dropBelow')
 }
}
function dropLayers(ids,path,above){
 if(!dragId)return
 let moved=d.items.filter(t=>dragId.includes(t.id)),rest=d.items.filter(t=>!dragId.includes(t.id))
 if(!moved.length)return
 let indices=rest.map((o,i)=>ids.includes(o.id)?i:-1).filter(i=>i>=0)
 if(ids.length&&!indices.length)return
 let index=!ids.length?0:above?Math.max(...indices)+1:Math.min(...indices)
 for(let t of moved){
  let intact=t.path.filter(g=>!rest.some(r=>r.path.includes(g)))
  t.path=[...path,...intact.filter(g=>!path.includes(g))]
 }
 rest.splice(index,0,...moved);d.items=rest;path.forEach(g=>folded.delete(g));sel=moved.filter(o=>!o.hide&&!o.lock).map(o=>o.id);commit()
}
function batchRename(){
 const items=list().reverse()
 if(items.length<2)return renameSelection()
 const dlg=document.createElement('dialog');dlg.id='batchNames'
 dlg.innerHTML='<h3>레이어 이름 일괄 변경</h3><label>이름 규칙<input id="renamePattern" maxlength="150" value="{name} {nn}"></label><p class="hint">{name} 기존 이름 · {n} 번호 · {nn} 두 자리 번호</p><div id="renamePreview"></div>'+row(btn('cancelNames','취소'),btn('applyNames','변경'))
 document.body.append(dlg)
 let labels=[]
 function update(){
  labels=items.map((o,i)=>$('renamePattern').value.replace(/\{(name|nn|n)\}/g,(_,k)=>k==='name'?o.name:String(i+1).padStart(k.length,'0')).trim())
  $('renamePreview').textContent=labels.join('\n');$('applyNames').disabled=labels.some(v=>!v)
 }
 $('renamePattern').oninput=update;update()
 $('renamePattern').onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')$('applyNames').click()}
 on('cancelNames',()=>dlg.close())
 on('applyNames',()=>{items.forEach((t,i)=>t.name=labels[i]);dlg.close();commit()})
 dlg.onclose=()=>dlg.remove();dlg.showModal();$('renamePattern').select()
}
function actionSearch(entries){
 const dlg=$('commands'),input=$('query'),result=$('matches')
 const aliases={'복제':'duplicate copy','삭제':'delete remove','이름':'rename','그룹':'group','페이지':'page','프레임':'frame','정렬':'align','스포이드':'eyedropper','내보내기':'png export','눈금자':'rulers','환경설정':'settings theme 테마','잠금':'lock','마스크':'mask clip','숨기기':'hide','선택':'selection','색상':'color palette','저장':'save json','도움말':'shortcuts 단축키','간격':'spacing tidy','이미지':'photo image','자르기':'crop 크롭','검색':'search find','실행 취소':'undo','다시 실행':'redo','스타일':'style','속성':'properties'}
 entries.push(['새 페이지',()=>newPage()],['현재 페이지 복제',()=>newPage(page)],['새 프레임',()=>addBoard()],['레이어 검색 Ctrl+F',findLayers],['JSON 저장 Ctrl+S',save],['프로젝트 열기',()=>$('library').click()] )
 if(pos>0)entries.push(['실행 취소 Ctrl+Z',()=>undo(-1)])
 if(pos<history.length-1)entries.push(['다시 실행 Ctrl+Shift+Z',()=>undo(1)])
 if(sel.length>1)entries.unshift(['이름 일괄 변경',batchRename],['간격 정리',()=>arrange(mainAxis())],['왼쪽 정렬',()=>align(0)],['가로 가운데 정렬',()=>align(1)],['오른쪽 정렬',()=>align(2)])
 let buttons=[],index=0
 function highlight(n){
  if(!buttons.length)return
  index=(n+buttons.length)%buttons.length
  buttons.forEach((b,i)=>{b.classList.toggle('chosen',i===index);b.setAttribute('aria-selected',String(i===index))})
  buttons[index].scrollIntoView({block:'nearest'});input.setAttribute('aria-activedescendant',buttons[index].id)
 }
 function search(){
  let recent=prefs.recentActions||[],q=input.value.trim().toLowerCase()
  buttons=[];result.replaceChildren()
  let found=entries.filter(([label])=>{
   let text=label.toLowerCase()+' '+Object.entries(aliases).filter(([k])=>label.includes(k)).map(([,v])=>v).join(' ')
   return q.split(/\s+/).every(w=>text.includes(w))
  })
  if(!q)found.sort((a,b)=>(recent.indexOf(a[0])+1||999)-(recent.indexOf(b[0])+1||999))
  for(let [label,run] of found){
   let b=document.createElement('button');b.id='action'+buttons.length;b.setAttribute('role','option')
   b.textContent=label
   if(!q&&recent.includes(label))b.className='recentCmd'
   b.onclick=()=>{prefs.recentActions=[label,...recent.filter(l=>l!==label)].slice(0,6);remember();dlg.close();run()}
   b.onmousemove=()=>{if(buttons[index]!==b)highlight(buttons.indexOf(b))}
   buttons.push(b);result.append(b)
  }
  if(!buttons.length)result.textContent='일치하는 명령이 없어요'
  else highlight(0)
 }
 input.value='';input.oninput=search
 input.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Enter'){e.preventDefault();e.stopPropagation();buttons[index]?.click()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();highlight(index+(e.key==='ArrowDown'?1:-1))}
 }
 result.setAttribute('role','listbox');input.setAttribute('role','combobox');input.setAttribute('aria-controls','matches');input.setAttribute('aria-expanded','true')
 dlg.showModal();search();input.focus()
}
function findLayers(){
 if(document.body.classList.contains('focusView'))focusView()
 document.body.classList.remove('hideL','compact')
 if(narrow.matches)document.body.classList.add('hideR')
 tab='layers';left();$('layerSearch').focus();$('layerSearch').select()
}
