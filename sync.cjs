// The repository holds ciphertext and wrapped keys only.
// An Actions secret grants read-only access to the release service.
const fs=require('node:fs'),assert=require('node:assert/strict');
const token=process.env.PUBLISH_READ;
const endpoint='https://pocket-play-console.dong852956196.workers.dev/api/release';
const web='https://passiondong.github.io/pocket-play/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(p){
 for(let n=0;n<3;n++){
  try{
   const r=await fetch(endpoint+p,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(25000)});
   if(!r.ok)throw Error('release request: '+r.status);
   return p?Buffer.from(await r.arrayBuffer()):await r.json()
  }catch(e){if(n===2)throw e;await sleep(1500)}
 }
}
async function update(manifest){
 for(const {id,n,sz,gate} of manifest.games){
  assert(/^[A-Za-z0-9_-]{16}$/.test(id)&&n===Math.ceil(sz/950000)&&n>=1&&n<=36);
  assert(Number.isSafeInteger(gate.v)&&gate.v>=1);
  assert(gate.off===true||(gate.sz===sz&&gate.n===n&&/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{64}$/.test(gate.wrap)));
  const dir='g/'+id+'/';fs.mkdirSync(dir,{recursive:true});
  if(!gate.off){
   for(let i=0;i<n;i++){
    const path=dir+i+'.bin',len=Math.min(950000,sz-i*950000);
    if(fs.existsSync(path)){assert.equal(fs.statSync(path).size,len);continue}
    const part=await get('/'+id+'/'+i);assert.equal(part.length,len);
    fs.writeFileSync(path,part,{flag:'wx'});
   }
  }
  const safe=gate.off?{v:gate.v,off:true}:{v:gate.v,n,sz,wrap:gate.wrap};
  fs.writeFileSync(dir+'gate.json',JSON.stringify(safe)+'\n')
 }
}
async function check(){
 const gates=fs.readdirSync('g').filter(id=>/^[A-Za-z0-9_-]{16}$/.test(id)).map(id=>'g/'+id+'/gate.json');
 for(let i=0;i<38;i++){
  const ok=await Promise.all(gates.map(async f=>{
   try{
    const r=await fetch(web+f+'?check='+Date.now(),{redirect:'error',signal:AbortSignal.timeout(8000)});
    return r.ok&&(await r.text()).trim()===fs.readFileSync(f,'utf8').trim()
   }catch{return false}
  }));
  if(ok.every(Boolean)){console.log('All live invitation states verified.');return}
  await sleep(6500)
 }
 throw Error('Check Pages build')
}
(async()=>{if(process.argv.includes('--check'))return check();
 assert(token&&token.length===43);await update(await get(''));console.log('Release state checked.')
})().catch(e=>{console.error(e.message.slice(0,120));process.exitCode=1})
