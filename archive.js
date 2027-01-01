'use strict'
// Checkpoints reference immutable image IDs in the project's files store.
// A restore copies its assets atomically to a separate project.
function checkpointKey(key){return 'checkpoints:'+key}
function formatBytes(n){
 return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'
}
function versions(key=projectId){
 if(!db)return say('브라우저 저장소를 사용할 수 없어요')
 const current=key===projectId
 if(current){schedule();flush()}
 const win=document.createElement('dialog')
 win.id='versions'
 win.innerHTML='<div class="vHead"><strong>복구 지점</strong><button aria-label="닫기">×</button></div><div class="checkpointBar"><input maxlength="80" placeholder="복구 지점 이름" aria-label="복구 지점 이름"><button class="primary">저장</button></div><small>이 브라우저에 저장됩니다. 복원하면 현재본을 유지하고 새 프로젝트를 엽니다.</small><div class="versionRows"></div><small role="status"></small>'
 const close=win.querySelector('button'),input=win.querySelector('input'),save=win.querySelector('.primary'),rows=win.querySelector('.versionRows'),note=win.lastChild
 document.body.append(win);win.onclose=()=>win.remove();close.onclick=()=>win.close()
 win.showModal()
 let busy=false
 function lock(value){
  busy=value;for(let b of win.querySelectorAll('button,input'))b.disabled=value
 }
 win.oncancel=e=>{if(busy)e.preventDefault()}
 function change(op,id){
  if(busy)return
  lock(true);note.textContent='처리 중…'
  const tx=db.transaction(['meta','works','files'],'readwrite'),meta=tx.objectStore('meta'),works=tx.objectStore('works'),files=tx.objectStore('files')
  let target,points=[],row
  tx.onabort=()=>{lock(false);note.textContent='저장 공간 또는 원본을 확인하세요. 변경을 취소했어요.'}
  const request=works.get(key)
  request.onsuccess=()=>{
   row=request.result
   if(!row||row.trash||pending){tx.abort();return}
   const r=meta.get(checkpointKey(key))
   r.onsuccess=()=>{
    points=r.result||[]
    if(op==='list')return
    if(op==='save'){
     points.unshift({id:uid(),name:input.value.trim()||new Date().toLocaleString(),time:Date.now(),row})
    }else if(op==='remove')points=points.filter(p=>p.id!==id)
    else{
     const point=points.find(p=>p.id===id)
     if(!point){tx.abort();return}
     target=uid()
     const copy={...point.row,time:Date.now(),doc:{...point.row.doc,title:point.row.doc.title+' · 복원본'}}
     works.add(copy,target)
     for(let asset of copy.assets){
      const file=files.get(key+':'+asset)
      file.onsuccess=()=>{if(!file.result)return tx.abort();files.add(file.result,target+':'+asset)}
     }
     return
    }
    meta.put(points,checkpointKey(key))
   }
  }
  tx.oncomplete=async()=>{
   if(target){
    try{if(!await resume(target))throw Error();win.close();$('shelf').close();say('복원본을 열었어요. 원본은 프로젝트 목록에 있어요.')}
    catch{lock(false);note.textContent='복원본을 열지 못했어요.'}
    return
   }
   lock(false);input.value='';rows.replaceChildren()
   win.querySelector('strong').textContent='복구 지점 · '+row.doc.title
   for(let point of points){
    const line=document.createElement('div')
    line.innerHTML='<div><b></b><small></small></div><button>복원</button><button aria-label="복구 지점 삭제">삭제</button>'
    line.querySelector('b').textContent=point.name
    line.querySelector('small').textContent=new Date(point.time).toLocaleString()+' · '+point.row.doc.frames.length+'개 프레임'
    line.children[1].onclick=()=>ask('복원본 만들기',point.name+' 시점을 새 프로젝트로 열까요?',()=>change('restore',point.id))
    line.children[2].onclick=()=>ask('복구 지점 삭제',point.name+' 지점을 삭제할까요? 현재 작업은 유지됩니다.',()=>change('remove',point.id))
    rows.append(line)
   }
   note.textContent=points.length?'복구 지점 '+points.length+'개 · 문서 데이터 '+formatBytes(new Blob([JSON.stringify(points)]).size)+' (이미지 공유)':'아직 저장한 복구 지점이 없어요.'
  }
 }
 input.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')save.click()}
 save.onclick=()=>change('save')
 change('list')
}

// ZIP32 stored entries: PNG data is already compressed.
function zipFiles(entries){
 const table=Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0)
  return i
 })
 const parts=[],records=[]
 let offset=0,size=0
 const u16=n=>[n&255,(n>>>8)&255],u32=n=>[...u16(n),...u16(n>>>16)]
 for(let {name,data} of entries){
  const filename=new TextEncoder().encode(name)
  let crc=-1
  for(let byte of data)crc=(crc>>>8)^table[(crc^byte)&255]
  const common=[...u16(20),...u16(2048),0,0,0,0,33,0,...u32(~crc),...u32(data.length),...u32(data.length),...u16(filename.length),0,0]
  let header=Uint8Array.from([80,75,3,4,...common,...filename])
  let record=Uint8Array.from([80,75,1,2,20,0,...common,...Array(10).fill(0),...u32(offset),...filename])
  parts.push(header,data);records.push(record)
  offset+=header.length+data.length;size+=record.length
 }
 const count=u16(entries.length)
 return new Blob([...parts,...records,Uint8Array.from([80,75,5,6,0,0,0,0,...count,...count,...u32(size),...u32(offset),0,0])],{type:'application/zip'})
}
function selectedArea(){
 const boxes=list().map(fxBounds)
 if(!boxes.length)return null
 const x=Math.floor(Math.min(...boxes.map(b=>b.x))),y=Math.floor(Math.min(...boxes.map(b=>b.y)))
 return {x,y,w:Math.ceil(Math.max(...boxes.map(b=>b.x+b.width)))-x,h:Math.ceil(Math.max(...boxes.map(b=>b.y+b.height)))-y,items:selectionWithMasks(),transparent:true,name:'선택 영역'}
}
function openOutput(){
 const dlg=$('output'),options=$('frameChoices')
 options.replaceChildren()
 $('scopePNG').value='frame';$('scopePNG').options[1].disabled=!sel.length
 for(let page of pages)for(let f of page.frames){
  let label=document.createElement('label'),c=document.createElement('input')
  c.type='checkbox';c.checked=boards.includes(f);c.frame=f
  label.append(c,page.name+' / '+f.name+' · '+f.w+' × '+f.h);options.append(label)
 }
 $('projectBytes').textContent='편집용 JSON 약 '+formatBytes(new Blob([JSON.stringify(pack())]).size)
 $('splitPNG').checked=false;dlg.showModal();outputInfo()
}
function outputPlan(){
 const mode=$('scopePNG').value,r=+$('factor').value
 const targets=mode==='selection'?[selectedArea()]:mode==='many'?[...$('frameChoices').querySelectorAll('input:checked')].map(c=>c.frame):[d]
 if(!targets.length||!targets[0])throw Error('내보낼 대상을 선택하세요.')
 let limitH=$('splitPNG').checked?Number($('sliceHeight').value):Infinity
 if(limitH!==Infinity&&(!Number.isInteger(limitH)||limitH<1||limitH>32000))throw Error('분할 높이를 1~32,000px로 설정하세요.')
 let count=0,peak=0
 let jobs=targets.map(f=>{
  const w=Math.max(1,Math.round(f.w*r)),h=Math.max(1,Math.round(f.h*r)),step=Math.min(limitH,h),pieces=Math.ceil(h/step)
  if(w>32000||step>32000||w*step>65000000)throw Error('출력 크기가 커요. 배율이나 분할 높이를 줄이세요.')
  count+=pieces;peak=Math.max(peak,w*step*4)
  return {f,w,h,step,pieces}
 })
 if(count>2000)throw Error('한 번에 최대 2,000장까지 저장할 수 있어요.')
 return {jobs,count,peak,r}
}
function outputInfo(){
 $('framePicker').hidden=$('scopePNG').value!=='many'
 $('sliceHeight').disabled=!$('splitPNG').checked
 const action=$('export')
 try{
  const {jobs,count,peak}=outputPlan(),first=jobs[0]
  $('size').textContent=(jobs.length===1?first.w+' × '+first.h+' px':jobs.length+'개 프레임')+' · PNG '+count+'장 · 한 장 최대 '+formatBytes(peak)+' (압축 전)'
  action.disabled=false;action.textContent=count>1?'ZIP 저장':'PNG 저장'
 }catch(e){$('size').textContent=e.message;action.disabled=true}
}

function outputGroup(f){
 const group=new K.Group({clipX:f.x||0,clipY:f.y||0,clipWidth:f.w,clipHeight:f.h})
 try{
  if(!f.transparent)group.add(new K.Rect({width:f.w,height:f.h,fill:f.bg,listening:false}))
  for(let o of f.items)if(!o.hide)group.add(make(o))
  linkGroup(group,f.items)
  return group
 }catch(e){group.destroy();throw e}
}
async function encodeOutput(plan,progress,aborted){
 const {jobs,r,count}=plan,files=[]
 let total=0
 for(let [index,{f,w,h,step,pieces}] of jobs.entries()){
  const images=new Set(f.items.filter(o=>o.src&&!o.hide).map(o=>o.src))
  for(const o of f.items)for(const b of o.paints||[])if(b.mode==='image'&&pool[b.asset])images.add(b.asset)
  for(let id of images)await preload(id).decode()
  const group=outputGroup(f)
  let full
  try{
   const draw=(top,height)=>group.toCanvas({x:f.x||0,y:(f.y||0)+top/r,width:w/r,height:height/r,pixelRatio:r})
   // Include neighbouring rows when a soft mask crosses a tile boundary.
   const overlap=Math.ceil(4*r*f.items.reduce((m,o)=>Math.max(m,o.matte?.feather||0),0))
   // Crop a single raster when safe to preserve identical antialiasing across cuts.
   if(pieces>1&&h<=32000&&w*h<=16000000)full=draw(0,h)
   for(let top=0;top<h;top+=step){
    if(aborted())throw Error('취소했어요.')
    progress(files.length+1,count)
    let height=Math.min(h-top,step),c
    if(full){
     c=document.createElement('canvas');c.width=w;c.height=height
     c.getContext('2d').drawImage(full,0,-top)
    }else if(pieces>1&&overlap){
     const start=Math.max(0,top-overlap),end=Math.min(h,top+height+overlap)
     if(end-start>32000||(end-start)*w>65000000)throw Error('페더 여백을 위해 분할 높이를 낮춰 주세요.')
     const tile=draw(start,end-start)
     c=document.createElement('canvas');c.width=w;c.height=height
     c.getContext('2d').drawImage(tile,0,start-top)
     tile.width=0
    }else c=draw(top,height)
    const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
    c.width=0;c.height=0
    if(!blob)throw Error('PNG 변환 실패 · 배율을 낮춰 보세요.')
    if(aborted())throw Error('취소했어요.')
    if(count===1)return blob
    total+=blob.size
    if(total>512*1024*1024)throw Error('ZIP 용량이 512 MB를 넘어요. 프레임을 나눠 저장하세요.')
    const name=String(index+1).padStart(2,'0')+'-'+String(f.name||'Frame').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,60)+(pieces>1?'-'+String(1+top/step).padStart(3,'0'):'')+'.png'
    files.push({name,data:new Uint8Array(await blob.arrayBuffer())})
   }
  }finally{group.destroy();if(full)full.width=0}
 }
 return zipFiles(files)
}
async function png(estimate=false){
 const win=$('output'),status=$('size')
 let cancel=false
 const controls=[...win.querySelectorAll('button,input,select')].filter(t=>!t.disabled)
 const stop=e=>{e.preventDefault();cancel=true;status.textContent='취소 중…'}
 win.oncancel=stop
 controls.forEach(t=>t.disabled=true)
 $('cancelOutput').hidden=false;$('cancelOutput').onclick=stop
 try{
  const plan=outputPlan(),ext=plan.count>1?'zip':'png'
  const blob=await encodeOutput(plan,(i,n)=>status.textContent='PNG 처리 중 '+i+' / '+n,()=>cancel)
  if(cancel)return
  if(!estimate){download(blob,ext);win.close()}
  else status.textContent=ext.toUpperCase()+' · '+formatBytes(blob.size)+' · PNG '+plan.count+'장'
 }catch(e){status.textContent=e.message||'출력 실패'}
 finally{
  win.oncancel=null;controls.forEach(t=>t.disabled=false);$('cancelOutput').hidden=true
  if(cancel)outputInfo()
 }
}
function setupArchive(){
 $('output').innerHTML=`<div class="vHead"><strong>내보내기</strong><button id="closeOutput" aria-label="닫기">×</button></div>
 <div class="exportTop"><select id="scopePNG" aria-label="출력 대상"><option value="frame">현재 프레임</option><option value="selection">선택 레이어 · 투명 배경</option><option value="many">여러 프레임</option></select><select id="factor" aria-label="배율"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="3">3×</option></select><strong>PNG</strong></div>
 <div id="framePicker" hidden><div class="row"><button id="checkAll">모두 선택</button><button id="checkPage">현재 페이지</button><button id="checkNone">해제</button></div><div id="frameChoices"></div></div>
 <div class="splitLine"><label><input type="checkbox" id="splitPNG">세로 분할</label><input type="number" id="sliceHeight" aria-label="출력 기준 분할 높이" min="1" max="32000" value="3000"> px</div>
 <small id="size" role="status"></small><small id="projectBytes"></small>
 <div class="row"><button id="checkSize">파일 크기 계산</button><button id="export" class="primary">PNG 저장</button></div><button id="cancelOutput" hidden>취소</button>`
 on('closeOutput',()=>$('output').close());on('checkSize',()=>png(true))
 $('output').oninput=outputInfo
 for(let key of ['All','Page','None'])on('check'+key,()=>{
  for(let c of $('frameChoices').children)c.firstChild.checked=key==='All'||key==='Page'&&boards.includes(c.firstChild.frame)
  outputInfo()
 })
 $('library').insertAdjacentHTML('afterend','<button id="historyBtn" title="복구 지점 · Ctrl+Alt+S" aria-label="복구 지점"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2"/></svg></button>')
 $('output').onclose=()=>$('frameChoices').replaceChildren()
 on('historyBtn',()=>versions())
}
