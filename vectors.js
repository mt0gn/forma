'use strict'
const vectorItem=o=>['rect','ellipse','star','polygon','pen','line'].includes(o.kind)
function geometry(o){
 if(o.kind==='rect'&&o.smooth)return outline(o).map(p=>p.map((v,i)=>i<2?v:v+(v-p[i%2])*o.smooth/250))
 if(o.kind==='line')return [anchor(0,.5),anchor(1,.5)]
 if(o.kind==='ellipse'&&(o.sweep||o.hole)){
  const sweep=(o.sweep||360)*Math.PI/180,count=Math.ceil(sweep*20),pts=[]
  function at(i,r){const a=i*sweep/count;return anchor(.5+.5*r*Math.sin(a),.5-.5*r*Math.cos(a))}
  for(let i=0;i<=count;i++)pts.push(at(i,1))
  if(o.hole)for(let i=count;i>=0;i--)pts.push(at(i,o.hole/100))
  else if(o.sweep!==360)pts.push(anchor(.5,.5))
  return pts
 }
 if(o.kind==='star'||o.kind==='polygon'){
  const star=o.kind==='star',n=(o.sides||(star?5:3))*(star?2:1)
  if(!star&&n===3)return outline(o)
  return Array.from({length:n},(_,i)=>{const a=i*Math.PI*2/n,r=star&&i%2?(o.innerRatio||44)/200:.5;return anchor(.5+r*Math.sin(a),.5-r*Math.cos(a))})
 }
 return outline(o)
}
function shapePath(o,w,h){
 const path=new Path2D()
 tracePath(path,geometry(o),o.kind==='pen'?o.closed:o.kind!=='line',w,h)
 return path
}
function paintValue(c,b,w,h){
 if(b.mode==='solid')return b.color
 if(b.mode==='diamond'){
  const tile=fxLayer(256,256)
  for(let i=256;i>=1;i--){
   tile.fillStyle='color-mix(in srgb,'+b.end+' '+i/2.56+'%, '+b.color+')'
   tile.beginPath();tile.moveTo(128,128-i);tile.lineTo(128+i,128);tile.lineTo(128,128+i);tile.lineTo(128-i,128);tile.fill()
  }
  const pat=c.createPattern(tile.canvas,'no-repeat');pat.setTransform(new DOMMatrix().scale(w/256,h/256));return pat
 }
 const a=b.angle*Math.PI/180,x=w/2,y=h/2,u=Math.cos(a),v=Math.sin(a),r=Math.abs(x*u)+Math.abs(y*v)
 const g=b.mode==='angular'?c.createConicGradient(a,x,y):b.mode==='radial'?c.createRadialGradient(x,y,0,x,y,Math.hypot(x,y)):c.createLinearGradient(x-u*r,y-v*r,x+u*r,y+v*r)
 g.addColorStop(0,b.color);g.addColorStop(1,b.end);return g
}
function layersPaint(c,o,path,w,h){
 for(const b of o.paints||[]){
  if(!b.on)continue
  c.save();c.globalAlpha*=b.alpha/100
  if(b.mode==='image'){
   const im=pool[b.asset]&&preload(b.asset)
   if(im?.naturalWidth){
    const k=Math.max(w/im.naturalWidth,h/im.naturalHeight)*b.zoom/100,W=k*im.naturalWidth,H=k*im.naturalHeight
    c.clip(path);c.drawImage(im,(w-W)*b.cx/100,(h-H)*b.cy/100,W,H)
   }
  }else if(!b.stroke){
   c.fillStyle=paintValue(c,b,w,h);c.fill(path)
  }else{
   c.strokeStyle=paintValue(c,b,w,h);c.lineWidth=b.width*(b.side==='center'?1:2);c.lineJoin=b.join;c.lineCap=b.cap
   if(b.side==='inside')c.clip(path)
   if(b.side==='outside'){const mask=new Path2D(path);mask.rect(-50000,-50000,100000,100000);c.clip(mask,'evenodd')}
   if(o.kind==='rect'&&b.edge!=='all'){
    const [x,y,W,H]=({top:[0,0,w,0],bottom:[0,h,w,h],left:[0,0,0,h],right:[w,0,w,h]})[b.edge]
    c.beginPath();c.moveTo(x,y);c.lineTo(W,H);c.stroke()
   }else c.stroke(path)
  }
  c.restore()
 }
}
function booleanPaint(c,o,w,h){
 const m=c.getTransform(),k=Math.min(8192/w,8192/h,Math.sqrt(8000000/w/h),Math.max(.5,Math.hypot(m.a,m.b)))
 const t=fxLayer(Math.ceil(w*k),Math.ceil(h*k))
 t.scale(k,k)
 for(const [i,p] of o.parts.entries()){
  t.globalCompositeOperation=i?o.operation:'source-over'
  const path=new Path2D();tracePath(path,p,true,w,h);t.fill(path)
 }
 t.globalCompositeOperation='source-in';t.fillStyle=rgba(o.fill,o.fillAlpha);t.fillRect(0,0,w,h)
 t.globalCompositeOperation='source-atop'
 const path=new Path2D();path.rect(0,0,w,h);layersPaint(t,o,path,w,h)
 c.drawImage(t.canvas,0,0,w,h);t.canvas.width=0
}
function shapeRender(n,o,preview){
 const base=n.sceneFunc(),advanced=o.parts||o.paints?.length||o.smooth||o.sides||o.sweep||o.hole||o.innerRatio
 const draw=function(ctx,s){
  const c=ctx._context,w=s.width(),h=s.height()
  if(o.parts)return booleanPaint(c,o,w,h)
  const path=shapePath(o,w,h)
  if(o.smooth||o.sides||o.sweep||o.hole||o.innerRatio){ctx.beginPath();tracePath(ctx,geometry(o),true,w,h);ctx.fillStrokeShape(s)}
  else base.call(s,ctx,s)
  layersPaint(c,o,path,w,h)
 }
 if(advanced)n.sceneFunc(draw)
 if(advanced||o.fx?.length||o.backBlur){
  n.hitFunc(function(ctx,s){
   if(o.kind==='line')return base.call(s,ctx,s)
   ctx.beginPath();tracePath(ctx,geometry(o),o.kind!=='pen'||o.closed,s.width(),s.height());ctx.fillStrokeShape(s)
  })
 }
 applyTextEffects(n,o,preview)
 if(o.backBlur){
  const scene=n.sceneFunc()
  n.sceneFunc(function(ctx,s){
   const c=ctx._context,m=c.getTransform(),r=o.backBlur*Math.hypot(m.a,m.b)
   c.save();c.clip(shapePath(o,s.width(),s.height()));c.resetTransform();c.filter='blur('+r+'px)';c.drawImage(c.canvas,0,0);c.restore()
   scene.call(s,ctx,s)
  })
 }
}
function combineShapes(a,operation){
 const items=d.items.filter(o=>a.includes(o))
 const corners=items.flatMap(t=>{const a=t.angle*Math.PI/180
 return geometry(t).map(p=>p.map((v,i)=>{const x=(t.flipX?1-p[i&~1]:p[i&~1])*t.w,y=(t.flipY?1-p[(i&~1)+1]:p[(i&~1)+1])*t.h;return i%2?t.y+x*Math.sin(a)+y*Math.cos(a):t.x+x*Math.cos(a)-y*Math.sin(a)}))})
 const xs=corners.flatMap(p=>[p[0],p[2],p[4]]),ys=corners.flatMap(p=>[p[1],p[3],p[5]])
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(1,Math.max(...xs)-x),h=Math.max(1,Math.max(...ys)-y)
 let index=0
 const parts=items.map(t=>geometry(t).map(()=>corners[index++].map((v,i)=>i%2?(v-y)/h:(v-x)/w)))
 const o=Object.assign(item('rect',x,y,w,h),{parts,operation,fill:items[0].fill,name:'도형 연산'})
 d.items.splice(d.items.indexOf(items.at(-1)),0,o);d.items=d.items.filter(t=>!items.includes(t));sel=[o.id];commit()
}

const operations=[['source-over','합치기'],['destination-out','빼기'],['source-in','교차'],['xor','제외']]
function vectorPanel(root,a){
 if(!a.length||!a.every(vectorItem))return
 const host=document.createElement('section'),o=a[0]
 function button(parent,label,id,fn){
  const b=document.createElement('button');b.id=id;b.textContent=label;b.onclick=fn;parent.append(b);return b
 }
 function control(parent,obj,key,title,options,min=0,max=100){
  const l=document.createElement('label'),el=document.createElement(options?'select':'input')
  el.id='v-'+key+'-'+host.querySelectorAll('[id^="v-'+key+'-"]').length
  l.textContent=title
  if(options)for(const [value,name] of options)el.add(new Option(name,value))
  else{el.type=min==='color'?'color':'number';el.min=min;el.max=max}
  el.value=obj[key]??(key==='fillAlpha'?100:key==='sweep'?360:key==='sides'?(o.kind==='star'?5:3):key==='innerRatio'?44:0)
  el.onchange=()=>{obj[key]=el.type==='number'?limit(Math.round(+el.value),min,max):el.value;commit()}
  l.append(el);parent.append(l)
 }
 function rowOf(){const r=document.createElement('div');r.className='row';host.append(r);return r}
 host.innerHTML='<h3>도형 편집</h3>'
 if(a.length>1){
  if(a.some(t=>t.path.length||t.parts||t.kind==='line'||t.kind==='pen'&&!t.closed))return
  controlText('맨 아래 도형 색으로 결합 · 기존 개별 스타일은 사라집니다.')
  for(const [k,l] of operations)button(host,l,'bool-'+k,()=>combineShapes(a,k))
 }else{
  if(o.parts)control(rowOf(),o,'operation','연산',operations)
  else{
   if(o.kind==='rect')control(rowOf(),o,'smooth','모서리 스무딩 %')
   if(o.kind==='ellipse'){const r=rowOf();control(r,o,'sweep','호 각도 °',null,1,360);control(r,o,'hole','안쪽 %',null,0,99)}
   if(['polygon','star'].includes(o.kind)){const r=rowOf();control(r,o,'sides','꼭짓점',null,3,60);if(o.kind==='star')control(r,o,'innerRatio','안쪽 %',null,1,99)}
   if(o.kind==='line'&&o.arrow)control(rowOf(),o,'tipStyle','화살표 끝',['open','triangle','dot','none'].map((k,i)=>[k,['열린 화살표','삼각형','원형','없음'][i]]))
   if(o.kind!=='pen')button(host,'벡터 경로로 변환','toCurve',()=>{
    o.points=geometry(o);o.closed=o.kind!=='line';o.kind='pen'
    for(const k of ['sweep','hole','innerRatio','sides'])delete o[k]
    commit()
   })
   if(o.kind!=='line'&&(o.kind!=='pen'||o.closed)){
    const base=rowOf()
    control(base,o,'backBlur','배경 블러 px',null,0,100)
    control(base,o,'fillAlpha','기본 면 %')
    if(o.backBlur)controlText('기본 면의 불투명도를 낮추면 뒤쪽 흐림이 보여요.')
   }
  }
  const actions=rowOf()
  for(const stroke of [false,true]){
   if(stroke&&o.parts||!stroke&&(o.kind==='line'||o.kind==='pen'&&!o.closed))continue
   button(actions,stroke?'＋ 테두리':'＋ 채우기',stroke?'paintStroke':'paintFill',()=>{
    ;(o.paints??=[]).push({stroke,color:stroke?'#202024':'#7652ff',end:'#ff7954',alpha:100,width:4,side:'center',mode:'solid',angle:45,zoom:100,cx:50,cy:50,asset:uploads[0]||'',on:true,join:'round',cap:'round',edge:'all'});commit()
   }).disabled=o.paints?.length>=12
  }
  const arr=o.paints||[]
  for(let i=arr.length-1;i>=0;i--){
   const b=arr[i],r=rowOf()
   button(r,(b.on?'✓ ':'○ ')+(b.stroke?'선':'면'),'togglePaint'+i,()=>{b.on=!b.on;commit()})
   for(const delta of [1,-1])button(r,delta===1?'↑':'↓','movePaint'+i+'x'+delta,()=>{const j=i+delta;[arr[i],arr[j]]=[arr[j],arr[i]];commit()}).disabled=!arr[i+delta]
   button(r,'−','removePaint'+i,()=>{arr.splice(i,1);commit()})
   if(!b.on)continue
   const modes=[['solid','단색'],['linear','선형'],['radial','방사형'],['angular','각도형'],['diamond','다이아몬드']]
   if(!b.stroke)modes.push(['image','이미지'])
   const s=rowOf();control(s,b,'mode','유형',modes);control(s,b,'alpha','불투명도 %')
   if(b.mode==='image'){
    button(host,'이미지 불러오기','pickPaint'+i,()=>swapImage(o,b))
    if(!uploads.length)controlText('이미지를 선택하세요.')
    else control(rowOf(),b,'asset','가져온 이미지',uploads.map((id,j)=>[id,pool[id].name||'이미지 '+(j+1)]))
    const t=rowOf();control(t,b,'zoom','확대 %',null,100,800);control(t,b,'cx','X %');control(t,b,'cy','Y %')
   }else{
    const t=rowOf();control(t,b,'color','색상',null,'color')
    if(b.mode!=='solid')control(t,b,'end','끝 색',null,'color')
    if(['linear','angular'].includes(b.mode))control(t,b,'angle','각도',null,-180,180)
   }
   if(b.stroke){
    const t=rowOf();control(t,b,'width','두께',null,1,500)
    if(o.kind!=='line')control(t,b,'side','위치',[['inside','안쪽'],['center','중앙'],['outside','바깥쪽']])
    const u=rowOf();control(u,b,'join','모서리',[['round','둥글게'],['bevel','절단'],['miter','각지게']])
    control(u,b,'cap','끝점',[['round','원형'],['square','사각'],['butt','평면']])
    if(o.kind==='rect')control(rowOf(),b,'edge','변',[['all','전체'],['top','위'],['bottom','아래'],['left','왼쪽'],['right','오른쪽']])
   }
  }
 }
 function controlText(text){const p=document.createElement('p');p.className='hint';p.textContent=text;host.append(p)}
 root.insertBefore(host,root.children[1]||null)
}

function validVector(o){
 if(['backBlur','smooth','hole','innerRatio'].some(k=>o[k]!=null&&(!Number.isFinite(o[k])||o[k]<0||o[k]>100)))return false
 if(o.parts&&(!Array.isArray(o.parts)||!o.parts.every(validPoints)||!operations.some(([k])=>k===o.operation)))return false
 if(o.sides!=null&&(!Number.isInteger(o.sides)||o.sides<3||o.sides>60))return false
 if(o.sweep!=null&&(!Number.isFinite(o.sweep)||o.sweep<1||o.sweep>360))return false
 return !o.paints||Array.isArray(o.paints)&&o.paints.length<=12&&o.paints.every(b=>b&&hexColor(b.color)&&hexColor(b.end)&&[b.width,b.angle,b.alpha,b.zoom,b.cx,b.cy].every(Number.isFinite)&&['all','top','bottom','left','right'].includes(b.edge))
}
