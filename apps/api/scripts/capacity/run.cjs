// No .env is loaded. This probe only touches its own disposable local container.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { Client } = require('pg');
const sharp = require('sharp');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../../..');
const dir = path.join(root, '.tmp', `capacity-${new Date().toISOString().replace(/[:.]/g, '-')}`);
const container = 'artboard-capacity-' + randomUUID().slice(0, 8);
const databaseUrl = 'postgresql://capacity:capacity@127.0.0.1:55439/artboard_capacity';
const webDir = process.argv[2];
const steadyOnly = process.argv.includes('--steady-only');
if (!webDir || !path.resolve(webDir).startsWith(path.join(root, '.tmp') + path.sep) || !fs.existsSync(path.join(webDir, '.next/BUILD_ID'))) throw Error('Provide a complete isolated production Next build under .tmp');
const env = { ...process.env, NODE_ENV: 'production', DATABASE_URL: databaseUrl, DIRECT_URL: databaseUrl, ADMIN_AUTH_SECRET: 'local-capacity-not-a-production-key', ADMIN_SEED_EMAIL: 'capacity-admin@example.invalid', ADMIN_SEED_PASSWORD: 'LocalCapacityOnly12345', R2_ACCOUNT_ID: 'capacity-unused', R2_ACCESS_KEY_ID: 'unused', R2_SECRET_ACCESS_KEY: 'unused', R2_BUCKET_NAME: 'unused', R2_PRIVATE_PDF_BUCKET_NAME: '', R2_PUBLIC_URL: 'https://storage.invalid', RESEND_API_KEY: '', RESEND_FROM_EMAIL: '', ARTBOARD_CAPACITY_DIR: dir, PORT: '4197', API_PORT: '4197', API_BASE_URL: 'http://127.0.0.1:4197', INTERNAL_API_BASE_URL: 'http://127.0.0.1:4197', NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:4197', SITE_BASE_URL: 'http://127.0.0.1:3197', MOCK_PAYMENTS_ENABLED: 'false', NEXT_TELEMETRY_DISABLED: '1' };
const delay = n => new Promise(r => setTimeout(r, n));
const docker = args => execFileSync('docker', args, { encoding: 'utf8', timeout: 120000 });
const result = { started: new Date().toISOString(), commit: execFileSync('git', ['rev-parse','HEAD'], { encoding: 'utf8' }).trim(), host: { platform: os.platform(), cpu: os.cpus()[0]?.model, logicalCpus: os.cpus().length, ramGiB: +(os.totalmem()/2**30).toFixed(1) }, limits: { apiAndNext: 'Windows native, no CPU/RAM hard limit', database: '1 vCPU, 768 MiB, isolated Postgres 16 container', r2: 'not contacted; synthetic in-memory images', loadGenerator: 'same host; not included in application memory samples' }, phases: [] };
let api, web, sampler, created = false;
fs.mkdirSync(dir, { recursive: true });
console.log('Capacity output:', path.relative(root, dir));
const stateFile = path.join(dir, 'sampler-state.json');
function phase(name) { fs.writeFileSync(stateFile, JSON.stringify({ phase: name, pids: [api?.pid,web?.pid].filter(Boolean) })); }
function logged(command, args, options) {
  const child = spawn(command, args, options), fd = fs.openSync(path.join(dir, options.log), 'a');
  child.stdout?.on('data', b => fs.writeSync(fd,b)); child.stderr?.on('data', b => fs.writeSync(fd,b));
  child.on('close', () => fs.closeSync(fd)); return child;
}
async function waitHttp(url) { for(let i=0;i<120;i++) { try { if((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok)return; }catch{} await delay(500); } throw Error('Local service failed readiness check'); }
async function databaseSize() { const c = new Client({ connectionString: databaseUrl }); await c.connect(); const size=(await c.query('SELECT pg_database_size(current_database()) AS bytes')).rows[0].bytes; await c.end(); return Number(size); }
function dbStats() { return JSON.parse(docker(['stats',container,'--no-stream','--format','{{json .}}'])); }
async function measure(name, action) {
  console.log('Starting',name); const before=await apiMessage({type:'stats'}); phase(name); const start=Date.now(); const data=await action();const after=await apiMessage({type:'stats'});
  const errors5xx=after.apiMetrics.errors5xx-before.apiMetrics.errors5xx;
  result.phases.push({ name, elapsedMs:Date.now()-start, ...data, healthy:errors5xx===0&&Object.keys(data.errors||{}).length===0, apiMetrics: {...after.apiMetrics, requests:after.apiMetrics.requests-before.apiMetrics.requests, errors5xx}, database:dbStats() });
  fs.writeFileSync(path.join(dir,'results.json'), JSON.stringify(result,null,2));
  console.log(JSON.stringify(result.phases.at(-1)));
}
let requestId=0;
function apiMessage(message) { return new Promise((resolve,reject) => { const id=++requestId; const timeout=setTimeout(()=>{api.off('message',onMessage);reject(Error('API probe command timed out'));},180000);function onMessage(m){if(m.id!==id)return;clearTimeout(timeout);api.off('message',onMessage);m.error?reject(Error(m.error)):resolve(m);}api.on('message',onMessage);api.send({id,...message}); }); }
async function render(jobs) { return {renders:(await apiMessage({type:'render',jobs})).jobs}; }
const quantile=(a,q)=>a.length?Math.round([...a].sort((a,b)=>a-b)[Math.min(a.length-1,Math.floor(a.length*q))]):null;
async function traffic(users, seconds, actors, staggered=false) {
  const until=Date.now()+seconds*1000, times=[], errors={}, routes={}; let requests=0, bytes=0;
  await Promise.all(Array.from({length:users}, async(_,i)=>{
    const actor=actors[i%actors.length]; await delay(Math.random()*(staggered?10000:1000)); let n=staggered?i%10:0;
    while(Date.now()<until){
      const k=n++%10;
      const [base,route,auth]=k<3?['http://127.0.0.1:3197','/artboard',false]:k<5?['http://127.0.0.1:3197',`/umjetnik/${actor.slug}`,false]:k<7?['http://127.0.0.1:4197','/artists?pageSize=12',false]:k===7?['http://127.0.0.1:4197','/artist/dashboard',true]:k===8?['http://127.0.0.1:4197',`/portfolio-projects/me/${actor.portfolioId}`,true]:['http://127.0.0.1:4197','/artist/dashboard/preferences',true];
      const started=performance.now();let status;
      try { const response=await fetch(base+route,{method:k===9?'PATCH':'GET',headers:auth?{Authorization:`Bearer ${actor.token}`,...(k===9?{'Content-Type':'application/json'}:{})}:{},body:k===9?JSON.stringify({theme:n%2?'dark':'light'}):undefined,signal:AbortSignal.timeout(15000)});bytes+=(await response.arrayBuffer()).byteLength;status=response.status;}catch{status='timeout/network';}
      const ms=performance.now()-started;times.push(ms);requests++;routes[route.split('?')[0].replace(actor.slug,':slug').replace(actor.portfolioId,':id')]=(routes[route.split('?')[0].replace(actor.slug,':slug').replace(actor.portfolioId,':id')]||0)+1;
      if(status!==200)errors[status]=(errors[status]||0)+1;
      await delay(1500+Math.random()*1000);
    }
  }));
  return {users,durationSeconds:seconds,arrival:staggered?'spread over 10 seconds; balanced starting routes':'spread over 1 second; all start on marketing page',requests,bytes,p50Ms:quantile(times,.5),p95Ms:quantile(times,.95),p99Ms:quantile(times,.99),errors,routes};
}
(async()=>{
  docker(['run','-d','--name',container,'--label','artboard.capacity=true','--memory','768m','--cpus','1','-p','127.0.0.1:55439:5432','-e','POSTGRES_USER=capacity','-e','POSTGRES_PASSWORD=capacity','-e','POSTGRES_DB=artboard_capacity','postgres:16-alpine']);created=true;
  for(let i=0;i<80;i++){const c=new Client({connectionString:databaseUrl,connectionTimeoutMillis:1000});try{await c.connect();await c.end();break;}catch{await c.end().catch(()=>{});if(i===79)throw Error('Isolated PostgreSQL unavailable');await delay(500);}}
  // Production migration chain runs only in the newly created, loopback-only DB.
  const migrationLog=fs.openSync(path.join(dir,'migrate.log'),'w');
  try { execFileSync(process.execPath,[path.join(root,'node_modules/prisma/build/index.js'),'migrate','deploy'],{cwd:path.join(root,'apps/api'),env,stdio:['ignore',migrationLog,migrationLog],timeout:120000}); } finally {fs.closeSync(migrationLog);}
  const images=[];
  for(let i=0;i<30;i++){
    // Non-uniform, deterministic, high-resolution source files; not flat fixtures.
    const width=1600,height=2000, raw=Buffer.alloc(width*height*3);let seed=1234+i;
    for(let n=0;n<raw.length;n++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;raw[n]=(seed>>>25)*12+Math.floor((n%(width*3))/(width*3)*80);}
    const b=await sharp(raw,{raw:{width,height,channels:3}}).jpeg({quality:85}).toBuffer();images.push('data:image/jpeg;base64,'+b.toString('base64'));
    if(i===0)fs.writeFileSync(path.join(dir,'source-sample.jpg'),b);
  }
  result.source={width:1600,height:2000,count:30,totalJpegBytes:images.reduce((n,x)=>n+Buffer.from(x.split(',')[1],'base64').length,0)};
  fs.writeFileSync(path.join(dir,'images.json'),JSON.stringify(images));
  api=logged(process.execPath,[path.join(__dirname,'probe-api.cjs')],{cwd:root,env,stdio:['ignore','pipe','pipe','ipc'],log:'api.log'});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('API seed timed out')),90000);api.on('message',m=>{if(m.ready){clearTimeout(timer);result.fixture=m;resolve();}});api.once('exit',code=>{clearTimeout(timer);reject(Error('API probe exited '+code));});});
  web=logged(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'start','--port','3197','--hostname','127.0.0.1'],{cwd:path.resolve(webDir),env,stdio:['ignore','pipe','pipe'],log:'web.log'});
  await waitHttp('http://127.0.0.1:3197/artboard');
  const actors=JSON.parse(fs.readFileSync(path.join(dir,'actors.json')));
  // Warm representative paths; validates statuses before collecting traffic.
  const warm=await traffic(1,20,actors);assert.deepEqual(warm.errors,{},'Warm-up endpoints must return 200');
  const seededPage=await fetch(`http://127.0.0.1:3197/umjetnik/${actors[0].slug}`);assert((await seededPage.text()).includes('Capacity Artist 0'),'Next must render isolated database content, not a fallback');
  phase('idle');sampler=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'sample.ps1'),'-StatePath',stateFile,'-OutputPath',path.join(dir,'resources.jsonl')],{stdio:'ignore',windowsHide:true});
  await measure('idle',async()=>{await delay(10000);return {};});
  if(steadyOnly){
    await measure('browsing-100-staggered',()=>traffic(100,60,actors,true));
    await measure('render-portfolio-small',()=>render(['portfolio-small']));
    await measure('browsing-100-staggered-with-exports',async()=>{const [load,exports]=await Promise.all([traffic(100,60,actors,true),render(['portfolio-small','slider'])]);return {...load,...exports};});
  }else{
    for(const users of [10,25,50,100])await measure(`browsing-${users}`,()=>traffic(users,30,actors));
    for(const kind of ['qr','portfolio','slider','panorama'])await measure(`render-${kind}-1`,()=>render([kind]));
    for(const count of [2,4])await measure(`mixed-exports-${count}`,()=>render(['portfolio','slider','panorama','qr'].slice(0,count)));
    await measure('browsing-100-with-exports',async()=>{const [load,exports]=await Promise.all([traffic(100,40,actors),render(['portfolio','slider'])]);return {...load,...exports};});
  }
  result.databaseBytes=await databaseSize();
  result.finished=new Date().toISOString();
  result.internalErrorLogEntries=(fs.readFileSync(path.join(dir,'api.log'),'utf8').match(/Unhandled exception/g)||[]).length;
})().catch(e=>{result.failure=e.message;console.error('Capacity probe failed:',e.message);process.exitCode=1;}).finally(async()=>{
  fs.writeFileSync(stateFile,JSON.stringify({stop:true}));
  if(sampler){await Promise.race([once(sampler,'exit'),delay(4000)]);if(sampler.exitCode===null)sampler.kill();}
  if(api?.connected){api.send({type:'shutdown'});await Promise.race([once(api,'exit'),delay(4000)]);if(api.exitCode===null)api.kill();}
  if(web&&web.exitCode===null)web.kill();
  if(created){docker(['stop','-t','10',container]);result.container={name:container,stopped:true,deleted:false};}
  const samples=fs.existsSync(path.join(dir,'resources.jsonl'))?fs.readFileSync(path.join(dir,'resources.jsonl'),'utf8').replace(/^\uFEFF/gm,'').trim().split(/\r?\n/).filter(Boolean).map(x=>JSON.parse(x)):[];
  for(const p of result.phases){const s=samples.filter(x=>x.phase===p.name);p.processMemory={samples:s.length,peakWorkingMiB:s.length?Math.max(...s.map(x=>x.workingMiB)):null,peakPrivateMiB:s.length?Math.max(...s.map(x=>x.privateMiB)):null,sampledAverageCpuCores:s.length>1?+((s.at(-1).sampledCpuSeconds-s[0].sampledCpuSeconds)/((s.at(-1).time-s[0].time)/1000)).toFixed(2):null};}
  fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(result,null,2));console.log('Report:',path.relative(root,path.join(dir,'results.json')));
});
