'use strict'
// The mask source stays editable in the normal layer list. Its group ID links the content.
function maskSource(items=list(),frame=d){
 if(!items.length)return
 return frame.items.find(t=>t.matte&&items.every(o=>o.path.includes(t.matte.group)))
}
function candidates(items){
 return items.filter(o=>!o.mask&&['rect','ellipse','star','polygon','text','image','pen'].includes(o.kind)&&(o.kind!=='pen'||o.closed))
}
function suggested(items){
 const a=candidates(items)
 return a.find(o=>o.kind!=='image')||a[0]
}
function canMask(items){
 const keys=new Set(d.items.filter(t=>t.matte).map(t=>t.matte.group))
 return items.length>1&&suggested(items)&&!items.some(t=>t.path.some(k=>keys.has(k)))
}
function createMatte(items,source){
 if(!canMask(items)||!items.includes(source))return say('마스크 원본과 내용 레이어를 함께 선택하세요.')
 const group=uid()
 d.groups[group]='마스크 · '+source.name
 for(let t of items)t.path.unshift(group)
 source.matte={group,invert:false,feather:0,mode:'alpha'}
 sel=items.map(t=>t.id)
 commit()
}
function releaseMatte(source){
 const group=source.matte.group
 const family=d.items.filter(t=>t.path.includes(group))
 for(let t of family)t.path=t.path.filter(g=>g!==group)
 delete source.matte;delete d.groups[group]
 sel=family.filter(o=>!o.lock&&!o.hide).map(t=>t.id);commit()
}
function cleanMattes(){
 for(let t of d.items)if(t.matte){
  const id=t.matte.group
  if(!t.path.includes(id)||!d.items.some(o=>o!==t&&o.path.includes(id))){
   delete t.matte
   for(let o of d.items)o.path=o.path.filter(k=>k!==id)
  }
 }
}
function remapMatte(t,map){
 if(t.flow)t.flow.group=map.get(t.flow.group)
 if(t.matte)t.matte.group=map.get(t.matte.group)
 return t
}
function toggleMask(){
 const a=list(),s=maskSource(a)
 if(s)return releaseMatte(s)
 if(a.length===1&&a[0].mask)return releaseMask(a[0])
 createMatte(a,suggested(a))
}
function detachLegacy(im){
 const {shape,points,base,index}=im.mask
 const v={...shape,id:uid(),path:[...im.path]}
 if(base&&im.w===base[2]&&im.h===base[3]&&im.angle===base[4]){
  v.x+=im.x-base[0];v.y+=im.y-base[1]
 }else fitPath(v,transformPath(points,im),true)
 delete im.mask
 d.items.splice(Math.min(index,d.items.length),0,v)
 return v
}
function releaseMask(im){
 const v=detachLegacy(im)
 sel=[im.id,v.id];commit()
}
function flipLayers(axis){
 const a=list(),horizontal=axis==='flipX'
 if(!a.length)return
 const boxes=a.map(t=>nodes[t.id].getClientRect({relativeTo:layer,skipShadow:true}))
 const left=Math.min(...boxes.map(b=>b.x)),right=Math.max(...boxes.map(b=>b.x+b.width))
 const top=Math.min(...boxes.map(b=>b.y)),bottom=Math.max(...boxes.map(b=>b.y+b.height))
 for(let t of a){
  const theta=t.angle*Math.PI/180,w=nodes[t.id].width(),h=nodes[t.id].height()
  if(a.length>1){
   if(horizontal){t.x=left+right-t.x-w*Math.cos(theta);t.y+=w*Math.sin(theta)}
   else{t.x-=h*Math.sin(theta);t.y=top+bottom-t.y-h*Math.cos(theta)}
   t.angle=-t.angle
  }
  if(t.kind==='pen')t.points=mapPath(t.points,(x,y)=>horizontal?[1-x,y]:[x,1-y])
  else t[axis]=!t[axis]
 }
 commit()
}
function maskActions(){
 const a=list(),s=maskSource(a)
 if(s)return [['마스크 반전',()=>{s.matte.invert=!s.matte.invert;commit()}],['마스크 해제',()=>releaseMatte(s)]]
 if(canMask(a))return [['마스크 만들기',()=>createMatte(a,suggested(a))]]
 if(a.length===1&&a[0].mask)return [['마스크 경로 편집',()=>beginPathEdit(a[0])],['개별 편집으로 전환',()=>{
  const v=detachLegacy(a[0]);v.alpha=1;v.sw=0;v.shadow=false;v.fill='#000000';v.gradient=false
  createMatte([a[0],v],v)
 }],['마스크 해제',()=>releaseMask(a[0])]]
 return []
}
function compositePanel(a){
 if(!a.length)return
 const position=$('f-angle')?.closest('section')||$('al0')?.closest('section')
 if(position){
  position.insertAdjacentHTML('beforeend','<div class="row flips"><button id="flipX" title="Shift+H">↔ 좌우 반전</button><button id="flipY" title="Shift+V">↕ 상하 반전</button></div>')
  for(let axis of ['flipX','flipY']){
   $(axis).classList.toggle('enabled',a.every(t=>t[axis]))
   on(axis,()=>flipLayers(axis))
  }
 }
 const button=$('maskAction0')
 if(!button)return
 const s=maskSource(a),box=button.parentElement
 if(!s&&canMask(a)){
  const input=document.createElement('select')
  input.id='maskFrom';input.setAttribute('aria-label','마스크 원본')
  for(let t of candidates(a))input.add(new Option('원본 · '+t.name,t.id))
  input.value=suggested(a).id;box.before(input)
  button.onclick=()=>createMatte(a,a.find(t=>t.id===input.value))
 }else if(s){
  const m=s.matte,content=d.items.filter(o=>o!==s&&o.path.includes(m.group))
  const controls=document.createElement('div');controls.id='matteControls'
  controls.innerHTML='<label>편집 대상<select id="maskChild"></select></label><div class="row"><label>마스크 방식<select id="matteMode"><option value="alpha">알파</option><option value="luma">밝기</option></select></label><label>페더 (px)<input type="number" min="0" max="120" id="matteSoft"></label></div>'
  box.before(controls)
  const pick=$('maskChild')
  pick.add(new Option('전체 그룹',''))
  for(let t of [s,...content])pick.add(new Option((t===s?'마스크 · ':'내용 · ')+t.name,t.id,false,a.length===1&&a[0]===t))
  pick.onchange=()=>select(pick.value?[pick.value]:[s,...content].map(t=>t.id),true,true)
  $('matteMode').value=m.mode
  $('matteMode').onchange=e=>{m.mode=e.target.value;commit()}
  $('matteSoft').value=m.feather
  $('matteSoft').onchange=e=>{m.feather=limit(+e.target.value,0,120);commit()}
  button.textContent=m.invert?'✓ 반전 적용 중':'마스크 반전'
  button.classList.toggle('enabled',m.invert);button.setAttribute('aria-pressed',String(m.invert))
  if(s.kind==='pen'&&a.length===1&&a[0]===s)button.title='벡터 경로에서 점을 편집할 수 있어요'
 }
}
function mirrorNode(node,o){
 if(!o.flipX&&!o.flipY)return
 const original=node.sceneFunc(),hit=node.hitFunc()
 function mirror(draw){
  return function(ctx,shape){
   ctx.save()
   ctx.translate(o.flipX?shape.width():0,o.flipY?shape.height():0)
   ctx.scale(o.flipX?-1:1,o.flipY?-1:1)
   draw.call(shape,ctx,shape);ctx.restore()
  }
 }
 node.sceneFunc(mirror(original))
 if(hit)node.hitFunc(mirror(hit))
}
// Isolate content from unrelated layers, then apply alpha to the whole stack once.
// Reuse the two working surfaces on a given viewport and match its export pixel ratio.
const matteBuffers=new WeakMap()
function matteSurface(canvas,index){
 let buffers=matteBuffers.get(canvas)
 if(!buffers){buffers=[];matteBuffers.set(canvas,buffers)}
 const pixelRatio=canvas.getPixelRatio(),width=canvas.getWidth(),height=canvas.getHeight()
 let surface=buffers[index]
 if(!surface||surface.getPixelRatio()!==pixelRatio||surface.getWidth()!==width||surface.getHeight()!==height){
  surface=buffers[index]=new canvas.constructor({width:width/pixelRatio,height:height/pixelRatio,pixelRatio})
 }
 const c=surface.getContext()._context
 c.resetTransform();c.clearRect(0,0,width,height)
 c.setTransform(canvas.getContext()._context.getTransform())
 return surface
}
// Three separable box passes use the same integer kernel on preview and export tiles.
function softenAlpha(p,w,h,sigma){
 const radius=Math.round((Math.sqrt(4*sigma*sigma+1)-1)/2)
 if(!radius)return
 const temp=new Uint8ClampedArray(w*h),span=2*radius+1
 for(let pass=0;pass<3;pass++){
  for(let y=0;y<h;y++){
   const row=y*w
   let sum=0
   for(let x=0;x<Math.min(radius,w);x++)sum+=p[(row+x)*4+3]
   for(let x=0;x<w;x++){
    if(x+radius<w)sum+=p[(row+x+radius)*4+3]
    if(x>radius)sum-=p[(row+x-radius-1)*4+3]
    temp[row+x]=sum/span
   }
  }
  for(let x=0;x<w;x++){
   let sum=0
   for(let y=0;y<Math.min(radius,h);y++)sum+=temp[y*w+x]
   for(let y=0;y<h;y++){
    if(y+radius<h)sum+=temp[(y+radius)*w+x]
    if(y>radius)sum-=temp[(y-radius-1)*w+x]
    p[(y*w+x)*4+3]=sum/span
   }
  }
 }
}
function drawMatte(canvas,top,source,items){
 const image=matteSurface(canvas,0),mask=matteSurface(canvas,1)
 const paint=(n,target)=>n.plainScene.call(n,target,top)
 for(let n of items)if(n!==source)paint(n,image)
 paint(source,mask)
 const dest=canvas.getContext()._context,ctx=image.getContext()._context,alpha=mask.getContext()._context
 const m=source.maskSettings,w=alpha.canvas.width,h=alpha.canvas.height
 if(m.mode==='luma'||m.feather){
  const pixels=alpha.getImageData(0,0,w,h),p=pixels.data
  if(m.mode==='luma')for(let i=0;i<p.length;i+=4)p[i+3]*=(.2126*p[i]+.7152*p[i+1]+.0722*p[i+2])/255
  if(m.feather)softenAlpha(p,w,h,m.feather*canvas.getPixelRatio()*Math.abs(source.getAbsoluteScale().x))
  alpha.putImageData(pixels,0,0)
 }
 ctx.save();ctx.resetTransform()
 ctx.globalCompositeOperation=m.invert?'destination-out':'destination-in'
 ctx.drawImage(alpha.canvas,0,0);ctx.restore()
 dest.save();dest.resetTransform();dest.drawImage(ctx.canvas,0,0);dest.restore()
}
function linkMattes(items,lookup){
 for(const t of items){
  const n=lookup(t)
  if(n?.plainScene){n.drawScene=n.plainScene;delete n.plainScene;delete n.maskSettings}
 }
 for(const s of items){
  if(!s.matte||s.hide||!lookup(s))continue
  const source=lookup(s),members=items.filter(t=>t.path.includes(s.matte.group)&&!t.hide).map(lookup).filter(Boolean)
  if(!members.includes(source)||members.some(n=>n.plainScene))continue
  source.maskSettings=s.matte
  for(let n of members){
   n.plainScene=n.drawScene
   n.drawScene=function(canvas,top){
    if(top===this)return this.plainScene.call(this,canvas,top)
    if(this===source)drawMatte(canvas,top,source,members)
    return this
   }
  }
 }
}
function linkGroup(group,items){
 const map=new Map(group.getChildren().map(n=>[n.id(),n]))
 linkMattes(items,t=>map.get(t.id))
}

function selectionWithMasks(){
 const picked=list()
 return d.items.filter(t=>picked.includes(t)||t.matte&&picked.some(o=>o.path.includes(t.matte.group)))
}
