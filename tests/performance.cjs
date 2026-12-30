// From the Forma checkout: node tests/performance.cjs [path/to/index.html]
// Requires Playwright and Microsoft Edge. Only synthetic documents in a fresh browser context.
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright'),assert=require('assert');
(async()=>{const b=await chromium.launch({channel:'msedge',args:['--enable-precise-memory-info']});
try{const p=await b.newPage({viewport:{width:1366,height:768},deviceScaleFactor:.8}),errors=[];
p.on('pageerror',e=>(console.log(e.stack?.slice(0,350)),errors.push(e.message)));
p.setDefaultTimeout(4000);

await p.goto(pathToFileURL(process.argv[2]||'index.html').href)
await p.waitForTimeout(400)
const ev=fn=>p.evaluate(fn)
console.log('milliseconds except heap (MiB); -1 = 100 layers plus four filtered images')
p.setDefaultTimeout(30000);await ev(()=>{init(blank());ready=true;});for(let count of [100,300,500,-1]){
let r=await p.evaluate(async count=>{
 init(blank());d.w=800;d.h=12000;let n=count<0?100:count
 for(let i=0;i<n;i++){
 let t=item(i%3?'rect':'text',10+(i%4)*196,10+Math.floor(i/4)*95,155,70)
 if(i%3===0)Object.assign(t,{boxMode:'width',fs:21,text:'Forma '+i})
 d.items.push(t)}
 if(count<0)for(let i=0;i<4;i++){
 let c=document.createElement('canvas');c.width=3200;c.height=2400;let g=c.getContext('2d'),a=g.createLinearGradient(0,0,3200,2370);a.addColorStop(0,'#ff3355');a.addColorStop(1,'#1010a'+i);g.fillStyle=a;g.fillRect(0,0,3200,2400);g.fillStyle='#fff';g.font='280px Arial';g.fillText('Forma '+i,100,550)
 let id=uid();pool[id]={url:c.toDataURL(),name:'test'};uploads.push(id);await preload(id).decode()
 d.items.unshift(Object.assign(item('image',0,i*2070,800,600),{src:id,contrast:12,light:.1}))}
 X=15;Y=30;z=.75;sel=[d.items.at(-n).id];view();commit();layer.draw();flush()
 const time=()=>performance.now(), median=a=>+a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(2)
 let edit=[],drag=[],zooming=[],save=[]
 let t=list()[0]
 for(let i=0;i<8;i++){
 let a=time();t.x+=1;commit();stage.draw();$('left').offsetHeight;edit.push(time()-a)
 let node=nodes[t.id];node.fire('dragstart',{evt:{}})
 a=time();for(let j=0;j<6;j++){node.x(t.x+j);node.fire('dragmove',{evt:{}});stage.draw()}drag.push((time()-a)/6);node.x(t.x)
 a=time();for(let j=0;j<6;j++){zoom(j%2?1/1.05:1.05);stage.draw()}zooming.push((time()-a)/6)
 a=time();flush();await read('works',projectId);save.push(time()-a)
 }
 return {count,edit:median(edit),drag:median(drag),zoom:median(zooming),save:median(save),heap:Math.round(performance.memory.usedJSHeapSize/1048576)}
},count);console.log(JSON.stringify(r))}

console.log('PNG length and checksum')
console.log(await ev(async()=>{init(blank());let c=document.createElement('canvas');c.width=1900;c.height=1300;let g=c.getContext('2d');g.fillStyle='#385fa0';g.fillRect(0,0,1900,1300);g.fillStyle='#fff';g.font='100px Arial';g.fillText('Forma',350,630);pool.photo={url:c.toDataURL(),name:'test'};uploads.push('photo');await preload('photo').decode();d.w=800;d.h=12000;d.items=[Object.assign(item('image',0,10500,800,600),{src:'photo',contrast:22,light:.1,blur:2}),Object.assign(item('text',60,10700,400,120),{text:'Forma',fs:64,fill:'#992255'}),Object.assign(item('rect',55,123,355,300),{fill:'#ffaabb',angle:16})];X=2;Y=2;z=.4;view();commit();$('factor').value='1';return await new Promise(resolve=>{download=async blob=>{let bytes=new Uint8Array(await blob.arrayBuffer());let h=0;for(let x of bytes)h=(h*31+x)|0;resolve([bytes.length,h])};png()})}))
assert.deepEqual(errors,[])
}finally{await b.close()}})()
