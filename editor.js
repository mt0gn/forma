
'use strict';
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn,K=Konva,stage=new K.Stage({container:'stage'}),layer=new K.Layer(),ui=new K.Layer(),frame=new K.Group(),tr=new K.Transformer({rotateAnchorOffset:24,anchorSize:9,anchorCornerRadius:2,borderStroke:'#6047ed',anchorStroke:'#6047ed',flipEnabled:false,rotationSnaps:[0,90,180,270],boundBoxFunc:(a,b)=>Math.abs(b.width)<3||Math.abs(b.height)<3?a:b}),mark=new K.Rect({stroke:'#6047ed',fill:'#6047ed16',visible:false,listening:false})
stage.add(layer,ui);layer.add(frame);ui.add(mark,tr)
const guides={x:new K.Line({stroke:'#ff3581',listening:false,visible:false}),y:new K.Line({stroke:'#ff3581',listening:false,visible:false})};ui.add(guides.x,guides.y);K.pixelRatio=1
const icons={down:'M6 9l6 6 6-6',pick:'M14 6L18 2L22 6L18 10M11 6L18 13M13 8L3 18L2 22L6 21L16 11',scale:'M3 13V21H11V13ZM13 3H21V11M21 3L11 13',polygon:'M12 3L22 21H2Z',arrow:'M4 20L20 4H9M20 4V15',pen:'M3 21L6 8L14 5L19 10L16 18Z M3 21L10 14 M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M14 5L17 2L22 7L19 10',frame:'M8 3V21M16 3V21M3 8H21M3 16H21',move:'M4 3L19 12L12 13L9 20Z',hand:'M6 12V6a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v7V5a1.5 1.5 0 0 1 3 0v7V8a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6q-4 0-6-4l-3-5q-1-4 3-1Z',rect:'M4 4H20V20H4Z',ellipse:'M12 3a9 9 0 1 1-.01 0Z',line:'M4 20L20 4',star:'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',text:'M5 7V4H19V7M12 4V20M8 20H16',image:'M3 4H21V20H3ZM4 17L9 12L13 16L17 11L21 15M8 8a1 1 0 1 0 .01 0',eye:'M2 12Q12 -1 22 12Q12 25 2 12M12 9a3 3 0 1 0 .01 0',lock:'M5 10H19V21H5ZM8 10V7a4 4 0 0 1 8 0V10',unlock:'M5 10H19V21H5ZM8 10V7a4 4 0 0 1 8 0'}
const svg=(k,w=18)=>'<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>'
const names={move:'선택 V',hand:'이동 H',frame:'프레임 F',rect:'사각형 R',ellipse:'원 O',line:'선 L',star:'별',arrow:'화살표 Shift+L',scale:'비례 크기 K',pick:'스포이드 I',polygon:'삼각형',pen:'펜 P',text:'텍스트 T',image:'이미지 Ctrl+Shift+K'}
const uid=()=>crypto.randomUUID(),blank=()=>({version:1,title:'제목 없는 도안',w:1080,h:1350,bg:'#ffffff',transparent:false,items:[]})
let d=blank(),sel=[],tool='move',tab='layers',z=1,X=0,Y=0,nodes={},cache=new Map(),pool={},history=[],pos=-1,gesture,space=false,clip=[],timer,dragId,db,dirty=false,autosave,grid=false
const list=()=>d.items.filter(o=>sel.includes(o.id)),esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),round=n=>Math.round(n*100)/100,limit=(n,a,b)=>Math.max(a,Math.min(b,n))
function say(m){$('notice').textContent=m;$('notice').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('notice').hidden=true,2800)}
function ask(title,text,fn){$('caption').textContent=title;$('msg').textContent=text;$('cancel').hidden=!fn;on('cancel',()=>$('modal').close());on('ok',()=>{$('modal').close();fn?.()});$('modal').showModal()}
for(const k in names){let b=document.createElement('button');b.title=names[k];b.innerHTML=svg(k);b.id='t-'+k;b.onclick=()=>k==='image'?$('files').click():setTool(k);$('tools').append(b)}
let boards=[],projectId=uid(),pending=false,ready=false,folded=new Set(),rulers=true,snap=true,labels=[],dragBoard=null
const narrow=matchMedia('(max-width:760px)')
function mobile(){if(narrow.matches)document.body.classList.add('hideL','hideR');else document.body.classList.remove('hideL','hideR')}
mobile();narrow.onchange=mobile
for(const side of ['L','R']){
on('toggle'+side,()=>{document.body.classList.remove('compact');document.body.classList.toggle('hide'+side);if(narrow.matches)document.body.classList.add(side==='L'?'hideR':'hideL')})
let grip=$(side==='L'?'gl':'gr'),prop='--'+side.toLowerCase()+'w'
if(localStorage.getItem(prop))document.documentElement.style.setProperty(prop,localStorage.getItem(prop))
grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);grip.onpointermove=v=>{let val=limit(side==='L'?v.clientX:innerWidth-v.clientX,190,Math.min(440,innerWidth*.34))+'px';document.documentElement.style.setProperty(prop,val);localStorage.setItem(prop,val)};grip.onpointerup=()=>grip.onpointermove=null}
}
function prep(f,i){f.uid??=uid();f.name??='프레임 '+(i+1);f.left??=0;f.top??=0;f.guides??=[];f.groups??={};for(let o of f.items){o.path??=o.group?[o.group]:[];delete o.group}return f}
function state(){return documentState()}
function restore(v){chosenFrame=null;paintTarget=spacingKey=null;selectedStop=0;palette=Array.isArray(v.palette)?v.palette.filter(p=>hexColor(p?.hex)&&typeof p.name==='string'):[];canvasColor=/^#[0-9a-f]{6}$/i.test(v.canvasColor)?v.canvasColor:'';chromeColors();repeat=null;boards=v.frames.map(prep);d=boards.find(f=>f.uid===v.active)||boards[0];d.title=v.title;restorePages(v)}
function activate(f,focus=false){if(chosenFrame!==f)chosenFrame=null;if(f!==d){X+=(f.left-d.left)*z;Y+=(f.top-d.top)*z;f.title=d.title;d=f;schedule()}sel=[];draw();if(focus)fit();else view()}
function addBoard(x=Math.max(...boards.map(f=>f.left+f.w))+100,y=d.top,w=d.w,h=d.h,copy=false){
let f=prep(copy?structuredClone(d):blank(),boards.length);Object.assign(f,{uid:uid(),name:copy?d.name+' 복사본':'프레임 '+(boards.length+1),left:round(x),top:round(y),w:limit(Math.round(w),16,24000),h:limit(Math.round(h),16,24000)})
if(copy)delete f.template
if(copy)f.items.forEach(o=>o.id=uid())
boards.push(f);activate(f);commit();fitAll()}
function fitBounds(x,y,w,h,widthOnly=false){z=limit(Math.min((stage.width()-66)/w,widthOnly?10:(stage.height()-170)/h),.005,10);X=14+(stage.width()-14-w*z)/2-x*z;Y=widthOnly?82:(stage.height()-h*z)/2-y*z;view()}
function fitAll(){let x=Math.min(...boards.map(f=>f.left)),y=Math.min(...boards.map(f=>f.top));fitBounds(x-d.left,y-d.top,Math.max(...boards.map(f=>f.left+f.w))-x,Math.max(...boards.map(f=>f.top+f.h))-y)}
function fitSelected(){if(!sel.length)return fit();let b=tr.getClientRect({relativeTo:ui});fitBounds(b.x,b.y,b.width,b.height)}
on('widthFit',()=>fitBounds(0,0,d.w,d.h,true));on('allFit',fitAll)
function boardPanel(){pagePanel()
$('frames').innerHTML='<div class="row"><strong>프레임 '+boards.length+'</strong>'+btn('plusF','＋','프레임 추가')+'</div>'
on('plusF',()=>addBoard())
for(let f of boards){let b=document.createElement('button');b.className='frameRow'+(f===d?' selected':'');b.textContent='⌗　'+f.name;b.onclick=()=>activate(f,true);b.ondblclick=()=>rename(f);b.ondragover=e=>e.preventDefault();b.ondrop=e=>{e.preventDefault();let id=e.dataTransfer.getData('text/layer');if(id&&d.items.some(o=>o.id===id)&&f!==d){if(!sel.includes(id))select([id]);transfer(f,false);fit()}};frameButtons(b,f)}
}
function transfer(f,keep=true){transferGroup(f,keep)}
function rename(o){let v=prompt('새 이름',o.name);if(v?.trim()){o.name=v.trim();commit()}}
function otherFrames(){
labels=[]
for(let f of boards){
let x=f.left-d.left,y=f.top-d.top
if(f!==d){
passiveFrame(f,x,y)
}
let label=new K.Text({x,y:y-20/z,text:f.name,fontFamily:'Arial',fontSize:13,fontStyle:'bold',fill:f===d?prefs.accent:(darkUI()?'#bbb':'#666'),visible:prefs.names&&!quiet,draggable:true})
label.on('mousedown touchstart',e=>e.cancelBubble=true)
label.on('click tap',()=>pickFrame(f));label.on('contextmenu',e=>{e.evt.stopPropagation();frameMenu(e.evt,f)})
label.on('dragend',()=>{let dx=label.x()-x,dy=label.y()+20/z-y;f.left+=dx;f.top+=dy;if(f===d){X+=dx*z;Y+=dy*z}commit();view()})
layer.add(label);labels.push([label,y])
}
if(!quiet)for(let g of d.guides){let v=g.axis==='x',line=new K.Line({points:v?[g.at,-100000,g.at,100000]:[-100000,g.at,100000,g.at],stroke:'#1caecb',strokeWidth:1/z,hitStrokeWidth:7/z,draggable:true})
line.on('dragend',()=>{g.at=round(g.at+line[g.axis]());commit()});line.on('dblclick dbltap',()=>{d.guides.splice(d.guides.indexOf(g),1);commit()});layer.add(line)}
scaleLabels()
}
function scaleLabels(){for(let [l,y] of labels){l.scale({x:1/z,y:1/z});l.y(y-21/z)}}
function rulerDraw(){scaleLabels();for(let axis of ['x','y']){
let horizontal=axis==='x',c=$(horizontal?'hr':'vr'),len=horizontal?stage.width():stage.height(),offset=horizontal?X:Y
c.hidden=!rulers;if(!rulers)continue
c.width=horizontal?len:19;c.height=horizontal?19:len
let ctx=c.getContext('2d');if(!horizontal){ctx.translate(19,0);ctx.rotate(Math.PI/2)}
ctx.fillStyle=darkUI()?'#2c2c2c':'#fff';ctx.fillRect(0,0,len,19);ctx.fillStyle=darkUI()?'#ccc':'#707070';ctx.font='10px Arial'
let step=10**Math.ceil(Math.log10(45/z));if(step*z>=120)step/=2
for(let i=Math.floor(-offset/(step*z));i*step*z+offset<len;i++){let x=Math.round(i*step*z+offset);ctx.fillText(round(i*step),x+3,11);for(let j=0;j<5;j++)ctx.fillRect(x+Math.round(j*step*z/5),j?15:7,1,j?4:12)}
c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);let k=horizontal?'y':'x',g={axis:k,at:0};c.onpointermove=v=>{let r=$('area').getBoundingClientRect();g.at=Math.round(horizontal?(v.clientY-r.top-Y)/z:(v.clientX-r.left-X)/z);guides[k].points(horizontal?[-99999,g.at,99999,g.at]:[g.at,-99999,g.at,99999]).strokeWidth(1/z).show()};c.onpointerup=v=>{c.onpointermove(v);c.onpointermove=null;guides[k].hide();d.guides.push(g);commit()}}
}}
function context(e,entries){e.preventDefault();let m=$('menu');m.innerHTML='';for(let [txt,fn] of entries){let b=document.createElement('button');b.textContent=txt;b.onclick=()=>{m.hidden=true;fn()};m.append(b)}m.hidden=false;m.style.left=limit(e.clientX,0,innerWidth-m.offsetWidth)+'px';m.style.top=limit(e.clientY,0,innerHeight-m.offsetHeight)+'px'}
document.addEventListener('pointerdown',e=>{if(!$('menu').contains(e.target))$('menu').hidden=true})
function actions(){return [...maskActions(),...(sel.length===1&&list()[0]?.kind==='image'?[['Effect Studio에서 편집 ↗',()=>editEffect(list()[0])]]:[]),['복제　Ctrl+D',repeatCopy],['맨 앞으로',()=>{d.items=d.items.filter(o=>!sel.includes(o.id)).concat(list());commit()}],['맨 뒤로',()=>{d.items=list().concat(d.items.filter(o=>!sel.includes(o.id)));commit()}],['선택에 맞춤',fitSelected],...(sel.length>1?[['그룹 만들기',()=>groupItems(false)]]:[]),['그룹 해제',()=>groupItems(true)],['잠금',()=>patch('lock',true)],['숨기기',()=>patch('hide',true)],['삭제',remove]]}
$('stage').oncontextmenu=e=>{if(e.defaultPrevented)return;if(quiet)return e.preventDefault();stage.setPointersPositions(e);let p=point(),hits=d.items.filter(o=>!o.hide&&!o.lock&&K.Util.haveIntersection(nodes[o.id].getClientRect({relativeTo:layer}),{...p,width:1,height:1})).reverse()
if(hits.length&&!hits.some(o=>sel.includes(o.id)))select([hits[0].id])
context(e,[...(sel.length?actions():[['새 프레임',()=>addBoard(p.x+d.left,p.y+d.top)],['프레임 복제',()=>addBoard(undefined,undefined,undefined,undefined,true)],['전체 보기',fitAll]]),...hits.map(o=>['선택 › '+o.name,()=>select([o.id],true,true)])])
if(hits.length)Array.from($('menu').children).slice(-hits.length).forEach((b,i)=>b.dataset.oid=hits[i].id)
}
function clones(arr,dx=20,dy=20){let map=new Map();return arr.map(o=>remapMatte({...structuredClone(o),id:uid(),x:o.x+dx,y:o.y+dy,path:o.path.map(g=>{if(!map.has(g)){let id=uid();map.set(g,id);d.groups[id]=d.groups[g]||'그룹'}return map.get(g)})},map))}
function branch(el,items,depth=0){
let seen=new Set()
for(let o of items.slice().reverse()){
let g=o.path[depth];if(g&&seen.has(g))continue;seen.add(g)
let a=g?d.items.filter(v=>v.path[depth]===g):[o],ids=a.map(v=>v.id),b=document.createElement('div')
b.dataset.oid=o.id;b.className='layer'+(ids.every(id=>sel.includes(id))?' selected':'');b.style.paddingLeft=5+depth*13+'px';b.draggable=true
b.innerHTML=(g?'<button class="caret">'+(folded.has(g)&&!layerQuery&&!searchType?'▸':'▾')+'</button>◇':o.src?'<img draggable="false">':svg(o.kind,15))+'<span class="grow">'+esc(g?d.groups[g]||'그룹':(o.mask||o.matte?'◩  ':'')+o.name)+'</span><button title="표시 전환" style="opacity:'+(a.every(v=>v.hide)?.3:1)+'">'+svg('eye',14)+'</button><button title="잠금">'+svg(a.every(v=>v.lock)?'lock':'unlock',14)+'</button>'
setupName(b,o,g);if(a.every(t=>t.lock))b.classList.add('locked');if(!g&&o.src)b.querySelector('img').src=pool[o.src].url
b.onclick=e=>{if(b.querySelector('input'))return;let c=e.target.closest('button');if(c?.className==='caret'){folded.has(g)?folded.delete(g):folded.add(g);return left()}
if(c){let k=c===b.lastChild?'lock':'hide',flag=!a.every(v=>v[k]);a.forEach(v=>v[k]=flag);return commit()}
if(e.detail===2){if(!g)return rename(o);let val=prompt('그룹 이름',d.groups[g]||'그룹');if(val){d.groups[g]=val;commit()}return}
if(e.shiftKey&&rangeAnchor&&d.items.some(t=>t.id===rangeAnchor)){
 let i=d.items.indexOf(o),j=d.items.findIndex(t=>t.id===rangeAnchor)
 select(d.items.slice(Math.min(i,j),Math.max(i,j)+1).filter(t=>matchesLayer(d,t)).map(t=>t.id),true,true)
}else{rangeAnchor=o.id;select(e.ctrlKey||e.metaKey?sel.includes(o.id)?sel.filter(id=>!ids.includes(id)):[...new Set([...sel,...ids])]:ids,true,true)}}
b.oncontextmenu=e=>{if(!ids.every(id=>sel.includes(id)))select(ids,true,true);context(e,[...(sel.length>1?[['이름 일괄 변경',batchRename]]:[]),['이름 변경',()=>b.onclick({detail:2,target:b})],...(sel.length?actions():[])])}
bindTreeDrop(b,o,g,depth,ids)
el.append(b);if(g&&(layerQuery||searchType||!folded.has(g)))branch(el,items.filter(v=>v.path[depth]===g),depth+1)
}}

// Cubic anchors: position, incoming control and outgoing control.
function anchor(x,y,dx=0,dy=0){return [x,y,x-dx,y-dy,x+dx,y+dy]}
function mapPath(points,fn){
 return points.map(p=>[0,2,4].flatMap(i=>fn(p[i],p[i+1])))
}
function transformPath(points,o,inverse=false){
 const a=o.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 return mapPath(points,(x,y)=>{
  if(inverse){x-=o.x;y-=o.y;return [(x*c+y*s)/o.w,(y*c-x*s)/o.h]}
  return [o.x+x*o.w*c-y*o.h*s,o.y+x*o.w*s+y*o.h*c]
 })
}
function tracePath(ctx,pts,closed,w=1,h=1){
 if(!pts.length)return
 ctx.moveTo(pts[0][0]*w,pts[0][1]*h)
 for(let i=1;i<pts.length+(closed?1:0);i++){
  let a=pts[i-1],b=pts[i%pts.length]
  ctx.bezierCurveTo(a[4]*w,a[5]*h,b[2]*w,b[3]*h,b[0]*w,b[1]*h)
 }
 if(closed)ctx.closePath()
}
function outline(o){
 if(o.kind==='rect'&&o.corners)return cornerOutline(o)
 if(o.kind==='polygon')return [anchor(.5,0),anchor(1,1),anchor(0,1)]
 if(o.kind==='pen')return o.points
 if(o.kind==='star')return Array.from({length:10},(_,i)=>{
  let a=i*Math.PI/5,r=i%2?.22:.5;return anchor(.5+r*Math.sin(a),.5-r*Math.cos(a))
 })
 let r=Math.max(0,Math.min(o.radius,o.w/2,o.h/2)),x=o.kind==='ellipse'?.5:r/o.w,y=o.kind==='ellipse'?.5:r/o.h
 if(!x||!y)return [anchor(0,0),anchor(1,0),anchor(1,1),anchor(0,1)]
 let u=x*.55228475,v=y*.55228475
 if(x===.5&&y===.5)return [anchor(.5,0,u,0),anchor(1,.5,0,v),anchor(.5,1,-u,0),anchor(0,.5,0,-v)]
 return [[x,0,x-u,0,x,0],[1-x,0,1-x,0,1-x+u,0],[1,y,1,y-v,1,y],[1,1-y,1,1-y,1,1-y+v],[1-x,1,1-x+u,1,1-x,1],[x,1,x,1,x-u,1],[0,1-y,0,1-y+v,0,1-y],[0,y,0,y,0,y-v]]
}
function fitPath(o,pts,closed){
 let xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys)
 Object.assign(o,{kind:'pen',x,y,w:Math.max(1,Math.max(...xs)-x),h:Math.max(1,Math.max(...ys)-y),angle:0,closed})
 o.points=transformPath(pts,o,true)
}
const penOverlay=new K.Group({listening:false})
const penPhoto=new K.Group({listening:false});ui.add(penPhoto,penOverlay)
let draft=null
function beginPathEdit(o){
 setTool('pen')
 penPhoto.destroyChildren()
 if(o.mask)penPhoto.add(make({...o,mask:null,alpha:.28,shadow:false,sw:0,blend:'source-over'}).listening(false))
 draft={owner:d,target:o,pts:transformPath(o.mask?.points||o.points,o),closed:!!o.mask||o.closed}
 paintPen()
}
function paintPen(cursor){
 penOverlay.destroyChildren()
 if(!draft)return
 let {pts,closed}=draft
 $('penHint').textContent=draft.target?'점 이동 · 핸들로 곡선 조절 · Enter 적용':'클릭으로 점 추가 · 드래그로 곡선'
 $('penClose').disabled=pts.length<3
 $('penEnd').disabled=pts.length<2||!!draft.target?.mask
 $('penEnd').textContent=draft.target&&!draft.closed?'적용':'열린 선'
 if(!pts.length)return
 const color=prefs.accent
 penOverlay.add(new K.Shape({stroke:color,strokeWidth:2/z,sceneFunc(c,n){
 c.beginPath();tracePath(c,pts,closed);if(cursor&&!closed)c.lineTo(cursor.x,cursor.y);c.strokeShape(n)
 }}))
 for(let [i,p] of pts.entries()){
  for(let j of [2,4])if(Math.hypot(p[j]-p[0],p[j+1]-p[1])*z>4){
   penOverlay.add(new K.Line({points:[p[0],p[1],p[j],p[j+1]],stroke:color,strokeWidth:1/z}),new K.Circle({x:p[j],y:p[j+1],radius:4/z,fill:color}))
  }
  penOverlay.add(new K.Circle({x:p[0],y:p[1],radius:(i===0?5:4)/z,fill:i===draft.current?color:'white',stroke:color,strokeWidth:1.6/z}))
 }
}
function penDown(p){
 let pts=draft.pts
 for(let j of [0,2,4])for(let [i,v] of pts.entries()){
  if(Math.hypot(v[j]-p.x,v[j+1]-p.y)*z>8)continue
  if(!draft.target&&i===0&&!j&&pts.length>=3)return finishPen(true)
  draft.current=i;gesture={pen:true,i,j,v:v.slice(),p};paintPen();return
 }
 if(draft.target&&draft.closed)return say('점을 끌어 이동하거나 점 추가 버튼을 사용하세요')
 let i=pts.length;pts.push(anchor(p.x,p.y));draft.current=i;gesture={pen:true,i,j:-1,p};paintPen()
}
function penMove(g,q){
 let dx=q.x-g.p.x,dy=q.y-g.p.y
 if(g.j===-1)draft.pts[g.i]=anchor(g.p.x,g.p.y,dx,dy)
 else if(!g.j)draft.pts[g.i]=g.v.map((t,k)=>t+(k%2?dy:dx))
 else{let p=draft.pts[g.i];p[g.j]=q.x;p[g.j+1]=q.y}
 paintPen()
}
function finishPen(closed){
 if(!draft)return
 let {pts,target,owner}=draft
 if(owner!==d||target&&!d.items.includes(target))return setTool('move')
 if(pts.length<(closed?3:2)||target?.mask&&!closed)return say('닫힌 경로는 점이 3개 이상 필요해요')
 if(target?.mask)target.mask={...target.mask,base:null,points:transformPath(pts,target,true)}
 else{
  let o=target||item('pen',0,0,1,1)
  if(!closed&&!o.sw)o.sw=3
  fitPath(o,pts,closed)
  if(!target)return add([o])
 }
 setTool('move');sel=[target.id];commit()
}
function removePoint(){
 if(!draft?.pts.length)return
 if(draft.target&&draft.pts.length<=(draft.closed?3:2))return say('더 이상 삭제할 수 없어요')
 let i=draft.current??draft.pts.length-1
 draft.pts.splice(i,1);draft.current=undefined;paintPen()
}
function splitSegment(){
 let pts=draft.pts,i=draft.current??0,a=pts[i],b=pts[(i+1)%pts.length]
 if(pts.length<2||(!draft.closed&&i===pts.length-1))return say('나눌 선의 시작점을 선택하세요')
 let mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],u=mid(a,a.slice(4)),v=mid(a.slice(4),b.slice(2)),w=mid(b.slice(2),b)
 let l=mid(u,v),r=mid(v,w);a.splice(4,2,...u);b.splice(2,2,...w)
 pts.splice(i+1,0,[...mid(l,r),...l,...r]);draft.current=i+1;paintPen()
}
function curvePoint(){
 let a=draft.pts,i=draft.current??0,p=a[i]
 if(!p||a.length<2)return
 let prev=a[(i+a.length-1)%a.length],next=a[(i+1)%a.length]
 if(p[0]!==p[2]||p[1]!==p[3]||p[0]!==p[4]||p[1]!==p[5])a[i]=anchor(p[0],p[1])
 else a[i]=anchor(p[0],p[1],a.length===2?18/z:(next[0]-prev[0])/6,(next[1]-prev[1])/6)
 paintPen()
}
const penBar=document.createElement('div')
penBar.id='penBar';penBar.hidden=true
penBar.innerHTML='<span id="penHint"></span>'+btn('penSplit','점 추가','선택한 점 다음 구간 나누기')+btn('penCurve','곡선 전환')+btn('penDel','점 삭제')+btn('penEnd','열린 선')+btn('penClose','닫힌 면')+btn('penExit','취소')
$('area').append(penBar)
on('penSplit',splitSegment);on('penCurve',curvePoint);on('penDel',removePoint)
on('penClose',()=>finishPen(true));on('penEnd',()=>finishPen(false));on('penExit',()=>setTool('move'))
function validPoints(a){return Array.isArray(a)&&a.length>=2&&a.every(p=>Array.isArray(p)&&p.length===6&&p.every(Number.isFinite))}
function setTool(k){if(k!=='move'&&chosenFrame){chosenFrame=null;frameOutline(false)}
 if(k!=='pen'){draft=null;penPhoto.destroyChildren();penOverlay.destroyChildren();if(gesture?.pen)gesture=null}
 else if(!draft){draft={owner:d,pts:[]};paintPen()}
 penBar.hidden=k!=='pen';tool=k;updateTool(k);for(let n in names)$('t-'+n).classList.toggle('active',k===n);stage.container().style.cursor=space||k==='hand'?'grab':k==='move'?'default':'crosshair';tr.visible((k==='move'||scaled)&&!space);layer.listening((k==='move'||scaled)&&!space&&!quiet);designHandles()}
function view(){updatePhotos();designHandles();if(draft)paintPen();for(let g of [layer,ui]){g.position({x:X,y:Y});g.scale({x:z,y:z})}$('edit')?.reposition();$('zoom').textContent=Math.round(z*100)+'%';rulerDraw();stage.batchDraw()}
function fit(){fitBounds(0,0,d.w,d.h)}
function zoom(f,p={x:stage.width()/2,y:stage.height()/2}){let a=limit(z*f,.005,10);X=p.x-(p.x-X)*a/z;Y=p.y-(p.y-Y)*a/z;z=a;view()}
function resize(){let w=stage.width(),h=stage.height();stage.size({width:$('area').clientWidth,height:$('area').clientHeight});if(w&&h){X+=(stage.width()-w)/2;Y+=(stage.height()-h)/2;view()}else fit()}
new ResizeObserver(resize).observe($('area'))
on('minus',()=>zoom(.8));on('plus',()=>zoom(1.25));on('zoom',()=>{let v=parseFloat(prompt('확대율 (%)',Math.round(z*100)));if(v>0)zoom(v/100/z)});on('fit',fit)
stage.on('wheel',e=>{let a=e.evt;a.preventDefault();if(a.ctrlKey||a.metaKey||a.altKey)zoom(Math.exp(-a.deltaY*.006),stage.getPointerPosition());else{X-=a.shiftKey?a.deltaY:a.deltaX;Y-=a.shiftKey?0:a.deltaY;view()}})
function point(){return layer.getRelativePointerPosition()}
function center(){return {x:limit((stage.width()/2-X)/z,0,d.w),y:limit((stage.height()/2-Y)/z,0,d.h)}}
function preload(id){if(cache.has(id))return cache.get(id);let im=new Image();cache.set(id,im);im.onload=()=>{if(boards.some(f=>f.items.some(o=>o.src===id||o.paints?.some(b=>b.asset===id))))render()};im.src=pool[id].url;return im}
let styleClip
const commonStyle='fill stroke sw radius corners strokeMode dashSize dashGap alpha blend shadow shade softness offsetX offsetY shadeAlpha gradient endColor direction radial axis fillAlpha endAlpha stops'.split(' ')
const typeStyle='font fs bold italic align lh spacing decoration casing wrapping hollow arc stretch tall vertical wordGap weight fx'.split(' ')
const photoStyle='contrast light gray saturation hue blur'.split(' ')
function styles(copy,parts){
 let a=list(),o=a.at(-1);if(!o)return
 if(copy){styleClip={...structuredClone(o),keys:parts||[...commonStyle,...(o.kind==='text'?typeStyle:o.kind==='image'?photoStyle:[])]};say(parts?'선택한 스타일 복사됨':'스타일 복사됨');return}
 if(!styleClip)return say('먼저 스타일을 복사하세요')
 for(let t of a){
 let keys=[...commonStyle]
 if(t.kind===styleClip.kind)keys.push(...(t.kind==='image'?photoStyle:t.kind==='text'?typeStyle:[]))
 for(let k of keys)if((parts||styleClip.keys).includes(k))t[k]=structuredClone(styleClip[k])
 }
 commit()
}
function decorate(n,o){
 n.globalCompositeOperation(o.blend||'source-over')
 if(o.shadow)n.setAttrs({shadowColor:o.shade||'#171223',shadowOpacity:(o.shadeAlpha??35)/100,shadowBlur:o.softness??20,shadowOffsetX:o.offsetX??0,shadowOffsetY:o.offsetY??10})
 if(o.gradient&&o.kind!=='image'&&o.kind!=='line'){
 let angle=(o.direction??90)*Math.PI/180,x=n.width()/2,y=n.height()/2,l=Math.abs(x*Math.cos(angle))+Math.abs(y*Math.sin(angle)),dx=l*Math.cos(angle),dy=l*Math.sin(angle)
 n.setAttrs({fillPriority:'linear-gradient',fillLinearGradientStartPoint:{x:x-dx,y:y-dy},fillLinearGradientEndPoint:{x:x+dx,y:y+dy},fillLinearGradientColorStops:[0,o.fill,1,o.endColor||'#5940ff']})
 }
}
function extras(o,single){
 let h=''
 if(single&&o.kind==='text'){
 h+=typePanel(o)+sec('타이포그래피',field('fontName','설치된 글꼴 이름',o.font,0,0,1,'text'),row(choice('decoration',[['','장식 없음'],['underline','밑줄'],['line-through','취소선']],o.decoration),choice('casing',[['','원문'],['upper','대문자'],['lower','소문자']],o.casing)),choice('wrapping',[['word','단어 단위 줄바꿈'],['char','글자 단위 줄바꿈'],['none','한 줄씩 · 넘침 자르기']],o.wrapping),row(btn('headline','제목'),btn('bodyType','본문'),btn('captionType','캡션')))
 }
 if(single&&o.kind==='image')h+=sec('색상과 초점',field('saturation','채도',o.saturation??0,-1,1,.01,'range'),field('hue','색조 °',o.hue??0,-180,180,1,'range'),field('blur','흐림',o.blur??0,0,40,1,'range'),row(btn('resetColor','전체 보정 초기화')))
 return h+sec('효과',choice('blend',[['source-over','일반'],['multiply','곱하기'],['screen','스크린'],['overlay','오버레이'],['darken','어둡게'],['lighten','밝게'],['soft-light','소프트 라이트'],['difference','차이']],o.blend),single&&o.kind!=='image'?'<div id="fxStack"></div>':'',single&&o.kind==='text'&&!o.shadow?'':row(btn('shadow',o.shadow?'✓ 그림자':'그림자 켜기')),o.shadow?row(field('shade','색상',o.shade||'#171223',0,0,1,'color'),field('shadeAlpha','농도 %',o.shadeAlpha??35,0,100))+row(field('offsetX','X',o.offsetX??0),field('offsetY','Y',o.offsetY??10))+field('softness','흐림',o.softness??20,0,300):'')
}
async function swapImage(o,paint){
 let input=document.createElement('input');input.type='file';input.accept='image/*'
 input.onchange=async()=>{
 let file=input.files[0];if(!file)return
 let r=new FileReader()
 r.onload=async()=>{let im=new Image();im.src=r.result
 try{await im.decode()}catch{return say('이미지를 읽지 못했어요')}
 if(!d.items.includes(o))return
 let id=uid();pool[id]={url:r.result,name:file.name};uploads.unshift(id);cache.set(id,im)
 if(paint)paint.asset=id;else Object.assign(o,{src:id,crop:1,cx:.5,cy:.5});commit()}
 r.readAsDataURL(file)}
 input.click()
}
function cropEditor(o){
 let im=preload(o.src);if(!im.naturalWidth)return say('이미지를 불러오는 중입니다')
 let dlg=document.createElement('dialog'),scale=Math.min(innerWidth*.75/o.w,innerHeight*.58/o.h),w=o.w*scale,h=o.h*scale
 dlg.id='cropDialog';dlg.style.cssText='width:fit-content;max-width:95vw'
 dlg.innerHTML='<h3>이미지 자르기</h3><div id="cropWindow" style="margin:auto;overflow:hidden;position:relative;background:#ecebf6;cursor:grab;touch-action:none;width:'+w+'px;height:'+h+'px"><img draggable="false" style="position:absolute;max-width:none;pointer-events:none"></div><p class="hint">드래그로 이동 · 휠로 확대 및 축소</p><input aria-label="확대" id="magnify" type="range" min="1" max="10" step=".01">'+row(btn('cropCancel','취소'),btn('cropDone','적용'))
 document.body.append(dlg);let area=$('cropWindow'),img=area.firstChild,zoom=$('magnify'),cx=o.cx,cy=o.cy,start,dx,dy
 img.src=im.src;zoom.value=o.crop
 function paint(){zoom.title=Number(zoom.value).toFixed(2)+'×';dlg.querySelector('h3').textContent='이미지 자르기 · '+zoom.title;let r=Math.max(w/im.naturalWidth,h/im.naturalHeight)*zoom.value;dx=im.naturalWidth*r-w;dy=im.naturalHeight*r-h
 Object.assign(img.style,{width:w+dx+'px',height:h+dy+'px',left:-cx*dx+'px',top:-cy*dy+'px'})}
 zoom.oninput=paint;area.onwheel=e=>{e.preventDefault();zoom.value=+zoom.value*Math.exp(-e.deltaY*.001);paint()}
 area.onpointerdown=e=>{area.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,cx,cy]}
 area.onpointermove=e=>{if(!start)return;if(dx>.01)cx=limit(start[2]+(start[0]-e.clientX)/dx,0,1);if(dy>.01)cy=limit(start[3]+(start[1]-e.clientY)/dy,0,1);paint()}
 area.onlostpointercapture=()=>start=null
 on('cropCancel',()=>dlg.close());on('cropDone',()=>{Object.assign(o,{crop:+zoom.value,cx,cy});dlg.close();commit()})
 dlg.onclose=()=>dlg.remove();dlg.showModal();paint()
}
function make(o,preview=false){
let a={x:o.x,y:o.y,width:o.w,height:o.h,rotation:o.angle,opacity:o.alpha,visible:!o.hide,listening:!o.lock,fill:o.fill,stroke:o.stroke,strokeWidth:o.sw,draggable:!o.lock,id:o.id}
let n
if(o.kind!=='text'&&o.strokeMode==='dash')a.dash=[o.dashSize||12,o.dashGap||8]
if(o.kind!=='text'&&o.strokeMode==='dot'){a.dash=[.01,Math.max(3,o.sw*2)];a.lineCap='round'}
if(o.kind==='text'){if(fontPreview&&o.boxMode==='width'){o={...o};measureType(o);a.width=o.w}n=customType(o)?typeNode(o,a):new K.Text({...a,...textProps(o),verticalAlign:o.verticalAlign||'top',height:o.boxMode==='fixed'?o.h:'auto'});resizeType(n,o)}
if(o.kind==='pen')n=new K.Shape({...a,fillEnabled:o.closed,hitStrokeWidth:Math.max(o.sw,10),sceneFunc(c,s){c.beginPath();tracePath(c,o.points,o.closed,s.width(),s.height());c.fillStrokeShape(s)}})
if(o.kind==='rect')n=new K.Rect({...a,cornerRadius:cornerValues(o)})
if(o.kind==='polygon')n=new K.Shape({...a,sceneFunc(c,s){c.beginPath();tracePath(c,outline(o),true,s.width(),s.height());c.fillStrokeShape(s)}})
if(o.kind==='ellipse'||o.kind==='star'||o.kind==='line'){
n=new K.Shape({...a,sceneFunc:(c,s)=>{let w=s.width(),h=s.height();c.beginPath();if(o.kind==='ellipse')c.ellipse(w/2,h/2,w/2,h/2,0,0,Math.PI*2);else if(o.kind==='line'){c.moveTo(0,h/2);c.lineTo(w,h/2);if(o.arrow&&o.tipStyle!=='none'){let tip=Math.min(w/2,Math.max(8,o.sw*4));if(o.tipStyle==='dot'){c.moveTo(w,h/2);c.arc(w-tip/2,h/2,tip/2,0,Math.PI*2)}else{c.lineTo(w-tip,h/2-tip*.65);if(o.tipStyle!=='triangle')c.moveTo(w,h/2);c.lineTo(w-tip,h/2+tip*.65);if(o.tipStyle==='triangle')c.lineTo(w,h/2)}}}else{for(let i=0;i<10;i++){let t=i*Math.PI/5,r=i%2?.44:1;c.lineTo(w*(1+r*Math.sin(t))/2,h*(1-r*Math.cos(t))/2)}c.closePath()}c.fillStrokeShape(s)},hitStrokeWidth:Math.max(10,o.sw)})
}
if(o.kind==='image'){
let im=preload(o.src),W=im.naturalWidth||1,H=im.naturalHeight||1,r=Math.min(W/o.w,H/o.h)/o.crop,w=r*o.w,h=r*o.h
n=new K.Image({...a,fill:undefined,image:im.complete&&im.naturalWidth?im:undefined,cornerRadius:cornerValues(o),crop:{x:(W-w)*o.cx,y:(H-h)*o.cy,width:w,height:h}})
if(o.mask){
 for(let method of ['sceneFunc','hitFunc']){
  const draw=n[method]()
  n[method](function(c,s){c.save();c.beginPath();tracePath(c,o.mask.points,true,s.width(),s.height());c.clip();draw.call(s,c,s);c.restore()})
 }
}
mirrorNode(n,o)
if(im.naturalWidth&&(o.gray||o.contrast||o.light||o.hue||o.saturation||o.blur)){n.photo={max:Math.min(2,W/o.w,H/o.h,2400/Math.max(o.w,o.h)),blur:o.blur||0};n.filters([...(o.gray?[K.Filters.Grayscale]:[]),K.Filters.Contrast,K.Filters.Brighten,...(o.saturation||o.hue?[K.Filters.HSL]:[]),...(o.blur?[K.Filters.Blur]:[])]);n.contrast(o.contrast);n.brightness(o.light);n.hue(o.hue||0);n.saturation(o.saturation||0);if(!preview)tunePhoto(n,true)}
}
if(vectorItem(o))shapeRender(n,o,preview);else if(o.kind==='text')applyTextEffects(n,o,preview);if(o.kind!=='image')mirrorNode(n,o);decorate(n,o);if(vectorItem(o))paintNode(n,o);let duplicate=false,ghost=[]
n.on('mousedown touchstart',e=>{if((tool!=='move'&&!scaled)||space||e.evt.button>0)return;e.cancelBubble=true;duplicate=e.evt.altKey
if(e.evt.ctrlKey||e.evt.metaKey)return select([o.id],true,true)
if(e.evt.shiftKey&&sel.includes(o.id)){select(sel.filter(id=>id!==o.id&&(!o.path.length||nodes[id].getAttr('root')!==o.path[0])),true,true);n.stopDrag();return}
if(!sel.includes(o.id))select(e.evt.shiftKey?[...sel,o.id]:[o.id])})
n.setAttr('root',o.path[0])
n.on('dragstart',()=>{dragGeometry=null;handles?.hide();if(duplicate)for(let t of list()){let v=make(t).listening(false);frame.add(v);v.moveToBottom();v.moveUp();ghost.push(v)}})
n.on('dragmove',e=>{if(snap&&!e.evt.ctrlKey){
let b=n.getClientRect({relativeTo:layer})
for(let [key,w,end] of [['x','width',d.w],['y','height',d.h]]){
let targets=dragBoxes()[key],best=5/z,at
for(let t of targets)for(let v of [b[key],b[key]+b[w]/2,b[key]+b[w]])if(Math.abs(t-v)<Math.abs(best)){best=t-v;at=t}
if(at!==undefined){n[key](n[key]()+best);guides[key].points(key==='x'?[at,0,at,d.h]:[0,at,d.w,at]).strokeWidth(1/z).show()}else guides[key].hide()
}}
let dx=n.x()-o.x,dy=n.y()-o.y;if(e.evt.shiftKey){if(Math.abs(dx)>Math.abs(dy)){dy=0;n.y(o.y)}else{dx=0;n.x(o.x)}}
if(e.evt.ctrlKey||!snap){guides.x.hide();guides.y.hide()}measure.textContent='X '+round(n.x())+'   Y '+round(n.y())+'    Δ '+Math.round(dx)+' / '+Math.round(dy);measure.hidden=false;for(let a of list())if(a!==o)nodes[a.id].position({x:a.x+dx,y:a.y+dy})
showDistances()})
n.on('dragend',()=>{dragGeometry=null;handles?.show();distanceLines.destroyChildren();guides.x.hide();guides.y.hide();measure.hidden=true;ghost=[];if(duplicate){duplicate=false;copy(list(),n.x()-o.x,n.y()-o.y);return}sync();let a=point(),f=hitFrame(a);if(f&&f!==d)return transfer(f);commit()})
n.on('dblclick dbltap',()=>{if(o.path.length&&sel.length>1){selectChild(o);return}select([o.id],true,true);if(o.kind==='pen')beginPathEdit(o);if(o.kind==='text')edit(o);if(o.kind==='image')cropEditor(o)})
return n
}
function sync(){for(let o of list()){let n=nodes[o.id];if(n.attrs.nextMode)o.boxMode=n.attrs.nextMode;o.x=round(n.x());o.y=round(n.y());o.angle=round(n.rotation());o.w=Math.max(1,round(n.width()*n.scaleX()));o.h=Math.max(1,round(n.height()*n.scaleY()));if(scaled){for(const b of o.paints||[])if(b.stroke)b.width=limit(round(b.width*n.scaleY()),1,500);if(o.backBlur)o.backBlur=limit(round(o.backBlur*n.scaleY()),0,100);if(o.kind==='text')scaleLetters(o,n.scaleY());for(let f of o.fx||[]){scaleFinish(f,n.scaleY());for(let k of (f.type==='displace'?['radius']:['x','y','radius','startBlur']))if(Number.isFinite(f[k]))f[k]=limit(round(f[k]*n.scaleY()),k==='x'||k==='y'?-500:0,k==='x'||k==='y'||f.type==='motion'?500:160)}if(o.corners)o.corners=o.corners.map(v=>round(v*n.scaleY()));for(let k of ['dashSize','dashGap','sw','radius','spacing','wordGap','softness','offsetX','offsetY'])if(o[k])o[k]=round(o[k]*n.scaleY())}if(scaled&&o.kind==='text')o.fs=limit(round(o.fs*n.scaleY()),1,3000)}}
const distanceLines=new K.Group({listening:false});ui.add(distanceLines)
function showDistances(target){
distanceLines.destroyChildren()
let rect=o=>nodes[o.id].getClientRect({relativeTo:layer}),boxes=list().map(rect)
if(!boxes.length)return
let others=dragGeometry&&!target?dragGeometry.others:d.items.filter(o=>(!target||o.id===target)&&!o.hide&&!sel.includes(o.id)).map(rect)
for(let [x,y,w,h] of [['x','y','width','height'],['y','x','height','width']]){
let l=Math.min(...boxes.map(b=>b[x])),r=Math.max(...boxes.map(b=>b[x]+b[w])),u=Math.min(...boxes.map(b=>b[y])),v=Math.max(...boxes.map(b=>b[y]+b[h]))
let best=Infinity,p,q,t
for(let b of others){
let lo=Math.max(u,b[y]),hi=Math.min(v,b[y]+b[h]);if(lo>=hi&&!target)continue
let [a,c]=b[x]>=r?[r,b[x]]:[b[x]+b[w],l]
if(c-a>=1&&c-a<best){best=c-a;p=a;q=c;t=(lo+hi)/2}}
if(t===undefined)continue
let mid=(p+q)/2
distanceLines.add(new K.Line({points:x==='x'?[p,t,q,t]:[t,p,t,q],stroke:'#ea3868',strokeWidth:1/z}),new K.Text({x:(x==='x'?mid:t)-23/z,y:(x==='x'?t:mid)-16/z,width:46/z,align:'center',fontSize:12/z,fontStyle:'bold',text:String(round(best)),fill:'#db1451',stroke:'white',strokeWidth:3/z,fillAfterStrokeEnabled:true}))
}}
tr.on('transform',()=>{measure.hidden=false;measure.textContent=Math.round(Math.abs(tr.width()*tr.scaleX()))+' × '+Math.round(Math.abs(tr.height()*tr.scaleY()))})
tr.on('transformend',()=>{measure.hidden=true;sync();commit();stage.draw()})
function render(){
mountFrame()
releaseOverlays()
let boundary=new K.Rect({width:d.w,height:d.h,stroke:chosenFrame===d&&!sel.length&&!quiet?prefs.accent:prefs.border&&!quiet?'#94949477':undefined,fill:prefs.shadow&&!quiet?'#00000001':undefined,shadowEnabled:prefs.shadow&&!quiet,shadowColor:'black',shadowOpacity:.22,shadowBlur:12,shadowOffsetY:3,strokeWidth:(chosenFrame===d&&!sel.length?2:1)/z,listening:false});layer.add(boundary);boundary.moveToBottom();boundary.name('frameBorder')
if(grid&&!quiet){let step=Math.max(10,Math.ceil(Math.max(d.w,d.h)/200/10)*10);for(let x=step;x<d.w;x+=step)layer.add(new K.Line({points:[x,0,x,d.h],stroke:'#78768a40',strokeWidth:1/z,listening:false}));for(let y=step;y<d.h;y+=step)layer.add(new K.Line({points:[0,y,d.w,y],stroke:'#78768a40',strokeWidth:1/z,listening:false}))}
otherFrames();updatePhotos();select(sel,false,true);stage.batchDraw()
}
function select(ids,panel=true,direct=false){if(chosenFrame&&(panel||ids.length)){chosenFrame=null;frameOutline(false)}if(panel)distanceLines.destroyChildren();if(!direct){let roots=d.items.filter(o=>ids.includes(o.id)&&o.path.length).map(o=>o.path[0]);ids=[...new Set([...ids,...d.items.filter(o=>roots.includes(o.path[0])).map(o=>o.id)])]}sel=ids.filter(id=>nodes[id]&&nodes[id].visible()&&nodes[id].listening());if(panel)for(let o of list())for(let g of o.path)folded.delete(g);tr.keepRatio(scaled||list().some(o=>o.ratio));tr.nodes(sel.map(id=>nodes[id]));designHandles();if(panel)panels()}
function commit(options){cleanMattes();for(let o of d.items)measureChanged(o);applyFlows();let s=JSON.stringify(state());if(history[pos]!==s){history.splice(pos+1);history.push(s);if(history.length>80)history.shift();pos=history.length-1;dirty=true;schedule()}draw(options?.keepPanel)}
function draw(keepPanel){if(draft&&(d!==draft.owner||draft.target&&!d.items.includes(draft.target)))setTool('move');$('title').value=d.title;render();if(keepPanel!==true)panels();$('undo').disabled=pos<1;$('redo').disabled=pos>=history.length-1}
function undo(dir){
 if(!history[pos+dir])return
 views.set(page.id,[X,Y,z])
 const v=JSON.parse(history[pos+=dir]),changed=v.pageId!==page.id
 if(changed)clearNavigation()
 restore(v);dirty=true;draw()
 if(changed){if(views.has(page.id)){[X,Y,z]=views.get(page.id);view()}else fitAll()}
 schedule()
}
on('undo',()=>undo(-1));on('redo',()=>undo(1))
$('title').onchange=e=>{d.title=e.target.value.trim()||'제목 없는 도안';commit()}
function item(k,x,y,w,h){return {path:[],id:uid(),name:names[k].split(' ')[0],kind:k,x,y,w,h,fill:k==='text'?'#17161d':'#d9d9d9',angle:0,alpha:1,stroke:'#17161d',sw:k==='line'?5:0,radius:0,fs:Math.round(d.w*.06),text:'텍스트',font:'Malgun Gothic',bold:true,italic:false,align:'left',lh:1.2,spacing:0,crop:1,cx:.5,cy:.5,gray:false,contrast:0,light:0}}
function add(arr){d.items.push(...arr);sel=arr.map(o=>o.id);setTool('move');commit()}
function positionEditor(el,o){
 const n=nodes[o.id]
 if(!n)return
 const p=n.getAbsolutePosition(),h=n.height(),w=n.width()
 const inner=o.verticalAlign&&o.verticalAlign!=='top'&&o.boxMode==='fixed'
 const content=inner?Math.min(h,n.textArr?.length*o.fs*o.lh||h):h
 const top=(h-content)*(o.verticalAlign==='middle'?.5:1)
 Object.assign(el.style,{left:p.x+'px',top:p.y+'px',width:Math.max(2,w)+'px',height:Math.max(2,h)+'px',
  paddingTop:top+'px',transform:'rotate('+o.angle+'deg) scale('+z+')'})
 el.scrollLeft=el.scrollTop=0
}
function edit(o){
 if($('edit')||o.lock)return
 const el=document.createElement('textarea')
 el.id='edit';el.value=o.text;el.spellcheck=false
 el.setAttribute('aria-label','캔버스 텍스트 편집')
 const free=o.boxMode==='width'||o.wrapping==='none'
 el.wrap=free?'off':'soft'
 Object.assign(el.style,{
  fontFamily:JSON.stringify(o.font)+', sans-serif',fontSize:o.fs+'px',lineHeight:String(o.lh),
  fontWeight:o.weight||(o.bold?700:400),fontStyle:o.italic?'italic':'normal',
  letterSpacing:(o.spacing||0)+'px',wordSpacing:(o.wordGap||0)+'px',textAlign:o.align,
  textTransform:o.casing==='upper'?'uppercase':o.casing==='lower'?'lowercase':'none',
  whiteSpace:free?'pre':'pre-wrap',wordBreak:o.wrapping==='char'?'break-all':'normal',
  caretColor:prefs.accent||'#654cff'
 })
 const save=trackCopy(el,o)
 el.reposition=()=>positionEditor(el,o)
 $('area').append(el);el.reposition();el.focus({preventScroll:true});el.select()
 let cancel=false
 el.onblur=e=>{
  if(!cancel&&el.value.trim())save()
  el.remove();commit({keepPanel:!!e.relatedTarget?.closest?.("#props button")})
 }
 el.onkeydown=e=>{
  e.stopPropagation()
  if(e.isComposing||e.keyCode===229)return
  if(e.key==='Escape'){cancel=true;el.blur()}
  else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();el.blur()}
 }
}
// A transform remounts the text node between clicks. Catch the second press before Konva starts a new drag.
stage.container().addEventListener('mousedown',e=>{
 if(e.button||e.detail!==2||scaled||sel.length!==1)return
 const o=list()[0]
 if(o?.kind!=='text')return
 const rect=stage.container().getBoundingClientRect()
 for(const side of ['middle-left','middle-right']){
  const p=tr.findOne('.'+side).getAbsolutePosition()
  if(Math.hypot(e.clientX-rect.left-p.x,e.clientY-rect.top-p.y)>7)continue
  e.preventDefault();e.stopImmediatePropagation()
  o.boxMode='width';commit();stage.draw();return
 }
},true)
tr.on('dbltap',e=>{
 if(scaled||sel.length!==1||!['middle-left','middle-right'].includes(e.target.name().split(' ')[0]))return
 const o=list()[0]
 if(o?.kind==='text'){o.boxMode='width';commit();e.cancelBubble=true}
})
stage.on('mousedown touchstart',e=>{
if(e.evt.button===2)return
if(quiet&&!space)return;if(space||tool==='hand'||e.evt.button===1){gesture={pan:stage.getPointerPosition(),X,Y};return}
if(tool==='pen'){let q=point(),f=hitFrame(q);if(!draft.target&&!draft.pts.length&&f&&f!==d){activate(f);setTool('pen');q=point()}return penDown(q)}if(e.target!==stage)return
let p=point(),f=hitFrame(p);if(f&&f!==d&&tool!=='frame'){activate(f);p=point();if(tool==='move'||scaled){let node=stage.getIntersection(stage.getPointerPosition());if(node&&nodes[node.id()])select([node.id()]);return}}gesture={p,k:scaled?'move':tool,multi:e.evt.shiftKey};if((tool==='move'||scaled)&&!gesture.multi)select([])
})
function box(p,q){return {x:Math.min(p.x,q.x),y:Math.min(p.y,q.y),width:Math.abs(q.x-p.x),height:Math.abs(q.y-p.y)}}
stage.on('mousemove touchmove',e=>{if(draft&&!gesture)return paintPen(point());if(!gesture)return;let g=gesture;if(g.pen)return penMove(g,point());if(g.pan){let p=stage.getPointerPosition();X=g.X+p.x-g.pan.x;Y=g.Y+p.y-g.pan.y;view();return}let b=box(g.p,point());mark.setAttrs({...b,visible:true,strokeWidth:1/z})})
stage.on('mouseup touchend',e=>{
let g=gesture;gesture=null;mark.hide();if(!g||g.pan||g.pen)return
let p=g.p,q=point(),b=box(p,q),k=g.k
if(k==='move'){if(b.width*z>3||b.height*z>3)select([...new Set([...(g.multi?sel:[]),...d.items.filter(o=>K.Util.haveIntersection(b,nodes[o.id].getClientRect({relativeTo:layer}))).map(o=>o.id)])]);return}
let click=Math.max(b.width,b.height)*z<5,size=d.w*.2,w=click?(k==='text'?d.w*.45:size):Math.max(2,b.width),h=click?size:Math.max(2,b.height)
if(k==='frame'){setTool('move');addBoard(d.left+b.x,d.top+b.y,click?d.w:w,click?d.h:h);return}
let arrow=k==='arrow';if(arrow)k='line';let o=item(k,click?p.x:b.x,click?p.y:b.y,w,h);if(k==='text')o.boxMode=click?'width':'height'
if(k==='line'){if(arrow){o.arrow=true;o.name='화살표'}o.x=p.x;o.y=p.y;o.h=1;o.w=click?size:Math.hypot(q.x-p.x,q.y-p.y);o.angle=click?0:Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI;if(e.evt.shiftKey)o.angle=Math.round(o.angle/45)*45}
if(e.evt.shiftKey&&['rect','ellipse','star','polygon'].includes(k))o.h=o.w
add([o]);if(k==='text')edit(o)
})
window.addEventListener('mouseup',()=>{gesture=null;mark.hide()})
function patch(key,value){for(let o of list()){if(o.kind==='text'&&key==='w'&&o.boxMode!=='fixed')o.boxMode='height';if(o.ratio&&(key==='w'||key==='h')){if(key==='w')o.h*=value/o.w;else o.w*=value/o.h}if(key==='bold')o.weight='';o[key]=value}commit()}
function move(ids,delta){let a=d.items;if(delta>0)a.reverse();for(let i=1;i<a.length;i++)if(ids.includes(a[i].id)&&!ids.includes(a[i-1].id))[a[i-1],a[i]]=[a[i],a[i-1]];if(delta>0)a.reverse();commit()}
function remove(){d.items=d.items.filter(o=>!sel.includes(o.id));sel=[];commit()}
function groupItems(split){let a=list();if(!a.length)return;let g=uid();if(split){let root=a[0].path.find(v=>a.every(o=>o.path.includes(v)));for(let t of d.items)if(t.path.includes(root))t.path=t.path.filter(v=>v!==root)}else if(a.length>1){for(let t of a)t.path.unshift(g);d.groups[g]='그룹 '+(Object.keys(d.groups).length+1);d.items=d.items.filter(t=>!a.includes(t)).concat(a)}commit()}
function copy(arr,dx,dy){copyItems(arr,dx,dy)}
function align(k){alignUnits(k)}
function distribute(x){arrange(x,undefined,false)}
function btn(id,text,title=''){return '<button id="'+id+'" title="'+title+'">'+text+'</button>'}
function row(...v){return '<div class="row">'+v.join('')+'</div>'}
function sec(t,...v){return '<section><h3>'+t+'</h3>'+v.join('')+'</section>'}
function field(key,label,v,min=-50000,max=50000,step=1,type='number'){return '<label>'+label+'<input id="f-'+key+'" type="'+type+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(typeof v==='number'?round(v):v)+'"></label>'}
function choice(k,arr,v){return '<select id="f-'+k+'">'+arr.map(([x,l])=>'<option value="'+esc(x)+'" '+(v===x?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select>'}
function panels(){boardPanel();left();let a=list(),o=a.at(-1),p=$('props'),scroll=p.parentElement.scrollTop
if(!o){
p.innerHTML=sec('프레임',field('name','이름',d.name,0,0,1,'text'),row(btn('cloneF','복제'),btn('delF','삭제')),row(field('left','X',d.left),field('top','Y',d.top)),choice('preset',[['','크기 선택'],['1080,1350','포스터 · 4:5'],['1080,1920','스토리 · 9:16'],['1080,1080','정사각형'],['800,3200','상세 페이지'],['1920,1080','화면 · 16:9'],['1240,1754','A4 · 세로']],''),row(field('w','너비',d.w,16,24000),field('h','높이',d.h,16,24000)),row(btn('swap','가로 ↔ 세로'),btn('grid',grid?'격자 끄기':'격자 켜기')))+sec('배경',row(field('bg','색상',d.bg,0,0,1,'color'),field('hex','HEX',d.bg,0,0,1,'text')),row(btn('clearbg',d.transparent?'✓ 투명 배경':'투명 배경')))+sec('시작하기','<button class="drop" id="pick">＋ 이미지 가져오기</button><p class="hint">그림을 끌어 놓거나 붙여 넣으세요. 위 도구로 도형과 글자를 그릴 수 있어요.</p>')
on('cloneF',()=>duplicateFrame(d));$('delF').disabled=boards.length===1;on('delF',()=>deleteFrame(d));on('pick',()=>$('files').click());on('swap',()=>{[d.w,d.h]=[d.h,d.w];commit();fit()});on('grid',()=>{setting('grid',!grid)});on('clearbg',()=>{d.transparent=!d.transparent;commit()})
}else{
let h=sec(a.length>1?a.length+'개 선택':'레이어',a.length===1?field('name','이름',o.name,0,0,1,'text'):'',row(btn('up','앞으로'),btn('down','뒤로')),row(btn('dup','복제'),btn('delete','삭제')),row(btn('copyStyle','스타일 복사'),btn('pasteStyle','스타일 붙여넣기')))
const masks=maskActions()
if(masks.length)h=sec('클리핑 마스크',row(...masks.map(([title],i)=>btn('maskAction'+i,title))))+h
if(a.length===1&&o.kind==='pen')h=sec('벡터 경로',row(btn('editPoints','점 편집'),btn('closePath',o.closed?'경로 열기':'경로 닫기')))+h
if(a.length===1&&o.kind==='image'&&!o.mask)h+= '<p class="hint">Shift로 글자나 도형을 함께 선택해 마스크를 만드세요.</p>'
h+=sec('정렬',row(...['⇤','↔','⇥','⤒','↕','⤓'].map((v,i)=>btn('al'+i,v,['왼쪽','가운데','오른쪽','위','중앙','아래'][i]))),a.length>2?row(btn('dx','가로 분배'),btn('dy','세로 분배')):'')
if(a.length>1||o.path.length)h+=row(btn('group','그룹'),btn('ungroup','그룹 해제'))
if(a.length===1)h+=sec('위치와 크기',row(field('x','X',o.x),field('y','Y',o.y)),row(field('w','너비',o.w,1),o.kind==='text'?field('fs','글자 크기',o.fs,1,3000):field('h','높이',o.h,1)),!['text','line'].includes(o.kind)?row(btn('ratio',o.ratio?'✓ 비율 유지':'비율 자유')):'',row(field('angle','회전 °',o.angle,-360,360),field('alpha','불투명도 %',o.alpha*100,0,100)))
if(a.length===1&&o.kind==='text')h+=sec('텍스트','<textarea id="f-text">'+esc(o.text)+'</textarea>',choice('font',[...new Set([o.font,'Malgun Gothic','Batang','Gulim','Arial','Arial Black','Georgia','Impact','Times New Roman','Consolas','Courier New','Segoe UI'])].map(f=>[f,f]),o.font),row(btn('bold',(o.weight?Number(o.weight)>=600:o.bold)?'✓ 굵게':'굵게'),btn('italic',o.italic?'✓ 기울임':'기울임')),choice('align',[['left','왼쪽'],['center','가운데'],['right','오른쪽']],o.align),row(field('spacing','자간',o.spacing,-50,500,.5),field('lh','행간',o.lh,.3,8,.05)))
if(a.length===1&&o.kind==='image')h+=sec('이미지 자르기',row(btn('effectOpen','Effect Studio에서 편집 ↗','원본 사진을 새 탭에서 편집합니다')),row(btn('cropOpen','직접 자르기'),btn('swapImage','사진 교체')),field('crop','확대 배율',o.crop,1,10,.01,'range'),field('cx','가로 위치',o.cx,0,1,.01,'range'),field('cy','세로 위치',o.cy,0,1,.01,'range'),row(btn('resetCrop','원본 비율'),btn('fillFrame','화면 채우기')))+sec('이미지 보정',field('contrast','대비',o.contrast,-99,99,1,'range'),field('light','밝기',o.light,-1,1,.01,'range'),row(btn('gray',o.gray?'✓ 흑백':'흑백'),btn('resetFx','전체 보정 초기화')))
h+=extras(o,a.length===1);h+=sec('스타일',!['image','line'].includes(o.kind)?row(field('fill','채우기',o.fill,0,0,1,'color'),field('hex','HEX',o.fill,0,0,1,'text')):'',row(field('stroke','선 색상',o.stroke,0,0,1,'color'),field('sw','선 두께',o.sw,0,500)),['image','rect'].includes(o.kind)?field('radius','모서리',o.radius,0,5000):'')
p.innerHTML=h
masks.forEach(([,fn],i)=>on('maskAction'+i,fn))
if($('editPoints')){on('editPoints',()=>beginPathEdit(o));on('closePath',()=>{if(!o.closed&&o.points.length<3)return say('점이 3개 이상 필요해요');o.closed=!o.closed;if(!o.closed&&!o.sw)o.sw=3;commit()})}
on('copyStyle',()=>styles(true));on('pasteStyle',()=>styles(false))
if($('cropOpen')){on('effectOpen',()=>editEffect(o));on('resetColor',()=>$('resetFx').click());on('cropOpen',()=>cropEditor(o));on('swapImage',()=>swapImage(o))}
if($('spanOpen'))bindType(o)
if($('f-fontName')){$('f-fontName').style.fontFamily=o.font;$('f-fontName').title='이 기기에 설치된 글꼴의 정확한 이름을 입력하세요'}
if($('headline'))for(let [id,ratio,bold,lh,spacing] of [['headline',.08,true,1.1,-1],['bodyType',.032,false,1.6,0],['captionType',.022,false,1.4,1]])on(id,()=>{Object.assign(o,{weight:'',fs:Math.max(1,Math.round(d.w*ratio)),bold,lh,spacing});commit()})
if($('group')){on('group',()=>groupItems(false));on('ungroup',()=>groupItems(true))}on('up',()=>move(sel,1));on('down',()=>move(sel,-1));on('delete',remove);on('dup',()=>copy(a))
for(let i=0;i<6;i++)on('al'+i,()=>align(i))
if(a.length>2){on('dx',()=>distribute('x'));on('dy',()=>distribute('y'))}
for(let k of ['ratio','bold','italic','gray','shadow','gradient'])if($(k))on(k,()=>patch(k,k==='bold'&&o.weight?Number(o.weight)<600:!o[k]))
if($('resetCrop')){on('resetCrop',()=>{let im=preload(o.src);Object.assign(o,{h:o.w*im.naturalHeight/im.naturalWidth,cx:.5,cy:.5,crop:1,ratio:true});commit()});on('fillFrame',()=>{Object.assign(o,{w:d.w,h:d.h,x:0,y:0,angle:0,ratio:false,crop:1,cx:.5,cy:.5});commit()});on('resetFx',()=>{Object.assign(o,{gray:false,light:0,contrast:0,saturation:0,hue:0,blur:0});commit()})}
}
p.querySelectorAll('[id^="f-"]').forEach(el=>{let key=el.id.slice(2)
if(['pathStart','pathRadius','pathOffset'].includes(key))return
if(key==='text'&&o){let update=trackCopy(el,o);el.onchange=()=>{update();commit({keepPanel:true})};return}
if(key==='warpAmount'){el.addEventListener('input',()=>{o.warpAmount=+el.value;measureType(o)})}
if(el.type==='range'){let out=document.createElement('output');out.style.cssText='float:right;color:#5940dd;font-variant-numeric:tabular-nums';out.textContent=el.value;el.before(out);el.addEventListener('input',()=>out.textContent=el.value)}
if(el.type==='range'||el.type==='color')el.oninput=()=>{let v=el.type==='range'?+el.value:el.value;if(o)for(let t of a)t[key]=v;else d[key]=v;render()}
el.onchange=()=>{let v=el.value;if(key==='fontName'){key='font';v=v.trim()||'Malgun Gothic'}if(key==='hex'){if(!/^#[0-9a-f]{6}$/i.test(v))return panels();key=o?'fill':'bg'}
if(el.type==='number'||el.type==='range'){v=limit(+v,+el.min,+el.max);if(key==='alpha')v/=100}
if(['fill','stroke','bg','endColor','shade'].includes(key))logColor(v);if(o)patch(key,v);else{if(key==='preset'){if(!v)return;[d.w,d.h]=v.split(',').map(Number)}else d[key]=v;commit();if(['preset','w','h'].includes(key))fit()}}
})
inspector(p,a,scroll);compositePanel(a);reusePanel(a);if(a.length===1&&o.kind==='text')typeControls(o);if($('fxStack'))effectPanel(o);presetButton(a)
}
let uploads=[]
on('layers',()=>{tab='layers';left()});on('assets',()=>{tab='assets';left()})
function left(){
$('navFilters').hidden=$('crumbs').hidden=$('layerSearch').hidden=tab!=='layers';let el=$('left'),scroll=el.parentElement.scrollTop
$('layers').classList.toggle('selected',tab==='layers');$('assets').classList.toggle('selected',tab==='assets')
if(tab==='assets'){treeState=null;
el.innerHTML='<section><button class="drop" id="browse">＋ 이미지 가져오기</button><div class="grid" id="user"></div></section>'
on('browse',()=>$('files').click())
for(let id of uploads){let b=document.createElement('button'),im=document.createElement('img');im.src=pool[id].url;b.append(im);b.title=pool[id].name;b.onclick=()=>insert(id,center());b.ondragstart=e=>{e.dataTransfer.setData('text/forma',id)};$('user').append(b)}
}else{
drawTree(el)
}
el.parentElement.scrollTop=scroll
}
async function insert(id,p){let im=preload(id);try{await im.decode()}catch{return say('이미지 읽기 실패')}let scale=Math.min(d.w*.8/im.naturalWidth,d.h*.85/im.naturalHeight,1),w=im.naturalWidth*scale,h=im.naturalHeight*scale
let o=item('image',limit(p.x-w/2,0,d.w-w),limit(p.y-h/2,0,d.h-h),w,h);Object.assign(o,{name:pool[id].name,src:id,ratio:true});add([o])}
async function files(arr,p=center()){
let ids=[]
for(let f of arr){if(!f.type.startsWith('image/'))continue;let url=await new Promise(resolve=>{let r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>resolve(null);r.readAsDataURL(f)});if(!url)continue;let id=uid();pool[id]={url,name:f.name};uploads.unshift(id);ids.push(id)}
if(ids.length===1)await insert(ids[0],p);else if(ids.length){tab='assets';left();say(ids.length+'장 추가 · 클릭해서 배치하세요');dirty=true;schedule()}}
$('files').onchange=e=>{files([...e.target.files]);e.target.value=''}
window.ondragover=e=>e.preventDefault();window.ondrop=e=>e.preventDefault()
$('area').ondrop=e=>{e.preventDefault();let b=$('area').getBoundingClientRect(),p={x:(e.clientX-b.left-X)/z,y:(e.clientY-b.top-Y)/z},id=e.dataTransfer.getData('text/forma');if(pool[id])insert(id,p);else files([...e.dataTransfer.files],p)}
window.addEventListener('beforeunload',e=>{if(dirty&&$('status').textContent!=='기기에 저장됨'){e.preventDefault();e.returnValue=''}})
window.onpaste=e=>{if(typing())return;if(e.clipboardData.files.length)files([...e.clipboardData.files]);else if(clip.length)copy(clip)}
function pack(){return {doc:documentState(true),images:Object.fromEntries(uploads.map(id=>[id,pool[id]]))}}
function schedule(){if(!ready)return;clearTimeout(autosave);pending=true;$('status').textContent='변경됨';autosave=setTimeout(flush,500)}
function flush(){clearTimeout(autosave);if(!pending)return;if(!db){$('status').textContent='JSON 저장 필요';return}
let key=projectId;try{let tx=db.transaction(['works','files','meta'],'readwrite'),store=tx.objectStore('works')
store.put({doc:documentState(true),assets:[...uploads],time:Date.now(),view:[X,Y,z]},key)
let fresh=uploads.filter(id=>!stored.has(id));for(let id of fresh)tx.objectStore('files').put(pool[id],key+':'+id)
tx.objectStore('meta').put(key,'last');pending=false
tx.oncomplete=()=>{if(key===projectId){fresh.forEach(id=>stored.add(id));if(!pending)$('status').textContent='기기에 저장됨'}}
tx.onabort=()=>{if(key===projectId){pending=true;$('status').textContent='JSON 저장 필요';say('브라우저 저장 공간을 확인하세요')}}}catch{$('status').textContent='JSON 저장 필요'}}
let stored=new Set()
window.addEventListener('pagehide',flush)
function init(doc,images={},key=uid(),camera){views.clear();clearNavigation()
clearTimeout(autosave);pending=false;stored=new Set(camera?Object.keys(images):[]);cache.clear();pool={...images};uploads=Object.keys(images);projectId=key;folded.clear();layerQuery='';$('layerSearch').value=''
restore(doc.version===1?{frames:[doc],title:doc.title}:doc);sel=[];clip=[];history=[JSON.stringify(state())];pos=0;tab='layers';setTool('move');draw();camera??=views.get(page.id);if(camera){[X,Y,z]=camera;view()}else fit();dirty=false
}
function load(data,key,camera){let {doc,images}=data,frames=doc.version===1?[doc]:doc.frames
if(![1,2,3].includes(doc.version)||!Array.isArray(frames)||!frames.length||typeof doc.title!=='string')throw Error()
validatePages(doc)
for(let [id,m] of Object.entries(images))if(!/^[\w-]+$/.test(id)||id in Object.prototype||!/^data:image\/[\w.+-]+;base64,/.test(m.url))throw Error()
for(let f of frames){if(!Array.isArray(f.items)||![f.w,f.h].every(n=>Number.isFinite(n)&&n>=16&&n<=24000)||!/^#[a-f0-9]{6}$/i.test(f.bg))throw Error()
for(let o of f.items){
if(!validVector(o)||!validShape(o)||!validFlow(o))throw Error()
if(o.corners&&(!Array.isArray(o.corners)||o.corners.length!==4||!o.corners.every(Number.isFinite)))throw Error()
if(o.fx!=null&&(o.kind==='image'||!validFx(o.fx)))throw Error()
if(o.matte&&(!Array.isArray(o.path)||!o.path.includes(o.matte.group)||typeof o.matte.group!=='string'||!Number.isFinite(o.matte.feather)||o.matte.feather<0||o.matte.feather>120||!['alpha','luma'].includes(o.matte.mode)))throw Error()
if(o.axis&&(!Array.isArray(o.axis)||o.axis.length!==4||!o.axis.every(Number.isFinite)))throw Error()
if(['dashSize','dashGap','fillAlpha','endAlpha'].some(k=>o[k]!=null&&!Number.isFinite(o[k])))throw Error()
if(o.stops&&(!Array.isArray(o.stops)||o.stops.length>14||o.stops.some((v,i)=>!hexColor(v.color)||!Number.isFinite(v.at)||v.at<1||v.at>99||i&&v.at<=o.stops[i-1].at||!Number.isFinite(v.alpha)||v.alpha<0||v.alpha>100)))throw Error()
if(o.kind==='pen'&&!validPoints(o.points)||o.mask&&(!validPoints(o.mask.points)||o.kind!=='image'||!o.mask.shape)||!['polygon','pen','image','text','star','rect','line','ellipse'].includes(o.kind)||!/^[-\w]+$/.test(o.id)||o.id in Object.prototype||![o.x,o.y,o.w,o.h,o.angle].every(Number.isFinite)||o.kind==='image'&&!Object.hasOwn(images,o.src))throw Error()}}
init(doc,images,key,camera)}
function read(store,key){return new Promise((resolve,reject)=>{let req=db.transaction(store).objectStore(store).get(key);req.onsuccess=()=>resolve(req.result);req.onerror=reject})}
async function resume(key){let row=await read('works',key);if(!row||row.trash)return false;let images=Object.fromEntries(await Promise.all(row.assets.map(async id=>[id,await read('files',key+':'+id)])));load({doc:row.doc,images},key,row.view);$('status').textContent='기기에 저장됨';db.transaction('meta','readwrite').objectStore('meta').put(key,'last');return true}
on('library',()=>openLibrary())
function start(){ready=true;receiveEffectProject();if(dirty)schedule()}
try{let r=indexedDB.open('forma-pages-editor-v1',2);r.onupgradeneeded=()=>{for(let k of ['works','files','meta','draft'])if(!r.result.objectStoreNames.contains(k))r.result.createObjectStore(k)};r.onerror=start;r.onblocked=()=>say('이전 Forma 탭을 닫고 새로고침하세요')
r.onsuccess=async()=>{db=r.result;db.onversionchange=()=>db.close();try{if(incomingEffect&&opener)return;let id=await read('meta','last');if(!dirty&&id&&await resume(id))return
let old=await read('draft','recent');if(old&&!dirty){load(old);ready=true;schedule();say('V1 도안을 새 프로젝트로 복원했어요')}}catch{say('복원 실패 · JSON을 열어 주세요')}finally{start()}}}catch{start()}

function download(blob,ext){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=d.title.replace(/[\\/:*?"<>|]/g,'_')+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
function save(){download(new Blob([JSON.stringify(pack())],{type:'application/json'}),'json');dirty=false;say('편집용 JSON 다운로드')}
on('save',save)
function replace(fn){flush();if(dirty&&(!db||pending))ask('현재 도안을 닫을까요?','저장하지 않은 변경은 사라질 수 있어요. 보관하려면 취소 후 JSON으로 저장하세요.',fn);else fn()}
on('fresh',()=>replace(()=>{init(blank());schedule()}));on('open',()=>replace(()=>$('json').click()))
$('json').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(f)try{load(JSON.parse(await f.text()));schedule()}catch{say('올바른 Forma JSON 파일을 선택하세요')}}
setupArchive()

function typing(){return !!document.querySelector('dialog[open]')||!!$('richType')||!!$('cropDialog')||$('shelf').open||$('modal').open||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)}
window.onkeydown=e=>{
if(typing()||e.isComposing)return
let k=/^Key[A-Z]$/.test(e.code)?e.code.slice(3).toLowerCase():e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey
if(k==='tab'||mod&&e.code==='Backslash'||quiet&&k==='escape'){e.preventDefault();focusView();return}
if(quiet&&k!==' ')return
if(chosenFrame===d&&!sel.length){if(mod&&k==='d'){e.preventDefault();return duplicateFrame(d)}if(mod&&k==='r'){e.preventDefault();return rename(d)}if(k==='delete'||k==='backspace'){e.preventDefault();return deleteFrame(d)}}
if(draft&&k!==' '){
 if(k==='escape')setTool('move')
 else if(k==='enter')finishPen(draft.target?draft.closed:e.shiftKey)
 else if(['delete','backspace'].includes(k)||mod&&k==='z')removePoint()
 else if(k==='v')setTool('move')
 else return
 return e.preventDefault()
}
if(!mod&&e.shiftKey&&k==='a'){e.preventDefault();return e.altKey?removeFlow():createFlow()}
if(mod&&e.shiftKey&&k==='k')$('files').click()
else if(mod&&(k==='k'||e.code==='Slash'))commands()
else if(mod&&e.shiftKey&&k==='l')toggleItems('lock')
else if(mod&&e.shiftKey&&k==='h')toggleItems('hide')
else if(!mod&&e.shiftKey&&['h','v'].includes(k)&&sel.length)flipLayers(k==='h'?'flipX':'flipY')
else if(!mod&&e.shiftKey&&k==='r')setting('rulers',!rulers)
else if(!mod&&e.shiftKey&&k==='l')setTool('arrow')
else if(!mod&&e.shiftKey&&e.code==='Digit0')zoom(1/z)
else if(!mod&&k==='enter')enterGroup(e.shiftKey)
else if(!mod&&k==='p')setTool('pen')
else if(!mod&&k==='k')setTool('scale')
else if(!mod&&k==='i')pickColor()
else if(mod&&e.altKey&&k==='m'){toggleMask()}
else if(k===' '){space=true;setTool(tool)}
else if(mod&&k==='g'){if(sel.length>1||e.shiftKey)groupItems(e.shiftKey)}
else if(mod&&e.shiftKey&&k==='e')openOutput()
else if(mod&&e.altKey&&k==='s')versions()
else if(mod&&k==='s')save()
else if(mod&&k==='o')$('open').click()
else if(mod&&k==='z')undo(e.shiftKey?1:-1)
else if(mod&&k==='y')undo(1)
else if(mod&&k==='a')select(d.items.map(o=>o.id))
else if(mod&&k==='d'&&sel.length)repeatCopy()
else if(mod&&e.altKey&&['c','v'].includes(k))styles(k==='c')
else if(mod&&k==='c')clip=structuredClone(list())
else if(mod&&k==='v')return
else if(mod&&k==='f')findLayers()
else if(mod&&k==='r'&&e.altKey)batchRename()
else if(!mod&&['pageup','pagedown'].includes(k))switchPage(pages[pages.indexOf(page)+(k==='pageup'?-1:1)]||page)
else if(mod&&k==='r')renameSelection()
else if(mod)return
else if(k==='f')setTool('frame')
else if(k==='1'&&e.shiftKey||k==='!')fitAll()
else if(k==='2'&&e.shiftKey||k==='@')fitSelected()
else if(k==='\\')$('widthFit').click()
else if(k==='escape'&&sel.length===1&&list()[0]?.path.length&&list()[0].path.some(g=>d.items.some(o=>o.id!==sel[0]&&!o.hide&&!o.lock&&o.path.includes(g))))enterGroup(true)
else if(k==='escape'){select([]);setTool('move')}
else if(k==='delete'||k==='backspace')remove()
else if(k==='['||k===']')move(sel,k===']'?1:-1)
else if(k==='0')fit()
else if(k==='+'||k==='=')zoom(1.25)
else if(k==='-')zoom(.8)
else if(k.startsWith('arrow')){for(let o of list()){let n=e.shiftKey?10:1;o.x+=k==='arrowright'?n:k==='arrowleft'?-n:0;o.y+=k==='arrowdown'?n:k==='arrowup'?-n:0}commit()}
else if('vhrolt'.includes(k))$('t-'+['move','hand','rect','ellipse','line','text']['vhrolt'.indexOf(k)]).click()
else return;e.preventDefault()}
window.onkeyup=e=>{if(e.key===' '&&space){space=false;setTool(tool)}}
window.onblur=()=>{space=false;setTool(tool)}
const measure=document.createElement('div');measure.style.cssText='position:absolute;bottom:80px;left:25px;background:#6047ed;color:white;padding:5px;border-radius:5px;pointer-events:none';measure.hidden=true;$('area').append(measure)
function hitFrame(p){return [d,...boards.filter(f=>f!==d)].find(f=>p.x>=f.left-d.left&&p.x<=f.left-d.left+f.w&&p.y>=f.top-d.top&&p.y<=f.top-d.top+f.h)}

// Each editing tab is bound to one project, frame, layer and source revision.
const incomingEffect=location.hash.match(/^#effect=([a-f0-9-]{36})$/)?.[1]
function editEffect(o){
 if(location.protocol==='file:')return say('GitHub Pages에서 연동할 수 있어요')
 const token=crypto.randomUUID(),target=window.open('/effect-studio/#forma='+token,'_blank')
 if(!target)return say('팝업을 허용하고 다시 시도하세요')
 const project=projectId,board=d.uid,layerId=o.id,source=pool[o.src],image=preload(o.src)
 let revision=o.src,busy=false
 const timer=setInterval(()=>{if(target.closed){clearInterval(timer);window.removeEventListener('message',receive)}},3000)
 function reply(type,extra={}){target.postMessage({token,type,...extra},location.origin)}
 async function receive(e){
  if(e.origin!==location.origin||e.source!==target||e.data?.token!==token)return
  const {type,mode,blob}=e.data
  if(type==='ready'){
   try{
    let file
    if(/^data:image\/(jpeg|png|webp|avif);/i.test(source.url))file=await (await fetch(source.url)).blob()
    else{await image.decode();let c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;c.getContext('2d').drawImage(image,0,0);file=await new Promise(r=>c.toBlob(r))}
    if(!file)throw Error()
    reply('source',{blob:file,name:source.name,project:source.effectProject})
   }catch{reply('error')}
   return
  }
  if(type!=='result'||busy||!['replace','add','paper','batch'].includes(mode))return
  busy=true
  try{
   const decoded=await decodeTransfer(e.data)
   const f=allFrames().find(v=>v.uid===board),t=f?.items.find(v=>v.id===layerId)
   if(projectId!==project||!t||t.src!==revision||t.lock||t.hide)throw Error('원래 프로젝트와 레이어 상태를 확인하세요. 새 도안으로도 보낼 수 있어요.')
   if(!boards.includes(f))switchPage(pages.find(p=>p.frames.includes(f)))
   if(f!==d)activate(f,true)
   if(mode==='replace'){t.src=revision=registerEffect(decoded[0]);sel=[t.id]}
   else{
    const created=decoded.map(a=>{
      const v={...t,id:uid(),src:registerEffect(a),path:[...t.path],name:a.label||t.name+' · 효과'}
      if(mode==='paper'||mode==='batch')Object.assign(v,{alpha:1,blend:a.blend,shadow:false,sw:0,light:0,contrast:0,gray:false,hue:0,saturation:0,blur:0})
      return v
    })
    d.items.splice(d.items.indexOf(t)+1,0,...created);sel=created.map(v=>v.id)
   }
   commit();say('Effect Studio에서 받았어요');reply('done')
  }catch(err){reply('error',{message:err.message})}finally{busy=false}
 }
 window.addEventListener('message',receive)
}
async function decodeEffect(blob){
 if(!(blob instanceof Blob)||blob.type!=='image/png')throw Error('PNG 전송 실패')
 let url=await new Promise((resolve,reject)=>{let r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob)})
 let im=new Image();im.src=url;await im.decode()
 return {im,url}
}
async function decodeTransfer(message){
 const list=message.mode==='batch'?message.batch:[message]
 if(!Array.isArray(list)||!list.length)throw Error('레이어를 확인하세요.')
 const decoded=[]
 for(const entry of list){
  const data=await decodeEffect(entry.blob)
  data.label=String(entry.label||entry.name||(message.mode==='paper'?'종이 조각':'')).slice(0,90)
  data.blend=['multiply','screen','overlay','soft-light','difference'].includes(entry.blend)?entry.blend:'source-over'
  if(entry.project?.format==='effect-studio')data.effectProject=entry.project
  decoded.push(data)
 }
 return decoded
}
function registerEffect({im,url,effectProject}){
 let id=uid();pool[id]={name:'Effect Studio.png',url,effectProject};uploads.unshift(id);cache.set(id,im);return id
}
function receiveEffectProject(){
 if(!incomingEffect||!opener)return
 const token=incomingEffect
 async function receive(e){
  if(e.origin!==location.origin||e.source!==opener||e.data?.token!==token||e.data.type!=='result')return
  window.removeEventListener('message',receive)
  try{
   let decoded=await decodeTransfer(e.data),asset=decoded[0],w=asset.im.naturalWidth,h=asset.im.naturalHeight
   if(dirty||d.items.length)throw Error()
   let scale=Math.min(1,24000/Math.max(w,h));w=Math.round(w*scale);h=Math.round(h*scale)
   Object.assign(d,{w:Math.max(16,w),h:Math.max(16,h),title:'Effect Studio',transparent:true})
   const items=decoded.map(a=>Object.assign(item('image',0,0,w,h),{name:a.label||'Effect Studio',src:registerEffect(a),ratio:true,blend:a.blend}))
   add(items);fit();opener.postMessage({token,type:'done'},location.origin)
  }catch{opener.postMessage({token,type:'error'},location.origin)}
 }
 window.addEventListener('message',receive)
 opener.postMessage({token,type:'ready'},location.origin)
}
if(incomingEffect)window.history.replaceState(null,'',location.pathname+location.search)
initDesign();workspace();initNavigation();resize();init(blank())


