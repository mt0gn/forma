'use strict'
const graphicTypes={
 rgb:['RGB 분리','#000000',100,6,0,0,'RGB split'],
 plates:['인쇄판 어긋남','#000000',90,5,0,0,'Print misregistration CMY'],
 motion:['방향성 블러','#000000',100,24,0,0,'Directional motion blur'],
 progressive:['점진적 블러','#000000',100,14,0,0,'Progressive blur'],
 echo:['잔상','#6847ff',70,36,0,0,'Echo trail']
}
function graphicFields(type){
 if(!Object.hasOwn(graphicTypes,type))return {}
 return {angle:type==='echo'?150:type==='plates'?12:0,...(type==='echo'?{copies:5}:type==='progressive'?{startBlur:0}:{})}
}
function validGraphic(f){
 if(!Object.hasOwn(graphicTypes,f.type))return true
 if(f.type==='motion')return Number.isFinite(f.angle)&&f.angle>=-180&&f.angle<=360&&
  ['both','one','fade'].includes(f.directionMode??'both')&&['linear','smooth'].includes(f.falloff??'linear')&&
  (f.keepOriginal===undefined||typeof f.keepOriginal==='boolean')
 if(!Number.isFinite(f.angle)||Math.abs(f.angle)>180)return false
 if(f.type==='echo')return Number.isInteger(f.copies)&&f.copies>=1&&f.copies<=24
 if(f.type==='progressive')return Number.isFinite(f.startBlur)&&f.startBlur>=0&&f.startBlur<=160
 return true
}
function mixGraphic(work,result,strength){
 const {width,height}=work.canvas
 if(strength===1)work.clearRect(0,0,width,height)
 else{
  work.save();work.globalCompositeOperation='destination-out';work.globalAlpha=strength
  work.fillRect(0,0,width,height);work.restore()
 }
 fxPaint(work,result,'lighter',strength)
}
function splitPlates(work,temp,f,dx,dy){
 const w=work.canvas.width,h=work.canvas.height
 const ink=f.type==='plates'
 // Sample translated color planes in premultiplied alpha. Keep empty pixels transparent.
 const img=work.getImageData(0,0,w,h),src=img.data,out=temp.createImageData(w,h),p=out.data
 const x1=Math.round(dx),y1=Math.round(dy)
 const x2=ink?Math.round(-dy*.75):0,y2=ink?Math.round(dx*.75):0
 const off1=(x1+w*y1)*4,off2=(x2+w*y2)*4
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4
  const a=x>=x1&&x-x1<w&&y>=y1&&y-y1<h?src[i-off1+3]:0
  const b=x>=x2&&x-x2<w&&y>=y2&&y-y2<h?src[i-off2+3]:0
  const c=x>=-x1&&x+x1<w&&y>=-y1&&y+y1<h?src[i+off1+3]:0
  const alpha=Math.max(a,b,c)
  if(!alpha)continue
  const r=a?src[i-off1]:0,g=b?src[i-off2+1]:0,blue=c?src[i+off1+2]:0
  const edge=alpha-Math.min(a,b,c)
  p[i+3]=alpha
  if(ink){
   p[i]=255-(255-r)*a/alpha;p[i+1]=255-(255-g)*b/alpha;p[i+2]=255-(255-blue)*c/alpha
  }else{
   p[i]=Math.max(r,edge)*a/alpha;p[i+1]=Math.max(g,edge)*b/alpha;p[i+2]=Math.max(blue,edge)*c/alpha
  }
 }
 temp.putImageData(out,0,0)
 mixGraphic(work,temp.canvas,f.opacity/100)
}
function graphicPass(work,temp,f,ratio,node){
 const w=work.canvas.width,h=work.canvas.height
 const angle=f.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),r=f.radius*ratio,amount=f.opacity/100
 if(!r&&f.type!=='progressive')return
 if(f.type==='rgb'||f.type==='plates')return splitPlates(work,temp,f,c*r,s*r)
 if(f.type==='echo'){
  temp.fillStyle=f.color;temp.fillRect(0,0,w,h)
  fxPaint(temp,work.canvas,'destination-in')
  for(let i=1;i<=f.copies;i++){
   let t=i/f.copies
   fxPaint(work,temp.canvas,'destination-over',amount*(1-i/(f.copies+1)),0,t*c*r,t*s*r)
  }
  return
 }
 const accum=fxLayer(w,h)
 if(f.type==='motion'){
  const mode=f.directionMode||'both',fade=mode==='fade',linear=fade&&f.falloff!=='smooth'
  const count=Math.max(1,Math.ceil(Math.log2(r+1))),samples=2**count
  let input=work.canvas,ramp=work.canvas,spare=linear?fxLayer(w,h):null
  // Build a normalized box or exponential kernel by doubling the span.
  // The linear ramp over 2N samples is 1/2 left box + 1/4 each half ramp.
  for(let i=0;i<count;i++){
   const dest=i%2?accum:temp,step=r*2**i/(samples-1)
   const dx=step*c,dy=step*s
   if(linear){
    spare.clearRect(0,0,w,h);spare.save();spare.globalCompositeOperation='lighter'
    spare.globalAlpha=.5;spare.drawImage(input,0,0)
    spare.globalAlpha=.25;spare.drawImage(ramp,0,0);spare.drawImage(ramp,dx,dy);spare.restore()
   }
   dest.clearRect(0,0,w,h)
   const weight=fade&&!linear?1/(1+Math.exp(4*step/r)):.5
   dest.save();dest.globalCompositeOperation='lighter';dest.globalAlpha=1-weight
   if(mode==='both')dest.drawImage(input,-dx/2,-dy/2)
   else dest.drawImage(input,0,0)
   dest.globalAlpha=weight
   dest.drawImage(input,mode==='both'?dx/2:dx,mode==='both'?dy/2:dy);dest.restore()
   if(linear){
    const prev=ramp;ramp=spare.canvas
    spare=i===0?fxLayer(w,h):prev.getContext('2d')
   }
   input=dest.canvas
  }
  const result=linear?ramp:input
  if(f.keepOriginal)fxPaint(work,result,'destination-over',amount)
  else mixGraphic(work,result,amount)
  if(linear){ramp.width=0;spare.canvas.width=0}
 }else{
  // Interpolate adjacent blur bands in the text box's local coordinates.
  const span=Math.max(1,(Math.abs(c)*node.width()+Math.abs(s)*node.height())*ratio)
  const dx=c*span/2,dy=s*span/2
  const steps=Math.min(8,Math.max(1,Math.ceil(Math.abs(f.radius-f.startBlur)/3)))
  for(let i=0;i<=steps;i++){
   let t=i/steps
   temp.clearRect(0,0,w,h)
   fxPaint(temp,work.canvas,'source-over',1,ratio*(f.startBlur*(1-t)+f.radius*t))
   const fade=temp.createLinearGradient(w/2-dx,h/2-dy,w/2+dx,h/2+dy)
   if(i)fade.addColorStop((i-1)/steps,'transparent')
   fade.addColorStop(t,'black')
   if(i<steps)fade.addColorStop((i+1)/steps,'transparent')
   temp.save();temp.globalCompositeOperation='destination-in';temp.fillStyle=fade;temp.fillRect(0,0,w,h);temp.restore()
   fxPaint(accum,temp.canvas,'lighter')
  }
  mixGraphic(work,accum.canvas,amount)
 }
 accum.canvas.width=0
}
