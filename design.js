'use strict'
let palette=[],paintTarget=null,selectedStop=0,alignmentBase='selection'
const hexColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)
const canPaint=o=>o.kind!=='line'&&o.kind!=='image'&&(o.kind!=='pen'||o.closed)
const rgba=(hex,alpha=100)=>alpha===100?hex:hex+Math.round(limit(alpha,0,100)*2.55).toString(16).padStart(2,'0')
function paintStops(o){
 return [{at:0,color:o.fill,alpha:o.fillAlpha??100},...(o.stops||[]),{at:100,color:o.endColor||'#5940ff',alpha:o.endAlpha??100}]
}
function paintGeometry(o,n){
 let w=n.width(),h=n.height(),radial=o.radial
 if(o.axis){
  let [x,y,u,v]=o.axis
  return [{x:x*w,y:y*h},{x:u*w,y:v*h}]
 }
 let a=(o.direction??90)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),l=(Math.abs(w*c)+Math.abs(h*s))/2
 return [radial?{x:w/2,y:h/2}:{x:w/2-c*l,y:h/2-s*l},{x:w/2+c*l,y:h/2+s*l}]
}
function paintNode(n,o){
 if(!canPaint(o))return
 if(!o.gradient){n.fill(rgba(o.fill,o.fillAlpha));return}
 let [p,q]=paintGeometry(o,n),stops=paintStops(o).flatMap(v=>[v.at/100,rgba(v.color,v.alpha)])
 if(o.radial)n.setAttrs({fillPriority:'radial-gradient',fillRadialGradientStartPoint:p,fillRadialGradientEndPoint:p,fillRadialGradientStartRadius:0,fillRadialGradientEndRadius:Math.max(.001,Math.hypot(q.x-p.x,q.y-p.y)),fillRadialGradientColorStops:stops})
 else n.setAttrs({fillPriority:'linear-gradient',fillLinearGradientStartPoint:p,fillLinearGradientEndPoint:q,fillLinearGradientColorStops:stops})
}
function typeGradient(c,node,o,local){
 let [p,q]=paintGeometry(o,node)
 let [a,b]=local(p),[x,y]=local(q)
 let grad=o.radial?c.createRadialGradient(a,b,0,a,b,Math.max(.001,Math.hypot(x-a,y-b))):c.createLinearGradient(a,b,x,y)
 for(let v of paintStops(o))grad.addColorStop(v.at/100,rgba(v.color,v.alpha))
 return grad
}
function writeStops(o,all){
 let a=all[0],b=all.at(-1)
 Object.assign(o,{fill:a.color,fillAlpha:a.alpha,endColor:b.color,endAlpha:b.alpha,stops:all.slice(1,-1)})
}
function swatch(hex,fn,title=hex){
 let b=document.createElement('button')
 b.className='chip';b.style.backgroundColor=hex;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;return b
}
function listColors(scope){
 const map=new Map()
 function put(obj,k,fallback){
  let hex=obj[k]||fallback
  if(!hexColor(hex))return
  hex=hex.toLowerCase()
  if(!map.has(hex))map.set(hex,[])
  map.get(hex).push([obj,k])
 }
 function visit(o){
  if(canPaint(o)){
   if(!o.hollow)put(o,'fill')
   if(o.gradient&&!o.hollow){put(o,'endColor','#5940ff');for(let t of o.stops||[])put(t,'color')}
   if(o.kind==='text')for(let t of Object.values(o.marks||{}))put(t,'color')
  }
  if(o.sw||o.hollow)put(o,'stroke')
  for(let f of o.fx||[])if(hasFxColor(f))put(f,'color')
  if(o.shadow)put(o,'shade','#171223')
 }
 if(scope==='selection')list().forEach(visit)
 else for(let f of scope==='frame'?[d]:scope==='page'?boards:allFrames()){if(!f.transparent)put(f,'bg');f.items.forEach(visit)}
 return map
}
function colorBook(){
 const dlg=$('colorsDialog'),scope=$('colorScope'),rows=$('usedColors')
 scope.options[0].disabled=!sel.length;scope.value=sel.length?'selection':'frame'
 function refresh(){
  rows.replaceChildren()
  let colors=listColors(scope.value)
  if(!colors.size)rows.textContent='변경할 색상이 없어요.'
  for(let [hex,refs] of colors){
   let r=document.createElement('div');r.className='row colorEntry'
   r.innerHTML='<input type="color" aria-label="교체할 색상" value="'+hex+'"><input aria-label="HEX" maxlength="7" value="'+hex.toUpperCase()+'"><small>'+refs.length+'곳</small>'+btn('','교체')+btn('','＋','프로젝트 팔레트에 추가')
   let [c,t,count,apply,pin]=r.children
   t.oninput=()=>{if(hexColor(t.value))c.value=t.value}
   c.oninput=()=>t.value=c.value.toUpperCase()
   apply.onclick=()=>{
    let v=t.value.trim().toLowerCase()
    if(!v.startsWith('#'))v='#'+v
    if(!hexColor(v)){t.focus();return}
    for(let [obj,k] of refs)obj[k]=v
    logColor(v);commit();refresh()
   }
   pin.onclick=()=>{pinColor(hex);showPalette()}
   rows.append(r)
  }
 }
 function showPalette(){
  let target=$('savedColors');target.replaceChildren()
  if(!palette.length)target.textContent='색상 옆 ＋를 눌러 보관하세요.'
  palette.forEach((v,i)=>{
   let r=document.createElement('div');r.className='row colorEntry'
   let label=document.createElement('input');label.value=v.name;label.maxLength=48;label.setAttribute('aria-label','팔레트 이름')
   label.onchange=()=>{v.name=label.value.trim()||v.hex;commit()}
   let del=document.createElement('button');del.textContent='−';del.title='팔레트에서 제거';del.onclick=()=>{palette.splice(i,1);commit();showPalette()}
   let use=()=>{if(!list().some(canPaint))return;applyFill(v.hex);dlg.close()}
   let b=swatch(v.hex,use,'선택한 채우기에 적용 · '+v.hex);b.disabled=!list().some(canPaint)
   let val=document.createElement('small');val.textContent=v.hex
   r.append(b,label,val,del);target.append(r)
  })
 }
 scope.onchange=refresh;refresh();showPalette();dlg.showModal()
}
function pinColor(hex){
 if(!hexColor(hex)||palette.some(t=>t.hex===hex.toLowerCase()))return
 palette.push({hex:hex.toLowerCase(),name:'색상 '+(palette.length+1)});commit()
}
function applyFill(hex){
 logColor(hex)
 for(let o of list().filter(canPaint))o.fill=hex
 commit()
}
async function extractColors(o){
 let im=preload(o.src)
 try{await im.decode()}catch{return say('이미지를 읽을 수 없어요')}
 if(!list().includes(o))return
 let canvas=document.createElement('canvas');canvas.width=canvas.height=100
 let ctx=canvas.getContext('2d'),bins=new Map()
 ctx.drawImage(im,0,0,100,100)
 let pixels=ctx.getImageData(0,0,100,100).data
 for(let i=0;i<pixels.length;i+=4){
  if(pixels[i+3]<128)continue
  let [r,g,b]=pixels.subarray(i,i+3),key=(r>>5)*64+(g>>5)*8+(b>>5)
  let cell=bins.get(key)||[0,0,0,0];cell[0]+=r;cell[1]+=g;cell[2]+=b;cell[3]++;bins.set(key,cell)
 }
 let chosen=[]
 for(let cell of [...bins.values()].sort((a,b)=>b[3]-a[3])){
  let rgb=cell.slice(0,3).map(v=>Math.round(v/cell[3]))
  if(chosen.some(c=>Math.hypot(...c.map((v,i)=>v-rgb[i]))<54))continue
  chosen.push(rgb);if(chosen.length===6)break
 }
 const before=palette.length
 for(let rgb of chosen){
  let hex='#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('')
  if(!palette.some(v=>v.hex===hex))palette.push({hex,name:'사진 '+(palette.length+1)})
 }
 if(palette.length>before)commit()
 colorBook()
}

function gradientPanel(host,o){
 const all=paintStops(o)
 const stops=all.map(v=>rgba(v.color,v.alpha)+' '+v.at+'%').join(',')
 const mode=o.gradient?(o.radial?'radial':'linear'):'solid'
 host.innerHTML=row('<select aria-label="채우기 유형" id="paintMode"><option value="solid">단색</option><option value="linear">선형</option><option value="radial">방사형</option></select>',btn('pinFill','＋ 저장','시작색을 팔레트에 저장'))+
 (o.gradient?'<div id="rail" title="빈 곳을 클릭해 색상 추가"></div>'+
 row(btn('paintAdd','＋ 색상'),btn('paintFlip','반전'),btn('paintDelete','삭제'))+
 row('<label>색상<input type="color" id="stopColor"></label>','<label>HEX<input id="stopHex" maxlength="7"></label>','<label>위치 %<input type="number" id="stopAt" min="0" max="100"></label>'):'')+
 row('<label>불투명도 %<input type="number" id="stopAlpha" min="0" max="100"></label>',o.gradient?'<label>각도 °<input id="paintAngle" type="number" min="-360" max="360"></label>':'')+
 (o.gradient?row(btn('axisEdit',paintTarget===o.id?'캔버스 조절 완료':'캔버스에서 조절')):'')
 $('paintMode').value=mode
 $('paintMode').onchange=e=>{
  o.gradient=e.target.value!=='solid';o.radial=e.target.value==='radial';delete o.axis
  selectedStop=0;paintTarget=o.gradient?o.id:null;commit()
 }
 on('pinFill',()=>{pinColor(all[selectedStop]?.color||o.fill);say('프로젝트 팔레트에서 확인하세요')})
 selectedStop=o.gradient?limit(selectedStop,0,all.length-1):0
 const active=all[selectedStop]
 $('stopAlpha').value=active.alpha
 function save(){writeStops(o,all);commit()}
 $('stopAlpha').onchange=e=>{active.alpha=limit(+e.target.value,0,100);save()}
 if(!o.gradient)return
 const rail=$('rail')
 rail.style.backgroundImage='linear-gradient(90deg,'+stops+')'
 function add(at){
  if(all.length>=16)return say('색상은 최대 16개까지 추가할 수 있어요')
  at=limit(Math.round(at),1,99)
  let hi=all.findIndex(s=>s.at>=at),a=all[hi-1],b=all[hi]
  if(b.at===at){selectedStop=hi;return panels()}
  let mix=(at-a.at)/(b.at-a.at),interp=(a,b)=>Math.round(a+(b-a)*mix)
  let color='#'+[1,3,5].map(i=>interp(parseInt(a.color.slice(i,i+2),16),parseInt(b.color.slice(i,i+2),16)).toString(16).padStart(2,'0')).join('')
  all.splice(hi,0,{at,color,alpha:interp(a.alpha,b.alpha)});selectedStop=hi;save()
 }
 rail.onclick=e=>{if(e.target===rail)add(100*e.offsetX/rail.clientWidth)}
 all.forEach((v,i)=>{
  const b=swatch(v.color,()=>{selectedStop=i;panels()},v.at+'% · '+v.color)
  b.style.left=v.at+'%';b.classList.toggle('current',i===selectedStop)
  b.onpointerdown=e=>{
   if(!i||i===all.length-1)return
   b.setPointerCapture(e.pointerId);const rect=rail.getBoundingClientRect()
   b.onpointermove=m=>{
    v.at=limit(Math.round((m.clientX-rect.left)*100/rect.width),all[i-1].at+1,all[i+1].at-1)
    b.style.left=v.at+'%';rail.style.backgroundImage='linear-gradient(90deg,'+all.map(t=>rgba(t.color,t.alpha)+' '+t.at+'%').join(',')+')'
    writeStops(o,all);render()
   }
   b.onlostpointercapture=()=>{selectedStop=i;commit()}
  }
  rail.append(b)
 })
 on('paintFlip',()=>{all.reverse();for(let v of all)v.at=100-v.at;selectedStop=all.length-1-selectedStop;save()})
 on('paintAdd',()=>{
  let j=1;for(let i=2;i<all.length;i++)if(all[i].at-all[i-1].at>all[j].at-all[j-1].at)j=i
  add((all[j].at+all[j-1].at)/2)
 })
 $('paintDelete').disabled=$('stopAt').disabled=selectedStop===0||selectedStop===all.length-1
 on('paintDelete',()=>{all.splice(selectedStop--,1);save()})
 $('stopAt').value=active.at
 $('stopAt').onchange=e=>{active.at=limit(Math.round(+e.target.value),all[selectedStop-1].at+1,all[selectedStop+1].at-1);save()}
 $('stopHex').value=$('stopColor').value=active.color
 $('stopColor').oninput=e=>{active.color=e.target.value;$('stopHex').value=active.color;writeStops(o,all);render()}
 for(let id of ['stopHex','stopColor'])$(id).onchange=e=>{
  let color=e.target.value.trim();if(!color.startsWith('#'))color='#'+color
  if(!hexColor(color))return panels()
  active.color=color;logColor(color);save()
 }
 const [start,end]=paintGeometry(o,nodes[o.id])
 $('paintAngle').value=round(Math.atan2(end.y-start.y,end.x-start.x)*180/Math.PI)
 $('paintAngle').onchange=e=>{o.direction=limit(+e.target.value,-360,360);delete o.axis;commit()}
 on('axisEdit',()=>{paintTarget=paintTarget===o.id?null:o.id;render();panels()})
}
function designPanel(root,a,find){
 let o=a.at(-1),single=a.length===1
 let colors=document.createElement('section')
 colors.innerHTML='<h3>색상</h3><div class="collection"></div>'+row(btn('openColors',a.length?'선택 색상 · 문서 색상':'문서 색상 · 팔레트'),single&&o.src?btn('extract','사진 색 추출'):'')
 const chips=colors.querySelector('.collection')
 for(let v of palette.slice(0,16)){
  let b=swatch(v.hex,()=>a.some(canPaint)?applyFill(v.hex):colorBook(),v.name+' · '+v.hex)
  chips.append(b)
 }
 if(single&&canPaint(o)){
  let section=document.createElement('section')
  section.innerHTML='<h3>채우기 방식</h3><div></div>'
  let box=section.lastChild
  let ref=find('텍스트')||find('정렬')||find('스타일')
  ref.after(section);section.after(colors)
  gradientPanel(box,o)
 }else if(a.length)(find('정렬')||root.firstChild).after(colors)
 else root.firstChild.after(colors)
 on('openColors',colorBook)
 if($('extract'))on('extract',()=>extractColors(o))
 if(single)detailFields(o)
 if(a.length>1){
  let align=find('정렬')
  align.insertAdjacentHTML('afterbegin','<label>정렬 기준<select id="alignBase"><option value="selection">선택 영역</option><option value="frame">프레임</option></select></label>')
  for(let t of units())$('alignBase').add(new Option('고정 · '+t.items[0].name+(t.items.length>1?' 외 '+(t.items.length-1):''),'key:'+t.items[0].id));if(!Array.from($('alignBase').options).some(o=>o.value===alignmentBase))alignmentBase='selection';  $('alignBase').value=alignmentBase;$('alignBase').onchange=e=>alignmentBase=e.target.value
  align.insertAdjacentHTML('beforeend',row(btn('tidy','간격 정리'),btn('gapHandles',spacingKey===selectionKey()?'조절 완료':'간격 핸들')))
  on('tidy',()=>{const axis=mainAxis();alignmentBase='selection';arrange(axis)})
  if(units().length<2){
   for(let id of ['gap-x','gap-y','dx','dy','tidy','gapHandles'])if($(id))$(id).disabled=true
   $('alignBase').value='frame';$('alignBase').disabled=true
  }
  on('gapHandles',()=>{spacingKey=spacingKey===selectionKey()?null:selectionKey();render();panels()})
  const mixed=a.some(v=>v.alpha!==o.alpha)
  align.insertAdjacentHTML('beforeend','<label>전체 불투명도 %<input id="multiAlpha" type="number" min="0" max="100" placeholder="혼합"></label>')
  if(!mixed)$('multiAlpha').value=round(o.alpha*100)
  $('multiAlpha').onchange=e=>patch('alpha',limit(+e.target.value,0,100)/100)
 }
}
function cornerValues(o){
 return o.corners?.map(v=>limit(v,0,Math.min(o.w,o.h)/2))??o.radius
}
function cornerOutline(o){
 let [a,b,c,d]=cornerValues(o),w=o.w,h=o.h,k=.55228475
 let p=[[a,0,a*(1-k),0,a,0],[w-b,0,w-b,0,w-b*(1-k),0],
 [w,b,w,b*(1-k),w,b],[w,h-c,w,h-c,w,h-c*(1-k)],
 [w-c,h,w-c*(1-k),h,w-c,h],[d,h,d,h,d*(1-k),h],
 [0,h-d,0,h-d*(1-k),0,h-d],[0,a,0,a,0,a*(1-k)]]
 return mapPath(p,(x,y)=>[x/w,y/h])
}
function detailFields(o){
 let radius=$('f-radius')
 if(radius){
  let slot=document.createElement('div')
  radius.parentElement.after(slot)
  slot.innerHTML=row(btn('corners',o.corners?'모서리 통합':'모서리 개별 설정'))
  on('corners',()=>{
   if(o.corners){o.radius=o.corners[0];delete o.corners}else o.corners=Array(4).fill(o.radius)
   commit()
  })
  if(o.corners){
   radius.parentElement.hidden=true
   let labels=['좌상','우상','우하','좌하']
   for(let indices of [[0,1],[3,2]])slot.insertAdjacentHTML('beforeend',row(...indices.map(i=>'<label>'+labels[i]+'<input id="corner'+i+'" type="number" min="0" max="5000" value="'+o.corners[i]+'"></label>')))
   labels.forEach((_,i)=>$('corner'+i).onchange=e=>{o.corners[i]=limit(+e.target.value,0,5000);commit()})
  }
 }
 if(o.kind==='text')return
 let style=document.createElement('div')
 $('f-sw').closest('.row').after(style)
 style.innerHTML='<select id="strokeMode" aria-label="선 모양"><option value="solid">실선</option><option value="dash">파선</option><option value="dot">점선</option></select>'
 $('strokeMode').value=o.strokeMode||'solid'
 $('strokeMode').onchange=e=>{o.strokeMode=e.target.value;if(!o.sw)o.sw=2;commit()}
 if(o.strokeMode==='dash'){
  style.insertAdjacentHTML('beforeend',row('<label>선 길이<input id="dashSize" type="number" min="1" max="1000" value="'+(o.dashSize||12)+'"></label>','<label>간격<input id="dashGap" type="number" min="1" max="1000" value="'+(o.dashGap||8)+'"></label>'))
  for(let k of ['dashSize','dashGap'])$(k).onchange=e=>patch(k,limit(+e.target.value,1,1000))
 }
}

// A complete group acts as one object. Direct selections keep their own bounds.
let spacingKey=null,handles
function selectionKey(){return d.uid+':'+sel.join(',')}
function units(){
 let picked=list(),groups=new Map(),complete=new Map()
 for(let o of d.items)if(!o.hide&&!o.lock)for(let g of o.path)complete.set(g,(complete.get(g)??true)&&sel.includes(o.id))
 for(let o of picked){
  let key=o.path.find(g=>complete.get(g))||o.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(o)
 }
 return [...groups.values()].map(items=>{
  let boxes=items.map(o=>nodes[o.id].getClientRect({relativeTo:layer,skipShadow:true,skipStroke:o.kind==="text"}))
  let x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y))
  return {items,x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y}
 })
}
function mainAxis(){
 let a=units()
 let span=k=>Math.max(...a.map(v=>v[k]))-Math.min(...a.map(v=>v[k]))
 return span('x')>=span('y')?'x':'y'
}
function offsetUnit(t,k,n){
 for(let o of t.items)o[k]=round(o[k]+n)
}
function alignUnits(k){
 let a=units(),x=k<3?'x':'y',w=k<3?'width':'height',board=a.length===1||alignmentBase==='frame'
 let lo=board?0:Math.min(...a.map(t=>t[x])),hi=board?(k<3?d.w:d.h):Math.max(...a.map(t=>t[x]+t[w]))
 let fixed=!board&&a.find(t=>'key:'+t.items[0].id===alignmentBase);if(fixed){lo=fixed[x];hi=lo+fixed[w]}
  for(let t of a)if(t!==fixed)offsetUnit(t,x,lo+(hi-lo-t[w])*(k%3)/2-t[x])
 commit()
}
function gapInfo(axis){
 let w=axis==='x'?'width':'height',a=units().sort((p,q)=>p[axis]-q[axis])
 let gaps=a.slice(1).map((v,i)=>round(v[axis]-a[i][axis]-a[i][w]))
 return {a,w,gaps,mean:gaps.length?round(gaps.reduce((n,t)=>n+t,0)/gaps.length):0}
}
function arrange(axis,value,tidy=true){
 let {a,w,mean}=gapInfo(axis)
 if(a.length<2)return say('그룹 내부를 정렬하려면 먼저 그룹을 해제하세요')
 let start=a[0][axis],other=axis==='x'?'y':'x',h=other==='x'?'width':'height'
 let center=a[0][other]+a[0][h]/2
 value??=tidy?Math.max(0,mean):mean
 for(let t of a){
  offsetUnit(t,axis,start-t[axis])
  if(tidy)offsetUnit(t,other,center-t[other]-t[h]/2)
  start+=t[w]+value
 }
 commit()
}
function designHandles(){
 if(!handles){handles=new K.Group();ui.add(handles)}
 handles.destroyChildren()
 if(!sel.includes(paintTarget)||sel.length!==1||!list()[0]?.gradient)paintTarget=null
 if(spacingKey!==selectionKey())spacingKey=null
 if(tool!=='move'||quiet||space)return
 if(paintTarget){
  let o=list()[0],node=nodes[o.id],transform=node.getTransform().copy()
  let points=paintGeometry(o,node).map(v=>transform.point(v))
  let line=new K.Line({stroke:'#0d99ff',strokeWidth:2/z,listening:false})
  handles.add(line)
  const update=()=>line.points(points.flatMap(p=>[p.x,p.y]))
  update()
  points.forEach((p,i)=>{
   let knob=new K.Circle({...p,radius:7/z,fill:i?o.endColor||'#5940ff':o.fill,stroke:'white',strokeWidth:2/z,shadowColor:'black',shadowBlur:4/z,draggable:true})
   handles.add(knob)
   knob.on('dragmove',()=>{
    points[i]=knob.position();update()
    let inv=transform.copy().invert()
    o.axis=points.map(t=>inv.point(t)).flatMap(t=>[t.x/node.width(),t.y/node.height()])
    paintNode(node,o);node.getLayer().batchDraw()
   })
   knob.on('dragend',()=>commit())
  })
 }else if(spacingKey){
  let axis=mainAxis(),{a,w,mean}=gapInfo(axis),horizontal=axis==='x',other=horizontal?'y':'x',h=horizontal?'height':'width'
  a.slice(1).forEach((t,i)=>{
   let mid=(a[i][axis]+a[i][w]+t[axis])/2,cross=(t[other]+t[h]/2+a[i][other]+a[i][h]/2)/2
   let knob=new K.Rect({[axis]:mid,[other]:cross,width:horizontal?7/z:22/z,height:horizontal?22/z:7/z,offsetX:(horizontal?3.5:11)/z,offsetY:(horizontal?11:3.5)/z,cornerRadius:3/z,fill:'#ed3777',stroke:'white',strokeWidth:1/z,draggable:true})
   handles.add(knob)
   let v=mean
   knob.on('dragmove',()=>{
    knob[other](cross);v=Math.round(mean+(knob[axis]()-mid)/(i+.5))
    let current=a[0][axis]
    a.forEach(unit=>{
     for(let o of unit.items)nodes[o.id][axis](o[axis]+current-unit[axis])
     current+=unit[w]+v
    })
    measure.hidden=false;measure.textContent='간격 '+v+' px'
   })
   knob.on('dragend',()=>{
    measure.hidden=true
    for(let unit of a)for(let o of unit.items)o[axis]=round(nodes[o.id][axis]())
    commit()
   })
  })
 }
}
function initDesign(){
 const quick=document.createElement('button')
 quick.id='colorQuick';quick.title='색상 관리 · 프로젝트 팔레트'
 quick.innerHTML='<svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" fill="none" stroke-width="1.5"><circle cx="10" cy="6.8" r="5.3"/><circle cx="6.4" cy="13" r="5.3"/><circle cx="13.6" cy="13" r="5.3"/></svg>'
 quick.onclick=colorBook;$('findAction').after(quick)
 document.body.insertAdjacentHTML('beforeend','<dialog id="colorsDialog"><form method="dialog"><button aria-label="닫기">×</button></form><h3>색상 관리</h3><select id="colorScope" aria-label="교체 범위"><option value="selection">선택 레이어</option><option value="frame">현재 프레임</option><option value="page">현재 페이지</option><option value="document">문서 전체</option></select><p class="hint">교체는 선택 범위의 숨김·잠금 레이어도 포함합니다. 사진 원본은 유지됩니다.</p><div id="usedColors"></div><h3>프로젝트 팔레트</h3><div id="savedColors"></div></dialog>')
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!typing()&&(spacingKey||paintTarget)){
   e.stopImmediatePropagation();spacingKey=null;paintTarget=null;draw()
  }
 },true)
 tr.on('transformstart',()=>handles?.hide())
 tr.on('transformend',()=>{handles?.show();designHandles()})
}
