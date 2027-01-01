'use strict'
// Print textures use local document coordinates and a saved seed, independent of viewport and tile.
const printTypes={
 noise:['노이즈','#181818',60,1,42,'Noise','입자 크기','밀도'],
 grain:['그레인','#000000',45,2,65,'Grain','입자 크기','대비'],
 rough:['거친 가장자리','#000000',100,4,50,'Rough edges texture','요철 크기','거칠기'],
 ink:['잉크 번짐','#191919',85,4,60,'Ink bleed','번짐 폭','퍼짐'],
 halftone:['하프톤','#000000',100,8,68,'Halftone dots 망점','망점 간격','점 크기'],
 distress:['침식','#000000',90,3,35,'Distress erosion 스크래치','마모 크기','밀도']
}
function randomPattern(){return Math.floor(Math.random()*2147483647)}
function printFields(type){
 return Object.hasOwn(printTypes,type)?{amount:printTypes[type][4],angle:45,seed:randomPattern()}:{}
}
function validPrint(f){
 return !Object.hasOwn(printTypes,f.type)||(Number.isInteger(f.seed)&&f.seed>=0&&f.seed<=2147483647&&Number.isFinite(f.amount)&&f.amount>=0&&f.amount<=100&&Number.isFinite(f.angle)&&Math.abs(f.angle)<=180)
}
function hasFxColor(f){return !['grain','halftone','distress','rough','blur','rgb','plates','motion','progressive','displace','rings'].includes(f.type)}
function printHash(x,y,seed){
 let t=Math.imul(x,1597334677)^Math.imul(y,3812015801)^seed
 t=Math.imul(t^(t>>>16),0x7feb352d)
 t=Math.imul(t^(t>>>15),0x846ca68b)
 return ((t^(t>>>16))>>>0)/4294967296
}
function paper(x,y,seed){
 const u=Math.floor(x),v=Math.floor(y)
 let dx=x-u,dy=y-v
 dx*=dx*(3-2*dx);dy*=dy*(3-2*dy)
 return (1-dy)*((1-dx)*printHash(u,v,seed)+dx*printHash(u+1,v,seed))+
 dy*((1-dx)*printHash(u,v+1,seed)+dx*printHash(u+1,v+1,seed))
}
function applyPrint(work,f,ratio,pad){
 const {width:w,height:h}=work.canvas
 const bitmap=work.getImageData(0,0,w,h),p=bitmap.data
 const kind=f.type,seed=f.seed,opacity=f.opacity/100,amount=f.amount/100
 const size=Math.max(.25,f.radius),step=1/(ratio*size),origin=pad/size
 const angle=f.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
 const tint=parseInt(f.color.slice(1),16),red=tint>>>16,green=tint>>8&255,blue=tint&255
 const buffer=(kind==='rough'||kind==='ink')?p.slice():null
 if(kind==='ink')softenAlpha(buffer,w,h,Math.max(1,size*ratio*.68))
 for(let y=0;y<h;y++){
  const v=(y+.5)*step-origin
  for(let x=0;x<w;x++){
   const i=(y*w+x)*4,a=p[i+3]
   if(!a&&(!buffer||kind==='ink'&&!buffer[i+3]))continue
   const u=(x+.5)*step-origin
   if(kind==='noise'){
    const dx=Math.floor(u),dy=Math.floor(v)
    if(printHash(dx,dy,seed)>=amount)continue
    const t=opacity*(.25+.75*printHash(dx,dy,seed^857))
    p[i]+=(red-p[i])*t;p[i+1]+=(green-p[i+1])*t;p[i+2]+=(blue-p[i+2])*t
   }else if(kind==='grain'){
    const n=paper(u,v,seed)*.7+paper(u*2.6,v*2.6,seed^5)*.3
    const light=(n-.5)*650*amount*opacity
    p[i]+=light;p[i+1]+=light;p[i+2]+=light
   }else if(kind==='halftone'){
    const tx=u*c-v*s,ty=u*s+v*c
    const dist=Math.sqrt((tx-Math.round(tx))**2+(ty-Math.round(ty))**2)
    const coverage=amount===0?0:limit(.5+(.71*amount-dist)/step,0,1)
    p[i+3]=a*(1-opacity*(1-coverage))
   }else if(kind==='distress'){
    const n=paper(u,v,seed)*.5+paper(u*.25,v*.25,seed^67)*.25+printHash(Math.floor(u*3),Math.floor(v*3),seed^17)*.25
    const loss=limit((amount-n)*14+.5,0,1)
    p[i+3]=a*(1-opacity*loss)
   }else if(kind==='ink'){
    const haze=buffer[i+3]/255
    if(!haze||a===255)continue
    const grain=.55+paper(u*2,v*2,seed)*.7+printHash(Math.floor(u*4),Math.floor(v*4),seed)*.2
    const extra=(255-a)*opacity*limit(haze*amount*5*grain,0,1)
    if(extra>0){
     p[i]=(p[i]*a+red*extra)/(a+extra);p[i+1]=(p[i+1]*a+green*extra)/(a+extra);p[i+2]=(p[i+2]*a+blue*extra)/(a+extra)
     p[i+3]=a+extra
    }
   }else if(kind==='rough'){
    const k=size*ratio*amount*opacity
    const dx=(paper(u,v,seed)-.5)*2+(paper(u*3,v*3,seed^7)-.5)*.65
    const dy=(paper(u,v,seed^13)-.5)*2+(paper(u*3,v*3,seed^77)-.5)*.65
    const sx=limit(Math.round(x+dx*k),0,w-1),sy=limit(Math.round(y+dy*k),0,h-1),j=(sy*w+sx)*4
    if(a===buffer[j+3])continue
    for(let channel=0;channel<4;channel++)p[i+channel]=buffer[j+channel]
   }
  }
 }
 work.putImageData(bitmap,0,0)
}
