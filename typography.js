'use strict'
// Positions in marks are UTF-16 offsets so selections match textarea APIs.
const typeMeasure=document.createElement('canvas').getContext('2d')
const typeSegments=new Intl.Segmenter('ko',{granularity:'grapheme'})
function changeCopy(o,next){
 const old=o.text
 if(old===next)return
 let i=0,j=0
 while(i<Math.min(next.length,old.length)&&next[i]===old[i])i++
 while(j<Math.min(next.length,old.length)-i&&old[old.length-1-j]===next[next.length-1-j])j++
 const diff=next.length-old.length,marks={}
 for(const [pos,v] of Object.entries(o.marks||{})){
  let k=+pos
  if(k<i)marks[k]=v
  else if(k>=old.length-j)marks[k+diff]=v
 }
 if(i&&o.marks?.[i-1])for(let k=i;k<next.length-j;k++){marks[k]={...o.marks[i-1]};delete marks[k].transform;if(!Object.keys(marks[k]).length)delete marks[k]}
 o.text=next;o.marks=marks
}
function customType(o){
 return o.letterPath||o.warp||o.hollow||o.arc||o.vertical||(o.stretch??100)!==100||(o.tall??100)!==100||o.wordGap||o.weight||Object.keys(o.marks||{}).length
}
function typeLayout(o){
 const sx=(o.stretch||100)/100,sy=(o.tall||100)/100,vertical=o.vertical
 const lines=[],angle=vertical?0:(o.arc||0)*Math.PI/180
 let line=[],length=0,skip=false
 function push(){lines.push(line);line=[];length=0}
 for(const {segment,index} of typeSegments.segment(o.text)){
  if(segment==='\n'){push();skip=false;continue}
  if(skip)continue
  let m=o.marks?.[index]||{},size=o.fs*(m.percent||100)/100
  let family=m.family||o.font,weight=m.weight||o.weight||(o.bold?700:400)
  let font=((m.italic??o.italic)?'italic ':'')+weight+' '+size+'px '+JSON.stringify(family)+', sans-serif'
  let text=o.casing==='upper'?segment.toUpperCase():o.casing==='lower'?segment.toLowerCase():segment
  typeMeasure.font=font
  let width=typeMeasure.measureText(text).width*sx,space=/^\s+$/.test(text)
  let advance=Math.max(.1,(vertical?size*sy:width)+o.spacing+(space?o.wordGap||0:0))
  if(!vertical&&!o.letterPath&&o.boxMode!=='width'&&line.length&&length+width>o.w+.01){
   if(o.wrapping==='none'){skip=true;continue}
   let cut=o.wrapping==='char'?-1:line.findLastIndex(g=>g.space)
   if(cut>=0&&cut<line.length-1){
    let rest=line.splice(cut+1);push();line=rest;length=rest.reduce((a,g)=>a+g.advance,0)
   }
   if(line.length&&length+width>o.w+.01)push()
   if(space)continue
  }
  line.push({text,font,width,advance,size,m,space});length+=advance
 }
 push()
 const glyphs=[]
 let y=0,peak=0,natural=1
 for(const [column,row] of lines.entries()){
  let max=o.fs
  for(const g of row)max=Math.max(max,g.size)
  let h=max*sy*o.lh,len=Math.max(1,row.reduce((n,g)=>n+g.advance,0)-(row.length?o.spacing:0));natural=vertical?Math.max(natural,max*sx*lines.length):Math.max(natural,len,row.reduce((v,g)=>v+g.advance,0))
  let offset=o.align==='right'?o.w-len:o.align==='center'?(o.w-len)/2:0
  let curve=angle&&row.length>1?angle:0,r=curve?len/curve:0
  let sag=r*(1-Math.cos(curve/2))
  let x=0
  for(const g of row){
   let u=x+(vertical?g.size*sy:g.width)/2,t=(u/len-.5)*curve
   let gx=offset+u,gy=y+h/2
   if(vertical){
    gx=o.w-(column+.5)*o.w/lines.length
    gy=u;peak=Math.max(peak,gy+g.size*sy/2)
   }else if(curve){
    gx=offset+len/2+r*Math.sin(t)
    gy+=Math.max(0,-sag)+r*(1-Math.cos(t))
   }
   glyphs.push({...g,u,x:gx,y:gy-(g.m.lift||0)*g.size*sy/100,t})
   x+=g.advance
  }
  y+=h+Math.abs(sag)
 }
 return shapeGlyphs(o,{natural,glyphs,sx,sy,height:Math.max(1,vertical?peak:y)})
}
function typeNode(o,a){
 const {glyphs,sx,sy,height}=typeLayout(o)
 return new K.Shape({...a,height:o.boxMode==='fixed'?a.height:height,lineJoin:'round',hitFunc(c,n){
  c.beginPath();c.rect(0,0,n.width(),n.height());c.fillStrokeShape(n)
 },sceneFunc(context,node){
  let c=context._context
  if(o.boxMode==='fixed'){c.beginPath();c.rect(0,0,node.width(),node.height());c.clip();c.translate(0,Math.max(0,node.height()-height)*(o.verticalAlign==='middle'?.5:o.verticalAlign==='bottom'?1:0))}
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round'
  for(let g of glyphs){
   c.save();c.translate(g.x,g.y);c.rotate(g.t);c.scale(sx*(g.zoomX||1),sy*(g.zoomY||1));c.font=g.font
   c.fillStyle=rgba(g.m.color||o.fill,o.fillAlpha)
   if(o.gradient&&!g.m.color){
    let local=p=>[((p.x-g.x)*Math.cos(g.t)+(p.y-g.y)*Math.sin(g.t))/sx,((p.y-g.y)*Math.cos(g.t)-(p.x-g.x)*Math.sin(g.t))/sy]
    c.fillStyle=typeGradient(c,node,o,local)
   }
   if(o.sw||o.hollow){c.strokeStyle=g.m.color&&o.hollow?g.m.color:o.stroke;c.lineWidth=o.sw||1;c.strokeText(g.text,0,0)}
   if(!o.hollow)c.fillText(g.text,0,0)
   let deco=g.m.decoration??o.decoration
   if(deco){if(o.hollow)c.fillStyle=c.strokeStyle;c.fillRect(-g.width/2/sx,deco==='underline'?g.size*.45:0,g.width/sx,Math.max(1,g.size/18))}
   c.restore()
  }
 }})
}

function typePanel(o){
 return letterPanel(o)+sec('글자 형태',row(btn('spanOpen','부분 서식 편집'),btn('hollow',o.hollow?'✓ 윤곽만':'윤곽만')),
 row(field('stretch','가로 비율 %',o.stretch??100,10,500),field('tall','세로 비율 %',o.tall??100,10,500)),
 row(field('wordGap','단어 간격',o.wordGap??0,-100,500),'<label>굵기'+choice('weight',[['','기본'],...['100','200','300','400','500','600','700','800','900'].map(v=>[v,v])],o.weight||'')+'</label>'),
 row(btn('vertical',o.vertical?'✓ 세로쓰기':'세로쓰기'),btn('typeReset','형태 초기화')),
 o.letterPath?'':o.vertical?'<p class="hint">줄바꿈하면 왼쪽에 새 열이 생겨요.</p>':field('arc','곡선 각도 °',o.arc??0,-180,180,1,'range'),
 o.hollow?'<p class="hint">스타일에서 선 색상과 두께를 조절하세요.</p>':'')
}
function bindType(o){
 bindLetters(o)
 on('spanOpen',()=>spanEditor(o))
 on('vertical',()=>{if(o.letterPath)releaseLetters(o);patch('vertical',!o.vertical)})
 on('hollow',()=>{o.hollow=!o.hollow;commit()})
 on('typeReset',()=>{releaseLetters(o);Object.assign(o,{stretch:100,tall:100,wordGap:0,weight:'',arc:0,vertical:false,hollow:false});commit()})
}
function spanEditor(o,letters=false){
 const box=document.createElement('dialog'),work=structuredClone(o)
 box.id='richType'
 box.innerHTML='<h2>부분 서식</h2><div id="typePreview"></div><p>아래에서 글자를 드래그해 선택하고 서식을 조절하세요.</p><textarea id="spanText" aria-label="부분 서식 원문"></textarea><p id="spanNote" role="status"></p>'+
 row('<label>글자색<input id="spanColor" type="color"></label>','<label>크기 %<input id="spanSize" type="number" min="10" max="500"></label>','<label>기준선 %<input id="spanLift" type="number" min="-100" max="100"></label>')+
 row('<label>설치된 글꼴<input id="spanFont" placeholder="기본 글꼴"></label>','<label>굵기<select id="spanWeight"><option value="">기본</option>'+Array.from({length:9},(_,i)=>'<option>'+(i+1)*100+'</option>').join('')+'</select></label>')+
 row(btn('spanBold','굵게'),btn('spanItalic','기울임'),btn('spanUnder','밑줄'),btn('spanStrike','취소선'))+
 row(btn('spanClear','선택 서식 지우기'),btn('spanAll','전체 선택'))+
 '<hr>'+row(btn('spanCancel','취소'),btn('spanApply','적용'))
 document.body.append(box)
 const text=$('spanText'),preview=$('typePreview')
 text.value=o.text;work.marks??={}
 function show(){
  measureType(work)
  let n=make({...work,x:0,y:0,angle:0,alpha:1,blend:'source-over',hide:false})
  let margin=Math.max(work.fs*.6,work.sw,fxPadding(work)),width=n.width()+margin*2,height=n.height()+margin*2
  let canvas=n.toCanvas({x:-margin,y:-margin,width,height,pixelRatio:Math.min(2,1080/width,400/height)})
  canvas.style.cssText='display:block;position:static;max-width:100%;max-height:136px';preview.replaceChildren(canvas);n.destroy()
 }
 let refreshGlyphs
 function selectRange(){
  refreshGlyphs?.()
  let a=text.selectionStart,b=text.selectionEnd,m=work.marks[a]||{}
  $('spanNote').textContent=a===b?'서식을 적용할 글자를 선택하세요.':'선택한 부분  “'+text.value.slice(a,Math.min(b,a+36))+(b-a>36?'…':'')+'”'
  $('spanSize').value=m.percent||100;$('spanLift').value=m.lift||0;$('spanColor').value=m.color||work.fill
  $('spanFont').value=m.family||'';$('spanWeight').value=m.weight||''
  for(let [id,active] of [['spanBold',Number(m.weight||work.weight||(work.bold?700:400))>=600],['spanItalic',m.italic??work.italic],['spanUnder',(m.decoration??work.decoration)==='underline'],['spanStrike',(m.decoration??work.decoration)==='line-through']])$(id).setAttribute('aria-pressed',String(!!active))
 }
 function update(key,v,refresh=true){
  let a=text.selectionStart,b=text.selectionEnd
  if(a===b){text.focus();selectRange();return}
  for(let i=a;i<b;i++){
   if(!key){delete work.marks[i];continue}
   let m=work.marks[i]??={}
   if(v==='inherit')delete m[key];else m[key]=v
   if(!Object.keys(m).length)delete work.marks[i]
  }
  show();if(refresh)selectRange()
 }
 text.oninput=()=>{changeCopy(work,text.value);show();selectRange()}
 text.onselect=text.onkeyup=text.onclick=selectRange
 on('spanAll',()=>{text.focus();text.select();selectRange()})
 on('spanClear',()=>update(null))
 on('spanBold',()=>update('weight',$('spanBold').getAttribute('aria-pressed')==='true'?400:700))
 on('spanItalic',()=>update('italic',$('spanItalic').getAttribute('aria-pressed')!=='true'))
 for(let [id,v] of [['spanUnder','underline'],['spanStrike','line-through']])on(id,()=>update('decoration',$(id).getAttribute('aria-pressed')==='true'?'':v))
 $('spanWeight').onchange=e=>update('weight',e.target.value||'inherit')
 $('spanFont').onchange=e=>update('family',e.target.value.trim()||'inherit')
 $('spanColor').oninput=e=>update('color',e.target.value,false)
 for(let [id,k] of [['spanSize','percent'],['spanLift','lift']])$(id).onchange=e=>update(k,limit(+e.target.value,+e.target.min,+e.target.max))
 on('spanCancel',()=>box.close())
 on('spanApply',()=>{o.text=work.text;o.marks=work.marks;box.close();commit()})
 box.onclose=()=>box.remove()
 box.showModal();text.focus();text.select()
 if(letters){
  box.querySelector('h2').textContent='글자별 변형'
  const first=[...typeSegments.segment(text.value)].find(g=>g.segment!=='\n')
  if(first)text.setSelectionRange(first.index,first.index+first.segment.length)
  refreshGlyphs=glyphControls(work,text,show)
 }
 show();selectRange()
}

function trackCopy(el,o){
 let state={text:o.text,marks:o.marks}
 el.addEventListener('focus',()=>{if(el.value===o.text)state={text:o.text,marks:o.marks}})
 el.addEventListener('input',()=>{
  changeCopy(state,el.value)
  previewCopy(o,state)
  el.reposition?.()
 })
 return ()=>{
  changeCopy(state,el.value)
  if(o.text!==el.value){o.text=state.text;o.marks=state.marks}
 }
}
