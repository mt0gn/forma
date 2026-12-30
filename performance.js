'use strict'
// Cache only the mounted frame. Object identity changes on undo, import and page duplication.
const typeSizes=new WeakMap()
let treeState,dragGeometry,previewImages=[],imageRefresh
function measureChanged(o){
 if(o.kind!=='text'||!o.boxMode||o.boxMode==='fixed')return
 const key=JSON.stringify([o.text,o.font,o.fs,o.weight,o.bold,o.italic,o.casing,o.spacing,o.lh,o.wrapping,o.stretch,o.tall,o.arc,o.wordGap,o.vertical,o.hollow,o.marks,o.boxMode,o.boxMode==='height'?o.w:null])
 const prev=typeSizes.get(o)
 if(prev?.key===key){o.w=prev.w;o.h=prev.h;return}
 measureType(o);typeSizes.set(o,{key,w:o.w,h:o.h})
}
function drawTree(el){
 // Rows close over the model objects. Never reuse across an object replacement.
 const active=tab==='layers'&&!layerQuery&&!searchType
 const key=active&&JSON.stringify([d.groups,[...folded],sel,d.items.map(o=>[o.id,o.name,o.path,o.hide,o.lock,o.src,!!o.mask])])
 if(active&&treeState?.key===key&&treeState.doc===d&&!el.querySelector('input,.dropIn')&&d.items.every((o,i)=>treeState.items[i]===o)){
  breadcrumb();$('scopeLayers').classList.toggle('selected',searchEverywhere);return
 }
 el.replaceChildren();showTree(el)
 treeState=active?{key,doc:d,items:d.items.slice()}:null
}
function dragBoxes(){
 if(!dragGeometry){
  const selected=new Set(sel)
  const others=d.items.filter(o=>!o.hide&&!selected.has(o.id)).map(o=>nodes[o.id].getClientRect({relativeTo:layer}))
  dragGeometry={others}
  for(let [k,w,end] of [['x','width',d.w],['y','height',d.h]]){
   dragGeometry[k]=[0,end/2,end,...d.guides.filter(g=>g.axis===k).map(g=>g.at),...others.flatMap(b=>[b[k],b[k]+b[w]/2,b[k]+b[w]])]
  }
 }
 return dragGeometry
}
function outsideView(n){
 const b=n.screenBox
 const a=n.attrs
 if(!b||a.scaleX&&a.scaleX!==1||a.scaleY&&a.scaleY!==1||(a.rotation||0)!==b.angle)return false
 const left=X+((a.x||0)+b.x)*z,top=Y+((a.y||0)+b.y)*z
 return left>stage.width()+48||top>stage.height()+48||left+b.width*z< -48||top+b.height*z< -48
}
function clipToView(n,o){
 // Conservative bounds only. Custom type, shadows and compositing can paint outside the box.
 if(o.shadow||o.blend&&o.blend!=='source-over'||o.kind==='text'||o.kind==='pen'||o.arrow)return
 const rect=n.getClientRect()
 n.screenBox={...rect,x:rect.x-n.x(),y:rect.y-n.y(),angle:n.rotation()}
 const draw=n.drawScene
 n.drawScene=function(canvas,...args){
  if(canvas===layer.getCanvas()&&outsideView(n))return this
  return draw.call(this,canvas,...args)
 }
 const hit=n.drawHit
 n.drawHit=function(canvas,...args){
  if(outsideView(n))return this
  return hit.call(this,canvas,...args)
 }
}
function previewRatio(max){
 return Math.min(max,Math.max(.25,Math.pow(2,Math.ceil(Math.log2(z*1.25)))))
}
function tunePhoto(n,full=false){
 const {max,blur}=n.photo
 const ratio=full?max:previewRatio(max)
 if(n.photo.ratio===ratio)return
 n.clearCache()
 n.cache({pixelRatio:ratio,hitCanvasPixelRatio:Math.min(1,ratio)})
 n.blurRadius(Math.round(blur*ratio))
 n.photo.ratio=ratio
}
function updatePhotos(){
 if(!previewImages.length)return
 clearTimeout(imageRefresh)
 for(let n of previewImages)if(!n.photo.ratio&&!outsideView(n))tunePhoto(n)
 // Do not run expensive filter passes on every wheel event.
 imageRefresh=setTimeout(()=>{
  for(let n of previewImages){
   if(!outsideView(n))tunePhoto(n)
   else if(n.photo.ratio){n.clearCache();n.photo.ratio=0}
  }
 },160)
}
function mountFrame(){
 dragGeometry=null
 tr.nodes([])
 const prev=nodes,children=frame.getChildren(),bg=children[0]||new K.Rect({listening:false})
 nodes={};previewImages=[]
 frame.clip({x:0,y:0,width:d.w,height:d.h})
 bg.setAttrs({width:d.w,height:d.h,fill:d.transparent?undefined:d.bg})
 const next=[bg]
 for(let o of d.items){
  const preview=fontPreview&&sel.includes(o.id)&&o.kind==='text'
  const key=JSON.stringify({...o,x:0,y:0})
  let n=prev[o.id]
  if(!preview&&n?.model===o&&n.signature===key&&!n.attrs.nextMode&&n.rotation()===o.angle&&n.scaleX()===1&&n.scaleY()===1&&n.sourceWidth===(o.src?cache.get(o.src)?.naturalWidth:undefined)){
   if(n.x()!==o.x||n.y()!==o.y)n.position({x:o.x,y:o.y})
  }else{
   n=make(preview?{...o,font:fontPreview}:o,true)
   n.model=preview?null:o;n.signature=key;n.sourceWidth=o.src?cache.get(o.src)?.naturalWidth:undefined
   clipToView(n,o)
  }
  if(n.photo)previewImages.push(n)
  next.push(n);nodes[o.id]=n
 }
 if(next.length!==children.length||next.some((n,i)=>n!==children[i])){
  const keep=new Set(next),old=children.slice()
  frame.removeChildren()
  for(let n of old)if(!keep.has(n))n.destroy()
  for(let n of next)frame.add(n)
 }
}
// Retain passive frames until the page, contents or decoded images change.
const passive=new Map()
function releaseOverlays(){
 for(let [f,entry] of passive){
  if(f===d||!boards.includes(f)){entry.group.destroy();passive.delete(f)}
  else entry.group.remove()
 }
 layer.getChildren().filter(e=>e!==frame).forEach(e=>e.destroy())
}
function passiveFrame(f,x,y){
 const key=JSON.stringify([f.w,f.h,f.bg,f.transparent,f.items,f.items.map(o=>o.src&&cache.get(o.src)?.naturalWidth)])
 let entry=passive.get(f)
 if(!entry||entry.key!==key){
  entry?.group.destroy()
  const group=new K.Group({clipWidth:f.w,clipHeight:f.h,listening:false})
  group.add(new K.Rect({width:f.w,height:f.h,fill:f.transparent?undefined:f.bg}))
  const photos=[]
  for(let o of f.items)if(!o.hide){
   const n=make(o,true).listening(false)
   if(n.photo)photos.push(n)
   group.add(n)
  }
  const draw=group.drawScene
  group.drawScene=function(canvas,...args){
   if(canvas===layer.getCanvas()&&outsideView(group))return this
   return draw.call(this,canvas,...args)
  }
  group.screenBox={x:0,y:0,width:f.w,height:f.h,angle:0}
  entry={key,group,photos};passive.set(f,entry)
 }
 entry.group.position({x,y});layer.add(entry.group);entry.group.moveToBottom()
 for(let n of entry.photos){
  n.screenBox={x:x-n.x(),y:y-n.y(),width:f.w,height:f.h,angle:n.rotation()}
  previewImages.push(n)
 }
}
function exportFrame(r){
 // Fresh export nodes bypass viewport culling and preview sampling.
 const group=new K.Group({clipWidth:d.w,clipHeight:d.h})
 try{
  group.add(new K.Rect({width:d.w,height:d.h,fill:d.transparent?undefined:d.bg,listening:false}))
  for(let o of d.items)if(!o.hide)group.add(make(o))
  return group.toCanvas({x:0,y:0,width:d.w,height:d.h,pixelRatio:r})
 }finally{group.destroy()}
}
