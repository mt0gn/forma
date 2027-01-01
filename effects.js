'use strict'
// Parameters are document pixels. No raster data is written to the project.
const fxTypes={
 drop:['외부 그림자','#161622',55,10,3,6],
 inner:['내부 그림자','#000000',70,4,2,3],
 outline:['외곽선','#7557ff',100,3],
 blur:['가우시안 블러','#000000',100,4],
 glow:['글로우','#159aff',90,12],
 neon:['네온','#ff3596',100,16],
 ...printTypes,...graphicTypes,...finishTypes
}
const fxLimit=12
function validFx(a){
 return Array.isArray(a)&&a.length<=fxLimit&&a.every(f=>f&&Object.hasOwn(fxTypes,f.type)&&hexColor(f.color)&&validPrint(f)&&validGraphic(f)&&validFinish(f)&&typeof f.on==='boolean'&&
 [f.opacity,f.radius,f.x,f.y].every(Number.isFinite)&&f.opacity>=0&&f.opacity<=100&&f.radius>=0&&f.radius<=(f.type==="motion"?500:160)&&Math.max(Math.abs(f.x),Math.abs(f.y))<=500)
}
function newEffect(type){
 const [,color,opacity,radius,x=0,y=0]=fxTypes[type]
 return printTypes[type]?{type,color,opacity,radius,x:0,y:0,on:true,...printFields(type)}:{type,color,opacity,radius,x,y,on:true,...graphicFields(type),...finishFields(type)}
}
function fxPadding(o){
 let pad=0,line=0
 for(let f of o.fx||[])if(f.on&&f.opacity){
  if(f.type==='rings'){for(const b of f.bands)line+=b.width+b.gap;continue}
  if(finishTypes[f.type]){if(f.type!=='chrome')pad+=f.radius+2;continue}
  if(graphicTypes[f.type]){pad+=f.type==="progressive"?3*Math.max(f.startBlur,f.radius):f.radius+2;continue}
  if(printTypes[f.type]){if(f.type==='ink'||f.type==='rough')pad+=3*f.radius;continue}
  if(f.type==='outline')line+=f.radius
  else if(f.type!=='inner')pad+=3*f.radius+Math.max(Math.abs(f.x),Math.abs(f.y))
 }
 return Math.ceil(pad+line+3+Math.max(0,...(o.paints||[]).map(b=>b.stroke?b.width:0)))
}
function fxBounds(o){
 const n=nodes[o.id],box=n.getClientRect({relativeTo:layer})
 if(!o.fx?.some(f=>f.on&&f.opacity)&&!o.paints?.some(b=>b.on&&b.stroke))return box
 const pad=fxPadding(o),a=o.angle*Math.PI/180,p=Math.ceil(pad*(Math.abs(Math.cos(a))+Math.abs(Math.sin(a))))
 return {x:box.x-p,y:box.y-p,width:box.width+p*2,height:box.height+p*2}
}
function fxLayer(w,h){
 let c=document.createElement('canvas');c.width=w;c.height=h
 return c.getContext('2d')
}
function fxPaint(ctx,src,mode='source-over',opacity=1,blur=0,x=0,y=0){
 ctx.save();ctx.globalCompositeOperation=mode;ctx.globalAlpha=opacity
 if(blur)ctx.filter='blur('+blur+'px)'
 ctx.drawImage(src,Math.round(x),Math.round(y));ctx.restore()
}
function rasterType(o,node,ratio,pad){
 const width=Math.ceil(node.width()+2*pad),height=Math.ceil(node.height()+2*pad)
 const raw={...o,x:0,y:0,angle:0,w:node.width(),h:node.height(),boxMode:node.attrs.nextMode||o.boxMode,backBlur:0,fx:null,flipX:false,flipY:false,alpha:1,blend:'source-over',shadow:false}
 function stamp(obj){
  const n=make(obj)
  try{return n.toCanvas({x:-pad,y:-pad,width,height,pixelRatio:ratio})}finally{n.destroy()}
 }
 const src=stamp(raw),w=src.width,h=src.height
 const work=fxLayer(w,h),temp=fxLayer(w,h)
 work.drawImage(src,0,0)
 let line=0
 for(let f of o.fx){
  if(!f.on||!f.opacity)continue
  const strength=f.opacity/100,r=f.radius*ratio
  if(printTypes[f.type]){applyPrint(work,f,ratio,pad);continue}
  temp.clearRect(0,0,w,h)
  if(f.type==='rings'){line=ringPass(work,temp,f,line,stamp,raw);continue}
  if(f.type==='extrude'){extrudePass(work,temp,f,ratio);continue}
  if(f.type==='displace'){displacePass(work,temp,f,ratio,pad);continue}
  if(f.type==='chrome'){chromePass(work,temp,f,ratio,node);continue}
  if(graphicTypes[f.type]){graphicPass(work,temp,f,ratio,node);continue}
  if(f.type==='blur'){
   fxPaint(temp,work.canvas,'source-over',1,r)
   if(strength===1)work.clearRect(0,0,w,h)
   else{work.save();work.globalCompositeOperation='destination-out';work.globalAlpha=strength;work.fillRect(0,0,w,h);work.restore()}
   fxPaint(work,temp.canvas,'lighter',strength)
   continue
  }
  if(f.type==='outline'){
   if(!r)continue
   line+=f.radius
   const stroke=stamp({...raw,sw:(o.sw||0)+2*line,stroke:f.color})
   temp.drawImage(stroke,0,0);stroke.width=0
   temp.globalCompositeOperation='source-in';temp.fillStyle=f.color;temp.fillRect(0,0,w,h);temp.globalCompositeOperation='source-over'
   fxPaint(work,temp.canvas,'destination-over',strength)
   continue
  }
  temp.fillStyle=f.color;temp.fillRect(0,0,w,h)
  if(f.type==='inner'){
   fxPaint(temp,src,'destination-out',1,r,f.x*ratio,f.y*ratio)
   fxPaint(temp,src,'destination-in')
   fxPaint(work,temp.canvas,'source-atop',strength)
   continue
  }
  fxPaint(temp,work.canvas,'destination-in')
  if(f.type==='drop')fxPaint(work,temp.canvas,'destination-over',strength,r,f.x*ratio,f.y*ratio)
  else{
   fxPaint(work,temp.canvas,'destination-over',strength,r)
   fxPaint(work,temp.canvas,'destination-over',strength,r*.35)
   if(f.type==='neon'){
    fxPaint(work,temp.canvas,'destination-over',strength,r*.12)
    fxPaint(work,temp.canvas,'source-atop',strength)
    temp.globalCompositeOperation='source-in';temp.fillStyle='white';temp.fillRect(0,0,w,h);temp.globalCompositeOperation='source-over'
    fxPaint(work,temp.canvas,'source-over',strength*.85)
   }
  }
 }
 src.width=temp.canvas.width=0
 return work.canvas
}
function applyTextEffects(n,o,preview){
 if(!o.fx?.some(f=>f.on&&f.opacity))return
 const pad=fxPadding(o)+Math.ceil((o.sw||0)/2+o.fs*.3)
 let bitmap,stamp
 n.sceneFunc(function(context,shape){
  const ctx=context._context,transform=ctx.getTransform()
  const w=Math.ceil(shape.width()+pad*2),h=Math.ceil(shape.height()+pad*2)
  if(preview&&!o.shadow&&(!o.blend||o.blend==='source-over')){
   const {a,b,c,d,e,f}=transform
   const x=e-a*pad-c*pad,y=f-b*pad-d*pad
   if(x+Math.max(0,a*w)+Math.max(0,c*h)<-32||x+Math.min(0,a*w)+Math.min(0,c*h)>ctx.canvas.width+32||
      y+Math.max(0,b*w)+Math.max(0,d*h)<-32||y+Math.min(0,b*w)+Math.min(0,d*h)>ctx.canvas.height+32){
    if(bitmap){bitmap.width=0;bitmap=stamp=null}
    return
   }
  }
  const limit=Math.min(8192/w,8192/h,Math.sqrt((preview?4000000:16000000)/(w*h)))
  const requested=preview?Math.max(.5,Math.min(2,2**Math.ceil(Math.log2(Math.hypot(transform.a,transform.b))))):context.getCanvas().getPixelRatio()
  const ratio=Math.min(requested,limit),key=[shape.width(),shape.height(),ratio,shape.attrs.nextMode].join(':')
  if(stamp!==key){
   if(bitmap)bitmap.width=0
   bitmap=rasterType(o,shape,ratio,pad);stamp=key
  }
  ctx.drawImage(bitmap,-pad,-pad,bitmap.width/ratio,bitmap.height/ratio)
 })
}
function effectCommands(entries){
 if(list().some(t=>t.kind!=='image'))entries.push(['효과 프리셋 · Effect presets',showPresets])
 if(!$('fxStack')||list().length!==1)return
 const aliases={drop:'Drop shadow',inner:'Inner shadow',outline:'Stroke outline',blur:'Layer blur',glow:'Glow',neon:'Neon'}
 for(let [k,v] of Object.entries(printTypes))aliases[k]=v[5]
 for(let [k,v] of Object.entries({...graphicTypes,...finishTypes}))aliases[k]=v[6]
 for(let [type,[label]] of Object.entries(fxTypes))entries.push(['레이어 효과 · '+label+' / '+aliases[type],()=>{
  if($('addFx').disabled)return say('레이어당 최대 12개까지 추가할 수 있어요.')
  const section=$('fxStack').closest('section')
  if(section.classList.contains('shut'))section.querySelector('h3').click()
  $('fxKind').value=type;$('addFx').click()
 }])
}

let fxOpen=-1,fxOwner=null
function effectPanel(o){
 const holder=$('fxStack')
 if(!holder)return
 const stack=o.fx||[]
 if(fxOwner!==o.id){fxOwner=o.id;fxOpen=-1}
 holder.replaceChildren()
 const head=document.createElement('div')
 head.className='fxHead'
 head.innerHTML='<span>레이어 효과</span><select id="fxKind" aria-label="추가할 효과"></select><button id="addFx" title="효과 추가">＋</button>'
 holder.append(head)
 const selector=$('fxKind')
 for(let [title,types] of [['기본 효과',Object.keys(fxTypes).filter(t=>!printTypes[t]&&!graphicTypes[t]&&!finishTypes[t])],['인쇄 질감',Object.keys(printTypes)],['그래픽 효과',Object.keys(graphicTypes)],['고급 그래픽',Object.keys(finishTypes)]]){
  const g=document.createElement('optgroup');g.label=title
  for(let t of types)g.append(new Option(fxTypes[t][0],t))
  selector.append(g)
 }
 function reveal(){
  const active=document.querySelector('#fxStack .fxControls')
  if(active)active.parentElement.scrollIntoView({block:'nearest'})
 }
 function update(index){
  fxOpen=index;o.fx=stack;commit();reveal()
 }
 $('addFx').disabled=stack.length>=fxLimit
 if($('addFx').disabled)$('addFx').title='레이어당 최대 12개'
 on('addFx',()=>{
  const f=newEffect(selector.value)
  if(f.type==='ink'&&hexColor(o.fill))f.color=o.fill
  if(f.type==='noise'&&hexColor(o.fill)){
   const rgb=parseInt(o.fill.slice(1),16)
   if((rgb>>16)*.21+(rgb>>8&255)*.72+(rgb&255)*.07<112)f.color='#eeeeee'
  }
  stack.push(f);update(stack.length-1)
 })
 function move(i,to){
  if(i===to||to<0||to>=stack.length)return
  stack.splice(to,0,stack.splice(i,1)[0]);update(to)
 }
 stack.forEach((f,i)=>{
  const item=document.createElement('div'),bar=document.createElement('div')
  item.className='fxItem';bar.className='fxBar';bar.draggable=true
  function button(title,icon,handler){
   const b=document.createElement('button');b.title=title;b.setAttribute('aria-label',title);b.innerHTML=icon;b.onclick=handler;bar.append(b);return b
  }
  const eye=button('효과 표시 전환',svg('eye',14),()=>{f.on=!f.on;update(fxOpen)})
  eye.setAttribute('aria-pressed',String(f.on))
  const title=button(fxTypes[f.type][0]+' 설정','',()=>{fxOpen=fxOpen===i?-1:i;effectPanel(o);reveal()})
  title.className='fxTitle';title.textContent=fxTypes[f.type][0]
  title.setAttribute('aria-expanded',String(fxOpen===i))
  if(hasFxColor(f))title.style.setProperty('--sample',f.color)
  if(!f.on)bar.classList.add('fxMuted')
  button('위로','↑',()=>move(i,i-1)).disabled=!i
  button('아래로','↓',()=>move(i,i+1)).disabled=i===stack.length-1
  button('효과 삭제','−',()=>{stack.splice(i,1);update(-1)})
  bar.ondragstart=e=>e.dataTransfer.setData('text/forma-effect',String(i))
  bar.ondragover=e=>{if(e.dataTransfer.types.includes('text/forma-effect')){e.preventDefault();bar.classList.add('fxOver')}}
  bar.ondragleave=()=>bar.classList.remove('fxOver')
  bar.ondrop=e=>{e.preventDefault();bar.classList.remove('fxOver');let from=e.dataTransfer.getData('text/forma-effect');if(from!=='')move(+from,i)}
  item.append(bar);holder.append(item)
  if(fxOpen!==i)return
  const controls=document.createElement('div')
  controls.className='fxControls';item.append(controls)
  function field(key,label,min,max){
   const el=document.createElement('label'),input=document.createElement('input')
   el.textContent=label;input.type=key==='color'?'color':'number';input.value=key==='angle'&&f.type==='motion'&&f.angle<0?f.angle+360:f[key];input.id='fx-'+key
   if(key!=='color'){input.min=min;input.max=max;input.step=key==='radius'&&printTypes[f.type]?0.25:1}
   let raf=0
   function apply(){
    f[key]=key==='color'?input.value:limit(+input.value,min,max)
    if(key==='copies')f[key]=Math.round(f[key])
    if(key==='color')title.style.setProperty('--sample',input.value)
   }
   input.oninput=()=>{
    if(input.value==='')return
    apply()
    if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(holder.isConnected)render()})
   }
   input.onchange=()=>{apply();cancelAnimationFrame(raf);input.value=f[key];commit()}
   input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
   el.append(input);controls.append(el)
  }
  if(hasFxColor(f))field('color',f.type==='extrude'?'측면 색':f.type==='chrome'?'금속 색':'색상')
  field('opacity','불투명도 %',0,100)
  const info=printTypes[f.type]
  if(finishTypes[f.type])finishControls(f,controls,field,()=>update(i))
  else if(graphicTypes[f.type]){
   if(f.type==='motion'){
    function pick(label,key,choices,current){
     const host=document.createElement('label'),el=document.createElement('select')
     host.textContent=label;el.id='fx-'+key;el.style.width='100%'
     for(const [v,name] of choices)el.add(new Option(name,v))
     el.value=current;host.append(el);controls.append(host)
     el.onchange=()=>{f[key]=el.value;update(i)}
    }
    const mode=f.directionMode||'both'
    pick('방향 모드','directionMode',[['both','양방향'],['one','단방향'],['fade','점진적 단방향']],mode)
    const keep=document.createElement('button')
    keep.id='fx-keepOriginal';keep.textContent=(f.keepOriginal?'✓ ':'')+'원본 유지'
    keep.setAttribute('aria-pressed',String(!!f.keepOriginal))
    keep.onclick=()=>{f.keepOriginal=!f.keepOriginal;update(i)}
    controls.append(keep)
    if(mode==='fade')pick('감쇠','falloff',[['linear','선형'],['smooth','부드럽게']],f.falloff||'linear')
   }
   if(f.type==='progressive')field('startBlur','시작 흐림 px',0,160)
   field('radius',f.type==='progressive'?'끝 흐림 px':f.type==='motion'?'길이 px':'거리 px',0,f.type==='motion'?500:160)
   field('angle','각도 °',f.type==='motion'?0:-180,f.type==='motion'?360:180)
   if(f.type==='echo')field('copies','잔상 수',1,24)
  }else if(info){
   field('radius',info[6]+' px',.25,160)
   field('amount',info[7]+' %',0,100)
   if(f.type==='halftone')field('angle','각도 °',-180,180)
   else{
    const roll=document.createElement('button');roll.textContent='패턴 변경';roll.title='질감 무늬를 새로 생성'
    roll.onclick=()=>{f.seed=randomPattern();update(i)}
    controls.append(roll)
   }
  }else field('radius',f.type==='outline'?'두께 px':'흐림 px',0,160)
  if(['drop','inner'].includes(f.type)){field('x','X',-500,500);field('y','Y',-500,500)}
  const dup=document.createElement('button');dup.textContent='복제';dup.disabled=stack.length>=fxLimit
  dup.onclick=()=>{stack.splice(i+1,0,structuredClone(f));update(i+1)};controls.append(dup)
 })
}
