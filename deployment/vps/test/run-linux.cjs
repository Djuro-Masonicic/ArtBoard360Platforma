'use strict';
const {spawnSync}=require('node:child_process'),{randomBytes}=require('node:crypto'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'../../..'),project='artboard-phase1-'+randomBytes(5).toString('hex');
const nativeOnly=process.argv.includes('--native-only');
const productionOrigins=process.argv.includes('--production-origins');
const sandboxBuild=process.argv.includes('--allsecure-sandbox');
const liveBuild=process.argv.includes('--allsecure-live');
if(sandboxBuild&&liveBuild)throw Error('Select exactly one AllSecure build mode');
if(process.argv.slice(2).some(arg=>!['--native-only','--production-origins','--allsecure-sandbox','--allsecure-live'].includes(arg)&&!arg.startsWith('--image-release=')))throw Error('Unknown smoke argument');
const sandboxPublicKey=(sandboxBuild||liveBuild)?process.env.PUBLIC_ALLSECURE_INTEGRATION_KEY:'';
if((sandboxBuild||liveBuild)&&(!productionOrigins||!sandboxPublicKey||!/^[A-Za-z0-9_-]{10,200}$/.test(sandboxPublicKey)||/replace|placeholder|example/i.test(sandboxPublicKey)))throw Error('Payment build requires production origins and its provider-designated public integration key');
const imageRelease=process.argv.slice(2).find(arg=>arg.startsWith('--image-release='))?.replace(/^--image-release=/,'');
if(imageRelease&&!/^artboard-phase1-[a-f0-9]{10}$/.test(imageRelease))throw Error('Only task-owned fixture image tags can be reused');
const resultDir=path.join(root,'deployment/vps/results',project);fs.mkdirSync(resultDir,{recursive:true});
const sourceHash=require('./source-fingerprint.cjs')(root);
const receiptDir=path.join(root,'deployment/vps/results/build-receipts');fs.mkdirSync(receiptDir,{recursive:true});
// Public build constants only. SSR build fetches still use the local mock server.
// This never changes fixture network isolation or reads production configuration.
const buildInputs={publicApiOrigin:productionOrigins?'https://artstudio360.me':'https://api.example.invalid',publicSiteOrigin:productionOrigins?'https://artstudio360.me':'https://site.example.invalid',publicAllsecureIntegrationKey:sandboxPublicKey,...(liveBuild?{paymentEnvironment:'live'}:{})};
const env={...process.env,COMPOSE_PARALLEL_LIMIT:'1',SMOKE_PROJECT:project,ARTBOARD_RELEASE:imageRelease||project,PUBLIC_API_ORIGIN:buildInputs.publicApiOrigin,PUBLIC_SITE_ORIGIN:buildInputs.publicSiteOrigin,PUBLIC_ALLSECURE_INTEGRATION_KEY:buildInputs.publicAllsecureIntegrationKey};
// Ignore parent process secrets and any implicit repository .env.
for(const key of Object.keys(env))if(/^(DATABASE_URL|DIRECT_URL|BOOTSTRAP_DATABASE_URL|R2_|RESEND_|ALLSECURE_|ADMIN_|EMAIL_TEST_|PAYMENT_TEST_)/.test(key))delete env[key];
const compose=['compose','--project-name',project,'--env-file','deployment/vps/test/compose.env.example','-f','deployment/vps/compose.production.yml','-f','deployment/vps/compose.smoke.yml','--profile','migration','--profile','bootstrap','--profile','verification'];
const records=[];let resources=false;
function docker(args,options={}){
  const r=spawnSync('docker',args,{cwd:root,env,encoding:'utf8',maxBuffer:32*1024*1024,timeout:30*60*1000,...options});
  fs.writeFileSync(path.join(resultDir,'command-'+(records.length+1)+'.log'),(r.stdout||'')+'\n'+(r.stderr||''));
  records.push({command:['docker',...args],exit:r.status,error:r.error?.code,stdout:r.stdout?.slice(-12000),stderr:r.stderr?.slice(-12000)});
  fs.writeFileSync(path.join(resultDir,'commands.json'),JSON.stringify(records,null,2));
  if(r.status!==0)throw Error('Docker command failed: '+(r.error?.code||r.status));
  return r.stdout||'';
}
try{
  docker(['version','--format','{{json .Server.Version}}']);
  const config=JSON.parse(docker([...compose,'config','--format','json']));
  if(config.networks.production.external || !config.networks.production.internal || config.networks.production.name!==project)throw Error('Fixture network isolation invalid');
  if(config.services.api.ports?.length||config.services.web.ports?.length)throw Error('Fixture publishes host ports');
  if(imageRelease){
    const receipt=JSON.parse(fs.readFileSync(path.join(receiptDir,imageRelease+'.json'),'utf8'));
    if(receipt.sourceHash!==sourceHash)throw Error('Image source mismatch: rebuild required');
    if(JSON.stringify(receipt.buildInputs)!==JSON.stringify(buildInputs))throw Error('Public build input mismatch: rebuild required');
    for(const [name,id]of Object.entries(receipt.images))if(JSON.parse(docker(['image','inspect',name]))[0].Id!==id)throw Error('Image identity changed: rebuild required');
  }else{
    docker([...compose,'build','api','web','migrator','admin-bootstrap','postgres','render-tests','source-tests']);
    const images={};for(const kind of ['api','web','migrator','bootstrap','fixture-postgres','render-smoke','source-tests']){const name='artboard-'+kind+':'+project;images[name]=JSON.parse(docker(['image','inspect',name]))[0].Id;}
    if(require('./source-fingerprint.cjs')(root)!==sourceHash)throw Error('Source changed during build; restart on a stable source tree');
    fs.writeFileSync(path.join(receiptDir,project+'.json'),JSON.stringify({sourceHash,buildInputs,images},null,2));
  }
  resources=true;docker([...compose,'run','--rm','--no-deps','fixture-permissions']);
  docker([...compose,'up','-d','--wait','postgres']);
  // A deliberately failed test must exit promptly and close every owned resource.
  const cleanupStart=Date.now();
  docker([...compose,'run','--rm','--no-deps','database-tests','node','deployment/vps/test/cleanup-check.cjs']);
  if(Date.now()-cleanupStart>30000)throw Error('Failure cleanup acceptance exceeded deadline');
  docker([...compose,'run','--rm','--no-deps','database-tests']);
  docker([...compose,'run','--rm','--no-deps','-T','admin-bootstrap'],{input:'DisposableOnly123!\n'});
  for(const service of ['migrator','admin-bootstrap','render-tests']){
    docker([...compose,'run','--rm','--no-deps',service,'node','-e',fs.readFileSync(path.join(__dirname,'browser-free.cjs'),'utf8')]);
    const expected=Object.fromEntries(['grants.sql','roles.sql'].map(file=>[file,require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'deployment/vps',file))).digest('hex')]));
    const check="const fs=require('fs'),c=require('crypto'),a=require('assert/strict');for(const [f,h]of Object.entries("+JSON.stringify(expected)+"))a.equal(c.createHash('sha256').update(fs.readFileSync('/app/deployment/vps/'+f)).digest('hex'),h);for(const pkg of ['typescript','tsx','ts-node','ts-node-dev'"+(service==='migrator'?"":",'prisma'")+"])a.equal(fs.existsSync('/app/node_modules/'+pkg),false,pkg);console.log('SQL exact source hashes and one-shot dependency closure PASS')";
    docker([...compose,'run','--rm','--no-deps',service,'node','-e',check]);
  }
  docker([...compose,'run','--rm','--no-deps','database-tests','node','deployment/vps/test/unit.cjs']);
  docker([...compose,'run','--rm','--no-deps','source-tests']);
  docker([...compose,'up','-d','--wait','api','web']);
  docker([...compose,'exec','-T','-e','ARTBOARD_COMPILED_TEST=true','api','node','-'],{input:fs.readFileSync(path.join(root,'apps/api/test/vps-allsecure-sandbox.test.cjs'),'utf8')});
  docker([...compose,'run','--rm','--no-deps','render-tests','node','deployment/vps/test/rendering.cjs']);
  docker([...compose,'run','--rm','--no-deps','render-tests','node','deployment/vps/test/native-promotions.cjs']);
  for(const [service,uid,gid]of [['api',999,987],['web',997,986]]){
    docker([...compose,'exec','-T',service,'node','-e',fs.readFileSync(path.join(__dirname,'browser-free.cjs'),'utf8')]);
    const statePath=service==='api'?'/var/lib/artboard/api':'/app/apps/web/.next/cache';
    const script="const fs=require('fs'),assert=require('assert/strict');assert.equal(process.getuid(),"+uid+");assert.equal(process.getgid(),"+gid+");for(const pkg of ['typescript','prisma','tsx','ts-node-dev'])assert.equal(fs.existsSync('/app/node_modules/'+pkg),false,'development tooling '+pkg);let failed=false;try{fs.writeFileSync('/app/must-not-write','x')}catch{failed=true}assert.ok(failed);fs.writeFileSync('/tmp/fixture','x');fs.unlinkSync('/tmp/fixture');const s=fs.statSync('"+statePath+"');assert.equal(s.uid,"+uid+");assert.equal(s.gid,"+gid+");assert.equal(s.mode&0o777,0o700);fs.writeFileSync('"+statePath+"/fixture','x');fs.unlinkSync('"+statePath+"/fixture');console.log('non-root/read-only/tmpfs/state/production dependencies PASS');";
    docker([...compose,'exec','-T',service,'node','-e',script]);
    const id=docker([...compose,'ps','-q',service]).trim(),state=JSON.parse(docker(['inspect',id]))[0];
    if(!state.HostConfig.ReadonlyRootfs || !state.HostConfig.CapDrop.includes('ALL') || !state.HostConfig.SecurityOpt.includes('no-new-privileges:true') || !state.HostConfig.Memory || !state.HostConfig.PidsLimit || state.HostConfig.MemorySwap!==state.HostConfig.Memory)throw Error('Runtime constraints missing');
    fs.writeFileSync(path.join(resultDir,service+'-constraints.json'),JSON.stringify({user:state.Config.User,hostConfig:state.HostConfig},null,2));
  }
  const http="(async()=>{for(const [p,code,method='GET']of [['/health/live',200],['/health/ready',200],['/api/artist/profile',403,'PATCH'],['/artboard',200]]){const r=await fetch('http://web:3000'+p,{method});if(r.status!==code)throw Error(p+': '+r.status)}console.log('SSR, BFF, internal readiness PASS')})().catch(e=>{console.error(e.message);process.exitCode=1})";
  docker([...compose,'exec','-T','api','node','-e',http]);
  docker([...compose,'stop','postgres']);
  const outage="(async()=>{for(const [url,status]of [['http://127.0.0.1:4000/health/live',200],['http://127.0.0.1:4000/health/ready',503],['http://web:3000/health/live',200],['http://web:3000/health/ready',503]]){const start=Date.now(),r=await fetch(url,{signal:AbortSignal.timeout(6000)}),body=await r.json();if(r.status!==status||Object.keys(body).join()!=='status'||Date.now()-start>5500)throw Error('Readiness outage contract failed')}console.log('DB outage: live 200, ready 503, generic bounded responses PASS')})().catch(e=>{console.error(e.message);process.exitCode=1})";
  docker([...compose,'exec','-T','api','node','-e',outage]);
  docker([...compose,'up','-d','--wait','postgres']);docker([...compose,'up','-d','--wait','api','web']);
  docker([...compose,'stop','api']);docker([...compose,'up','-d','--wait','api']);
  docker([...compose,'restart','web']);docker([...compose,'up','-d','--wait','web']);
  console.log('Generator is native-only; production browser runtime must be absent.');
  console.log('Linux '+(nativeOnly?'native-path ':'')+'smoke completed: '+resultDir);
}catch(error){console.error('Linux smoke BLOCKED/FAILED: '+error.message);process.exitCode=1}
finally{
  if(resources){try{docker([...compose,'logs','--no-color'])}catch{console.error('Fixture logs unavailable')}finally{try{docker([...compose,'down','--volumes','--remove-orphans'])}catch{console.error('Task-owned cleanup incomplete; inspect '+project);process.exitCode=1}}}
  // No prune, no removal of pre-existing images. Unique fixture image tags are retained for inspection.
}
