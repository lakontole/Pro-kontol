const $=id=>document.getElementById(id),say=(t,p)=>{$('st').textContent=t;if(p!=null)$('pg').value=p};
let plan=[],subs=new Map();
const avg=(a,k)=>a.reduce((s,f)=>s+f[k],0)/a.length,lim=(v,a,b)=>Math.min(b,Math.max(a,v));
document.querySelectorAll('.pick input').forEach(i=>i.onchange=()=>{const f=[...i.files];i.parentNode.classList.toggle('ok',!!f.length);if(f.length)i.previousSibling.textContent=f.map(x=>x.name).join(', ')});
document.querySelectorAll('input,select,textarea').forEach(e=>e.addEventListener('change',()=>{plan=[];$('plan').innerHTML='';$('go').textContent='Buat rencana edit'}));

const load=file=>new Promise((ok,no)=>{const v=document.createElement('video');v.preload='auto';v.muted=true;v.playsInline=true;v.onloadeddata=()=>ok(v);v.onerror=()=>no(Error('Tidak bisa membuka '+file.name));v.src=URL.createObjectURL(file)});
const seek=(v,t)=>new Promise(ok=>{const done=()=>{clearTimeout(id);v.onseeked=null;ok()},id=setTimeout(done,3000);v.onseeked=done;v.currentTime=t});

async function analyze(file,min){
 const v=await load(file),c=document.createElement('canvas');c.width=64;c.height=Math.round(64*v.videoHeight/v.videoWidth)||36;
 const x=c.getContext('2d',{willReadFrequently:true}),F=[],step=Math.max(min,v.duration/400);let prev;
 for(let t=0;t<v.duration-.05;t+=step){
  await seek(v,t);x.drawImage(v,0,0,c.width,c.height);
  const p=x.getImageData(0,0,c.width,c.height).data,g=[],h=Array(64).fill(0);let sum=0,sq=0,sat=0,edge=0,move=0;
  for(let i=0;i<p.length;i+=4){const r=p[i],G=p[i+1],b=p[i+2],y=.3*r+.59*G+.11*b,m=Math.max(r,G,b),n=g.length;
   sum+=y;sq+=y*y;sat+=m?(m-Math.min(r,G,b))/m:0;h[(r>>6)*16+(G>>6)*4+(b>>6)]++;
   if(n)edge+=Math.abs(y-g[n-1]);if(prev)move+=Math.abs(y-prev.g[n]);g.push(y)}
  const n=g.length,bright=sum/n;
  F.push({t,bright,contrast:Math.sqrt(Math.max(0,sq/n-bright*bright)),sat:sat/n,edge:edge/n,move:move/n,diff:prev?h.reduce((s,a,i)=>s+Math.abs(a-prev.h[i]),0)/(2*n):0,img:c.toDataURL('image/jpeg',.6)});
  prev={g,h};say('Menganalisis '+file.name,t/v.duration);
 }
 URL.revokeObjectURL(v.src);return{file,duration:v.duration,F};
}
async function decode(file,rate){const ac=new AudioContext({sampleRate:rate});try{return(await ac.decodeAudioData(await file.arrayBuffer())).getChannelData(0)}finally{ac.close()}}
async function beat(file){
 const x=await decode(file,8000),hop=400,e=[];for(let i=0;i+hop<x.length&&e.length<2400;i+=hop){let s=0;for(let j=0;j<hop;j++)s+=x[i+j]**2;e.push(Math.sqrt(s/hop))}
 const on=e.map((v,i)=>Math.max(0,v-(e[i-1]||0))),m=on.reduce((a,b)=>a+b,0)/on.length;let best=0,lag=0;
 for(let l=6;l<=20;l++){let s=0;for(let i=l;i<on.length;i++)s+=(on[i]-m)*(on[i-l]-m);if(s>best){best=s;lag=l}}
 return lag*.05;
}
async function transcribe(clips){
 const{pipeline}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.0');
 say('Mengunduh model suara...',0);
 const asr=await pipeline('automatic-speech-recognition','onnx-community/whisper-tiny');
 for(const c of clips){say('Membuat subtitle '+c.file.name);
  try{const r=await asr(await decode(c.file,16000),{return_timestamps:true,chunk_length_s:30,stride_length_s:5,language:$('lang').value,task:'transcribe'});subs.set(c,r.chunks)}catch(e){console.warn(e)}}
}
async function build(){
 const r=await analyze($('ref').files[0],.2),clips=[];for(const f of $('raw').files)clips.push(await analyze(f,.5));
 const cuts=[0],at=[];for(const f of r.F)if(f.diff>.4&&f.t-cuts.at(-1)>=.4){cuts.push(f.t);at.push(f)}cuts.push(r.duration);
 const shots=cuts.slice(1).map((c,i)=>Math.min(6,c-cuts[i])).filter(d=>d>=.4);
 const near=t=>r.F.filter(f=>Math.abs(f.t-t)<.3),count=fn=>at.filter(a=>near(a.t).some(fn)).length>at.length/2;
 const trans=at.length&&count(f=>f.bright<25)?'fade':at.length&&count(f=>f.bright>225)?'flash':null;
 const mf=$('music').files[0],b=mf?await beat(mf).catch(()=>0):0,target=lim(+$('len').value||20,3,180);
 subs=new Map();let note='';if($('auto').checked)await transcribe(clips).catch(()=>note=' Subtitle otomatis gagal, pakai teks manual.');
 const level=+$('fxl').value,fxs=[['zoomIn','zoomOut'],['zoomIn','slide','punch','zoomOut','flash'],['punch','shake','ramp','slide','flash','zoomIn']][level-1];
 const lines=$('lines').value.split('\n'),look={k:avg(r.F,'bright'),c:avg(r.F,'contrast'),s:avg(r.F,'sat'),m:avg(r.F,'move')};
 plan=[];let total=0;
 for(let i=0;total<target-.3&&i<300;i++){
  let d=shots[i%shots.length]||2;if(b)d=Math.max(1,Math.round(d/b))*b;d=Math.min(d,target-total);
  const fx=trans&&i%2?trans:fxs[i%fxs.length],need=fx==='ramp'?d*1.4:d;let best;
  for(const c of clips)for(let s=0;s+need<=c.duration;s+=.5){
   if(plan.some(o=>o.c===c&&s<o.s+o.need&&s+need>o.s))continue;
   const f=c.F.filter(f=>f.t>=s&&f.t<s+need);if(!f.length)continue;
   const k=avg(f,'bright'),talk=(subs.get(c)||[]).some(q=>q.timestamp[0]<s+d&&(q.timestamp[1]??q.timestamp[0]+3)>s);
   const score=Math.min(1,avg(f,'edge')/15)+1-Math.abs(k-125)/125-Math.min(1,Math.abs(avg(f,'move')-look.m)/30)+(talk?.6:0)-(k<30?2:0)-(plan.at(-1)?.c===c?.3:0);
   if(!best||score>best.score)best={c,s,d,need,fx,score,f};
  }
  if(!best)break;const f=best.f;
  best.filter=$('look').value!=='ref'?$('look').value:`brightness(${lim(look.k/(avg(f,'bright')||1),.8,1.2)}) contrast(${lim(look.c/(avg(f,'contrast')||1),.85,1.2)}) saturate(${lim(look.s/(avg(f,'sat')||.01),.7,1.4)})`;
  best.img=f[f.length>>1].img;best.text=(lines[i]||'').trim();plan.push(best);total+=d;
 }
 const names={zoomIn:'Zoom masuk',zoomOut:'Zoom keluar',punch:'Hentakan',slide:'Geser',flash:'Kilat',fade:'Redup',shake:'Goyang',ramp:'Speed ramp',none:'Tanpa efek'};
 $('plan').innerHTML='<h2>Rencana edit</h2>';
 plan.forEach(p=>{const e=document.createElement('div');e.className='clip';e.innerHTML=`<img src="${p.img}" alt=""><div><small>${p.d.toFixed(1)} detik</small><select></select><input type="text" placeholder="Teks potongan ini"></div>`;
  const s=e.querySelector('select'),t=e.querySelector('input');for(const k in names)s.add(new Option(names[k],k,false,k===p.fx));t.value=p.text;s.onchange=()=>p.fx=s.value;t.oninput=()=>p.text=t.value;$('plan').append(e)});
 say(plan.length?`${plan.length} potongan siap. Ubah efek atau teks, lalu render.${note}`:'Video mentah terlalu pendek.',1);
}
function text(x,str,y,size,style,age){
 if(!str)return;const W=x.canvas.width;if(style==='type')str=str.slice(0,Math.ceil(age*25));
 x.save();x.font=`900 ${size}px system-ui`;x.textAlign='center';x.lineJoin='round';
 const rows=[''];for(const w of str.split(' ')){const t=(rows.at(-1)+' '+w).trim();if(x.measureText(t).width>W*.85&&rows.at(-1))rows.push(w);else rows[rows.length-1]=t}
 x.translate(W/2,y);const k=style==='pop'?1+.25*Math.max(0,1-age*6):1;x.scale(k,k);
 rows.forEach((r,i)=>{const yy=i*size*1.25;if(style==='box'){const w=x.measureText(r).width+size*.6;x.fillStyle='#ffd23f';x.fillRect(-w/2,yy-size,w,size*1.3);x.fillStyle='#14181f'}else{x.strokeStyle='#000';x.lineWidth=size*.18;x.strokeText(r,0,yy,W*.9);x.fillStyle=i%2?'#ffd23f':'#fff'}x.fillText(r,0,yy,W*.9)});
 x.restore();
}
function draw(x,v,p,i,age){
 const W=x.canvas.width,H=x.canvas.height,q=Math.min(1,age/p.d);
 let z=p.fx==='zoomIn'?1+.15*q:p.fx==='zoomOut'?1.15-.15*q:p.fx==='punch'?1+.25*Math.max(0,1-age*4):p.fx==='shake'?1.1:1;
 const k=Math.max(W/v.videoWidth,H/v.videoHeight)*z,w=v.videoWidth*k,h=v.videoHeight*k;
 let dx=(W-w)/2,dy=(H-h)/2;if(p.fx==='slide')dx+=W*Math.max(0,1-age*4)**2;
 if(p.fx==='shake'&&age<.4){dx+=(Math.random()-.5)*W*.05;dy+=(Math.random()-.5)*W*.05}
 x.filter=p.filter;x.drawImage(v,dx,dy,w,h);x.filter='none';
 const g=x.createRadialGradient(W/2,H/2,Math.min(W,H)*.4,W/2,H/2,Math.max(W,H)*.75);g.addColorStop(0,'#0000');g.addColorStop(1,'#0007');x.fillStyle=g;x.fillRect(0,0,W,H);
 const a=p.fx==='flash'?1-age*5:p.fx==='fade'?Math.max(1-age*4,1-(p.d-age)*4):0;
 if(a>0){x.fillStyle=p.fx==='flash'?`rgba(255,255,255,${a})`:`rgba(0,0,0,${a})`;x.fillRect(0,0,W,H)}
 const style=$('style').value,u=Math.min(W,H),t=v.currentTime;
 if(i===0)text(x,$('title').value,H*.2,u*.1,style,age);
 const q2=(subs.get(p.c)||[]).find(c=>t>=c.timestamp[0]&&t<(c.timestamp[1]??c.timestamp[0]+3));
 text(x,p.text||q2?.text.trim(),H*.74,u*.065,style,p.text?age:t-q2?.timestamp[0]);
}
async function render(){
 const ac=new AudioContext();await ac.resume();const lock=await navigator.wakeLock?.request('screen').catch(()=>0);
 const cv=$('cv');[cv.width,cv.height]=$('shape').value.split('x').map(Number);cv.hidden=false;$('out').innerHTML='';cv.scrollIntoView();
 const x=cv.getContext('2d'),dest=ac.createMediaStreamDestination(),mix=ac.createDynamicsCompressor();mix.connect(dest);
 const wire=(el,vol)=>{const g=ac.createGain();g.gain.value=vol;ac.createMediaElementSource(el).connect(g);g.connect(mix)};
 let music,vids=new Map();const mf=$('music').files[0];if(mf){music=new Audio(URL.createObjectURL(mf));music.loop=true;wire(music,.8)}
 for(const p of plan)if(!vids.has(p.c)){const v=await load(p.c.file);v.muted=false;wire(v,mf?.5:1);vids.set(p.c,v)}
 const type=['video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 const rec=new MediaRecorder(new MediaStream([...cv.captureStream(30).getTracks(),...dest.stream.getTracks()]),{mimeType:type,videoBitsPerSecond:6e6});
 const chunks=[];rec.ondataavailable=e=>chunks.push(e.data);const end=new Promise(ok=>rec.onstop=ok);rec.start();rec.pause();
 for(const[i,p]of plan.entries()){
  say(`Merender ${i+1}/${plan.length}. Jangan pindah aplikasi.`,i/plan.length);
  const v=vids.get(p.c);await seek(v,p.s);v.playbackRate=1;await v.play();await music?.play();rec.resume();
  await new Promise(ok=>{const t0=performance.now();(function f(){const age=(performance.now()-t0)/1000;
   if(p.fx==='ramp')v.playbackRate=1.8-1.2*Math.min(1,age/p.d);
   draw(x,v,p,i,age);age>=p.d?ok():requestAnimationFrame(f)})()});
  rec.pause();v.pause();music?.pause();
 }
 rec.stop();await end;ac.close();lock&&lock.release();
 const url=URL.createObjectURL(new Blob(chunks,{type:type.split(';')[0]}));cv.hidden=true;
 $('out').innerHTML=`<video controls playsinline src="${url}"></video><a class="dl" download="hasil.${type.includes('mp4')?'mp4':'webm'}" href="${url}">Simpan video</a>`;
 say('Video selesai.',1);$('out').scrollIntoView();
}
$('go').onclick=async()=>{
 if(!$('ref').files[0]||!$('raw').files[0])return say('Pilih video referensi dan video mentah dulu.');
 $('go').disabled=true;
 try{if(plan.length)await render();else{await build();if(plan.length){$('go').textContent='Render video';$('plan').scrollIntoView()}}}catch(e){say('Gagal: '+e.message)}
 $('go').disabled=false;
};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
