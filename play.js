(()=>{
'use strict';
const el=q=>document.querySelector(q),title=el('h1'),bar=el('progress'),btn=el('button'),tip=el('p'),prefs=el('#consent');
const read=h=>/^#([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})(?=$|[?&/])/.exec(h);
const urlMatch=read(location.hash);
const rnd=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const raw=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
let ended=false,frame=null,checker=0,version=0,grant='';
function fail(text,retry=false){
 if(ended)return;ended=true;clearInterval(checker);if(frame)frame.remove();
 title.textContent=text;bar.hidden=true;btn.hidden=!retry;prefs.hidden=true;
 btn.disabled=false;btn.textContent='重新加载';btn.onclick=()=>location.reload();
 tip.textContent=retry?'网络暂时不稳定，请稍后重试。':'请重新打开朋友分享的完整链接或长按识别二维码。'
}
function paste(){
 title.textContent='请打开完整的邀请链接';tip.textContent='如果微信截断了链接，可以粘贴完整链接，或长按识别朋友发来的二维码。';
 bar.hidden=true;const field=document.createElement('input');field.type='password';field.autocomplete='off';field.placeholder='粘贴完整链接';field.style.cssText='font-size:16px;padding:14px;border-radius:14px;border:1px solid #abc9bc;margin-bottom:15px;width:100%';btn.before(field);btn.hidden=false;btn.textContent='打开邀请';
 btn.onclick=()=>{try{const u=new URL(field.value.trim()),m=read(u.hash);
 if(u.origin!==location.origin||u.pathname!==location.pathname||!m)throw Error();
 history.replaceState(null,'',location.pathname+'#'+m[1]+'.'+m[2]);location.reload()
 }catch{tip.textContent='这条邀请不完整，请确认复制了包含 # 的全部内容。'}}
}
async function local(file,ms=24000){
 const a=new AbortController(),timer=setTimeout(()=>a.abort(),ms);
 try{
 const gate=file==='gate.json';
 const r=await fetch('./g/'+urlMatch[1]+'/'+file+(gate?'?c='+Date.now():''),{credentials:'omit',referrerPolicy:'no-referrer',cache:gate?'no-store':'default',signal:a.signal,redirect:'error'});
 if(!r.ok)throw Error('network');
 return gate?await r.json():new Uint8Array(await r.arrayBuffer())
 }finally{clearTimeout(timer)}
}
function monitor(){
 async function check(){
  if(document.hidden||ended)return;
  try{const g=await local('gate.json',8000);if(g.off||g.v>version||(g.v===version&&g.wrap!==grant))fail('邀请已暂停或更换')}catch{}
 }
 checker=setInterval(check,45000);
 document.addEventListener('visibilitychange',check);
 addEventListener('pageshow',e=>{if(e.persisted)check()})
}
function stats(id,invite){
 // Analytics never controls the player. Only the GitHub gate can stop it.
 const api='https://pocket-play-console.dong852956196.workers.dev/api/';
 let device=rnd(),last=performance.now(),tap=last,acc=0,hidden=document.hidden,seq=0,sid='',busy=false,backoff=0,fails=0;
 try{const d=localStorage.getItem('pocket-device');if(d&&/^[\w-]{43}$/.test(d))device=d;else localStorage.setItem('pocket-device',device)}catch{}
 function tick(){const t=performance.now();if(!hidden)acc+=Math.max(0,Math.min(t,tap+90000)-last);last=t;hidden=document.hidden}
 async function post(path,body,leaving=false){
  const c=new AbortController(),tm=setTimeout(()=>c.abort(),4000);
  try{const res=await fetch(api+path,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:c.signal,keepalive:leaving,headers:{'Content-Type':'text/plain'},body:JSON.stringify(body)});
   if(!res.ok)throw Error('stat');return await res.json()
  }finally{clearTimeout(tm)}
 }
 async function send(leaving=false){
  if(ended||busy||Date.now()<backoff)return;busy=true;
  try{
   if(!sid){
    const proof=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('stats/v1/'+id+'/'+invite));
    const p=Array.from(new Uint8Array(proof),b=>b.toString(16).padStart(2,'0')).join('');
    sid=(await post('track/'+id,{device,proof:p})).sid;
    if(!sid)throw Error()
   }
   tick();const elapsed=Math.min(45,Math.floor(acc/1000));
   await post('pulse',{sid,seq:seq++,elapsed,active:true},leaving);
   acc=Math.max(0,acc-elapsed*1000);fails=0
  }catch{fails++;backoff=Date.now()+Math.min(300000,30000*2**Math.min(4,fails-1))}
  finally{busy=false}
 }
 addEventListener('message',e=>{if(frame&&e.source===frame.contentWindow&&e.data==='pocket-active'){tick();tap=performance.now()}});
 document.addEventListener('visibilitychange',()=>{tick();if(hidden)send(true)});
 addEventListener('pagehide',()=>{tick();send(true)});
 setInterval(()=>{if(!ended&&!document.hidden)send()},25000);send()
}
async function run(){
 if(!urlMatch)return paste();
 if(!window.crypto||!crypto.subtle||!window.TextDecoder||!window.AbortController){fail('请用新版微信或手机浏览器打开');return}
 const [,id,invite]=urlMatch;
 let info;for(let i=0;i<3&&!info;i++){try{info=await local('gate.json',12000)}catch{if(i===2)throw Error()}}
 if(info.off){fail('邀请已暂停');return}
 if(!(info.sz>0&&info.sz<=34000000&&info.n===Math.ceil(info.sz/950000)))throw Error();
 const [iv,box]=info.wrap.split('.');
 let secret;
 try{
 const k=await crypto.subtle.importKey('raw',raw(invite),'AES-GCM',false,['decrypt']);
 secret=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw(iv),additionalData:new TextEncoder().encode(id)},k,raw(box));
 }catch{fail('邀请已更换或不完整');return}
 const key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['decrypt']);
 version=info.v;grant=info.wrap;
 let cipher=new Uint8Array(info.sz),at=0,done=0;bar.value=4;
 async function worker(){
  while(at<info.n&&!ended){
   const i=at++;let part;
   for(let n=0;n<3&&!ended;n++)try{part=await local(i+'.bin');if(part.length===Math.min(950000,info.sz-950000*i))break;part=null}catch{await new Promise(r=>setTimeout(r,600*(n+1)))}
   if(!part)throw Error();
   cipher.set(part,i*950000);bar.value=4+88*(++done/info.n)
  }
 }
 await Promise.all([worker(),worker(),worker(),worker()]);if(ended)return;
 let zipped=await crypto.subtle.decrypt({name:'AES-GCM',iv:cipher.subarray(0,12)},key,cipher.subarray(12));cipher=null;
 let html;
 if(window.DecompressionStream)try{html=await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).text()}catch{}
 if(!html)html=new TextDecoder().decode(pako.ungzip(new Uint8Array(zipped)));zipped=null;
 const heading=html.match(/<title>([^<>]{1,96})<\/title>/i);
 title.textContent=document.title=heading?heading[1].split(' · ')[0]:'游戏已就绪';
 const bridge='<meta http-equiv="Content-Security-Policy" content="default-src '+ "'none'; img-src data: blob:; style-src 'unsafe-inline'; media-src data: blob:; script-src 'unsafe-inline' blob:; font-src data:; connect-src data: blob:; worker-src blob:"+'"><script>(()=>{let t=-1000;function mark(e){if(e.isTrusted&&performance.now()-t>800){t=performance.now();parent.postMessage("pocket-active","*")}}addEventListener("pointerdown",mark,true);addEventListener("touchstart",mark,true)})();<\/script>';
 html=/<head(\s[^>]*)?>/i.test(html)?html.replace(/<head(\s[^>]*)?>/i,m=>m+bridge):bridge+html;
 bar.hidden=true;btn.hidden=false;prefs.hidden=false;monitor();
 btn.onclick=()=>{
  if(ended||frame)return;
  const allowed=el('#stats').checked;btn.disabled=true;
  frame=document.createElement('iframe');frame.title=title.textContent;
  frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('allow','autoplay; fullscreen');
  frame.srcdoc=html;html='';document.body.append(frame);
  if(allowed)setTimeout(()=>{if(!ended)try{stats(id,invite)}catch{}},1200);
 }
}
run().catch(()=>fail('暂时无法打开游戏',true))
})();
