'use strict';
// Local-only, bounded fixture containers. No Docker socket is mounted inside.
const {execFileSync,spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),task=randomUUID(),dir=path.join(root,'deployment/vps/results','native-'+task);fs.mkdirSync(dir,{recursive:true});
const imageName='artboard-vps-svg-smoke:integration-9b6c266',label='artboard.native-integration='+task;
const docker=args=>execFileSync('docker',args,{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}).trim();
const image=JSON.parse(docker(['image','inspect',imageName]))[0];assert.equal(image.Os,'linux');assert.equal(image.Architecture,'amd64');
const sourceHash=require('./source-fingerprint.cjs')(root),records=[];
const buildReceipt=JSON.parse(fs.readFileSync(path.join(root,'deployment/vps/results/native-integration-build-receipt.json'),'utf8'));
assert.equal(buildReceipt.sourceHash,sourceHash,'Source changed after the image build; rebuild before testing');
assert.equal(buildReceipt.imageId,image.Id,'The recorded image was replaced; rebuild before testing');
fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify({task,sourceHash,imageName,imageId:image.Id,architecture:image.Architecture,tests:records},null,2));
async function run(name,file){
 const container='artboard-native-'+name+'-'+task;let id,child,timer,statsTimer,stdout='',stderr='',timedOut=false;const stats=[];
 try{
  id=docker(['create','--name',container,'--label',label,'--network','none','--read-only','--user','999:987','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','1536m','--memory-swap','1536m','--cpus','2','--pids-limit','128','--shm-size','128m','--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=256m,uid=999,gid=987,mode=0700',image.Id,'node','-e',
   `const fs=require('fs'),a=require('node:assert/strict');a.equal(process.getuid(),999);a.equal(process.getgid(),987);const s=fs.readFileSync('/proc/self/status','utf8');for(const p of [/^CapEff:\\s+0+$/m,/^NoNewPrivs:\\s+1$/m,/^Seccomp:\\s+2$/m])a.match(s,p);a.throws(()=>fs.writeFileSync('/app/forbidden','x'));let appArmor;try{appArmor=fs.readFileSync('/proc/self/attr/current','utf8').trim()}catch{appArmor='unavailable'}console.log(JSON.stringify({security:{uid:process.getuid(),gid:process.getgid(),appArmor,capabilities:'none',noNewPrivileges:true,seccomp:2,readOnlyRoot:true}}));require('./deployment/vps/test/${file}');`]);
  assert.match(id,/^[a-f0-9]{64}$/);
  const inspection=JSON.parse(docker(['inspect',id]))[0];assert.equal(inspection.Config.Labels['artboard.native-integration'],task);assert.equal(inspection.HostConfig.NetworkMode,'none');
  fs.writeFileSync(path.join(dir,name+'-constraints.json'),JSON.stringify({id,image:inspection.Image,user:inspection.Config.User,hostConfig:inspection.HostConfig},null,2));
  child=spawn('docker',['start','--attach',id],{stdio:['ignore','pipe','pipe']});child.stdout.on('data',b=>{stdout+=b});child.stderr.on('data',b=>{stderr+=b});
  timer=setTimeout(()=>{timedOut=true;try{docker(['kill',id])}catch{}},300000);
  statsTimer=setInterval(()=>{try{stats.push({at:new Date().toISOString(),value:docker(['stats','--no-stream','--format','{{json .}}',id])})}catch{}},5000);
  const exit=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve)});
  const state=JSON.parse(docker(['inspect',id]))[0].State;
  fs.writeFileSync(path.join(dir,name+'.log'),stdout+'\n'+stderr);fs.writeFileSync(path.join(dir,name+'-stats.json'),JSON.stringify(stats,null,2));
  records.push({name,exit,containerExit:state.ExitCode,oomKilled:state.OOMKilled,timedOut});
  assert.equal(timedOut,false);assert.equal(state.OOMKilled,false);assert.equal(exit,0,stdout+'\n'+stderr);assert.equal(state.ExitCode,0);console.log(name+' PASS');
 }finally{
  clearTimeout(timer);clearInterval(statsTimer);
  if(id){const own=JSON.parse(docker(['inspect',id]))[0];assert.equal(own.Id,id);assert.equal(own.Config.Labels['artboard.native-integration'],task);docker(['rm','--force',id]);assert.equal(docker(['ps','-a','--filter','label='+label,'--format','{{.ID}}']),'');}
 }
}
(async()=>{
 try{await run('promotions','native-promotions.cjs');await run('lifecycle','unit.cjs');await run('portfolio-qr','rendering.cjs');}
 finally{fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify({task,sourceHash,imageName,imageId:image.Id,architecture:image.Architecture,tests:records,remainingContainers:docker(['ps','-a','--filter','label='+label,'--format','{{.ID}}'])},null,2));}
 console.log('Evidence: '+dir);
})().catch(error=>{console.error(error);process.exitCode=1});
