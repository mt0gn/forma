'use strict'
let chosenFrame=null,trashView=false
function frameOutline(){
 layer.findOne('.frameBorder')?.setAttrs({stroke:prefs.border&&!quiet?'#94949477':undefined,strokeWidth:1/z})
 $('frames').querySelector('.picked')?.classList.remove('picked')
}
function pickFrame(f,focus=false){
 setTool('move');chosenFrame=f;activate(f,focus)
}
function deleteFrame(f){
 if(boards.length===1)return say('페이지에는 프레임이 하나 이상 필요해요')
 ask('프레임 삭제',f.name+' 및 내부 레이어 '+f.items.length+'개를 삭제할까요?',()=>{
  let i=boards.indexOf(f);if(i<0)return
  boards.splice(i,1);chosenFrame=null
  if(f===d)activate(boards[Math.min(i,boards.length-1)],true)
  commit()
 })
}
function duplicateFrame(f){
 if(f!==d)activate(f)
 addBoard(undefined,undefined,undefined,undefined,true);pickFrame(d)
}
function frameMenu(e,f){
 let i=boards.indexOf(f)
 function moveTo(n){boards.splice(i,1);boards.splice(n,0,f);commit()}
 let entries=[['이름 변경　Ctrl+R',()=>rename(f)],['복제　Ctrl+D',()=>duplicateFrame(f)]]
 if(i)entries.push(['위로 이동',()=>moveTo(i-1)])
 if(i<boards.length-1)entries.push(['아래로 이동',()=>moveTo(i+1)])
 entries.push(['삭제　Del',()=>deleteFrame(f)])
 context(e,entries)
}
function frameButtons(b,f){
 const wrap=document.createElement('div'),more=document.createElement('button')
 wrap.className='frameLine'+(chosenFrame===f?' picked':'')
 b.onclick=e=>e.detail===2?rename(f):pickFrame(f,true);b.ondblclick=null
 wrap.oncontextmenu=e=>frameMenu(e,f)
 more.textContent='•••';more.title='프레임 옵션';more.onclick=e=>frameMenu(e,f)
 wrap.append(b,more);$('frames').append(wrap)
}
function libraryRows(entries){
 let box=$('projects')
 box.replaceChildren()
 const tab=document.createElement('button')
 tab.textContent=trashView?'← 프로젝트':'휴지통 ('+entries.filter(([,v])=>v.trash).length+')'
 tab.onclick=()=>{trashView=!trashView;libraryRows(entries)}
 box.append(tab)
 function refresh(){if($('shelf').open)openLibrary(trashView)}
 function change(key,op){
  const tx=db.transaction(['works','files','meta'],'readwrite'),works=tx.objectStore('works'),files=tx.objectStore('files'),req=works.get(key)
  tx.onabort=()=>ask('처리 실패','저장 공간을 확인하세요. 원본은 유지됩니다.')
  req.onsuccess=()=>{
   let v=req.result
   if(!v||!!v.trash!==trashView){tx.oncomplete=refresh;return}
   if(op==='copy'){
    let next=uid();v.doc.title+=' 복사본';v.time=Date.now();works.add(v,next)
    for(let id of v.assets){let r=files.get(key+':'+id);r.onsuccess=()=>{if(!r.result)return tx.abort();files.add(r.result,next+':'+id)}}
   }else if(op==='purge'){
    works.delete(key);tx.objectStore('meta').delete(checkpointKey(key));for(let id of v.assets)files.delete(key+':'+id)
   }else{
    if(op==='trash'||op==='restore')v.trash=op==='trash'
    else v.doc.title=op.title
    v.time=Date.now();works.put(v,key)
    if(op==='trash'&&key===projectId)tx.objectStore('meta').delete('last')
   }
   tx.oncomplete=()=>{
    if(key===projectId&&op==='trash')init(blank())
    if(key===projectId&&op.title){d.title=op.title;commit()}
    refresh()
   }
  }
 }
 for(let [key,v] of entries.sort((a,b)=>b[1].time-a[1].time)){
  if(!!v.trash!==trashView)continue
  let row=document.createElement('div'),open=document.createElement('button'),menu=document.createElement('button'),opts=document.createElement('div')
  row.className='workLine';opts.className='workActions';opts.hidden=true
  open.textContent=(key===projectId?'● ':'')+v.doc.title
  let info=document.createElement('small');info.textContent=(v.doc.pages?.length||1)+'개 페이지 · '+v.doc.frames.length+'개 프레임 · '+new Date(v.time).toLocaleString()
  open.append(info);open.disabled=trashView
  open.onclick=async()=>{try{if(await resume(key))$('shelf').close()}catch{ask('열기 실패','도안을 불러오지 못했어요.')}}
  menu.textContent='•••';menu.title='프로젝트 옵션'
  menu.onclick=()=>{let hidden=opts.hidden;for(let t of box.querySelectorAll('.workActions'))t.hidden=true;opts.hidden=!hidden}
  row.oncontextmenu=e=>{e.preventDefault();menu.click()}
  function option(label,fn){let b=document.createElement('button');b.textContent=label;b.onclick=fn;opts.append(b)}
  if(trashView){
   option('복원',()=>change(key,'restore'))
   option('영구 삭제',()=>ask('영구 삭제',v.doc.title+' 및 저장된 이미지를 영구 삭제할까요? 복구할 수 없습니다.',()=>change(key,'purge')))
  }else{
   option('이름 변경',()=>{let title=prompt('프로젝트 이름',v.doc.title)?.trim();if(title)change(key,{title})})
   option('복제',()=>change(key,'copy'))
   option('복구 지점',()=>versions(key))
   option('휴지통으로',()=>ask('휴지통으로 이동',v.doc.title+'을 휴지통으로 옮길까요?',()=>change(key,'trash')))
  }
  row.append(open,menu);box.append(row,opts)
 }
 if(box.children.length===1)box.append(trashView?'휴지통이 비어 있어요.':'저장된 도안이 없어요.')
 if(!$('shelf').open)$('shelf').showModal()
}
function openLibrary(trash=false){
 if(!db)return say('브라우저 저장소를 사용할 수 없어요')
 flush()
 let entries=[],req=db.transaction('works').objectStore('works').openCursor()
 req.onsuccess=()=>{
  const c=req.result
  if(c){entries.push([c.key,c.value]);c.continue();return}
  if(pending)return say('기기 저장 실패 · 먼저 JSON으로 백업하세요')
  trashView=trash;libraryRows(entries)
 }
}

function previewCopy(o,state){
 const index=d.items.indexOf(o)
 if(index<0)return
 const temp={...o,...state}
 measureType(temp)
 const original=d.items
 if(o.flow)d.items=d.items.map(t=>t.flow?{...t,flow:{...t.flow}}:t)
 d.items[index]=temp
 try{
  if(o.flow){temp.flow={...o.flow};applyFlows()}
  render()
  const n=nodes[o.id]
  if($('boxW'))$('boxW').value=round(n.width())
  if($('boxH'))$('boxH').value=round(n.height())
  if($('edit')&&$('f-text'))$('f-text').value=temp.text
 }finally{d.items=original;d.items[index]=o}
}
function textProps(o){
 return {text:o.casing==='upper'?o.text.toUpperCase():o.casing==='lower'?o.text.toLowerCase():o.text,textDecoration:o.decoration||'',fontSize:o.fs,fontFamily:o.font,fontStyle:(o.bold?'bold ':'')+(o.italic?'italic':'normal'),align:o.align,lineHeight:o.lh,letterSpacing:o.spacing,wrap:o.wrapping||'word'}
}
function measureType(o){
 if(o.kind!=='text'||!o.boxMode||o.boxMode==='fixed')return
 let auto=o.boxMode==='width'
 if(customType(o)){
  if(auto)o.w=typeLayout({...o,w:1e9}).natural
  o.h=typeLayout(o).height
 }else{
  let n=new K.Text({...textProps(o),width:auto?'auto':o.w})
  if(auto)o.w=Math.max(1,Math.ceil(n.width()*100)/100)
  o.h=n.height();n.destroy()
 }
}
function resizeType(n,o){
 n.on('transformstart',()=>n.setAttr('nextMode',null))
 n.on('transform',()=>{
  const anchor=tr.getActiveAnchor()
  if(scaled||!anchor||anchor==='rotater')return
  const mode=anchor.startsWith('middle')?'height':'fixed'
  n.setAttr('nextMode',mode)
  const w=Math.max(1,n.width()*n.scaleX()),h=Math.max(1,n.height()*n.scaleY())
  const temp={...o,w,h,boxMode:mode}
  n.setAttrs({scaleX:1,scaleY:1,width:w,height:mode==='fixed'?h:'auto'})
  if(customType(o)){
   let fresh=typeNode(temp,{width:w,height:h})
   n.height(fresh.height())
   if(!o.fx?.some(f=>f.on&&f.opacity))n.sceneFunc(fresh.sceneFunc())
   fresh.destroy()
  }
 })
}
function typeControls(o){
 let host=document.createElement('div')
 host.id='typeControls'
 host.innerHTML='<div class="row"><select id="boxMode" aria-label="텍스트 박스 크기"><option value="width">자동 너비</option><option value="height">자동 높이</option><option value="fixed">고정 크기</option></select><button id="fitType">글자에 맞춤</button></div><div class="row"><label>W<input type="number" min="1" id="boxW"></label><label>H<input type="number" min="1" id="boxH"></label></div>'
 $('fontRow').before(host)
 if(o.boxMode==='fixed'){
  host.insertAdjacentHTML('beforeend','<select id="verticalText" aria-label="박스 안 세로 정렬"><option value="top">위쪽 맞춤</option><option value="middle">세로 가운데</option><option value="bottom">아래쪽 맞춤</option></select>')
  $('verticalText').value=o.verticalAlign||'top'
  $('verticalText').onchange=e=>patch('verticalAlign',e.target.value)
 }
 const n=nodes[o.id]
 $('boxMode').value=o.boxMode||'height'
 $('boxW').value=round(n.width());$('boxH').value=round(n.height())
 $('boxMode').onchange=e=>{o.h=n.height();o.boxMode=e.target.value;commit()}
 $('fitType').onclick=()=>{o.boxMode='width';commit()}
 $('boxW').onchange=e=>patch('w',limit(+e.target.value,1,24000))
 $('boxH').onchange=e=>{o.h=limit(+e.target.value,1,24000);o.boxMode='fixed';commit()}
}
