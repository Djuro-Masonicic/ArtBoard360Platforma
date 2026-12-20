// Explicit integration test: cached image only; one disposable, network-none PG.
const {execFileSync,spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto'),assert=require('node:assert/strict'),path=require('node:path');
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://test:test@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',ADMIN_AUTH_SECRET:'isolated-svg-claims',SITE_BASE_URL:'https://example.invalid',RESEND_API_KEY:''});
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const {PromotionsService}=require('../src/modules/promotions/promotions.service');
const docker=(args,input)=>execFileSync('docker',args,{encoding:'utf8',input,timeout:30000,stdio:['pipe','pipe','pipe']}).trim();
const task=randomUUID(),name='artboard-svg-claims-'+task;
let id,holder;
async function statement(browser){
  let sql;
  const tx={$queryRaw:async(strings,...values)=>{assert(values.every(v=>typeof v==='boolean'));sql=strings.reduce((s,part,i)=>s+(i?(values[i-1]?'TRUE':'FALSE'):'')+part,'');return[];}};
  const service=new PromotionsService({$transaction:async f=>f(tx)},{available:true},{available:true,capabilities:{svgClassic:true,chromium:browser}});
  service.ready=async()=>true;await service.tick();return sql;
}
(async()=>{
  try{
    const image=docker(['image','inspect','postgres:15','--format','{{.Id}}']);assert(/^sha256:[a-f0-9]{64}$/.test(image));
    id=docker(['run','--detach','--pull','never','--name',name,'--label','artboard.svg-claims='+task,'--network','none','--read-only','--user','999:999','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','256m','--memory-swap','256m','--cpus','0.5','--pids-limit','64','--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,nodev,size=128m,uid=999,gid=999,mode=0700','--tmpfs','/var/run/postgresql:rw,noexec,nosuid,nodev,size=8m,uid=999,gid=999,mode=0700','--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=16m,uid=999,gid=999,mode=0700','--env','POSTGRES_HOST_AUTH_METHOD=trust',image]);
    assert(/^[a-f0-9]{64}$/.test(id));
    const until=Date.now()+25000;let ready=false;
    // initdb's temporary socket also answers pg_isready, then shuts down.
    // Wait for entrypoint to exec the final postgres PID 1 before testing SQL.
    while(Date.now()<until){try{assert.equal(docker(['exec',id,'cat','/proc/1/comm']),'postgres');docker(['exec',id,'pg_isready','-U','postgres']);ready=true;break;}catch{await new Promise(resolve=>setTimeout(resolve,250));}}
    assert(ready,'Disposable PostgreSQL did not become ready');
    const sql=input=>docker(['exec','-i',id,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres'],input);
    sql(`CREATE TABLE "PromotionGeneration"("id" text PRIMARY KEY,"status" text,"leaseUntil" timestamptz,"createdAt" timestamptz,"snapshot" jsonb);
      INSERT INTO "PromotionGeneration" VALUES
      ('old-html','QUEUED',null,'2020-01-01','{"rendererVersion":2,"config":{"template":0,"version":0}}'),
      ('other-layout','QUEUED',null,'2020-01-02','{"rendererVersion":10,"config":{"template":1,"version":0}}'),
      ('native-first','QUEUED',null,'2020-01-03','{"rendererVersion":13,"config":{"template":1,"version":0}}'),
      ('native-expired','PROCESSING',now()-interval '1 hour','2020-01-04','{"rendererVersion":10,"config":{"template":0,"version":0}}'),
      ('native-active','PROCESSING',now()+interval '1 hour','2019-01-01','{"rendererVersion":10,"config":{"template":0,"version":0}}'),
      ('native-failed','FAILED',null,'2019-01-01','{"rendererVersion":10,"config":{"template":0,"version":0}}');`);
    const native=await statement(false),legacy=await statement(true);
    assert.equal(sql(native),'old-html');assert.equal(sql(legacy),'old-html');
    // All candidates are inspected under the lease lock; service rejects legacy
    // payloads explicitly instead of relying on browser availability in SQL.
    sql(`DELETE FROM "PromotionGeneration" WHERE "id" IN ('old-html','other-layout');`);
    // Hold the first eligible native row from another transaction.
    holder=spawn('docker',['exec','-i',id,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres'],{stdio:['pipe','pipe','pipe']});
    const locked=new Promise((resolve,reject)=>{let output='';holder.stdout.on('data',chunk=>{output+=chunk;if(output.includes('native-first'))resolve();});holder.once('error',reject);holder.once('exit',code=>{if(code!==0)reject(Error('Lock holder failed'));});});
    holder.stdin.end(`BEGIN;SELECT "id" FROM "PromotionGeneration" WHERE "id"='native-first' FOR UPDATE;SELECT pg_sleep(3);COMMIT;`);
    await Promise.race([locked,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Row lock timeout')),8000);timer.unref();})]);
    assert.equal(sql(native),'native-expired');
    if(holder.exitCode===null)await new Promise((resolve,reject)=>holder.once('exit',code=>code===0?resolve():reject(Error('Lock holder exit'))));holder=null;
    assert.equal(sql('SELECT count(*) FROM "PromotionGeneration";'),'4');
    assert.equal(sql('SELECT count(*) FROM "PromotionGeneration" WHERE "status"=\'FAILED\';'),'1');
    sql(`UPDATE "PromotionGeneration" SET "snapshot"=jsonb_set("snapshot",'{rendererVersion}','11') WHERE "id"='native-first';`);
    assert.equal(sql(native),'native-first','Existing revision 11 jobs remain claimable');
    sql(`UPDATE "PromotionGeneration" SET "snapshot"=jsonb_set("snapshot",'{rendererVersion}','12') WHERE "id"='native-first';`);
    assert.equal(sql(native),'native-first','Existing revision 12 jobs remain claimable');
    console.log(JSON.stringify({passed:true,image,engine:'disposable PostgreSQL 15',explicitSnapshotValidation:true,queueOrderIndependentOfBrowser:true,skipLockedAndExpiredLease:true,activeAndFailedExcluded:true,existingRowsUnchanged:true}));
  }finally{
    holder?.kill();
    if(id){assert.equal(docker(['inspect','--format','{{index .Config.Labels "artboard.svg-claims"}}',id]),task);docker(['rm','--force',id]);console.log(JSON.stringify({cleaned:true,container:name}));}
  }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
