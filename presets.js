'use strict'
const presetKey='forma.textPresets.v1'
function builtInPresets(){
 const fx=(type,overrides)=>({...newEffect(type),...(printTypes[type]?{seed:311}:{}),...overrides})
 return [
  ['Signal · 색 분리',[fx('rgb',{radius:5}),fx('grain',{opacity:24})]],
  ['Offset · 3색 인쇄',[fx('plates',{radius:4}),fx('distress',{amount:27})]],
  ['Rush · 속도감',[fx('motion',{radius:32,opacity:78,angle:-12})]],
  ['Fade · 점진적 블러',[fx('progressive',{radius:18})]],
  ['Repeat · 잔상',[fx('echo',{color:'#ff4833',angle:135,copies:4,radius:38})]],
  ['Varsity · 이중 테두리',[fx('rings')]],
  ['Block · 입체 활자',[fx('extrude',{radius:14,color:'#ce3524'})]],
  ['Ripple · 일렁임',[fx('displace',{seed:340,radius:12,grainSize:32})]],
  ['Silver · 실버 크롬',[fx('chrome')]],
  ['Gold · 골드 메탈',[fx('chrome',{color:'#dfa241',shine:94,angle:78}),fx('extrude',{color:'#613410',radius:4})]],
  ['Press · 거친 활자',[fx('rough',{radius:2.5}),fx('noise',{color:'#ebdfcc',opacity:45}),fx('distress',{amount:25})]]
 ].map(([name,fx])=>({name,fx,builtin:true}))
}
function presetButton(a){
 const texts=a.filter(t=>t.kind==='text')
 if(!texts.length)return
 const b=document.createElement('button')
 b.id='openPresets';b.textContent='◈  효과 프리셋';b.onclick=showPresets
 const stack=$('fxStack')
 if(stack)stack.before(b)
 else $('browseFonts').after(b)
}
function showPresets(){
 const texts=list().filter(t=>t.kind==='text')
 if(!texts.length)return say('텍스트를 선택하세요.')
 let saved=[]
 try{saved=JSON.parse(localStorage.getItem(presetKey)||'[]').filter(p=>typeof p.name==='string'&&validFx(p.fx)).map(({name,fx})=>({name,fx}))}
 catch{return say('이 브라우저의 프리셋 저장소를 열 수 없어요.')}
 const builtin=builtInPresets(),source=texts[0],dlg=document.createElement('dialog')
 dlg.id='presets'
 dlg.innerHTML=`<div class="vHead"><strong>텍스트 효과 프리셋</strong><button aria-label="닫기" id="presetClose">×</button></div>
 <div id="presetPreview"></div><div id="presetCaption"></div>
 <input type="search" id="presetQuery" placeholder="이름 또는 효과 검색" aria-label="프리셋 검색">
 <div id="presetList"></div>
 <div class="presetForm"><input maxlength="64" id="presetName" placeholder="프리셋 이름" aria-label="프리셋 이름"><button id="savePreset">현재 효과 저장</button></div>
 <small id="presetMessage" role="status"></small>
 <div class="presetForm"><select id="presetMode" aria-label="적용 방식"><option value="replace">기존 효과 교체</option><option value="append">기존 효과에 추가</option></select><button id="applyPreset">적용</button></div>`
 document.body.append(dlg)
 const panel=$('presetList'),query=$('presetQuery'),name=$('presetName'),message=$('presetMessage'),mode=$('presetMode')
 let selected=saved[0]||builtin[0],editing=null
 function persist(array){
  try{localStorage.setItem(presetKey,JSON.stringify(array));saved=array;return true}
  catch{message.textContent='브라우저 저장 공간을 확인하세요.';return false}
 }
 function resetForm(){
  editing=null;name.value='';$('savePreset').textContent='현재 효과 저장'
  $('savePreset').disabled=texts.length!==1||!source.fx?.length
  message.textContent=$('savePreset').disabled?'저장하려면 효과가 있는 텍스트 하나를 선택하세요.':'내 프리셋은 이 브라우저에 저장됩니다.'
 }
 function result(t){
  return [...(mode.value==='append'?t.fx||[]:[]),...selected.fx]
 }
 function preview(){
  let area=$('presetPreview');area.replaceChildren()
  const valid=!!selected&&texts.every(t=>result(t).length<=fxLimit)
  $('applyPreset').disabled=!valid
  $('applyPreset').textContent=texts.length>1?texts.length+'개 적용':'적용'
  if(!valid){$('presetCaption').textContent=selected?'레이어당 최대 12개까지 적용할 수 있어요.':'검색 결과가 없어요.';return}
  const t={...source,fx:result(source),x:0,y:0,angle:0,hide:false,alpha:1,blend:'source-over'}
  const n=make(t),pad=fxPadding(t)+t.fs*.15,width=n.width()+2*pad,height=n.height()+2*pad
  try{
   let canvas=n.toCanvas({x:-pad,y:-pad,width,height,pixelRatio:Math.min(2,860/width,250/height)})
   area.append(canvas)
  }finally{n.destroy()}
  $('presetCaption').textContent=selected.name+' · '+selected.fx.map(f=>fxTypes[f.type][0]).join(' / ')
 }
 function renderList(){
  const filter=query.value.trim().toLowerCase()
  panel.replaceChildren()
  for(let [title,items] of [['내 프리셋',saved],['기본 제공',builtin]]){
   const matches=items.filter(t=>(t.name+' '+t.fx.map(f=>fxTypes[f.type][0]+' '+f.type).join(' ')).toLowerCase().includes(filter))
   if(!matches.length)continue
   const h=document.createElement('small');h.textContent=title;panel.append(h)
   for(let p of matches){
    const r=document.createElement('div'),pick=document.createElement('button')
    r.className='presetLine';r.data=p;pick.textContent=p.name;pick.title=p.name
    pick.onclick=()=>{selected=p;highlight()}
    r.append(pick)
    if(!p.builtin){
     let edit=document.createElement('button'),del=document.createElement('button')
     edit.textContent='이름 변경';del.textContent='삭제'
     edit.onclick=()=>{editing=p;name.value=p.name;name.select();$('savePreset').disabled=false;$('savePreset').textContent='이름 변경'}
     del.onclick=()=>ask('프리셋 삭제',p.name+'을 삭제할까요? 적용된 레이어는 유지돼요.',()=>{
      if(persist(saved.filter(t=>t!==p))){resetForm();renderList()}
     })
     r.append(edit,del)
    }
    panel.append(r)
   }
  }
  highlight()
 }
 function highlight(){
  const rows=[...panel.querySelectorAll('.presetLine')]
  if(!rows.some(r=>r.data===selected))selected=rows[0]?.data
  rows.forEach(r=>r.classList.toggle('picked',r.data===selected))
  preview()
 }
 query.oninput=renderList
 mode.onchange=preview
 dlg.onclose=()=>dlg.remove()
 on('presetClose',()=>dlg.close())
 on('savePreset',()=>{
  const label=name.value.trim()
  if(!label||saved.some(t=>t!==editing&&t.name===label)){message.textContent='중복되지 않는 이름을 입력하세요.';name.focus();return}
  const item={name:label,fx:structuredClone(editing?editing.fx:source.fx)}
  if(!persist([item,...saved.filter(t=>t!==editing)]))return
  selected=item;query.value='';resetForm();renderList();panel.scrollTop=0
 })
 on('applyPreset',()=>{
  for(let t of texts)t.fx=structuredClone(result(t))
  fxOpen=-1;dlg.close();commit()
 })
 dlg.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Enter'&&(e.target===name||e.target===query)){e.preventDefault();e.stopPropagation();$(e.target===name?'savePreset':'applyPreset').click()}
  if(e.target===query&&['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault()
   const rows=[...panel.querySelectorAll('.presetLine')],r=rows[rows.findIndex(v=>v.data===selected)+(e.key==='ArrowDown'?1:-1)]
   if(r){r.firstChild.click();r.scrollIntoView({block:'nearest'})}
  }
 }
 dlg.showModal();resetForm();renderList();query.focus()
}
