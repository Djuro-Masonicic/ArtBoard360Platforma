'use strict';
// Local Windows native render/queue/real-PG SQL microbenchmark. Not an HTTP load
// test or VPS acceptance. Docker CLI transport cost is included in drain time.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync,spawn}=require('node:child_process'),{randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),token='observation-bench-'+randomUUID();let container;
function docker(args,input){const r=spawnSync('docker',args,{input,encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:2e6});if(r.error)throw r.error;if(r.status)throw Error((r.stderr||'Docker failure').slice(0,300));return r.stdout.trim()}
function sql(text){return docker(['exec','-i',container,'psql','--no-psqlrc','-U','postgres','-d','bench','-qtA','-v','ON_ERROR_STOP=1'],text)}
if(process.argv[2]==='child')void child().catch(error=>{console.error(error);process.exitCode=1});
else void parent().catch(error=>{console.error(error);process.exitCode=1});
async function parent(){
 try{
 docker(['image','inspect','postgres:18-alpine']);
 container=docker(['run','-d','--pull=never','--name',token,'--label','artboard.observability-test='+token,'--network','none','--read-only','--user','70:70','--cap-drop','ALL','--security-opt','no-new-privileges:true','--cpus','1','--memory','512m','--memory-swap','512m','--pids-limit','64','--shm-size','64m','--tmpfs','/var/lib/postgresql:rw,nosuid,nodev,noexec,size=256m,uid=70,gid=70,mode=0700','--tmpfs','/var/run/postgresql:rw,nosuid,nodev,noexec,size=16m,uid=70,gid=70,mode=0700','--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=16m,uid=70,gid=70,mode=0700','-e','POSTGRES_PASSWORD='+randomUUID(),'-e','POSTGRES_DB=bench','postgres:18-alpine','postgres','-c','listen_addresses=']);assert.match(container,/^[a-f0-9]{64}$/);
 let ready=false;for(let i=0;i<60;i++){try{sql('SELECT 1;');ready=true;break}catch{await new Promise(resolve=>setTimeout(resolve,500))}}assert(ready);
 for(const migration of ['20261220180000_add_application_errors_and_audit_logs','20261220190000_add_privacy_analytics'])sql(fs.readFileSync(path.join(__dirname,'../prisma/migrations',migration,'migration.sql'),'utf8'));
 const results=[];
 for(const mode of ['OFF','ON','ON','OFF']){
  sql('TRUNCATE "ApplicationError","AnalyticsEvent";');const lsn=sql('SELECT pg_current_wal_insert_lsn();');
  const r=spawnSync(process.execPath,[__filename,'child',mode],{cwd:root,encoding:'utf8',timeout:120000,maxBuffer:2e6,windowsHide:true,env:{...process.env,OBS_BENCH_CONTAINER:container}});if(r.error)throw r.error;if(r.status)throw Error((r.stderr||'Benchmark child failed').slice(-1000));
  const report=JSON.parse(r.stdout.trim().split(/\r?\n/).findLast(line=>line.startsWith('{"benchmark"')));
  report.walBytes=Number(sql(`SELECT pg_wal_lsn_diff(pg_current_wal_insert_lsn(),'${lsn}');`));
  report.dbRows=sql('SELECT (SELECT count(*) FROM "ApplicationError"),(SELECT count(*) FROM "AnalyticsEvent");');results.push(report);
 }
 console.log(JSON.stringify({platform:process.platform,transport:'docker exec psql, not production Prisma/HTTP',concurrency:4,results},null,2));
 }finally{if(container){assert.equal(docker(['inspect',container,'--format','{{index .Config.Labels "artboard.observability-test"}}']),token);docker(['rm','--force','--volumes',container])}}
}
async function child(){
 container=process.env.OBS_BENCH_CONTAINER;assert.match(container||'',/^[a-f0-9]{64}$/);const mode=process.argv[3],on=mode==='ON';
 Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://fixture.invalid',ADMIN_AUTH_SECRET:'synthetic-offline-bench',RESEND_API_KEY:'',OBSERVABILITY_ENABLED:String(on),OBSERVABILITY_DB_ENABLED:String(on),OBSERVABILITY_AUDIT_ENABLED:'false',OBSERVABILITY_ADMIN_ENABLED:'false',OBSERVABILITY_RETENTION_ENABLED:'false',ANALYTICS_USERS_ENABLED:String(on),ANALYTICS_FEATURES_ENABLED:'false',ANALYTICS_VISITORS_ENABLED:'false',ANALYTICS_ADMIN_ENABLED:'false',ANALYTICS_RETENTION_ENABLED:'false'});
 require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
 const {ObservationDatabase}=require('../src/observability/database'),{AnalyticsDatabase}=require('../src/analytics/database'),{emit}=require('../src/observability/telemetry'),{activity}=require('../src/analytics/capture');
 const {drainAnalytics}=require('../src/analytics/lifecycle'),{drainObservability}=require('../src/observability/lifecycle');
 const literal=value=>typeof value==='string'?"'"+value.replaceAll("'","''")+"'":String(value);
 const db={$transaction:async fn=>{const statements=[];const value=await fn({$executeRaw:async(strings,...values)=>{statements.push(strings.reduce((text,part,i)=>text+(i?literal(values[i-1]):'')+part,''));return 1}});await new Promise((resolve,reject)=>{const p=spawn('docker',['exec','-i',container,'psql','--no-psqlrc','-U','postgres','-d','bench','-q','-v','ON_ERROR_STOP=1'],{windowsHide:true,stdio:['pipe','ignore','pipe']});let stderr='';p.stderr.on('data',chunk=>stderr+=chunk);const limit=setTimeout(()=>{p.kill();reject(Error('Fixture SQL deadline'))},10000);p.on('error',reject);p.on('exit',code=>{clearTimeout(limit);code?reject(Error(stderr.slice(0,300))):resolve()});p.stdin.end('BEGIN;'+statements.join(';')+';COMMIT;')});return value}};
 const errors=new ObservationDatabase(db),analytics=new AnalyticsDatabase(db);await errors.onModuleInit();analytics.onModuleInit();
 const sharp=require('sharp'),r=require('@artboard/promotion-renderer'),{PromotionGenerator}=require('../src/modules/promotions/promotion.generator');
 const png=await sharp({create:{width:900,height:1200,channels:3,background:'#2478ae'}}).png().toBuffer(),uri='data:image/png;base64,'+png.toString('base64');
 const source={name:'Fixture Artist',shortUrl:'fixture.invalid',year:2026,works:[{id:'fixture',title:'Fixture Work',imageUrl:uri}]};
 const config={template:0,version:0,color:'light',language:'ME',name:'Fixture Artist',instagram:'@fixture',artworkIds:['fixture'],title:'Fixture Work',description:'',signature:'logo'},snapshot={config,source,rendererVersion:r.rendererVersionFor(config,source)};
 const generator=new PromotionGenerator({readQrSourceImage:async src=>src}),times=[],actor=randomUUID();
 await generator.generate(snapshot,async()=>{}); // same warmup both modes
 const cpu=process.cpuUsage(),start=performance.now();let next=0;
 await Promise.all(Array.from({length:4},async()=>{for(;;){const i=next++;if(i>=32)break;const at=performance.now();await generator.generate(snapshot,async()=>{});activity(actor,'PUT','/artist/promotions/draft',200);emit(i%4?'generator.completed':'qr.failed');times.push(performance.now()-at)}}));
 const renderMs=performance.now()-start;await drainAnalytics();await drainObservability();const used=process.cpuUsage(cpu);times.sort((a,b)=>a-b);
 console.log(JSON.stringify({benchmark:true,mode,renders:times.length,renderMs:+renderMs.toFixed(1),includingDrainMs:+(performance.now()-start).toFixed(1),cpuMs:(used.user+used.system)/1000,peakRssKiB:process.resourceUsage().maxRSS,p50Ms:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)],errors:errors.buffer.status(),analytics:analytics.queue.status()}));
}
