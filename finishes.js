'use strict'
const finishTypes={
 rings:['다중 외곽선','#161620',100,0,0,0,'Multiple strokes'],
 extrude:['압출','#42309d',100,16,0,0,'Extrude depth'],
 displace:['디스플레이스먼트','#000000',100,7,0,0,'Displacement map'],
 chrome:['크롬 · 메탈릭','#bbc9df',100,3,0,0,'Chrome metallic']
}
function finishFields(type){
 switch(type){
  case 'rings':return {bands:[{color:'#fff5dc',width:3,gap:0},{color:'#ea3829',width:5,gap:0}]}
  case 'extrude':return {angle:45}
  case 'displace':return {seed:randomPattern(),grainSize:23,x:100,y:65}
  case 'chrome':return {angle:90,shine:90,position:50}
  default:return {}
 }
}
function validFinish(f){
 const range=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
 switch(f.type){
  case 'rings':return Array.isArray(f.bands)&&f.bands.length>=1&&f.bands.length<=6&&f.bands.every(b=>b&&hexColor(b.color)&&range(b.width,.1,160)&&range(b.gap,0,160))
  case 'displace':return Number.isInteger(f.seed)&&range(f.seed,0,2147483647)&&range(f.grainSize,1,600)&&range(f.x,-100,100)&&range(f.y,-100,100)
  case 'chrome':return range(f.shine,0,100)&&range(f.position,10,90)&&range(f.angle,-180,180)
  case 'extrude':return range(f.angle,-180,180)
  default:return true
 }
}
function scaleFinish(f,k){
 if(f.type==='rings')for(const b of f.bands){
  b.width=limit(round(b.width*k),.1,160);b.gap=limit(round(b.gap*k),0,160)
 }
 if(f.type==='displace')f.grainSize=limit(round(f.grainSize*k),1,600)
}
function ringPass(work,temp,f,line,stamp,raw){
 const {width:w,height:h}=work.canvas
 const edge=(size,color)=>stamp({...raw,sw:(raw.sw||0)+2*size,stroke:color})
 for(const b of f.bands){
  line+=b.gap
  const outside=edge(line+b.width,b.color)
  temp.clearRect(0,0,w,h);temp.drawImage(outside,0,0);outside.width=0
  if(b.gap||line){
   const inside=edge(line,b.color)
   fxPaint(temp,inside,'destination-out');inside.width=0
  }
  temp.save();temp.globalCompositeOperation='source-in';temp.fillStyle=b.color;temp.fillRect(0,0,w,h);temp.restore()
  fxPaint(work,temp.canvas,'destination-over',f.opacity/100)
  line+=b.width
 }
 return line
}
function extrudePass(work,temp,f,ratio){
 const r=f.radius*ratio
 if(!r)return
 const {width:w,height:h}=work.canvas,a=f.angle*Math.PI/180
 // Double a contiguous silhouette at each step, then composite the complete side once.
 const count=Math.ceil(Math.log2(1+r)),step=r/(2**count-1)
 temp.drawImage(work.canvas,0,0)
 for(let i=0;i<count;i++){
  const dist=step*2**i
  temp.drawImage(temp.canvas,Math.cos(a)*dist,Math.sin(a)*dist)
 }
 temp.save();temp.globalCompositeOperation='source-in';temp.fillStyle=f.color;temp.fillRect(0,0,w,h);temp.restore()
 fxPaint(work,temp.canvas,'destination-over',f.opacity/100)
}
function displacePass(work,temp,f,ratio,pad){
 if(!f.radius||(!f.x&&!f.y))return
 const {width:w,height:h}=work.canvas,src=work.getImageData(0,0,w,h).data,img=temp.createImageData(w,h),dst=img.data
 const dx=f.radius*ratio*f.x/100,dy=f.radius*ratio*f.y/100,scale=ratio*f.grainSize
 // Local, seeded value noise and premultiplied bilinear sampling keep transparent edges clean.
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=(x-pad*ratio)/scale,v=(y-pad*ratio)/scale
  const X=x+dx*(2*paper(u,v,f.seed)-1),Y=y+dy*(2*paper(u,v,f.seed^0x51ab)-1)
  const l=Math.floor(X),t=Math.floor(Y)
  if(l<0||t<0||l>=w-1||t>=h-1)continue
  const i=(t*w+l)*4,j=i+4*w,k=(y*w+x)*4,ax=X-l,ay=Y-t
  const a=src[i+3]*(1-ax)*(1-ay),b=src[i+7]*ax*(1-ay),c=src[j+3]*(1-ax)*ay,d=src[j+7]*ax*ay
  const alpha=a+b+c+d
  if(!alpha)continue
  dst[k+3]=alpha
  for(let n=0;n<3;n++)dst[k+n]=(src[i+n]*a+src[i+4+n]*b+src[j+n]*c+src[j+4+n]*d)/alpha
 }
 temp.putImageData(img,0,0);mixGraphic(work,temp.canvas,f.opacity/100)
}
function chromePass(work,temp,f,ratio,node){
 const {width:w,height:h}=work.canvas,a=f.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 const length=Math.max(1,(Math.abs(c)*node.width()+Math.abs(s)*node.height())*ratio)
 const dx=c*length/2,dy=s*length/2
 const grad=temp.createLinearGradient(w/2-dx,h/2-dy,w/2+dx,h/2+dy)
 const tint=parseInt(f.color.slice(1),16),shine=f.shine/100,mid=f.position/100
 for(const [at,light] of [[0,.18],[.18,.85],[.27,1],[.36,.68],[.48,.32],[.5,.08],[.515,.94],[.55,1],[.73,.54],[.89,.2],[1,.85]]){
  const value=.54+(light-.54)*shine
  const rgb=[16,8,0].map(n=>{const channel=(tint>>n)&255;return Math.round(value<.6?channel*value/.6:channel+(255-channel)*(value-.6)/.4)})
  grad.addColorStop(at<=.5?at*2*mid:mid+(at-.5)*2*(1-mid),'rgb('+rgb.join(',')+')')
 }
 temp.fillStyle=grad;temp.fillRect(0,0,w,h)
 const bevel=f.radius*ratio
 if(bevel){
  const mask=fxLayer(w,h)
  for(const sign of [1,-1]){
   mask.fillStyle=sign===1?'white':'black';mask.fillRect(0,0,w,h)
   fxPaint(mask,work.canvas,'destination-out',1,bevel*.45,sign*c*bevel,sign*s*bevel)
   fxPaint(temp,mask.canvas,'source-over',.75*shine)
  }
  mask.canvas.width=0
 }
 fxPaint(work,temp.canvas,'source-atop',f.opacity/100)
}

function finishControls(f,controls,field,refresh){
 const button=(host,label,title,fn,disabled=false)=>{
  const b=document.createElement('button');b.textContent=label;b.title=title;b.setAttribute('aria-label',title)
  b.disabled=disabled;b.onclick=fn;host.append(b)
 }
 if(f.type==='rings'){
  const head=document.createElement('small');head.className='ringGrid'
  for(const v of ['색','두께','간격']){const t=document.createElement('span');t.textContent=v;head.append(t)}
  controls.append(head)
  const bands=f.bands
  bands.forEach((b,i)=>{
   const row=document.createElement('div');row.className='ringGrid'
   for(const [k,title] of [['color','색'],['width','두께'],['gap','간격']]){
    const input=document.createElement('input')
    input.type=k==='color'?'color':'number';input.id='band-'+i+'-'+k;input.value=b[k]
    input.setAttribute('aria-label',(i+1)+'단 '+title)
    if(k!=='color'){input.min=k==='width'?.1:0;input.max=160;input.step=.5}
    const apply=()=>{b[k]=k==='color'?input.value:limit(+input.value,+input.min,160)}
    let frame
    input.oninput=()=>{if(input.value==='')return;apply();cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(row.isConnected)render()})}
    input.onchange=()=>{cancelAnimationFrame(frame);apply();refresh()}
    input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
    row.append(input)
   }
   function swap(j){[bands[i],bands[j]]=[bands[j],bands[i]];refresh()}
   button(row,'↑','안쪽으로',()=>swap(i-1),!i)
   button(row,'↓','바깥쪽으로',()=>swap(i+1),i===bands.length-1)
   button(row,'−','외곽선 삭제',()=>{bands.splice(i,1);refresh()},bands.length===1)
   controls.append(row)
  })
  button(controls,'＋ 외곽선','외곽선 추가',()=>{bands.push({width:3,gap:0,color:'#252538'});refresh()},bands.length>=6)
 }else if(f.type==='extrude'){
  field('radius','깊이 px',0,160);field('angle','각도 °',-180,180)
 }else if(f.type==='displace'){
  field('radius','강도 px',0,160);field('grainSize','무늬 크기 px',1,600)
  field('x','X %',-100,100);field('y','Y %',-100,100)
  button(controls,'패턴 변경','새 질감 생성',()=>{f.seed=randomPattern();refresh()})
 }else{
  field('shine','반사 강도 %',0,100);field('position','반사 위치 %',10,90)
  field('radius','모서리 px',0,160);field('angle','조명 각도 °',-180,180)
 }
}
