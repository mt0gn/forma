'use strict'
// Freeze a pen contour in local coordinates. Sample by distance, not Bézier parameter.
function penTrack(o){
 const pts=o.points,track=[[0,0,0]],angle=o.angle*Math.PI/180
 let total=0
 for(let i=1;i<pts.length+(o.closed?1:0);i++){
  const a=pts[i-1],b=pts[i%pts.length]
  for(let j=1;j<=40;j++){
   const t=j/40,s=1-t
   const coord=k=>s*s*s*a[k]+3*s*s*t*a[k+4]+3*s*t*t*b[k+2]+t*t*t*b[k]-pts[0][k]
   const u=coord(0)*o.w,v=coord(1)*o.h
   const x=u*Math.cos(angle)-v*Math.sin(angle),y=u*Math.sin(angle)+v*Math.cos(angle)
   const last=track.at(-1),step=Math.hypot(x-last[0],y-last[1])
   if(step>.0001)track.push([x,y,total+=step])
  }
 }
 return total?track:null
}
function pathPoint(p,distance){
 const line=p.track,len=line?line.at(-1)[2]:2*Math.PI*p.radius
 let at=p.start*len/100+(p.reverse?-distance:distance)
 if(p.reverse&&line&&!p.closed)at=len-at
 if(!line){
  const a=at/p.radius
  return [p.radius*Math.sin(a),-p.radius*Math.cos(a),a+(p.reverse?Math.PI:0)]
 }
 if(p.closed)at=((at%len)+len)%len
 // Extend the end tangent for overflow on open contours.
 let lo=0,hi=line.length-1
 while(hi-lo>1){let mid=(lo+hi)>>1;if(line[mid][2]<at)lo=mid;else hi=mid}
 const a=line[lo],b=line[hi],t=(at-a[2])/(b[2]-a[2])
 return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,Math.atan2(b[1]-a[1],b[0]-a[0])+(p.reverse?Math.PI:0)]
}
function shapeGlyphs(o,layout){
 const {glyphs,natural,sy}=layout,p=o.letterPath
 if(!glyphs.length||(!p&&!o.warp&&!glyphs.some(g=>g.m.transform)))return layout
 const auto=o.boxMode==='width',power=(o.warpAmount??35)/100
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
 function bounds(x,y,g,t){
  const w=g.width*(g.zoomX||1)/2,h=g.size*sy*(g.zoomY||1)*.6
  const dx=Math.abs(w*Math.cos(t))+Math.abs(h*Math.sin(t)),dy=Math.abs(w*Math.sin(t))+Math.abs(h*Math.cos(t))
  left=Math.min(left,x-dx);right=Math.max(right,x+dx);top=Math.min(top,y-dy);bottom=Math.max(bottom,y+dy)
 }
 for(const g of glyphs){
  if(p){
   const [x,y,a]=pathPoint(p,g.u),shift=p.offset+g.y-o.fs*sy*o.lh/2
   g.x=x-shift*Math.sin(a);g.y=y+shift*Math.cos(a);g.t=a
  }
  if(o.warp){
   const k=g.u/Math.max(1,natural),v=2*k-1,vertical=o.warpAxis==='x'
   if(o.warp==='wave'){
    const shift=Math.sin(2*Math.PI*k)*power*o.fs
    if(vertical)g.x+=shift
    else{g.y+=shift;g.t+=Math.atan(2*Math.PI*power*o.fs*Math.cos(2*Math.PI*k)/natural)}
   }else{
    const scale=Math.max(.1,1+power*(o.warp==='bulge'?1-v*v:v))
    if(vertical)g.x+=power*o.fs*(o.warp==='bulge'?v*(1-v*v):v*v)
    if(vertical)g.zoomX=scale
    else g.zoomY=scale
   }
  }
  if(g.m.transform){
   bounds(g.x,g.y,g,g.t)
   const m=g.m.transform
   g.x+=m.x;g.y+=m.y;g.t+=m.angle*Math.PI/180
   g.zoomX=(g.zoomX||1)*m.scale/100;g.zoomY=(g.zoomY||1)*m.scale/100
  }
  bounds(g.x,g.y,g,g.t)
 }
 // Keep a stable origin even when every glyph moves along a straight line.
 if(p){
  const inset=o.fs*sy*.65
  const points=p.track||[[-p.radius,-p.radius],[p.radius,p.radius]]
  for(const [x,y] of points){
   left=Math.min(left,x-inset);right=Math.max(right,x+inset)
   top=Math.min(top,y-inset);bottom=Math.max(bottom,y+inset)
  }
 }
 for(const g of glyphs){
  if(auto||p)g.x-=left
  g.y-=top
 }
 return {...layout,natural:Math.max(1,right-left),height:Math.max(1,bottom-top)}
}
function validShape(o){
 const p=o.letterPath
 if(p&&(![p.start,p.radius,p.offset].every(Number.isFinite)||p.radius<=0||p.track&&
 (!Array.isArray(p.track)||p.track.length<2||!p.track.every((r,i)=>Array.isArray(r)&&r.length===3&&r.every(Number.isFinite)&&(i?r[2]>p.track[i-1][2]:r[2]===0)))))return false
 if(p?.previous&&(!['width','height','fixed'].includes(p.previous.mode)||![p.previous.width,p.previous.height,p.previous.arc].every(Number.isFinite)))return false
 if(o.warp&&(!['wave','bulge','perspective'].includes(o.warp)||!Number.isFinite(o.warpAmount)))return false
 return Object.values(o.marks||{}).every(m=>!m?.transform||[m.transform.x,m.transform.y,m.transform.angle,m.transform.scale].every(Number.isFinite))
}
function releaseLetters(o){
 const prev=o.letterPath?.previous
 if(prev)Object.assign(o,{boxMode:prev.mode,w:prev.width,h:prev.height,vertical:prev.vertical,arc:prev.arc})
 delete o.letterPath
}
function scaleLetters(o,k){
 const p=o.letterPath
 if(p?.previous){p.previous.width*=k;p.previous.height*=k}
 if(p){p.radius*=k;p.offset*=k;if(p.track)p.track=p.track.map(r=>r.map(v=>v*k))}
 for(const m of Object.values(o.marks||{}))if(m.transform){m.transform.x*=k;m.transform.y*=k}
}

function letterPanel(o){
 const p=o.letterPath
 return sec('텍스트 변형',
 row('<label>경로<select id="letterPath"><option value="">없음</option><option value="circle">원형</option></select></label>',btn('letterEdit','글자별 변형')),
 p?row(field('pathStart','시작 %',p.start,0,100),field('pathOffset','기준선 px',p.offset,-3000,3000))+
 row(p.track?'':field('pathRadius','반경 px',p.radius,1,12000),btn('reversePath',p.reverse?'✓ 역방향':'방향 반전')):'',
 row('<label>Warp<select id="letterWarp"><option value="">없음</option><option value="wave">물결</option><option value="bulge">부풀림</option><option value="perspective">원근</option></select></label>',
 o.warp?'<label>변형 축'+choice('warpAxis',[['y','세로'],['x','가로']],o.warpAxis||'y')+'</label>':btn('clearLetters','변형 초기화')),
 o.warp?field('warpAmount','강도 %',o.warpAmount,-100,100,1,'range')+row(btn('clearLetters','변형 초기화')):'',
 '<p class="hint">'+(p?.track?'펜 경로 사본 · 열린 경로 밖은 접선 방향으로 이어져요.':'펜 도구로 그린 경로를 이 프레임에서 선택할 수 있어요.')+'</p>')
}
function bindLetters(o){
 const p=o.letterPath,menu=$('letterPath')
 if(p?.track)menu.add(new Option('적용된 펜 경로','saved'))
 for(const t of d.items)if(t.kind==='pen')menu.add(new Option(t.name,'pen:'+t.id))
 menu.value=p?.track?'saved':p?'circle':''
 menu.onchange=()=>{
  if(!menu.value)releaseLetters(o)
  else{
   const source=d.items.find(t=>'pen:'+t.id===menu.value)
   const track=source?penTrack(source):null
   if(source&&!track){menu.value=p?.track?'saved':p?'circle':'';return say('길이가 있는 경로를 선택하세요.')}
   o.letterPath={previous:p?.previous||{mode:o.boxMode||'height',width:o.w,height:o.h,vertical:!!o.vertical,arc:o.arc||0},track,closed:!!source?.closed,radius:Math.max(10,Math.round(o.w/Math.PI)),start:0,offset:0,reverse:false}
   Object.assign(o,{arc:0,vertical:false,boxMode:'width'})
  }
  commit()
 }
 if(p){
  on('reversePath',()=>{p.reverse=!p.reverse;commit()})
  for(const k of ['start','offset','radius']){
   const el=$('f-path'+k[0].toUpperCase()+k.slice(1))
   if(el)el.onchange=()=>{p[k]=limit(+el.value,+el.min,+el.max);commit()}
  }
 }
 $('letterWarp').value=o.warp||''
 $('letterWarp').onchange=e=>{o.warp=e.target.value;o.warpAmount??=35;commit()}
 on('letterEdit',()=>spanEditor(o,true))
 on('clearLetters',()=>{
  releaseLetters(o);delete o.warp;delete o.warpAxis;delete o.warpAmount
  for(const [i,m] of Object.entries(o.marks||{})){delete m.transform;if(!Object.keys(m).length)delete o.marks[i]}
  commit()
 })
}
function glyphControls(work,text,show){
 const fields=[['x','X px',-3000,3000],['y','Y px',-3000,3000],['angle','회전 °',-360,360],['scale','크기 %',1,1000]]
 const host=document.createElement('div')
 host.innerHTML=row(...fields.map(([k,l,min,max])=>'<label>'+l+'<input type="number" id="glyph-'+k+'" min="'+min+'" max="'+max+'"></label>'))+
 row(btn('glyphPrev','← 이전'),btn('glyphNext','다음 →'),btn('glyphReset','선택 변형 초기화'))
 $('spanNote').after(host)
 const parts=()=>Array.from(typeSegments.segment(text.value)).filter(g=>g.segment!=='\n')
 function selected(){return parts().filter(g=>g.index<text.selectionEnd&&g.index+g.segment.length>text.selectionStart)}
 const base={x:0,y:0,angle:0,scale:100}
 function refresh(){
  const list=selected()
  for(const [k] of fields){
   const el=$('glyph-'+k)
   el.disabled=!list.length
   el.value=work.marks[list[0]?.index]?.transform?.[k]??base[k]
  }
 }
 function change(k,val){
  for(const {index} of selected()){
   const m=work.marks[index]??={}
   if(k)m.transform={...base,...m.transform,[k]:val}
   else delete m.transform
   if(!Object.keys(m).length)delete work.marks[index]
  }
  show()
 }
 for(const [k,,min,max] of fields){
  const el=$('glyph-'+k)
  el.oninput=()=>{if(el.value!=='')change(k,limit(+el.value,min,max))}
  el.onchange=refresh
 }
 on('glyphReset',()=>{change();refresh()})
 function step(n){
  const a=parts(),i=a.findIndex(g=>g.index>=text.selectionStart),g=a[limit((i<0?a.length:i)+n,0,a.length-1)]
  if(g){text.focus();text.setSelectionRange(g.index,g.index+g.segment.length);refresh()}
 }
 on('glyphPrev',()=>step(-1));on('glyphNext',()=>step(1))
 refresh()
 return refresh
}
