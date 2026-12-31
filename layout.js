'use strict'
// Layout membership follows the existing group IDs, including when pasted.
function flowParts(items,g){
 const parts=new Map()
 for(const t of items){
  const key=t.path[t.path.indexOf(g)+1]||t.id
  if(!parts.has(key))parts.set(key,[])
  parts.get(key).push(t)
 }
 return [...parts.values()].map(children=>{
  let l=Infinity,r=-Infinity,u=Infinity,b=-Infinity
  for(let t of children){
   const a=t.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
   const w=t.w,h=t.kind==='line'?0:t.h
   for(let [x,y] of [[0,0],[w,0],[0,h],[w,h]]){
    const X=t.x+x*c-y*s,Y=t.y+x*s+y*c
    l=Math.min(l,X);r=Math.max(r,X);u=Math.min(u,Y);b=Math.max(b,Y)
   }
  }
  return {children,x:l,y:u,w:r-l,h:b-u,rank:children[0].flow?.rank||0}
 }).sort((a,b)=>a.rank-b.rank)
}
function applyFlows(){
 const groups=new Map()
 for(const t of d.items){
  if(!t.flow)continue
  const g=t.flow.group
  if(!g||!t.path.includes(g)){delete t.flow;continue}
  if(!groups.has(g))groups.set(g,[])
  groups.get(g).push(t)
 }
 for(const [g,items] of groups){
  if(items.some(t=>t.lock))continue
  const parts=flowParts(items,g).filter(p=>p.children.some(t=>!t.hide))
  if(!parts.length)continue
  const f=items[0].flow,first=parts[0].children[0]
  const x=f.left+first.x-first.flow.lastX,y=f.top+first.y-first.flow.lastY
  const v=f.axis==='y',span=Math.max(f.span,...parts.map(p=>v?p.w:p.h))
  let at=0
  for(const p of parts){
   const cross=(span-(v?p.w:p.h))*f.align/2
   const dx=x+(v?cross:at)-p.x,dy=y+(v?at:cross)-p.y
   for(let t of p.children){t.x=round(t.x+dx);t.y=round(t.y+dy)}
   at+=(v?p.h:p.w)+f.gap
  }
  for(const t of items)Object.assign(t.flow,{left:round(x),top:round(y),lastX:t.x,lastY:t.y})
 }
}
function activeFlow(a){
 const g=a[0]?.flow?.group
 return g&&a.every(t=>t.flow?.group===g)?d.items.filter(t=>t.flow?.group===g):null
}
function createFlow(){
 const a=list()
 if(a.length<2||a.some(t=>t.flow||t.lock)||a.some(t=>t.path.length&&d.items.some(o=>o.path.includes(t.path[0])&&!a.includes(o))))return say('잠금이 없는 독립 레이어나 그룹을 두 개 이상 선택하세요.')
 const root=a[0].path[0]
 const existing=root&&a.every(t=>t.path[0]===root)&&!a.some(t=>t.matte?.group===root)
 const parts=flowParts(a,existing?root:null)
 if(parts.length<2)return say('그룹 밖의 요소도 함께 선택하세요.')
 const spread=k=>Math.max(...parts.map(p=>p[k]))-Math.min(...parts.map(p=>p[k]))
 const axis=spread('y')>=spread('x')?'y':'x',size=axis==='y'?'h':'w'
 parts.sort((a,b)=>a[axis]-b[axis])
 const gap=limit(round((parts.at(-1)[axis]-parts[0][axis]-parts.slice(0,-1).reduce((n,p)=>n+p[size],0))/(parts.length-1)),0,24000)
 const group=existing?root:uid(),left=Math.min(...parts.map(p=>p.x)),top=Math.min(...parts.map(p=>p.y))
 if(!existing)d.groups[group]='자동 레이아웃'
 parts.forEach((p,rank)=>{for(const t of p.children){
  if(!existing)t.path.unshift(group)
  t.flow={existing:!!existing,group,rank,left,top,lastX:t.x,lastY:t.y,axis,gap,align:0,span:0}
 }})
 commit()
}
function removeFlow(){
 const items=activeFlow(list())
 if(!items)return
 for(let t of items){if(!t.flow.existing)t.path=t.path.filter(g=>g!==t.flow.group);delete t.flow}
 commit()
}
function layoutPanel(root,a){
 if(!a.length)return templatePanel(root)
 const items=activeFlow(a)
 if(!items&&(a.length<2||a.some(t=>t.flow)))return
 const host=document.createElement('section')
 root.insertBefore(host,root.children[1]||null)
 host.innerHTML='<h3>자동 레이아웃</h3>'
 if(!items){
  host.insertAdjacentHTML('beforeend','<button id="layoutAdd" style="width:100%;text-align:left">＋ 자동 배치　 Shift + A</button>')
  on('layoutAdd',createFlow);return
 }
 const f=items[0].flow,v=f.axis==='y',parts=flowParts(items,f.group)
 host.insertAdjacentHTML('beforeend',`<div class="row"><select id="flowAxis" aria-label="배치 방향"><option value="y">↓ 세로</option><option value="x">→ 가로</option></select>
 <select id="flowAlign" aria-label="교차축 정렬"><option value="0">${v?'왼쪽':'위'}</option><option value="1">가운데</option><option value="2">${v?'오른쪽':'아래'}</option></select></div>
 <div class="row"><label>간격<input type="number" min="-24000" max="24000" id="flowGap"></label><label>최소 ${v?'너비':'높이'}<input type="number" min="0" max="24000" id="flowSpan"></label></div>
 <div class="row"><select style="min-width:0;flex:1" aria-label="배치 순서" id="flowOrder"></select><button style="flex:0 0 32px" id="flowPrev" aria-label="앞으로">${v?'↑':'←'}</button><button style="flex:0 0 32px" id="flowNext" aria-label="뒤로">${v?'↓':'→'}</button></div>
 <button id="layoutRemove" title="Alt + Shift + A">자동 배치 해제</button>`)
 if(items.some(t=>t.lock))host.insertAdjacentHTML('beforeend','<p class="hint">잠긴 요소가 있어 배치를 일시 중지했어요.</p>')
 for(const k of ['axis','align','gap','span']){
  const el=$('flow'+k[0].toUpperCase()+k.slice(1))
  el.value=f[k]
  el.onchange=()=>{for(let t of items)t.flow[k]=k==='axis'?el.value:limit(+el.value,k==='gap'?-24000:0,24000);commit()}
 }
 const order=$('flowOrder')
 parts.forEach((p,i)=>order.add(new Option((i+1)+' · '+(p.children[0].text&&p.children[0].kind==='text'?p.children[0].text.slice(0,60):p.children[0].name),i)))
 function move(step){
  const i=order.selectedIndex,j=i+step
  if(!parts[j])return
  ;[parts[i],parts[j]]=[parts[j],parts[i]]
  parts.forEach((p,rank)=>p.children.forEach(t=>t.flow.rank=rank))
  commit();$('flowOrder').selectedIndex=j
 }
 on('flowPrev',()=>move(-1));on('flowNext',()=>move(1));on('layoutRemove',removeFlow)
}

function templateCopy(source){
 const frame=structuredClone(source)
 frame.uid=uid()
 for(let t of frame.items)t.id=uid()
 return frame
}
function saveTemplate(){
 const name=prompt('템플릿 이름',d.name)?.trim()
 if(!name)return
 syncPage()
 const f=templateCopy(d)
 Object.assign(f,{name,template:true,left:0,top:0})
 let p=pages.find(p=>p.name==='템플릿'&&p.frames.some(t=>t.template))
 if(!p){p={id:uid(),name:'템플릿',frames:[],current:f.uid,color:canvasColor};pages.push(p)}
 if(p.frames.length)f.left=Math.max(...p.frames.map(t=>t.left+t.w))+100
 p.frames.push(f);commit();say('템플릿 페이지에 독립 사본을 저장했어요.')
}
function insertTemplate(source){
 const f=templateCopy(source)
 delete f.template
 Object.assign(f,{name:source.name+' 복사본',left:Math.max(...boards.map(t=>t.left+t.w))+100,top:d.top})
 boards.push(f);activate(f);commit();fit()
}
function templatePanel(root){
 const host=document.createElement('section')
 root.prepend(host)
 host.innerHTML='<h3>템플릿</h3><button id="saveTemplate">＋ 현재 프레임 저장</button>'
 on('saveTemplate',saveTemplate)
 const frames=allFrames().filter(f=>f.template)
 if(!frames.length)return
 const select=document.createElement('select'),btn=document.createElement('button')
 select.id='templateList';select.style.width='100%';select.setAttribute('aria-label','프로젝트 템플릿')
 frames.forEach((f,i)=>select.add(new Option(f.name+' · '+f.w+' × '+f.h,i)))
 btn.id='insertTemplate';btn.textContent='독립 프레임으로 삽입'
 btn.onclick=()=>insertTemplate(frames[select.selectedIndex])
 host.append(select,btn)
 if(d.template){
  const stop=document.createElement('button');stop.textContent='템플릿 등록 해제'
  stop.onclick=()=>{delete d.template;commit()};host.append(stop)
 }
}
function validFlow(o){
 const f=o.flow
 return !f||(typeof f.group==='string'&&o.path?.includes(f.group)&&['x','y'].includes(f.axis)&&[0,1,2].includes(f.align)&&
 ['left','top','lastX','lastY','rank','span','gap'].every(k=>Number.isFinite(f[k]))&&Math.abs(f.gap)<=24000&&f.span>=0&&f.span<=24000)
}
