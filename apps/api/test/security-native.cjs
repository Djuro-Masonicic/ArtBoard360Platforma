'use strict';
// Executes in a private TLS fixture. The image-release runner uses compiled
// application layers from the receipt-bound smoke image without source mounts.
// Legacy source-mounted mode remains explicitly separate evidence.
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),fs=require('node:fs'),http=require('node:http');
if(process.env.SECURITY_FIXTURE!=='isolated-only'||process.getuid()!==999)throw Error('Isolated nonroot fixture required');
const mode=process.argv[2],on=mode==='all'||mode==='runtime-all',measureOn=mode==='measure-on',dbOn=on||measureOn||['logs','network','signal'].includes(mode),auditOn=on||measureOn||mode==='audit',analyticsOn=on||measureOn||mode==='analytics';
const password='SyntheticFixtureOnlyPassword',url=role=>`postgresql://${role}:${password}@postgres:5432/artboard`;
const admin='10000000-0000-4000-8000-000000000001';
Object.assign(process.env,{NODE_ENV:'production',APP_ENV:'production',ARTBOARD_DEPLOYMENT_PROFILE:'vps',VPS_RESOURCE_ACKNOWLEDGEMENT:'dedicated-production-resources',VPS_DATABASE_HOST:'postgres',DATABASE_URL:url('artboard_app'),PG_TLS_CA_FILE:'/fixture-ca/ca.crt',ADMIN_AUTO_SEED:'false',ADMIN_AUTH_SECRET:'SYNTHETIC-NOT-PRODUCTION-SECRET-ONLY-12345678',PROMOTION_WORKER_ENABLED:'false',PORTFOLIO_RECOVERY_WORKER_ENABLED:'false',BILLING_WORKER_ENABLED:'false',ALLSECURE_SANDBOX_ENABLED:'false',PREMIUM_RECURRING_ENABLED:'false',SITE_BASE_URL:'https://fixture.invalid',WEB_ORIGIN:'https://fixture.invalid',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'fixture-public',R2_PRIVATE_PDF_BUCKET_NAME:'fixture-private',R2_PUBLIC_URL:'https://fixture.invalid',RESEND_API_KEY:'',RESEND_FROM_EMAIL:'ArtBoard <accounts@example.invalid>',ADMIN_NOTIFICATION_EMAIL:'admin@example.invalid',OBSERVABILITY_ENABLED:String(dbOn),OBSERVABILITY_DB_ENABLED:String(dbOn),OBSERVABILITY_AUDIT_ENABLED:String(auditOn),OBSERVABILITY_ADMIN_ENABLED:String(on),OBSERVABILITY_READER_ADMIN_IDS:admin,OBSERVABILITY_RETENTION_ENABLED:'false',ANALYTICS_USERS_ENABLED:String(analyticsOn),ANALYTICS_FEATURES_ENABLED:String(analyticsOn),ANALYTICS_VISITORS_ENABLED:String(analyticsOn),ANALYTICS_INGEST_SECRET:'SYNTHETIC-ANALYTICS-ONLY-1234567890123456',ANALYTICS_ADMIN_ENABLED:String(on),ANALYTICS_READER_ADMIN_IDS:admin,ANALYTICS_RETENTION_ENABLED:'false'});
const{Client,Pool}=require('pg'),dbConfig=require('/app/apps/api/dist/src/config/database-connection');
const{PrismaService}=require('/app/apps/api/dist/src/prisma/prisma.service'),{CollectionsPrismaService}=require('/app/apps/api/dist/src/modules/artist-collections/collections-prisma.service');
const{AuthService}=require('/app/apps/api/dist/src/modules/auth/auth.service'),{hashPassword}=require('/app/apps/api/dist/src/modules/auth/auth-crypto');
const{NestFactory}=require('@nestjs/core'),{ValidationPipe}=require('@nestjs/common'),{AppModule}=require('/app/apps/api/dist/src/app.module');
const{GlobalHttpExceptionFilter}=require('/app/apps/api/dist/src/common/filters/http-exception.filter'),{observeHttp}=require('/app/apps/api/dist/src/observability/http');
const{ResendMailService}=require('/app/apps/api/dist/src/mail/resend-mail.service');
const{verifyRuntimeDatabaseRole}=require('/app/apps/api/dist/src/config/database-role');
const{verifyAuditRole,audit,boundedTransaction,ObservationDatabase}=require('/app/apps/api/dist/src/observability/database');
const{requestContext}=require('/app/apps/api/dist/src/observability/request-context'),{safeEvent}=require('/app/apps/api/dist/src/observability/telemetry');
async function connection(config,pass=true){const c=new Client({...config,connectionTimeoutMillis:1000});let success=false;try{await c.connect();await c.query('SELECT 1');success=true}catch{}finally{await c.end().catch(()=>{})}assert.equal(success,pass)}
async function main(){
 if(on){
  for(const[role,fn]of [['artboard_app',dbConfig.databasePoolConfig],['artboard_migrator',dbConfig.migrationDatabaseConfig],['artboard_bootstrap',dbConfig.bootstrapDatabaseConfig]]){
   await connection(fn(url(role)));
   assert.throws(()=>fn(url(role),{...process.env,PG_TLS_CA_FILE:'/missing'}));
   await connection(fn(url(role),{...process.env,PG_TLS_CA_FILE:'/fixture-ca/wrong.crt'}),false);
   for(const target of [url('postgres'),url(role)+'?sslmode=disable',url(role).replace('/artboard','/other'),url(role).replace(':5432',':5433')])assert.throws(()=>fn(target));
   await connection(fn(url(role).replace('@postgres:','@wrong-postgres:'),{...process.env,VPS_DATABASE_HOST:'wrong-postgres'}),false);
   await connection({connectionString:url(role),ssl:false},false);
   for(const profile of ['',' vps','vps ','VPS','unknown'])assert.throws(()=>fn(url(role),{...process.env,ARTBOARD_DEPLOYMENT_PROFILE:profile}));
  }
  console.log('PASS TLS role matrix: runtime/migrator/bootstrap, CA/identity/target/plaintext/profile rejection');
  if(mode!=='runtime-all'){
  const {spawnSync}=require('node:child_process');
  function cli(file,extra={},args=[],input){const result=spawnSync(process.execPath,[file,...args],{cwd:'/app',env:{...process.env,DIRECT_URL:url('artboard_migrator'),BOOTSTRAP_DATABASE_URL:url('artboard_bootstrap'),ADMIN_BOOTSTRAP_CONFIRM:'create-initial-admin',ADMIN_BOOTSTRAP_EMAIL:'bootstrap@example.invalid',ADMIN_BOOTSTRAP_NAME:'Synthetic Bootstrap',...extra},input,encoding:'utf8',timeout:45000});return result;}
  assert.equal(cli('/app/deployment/vps/migrate.cjs').status,0,'Real migrator no-op against complete migration ledger');
  const bootstrapFile='/app/apps/api/dist/scripts/bootstrap-admin.js';
  assert.equal(cli(bootstrapFile,{},['--password-stdin'],'SyntheticBootstrap123!\n').status,0);
  assert.equal(cli(bootstrapFile,{},['--password-stdin'],'SyntheticBootstrap123!\n').status,0,'Bootstrap idempotency');
  for(const extra of [{PG_TLS_CA_FILE:'/fixture-ca/wrong.crt'},{PG_TLS_CA_FILE:'/missing'},{VPS_DATABASE_HOST:'wrong-postgres',DIRECT_URL:url('artboard_migrator').replace('@postgres:','@wrong-postgres:'),BOOTSTRAP_DATABASE_URL:url('artboard_bootstrap').replace('@postgres:','@wrong-postgres:')},{DIRECT_URL:url('artboard_app'),BOOTSTRAP_DATABASE_URL:url('artboard_app')},{DIRECT_URL:url('artboard_migrator')+'?sslmode=disable',BOOTSTRAP_DATABASE_URL:url('artboard_bootstrap')+'?sslmode=disable'}]){
   assert.notEqual(cli('/app/deployment/vps/migrate.cjs',extra).status,0);assert.notEqual(cli(bootstrapFile,extra,['--password-stdin'],'SyntheticBootstrap123!\n').status,0);
  }
  console.log('PASS actual migrator and bootstrap CLI: fixed roles, TLS negatives, idempotent initialization');
  } // runtime-all: separate actual migrator/bootstrap images certify CLI coverage.
  const bootstrap=new Client(dbConfig.bootstrapDatabaseConfig(url('artboard_bootstrap')));await bootstrap.connect();
  await bootstrap.query('SELECT id,email FROM "ArtistAccount" LIMIT 1');
  for(const command of ['SELECT "passwordHash" FROM "ArtistAccount"','SELECT * FROM "AuditLog"','CREATE TABLE public.forbidden(id int)','DELETE FROM "AdminUser"'])await assert.rejects(bootstrap.query(command));
  await bootstrap.end();
 }
 const app=await NestFactory.create(AppModule,{logger:false});app.use(observeHttp);app.useGlobalPipes(new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true}));app.useGlobalFilters(new GlobalHttpExceptionFilter());app.enableShutdownHooks();
 const prisma=app.get(PrismaService),collections=app.get(CollectionsPrismaService),mail=app.get(ResendMailService),sent=[];
 mail.client={emails:{send:async body=>{sent.push(body);return{data:{id:randomUUID()},error:null}}}};
 const realFetch=global.fetch;global.fetch=async(input,options)=>{const target=new URL(String(input));if(!['127.0.0.1','localhost'].includes(target.hostname))throw Error('External HTTP forbidden in fixture');return realFetch(input,options)};
 await app.listen(0,'127.0.0.1');const origin='http://127.0.0.1:'+app.getHttpServer().address().port;
 if(mode==='network'){
  const waitFile=async name=>{const until=Date.now()+60000;while(!fs.existsSync('/tmp/'+name)){if(Date.now()>until)throw Error('Fixture control deadline');await new Promise(r=>setTimeout(r,100))}};
  fs.writeFileSync('/tmp/network-ready','ready');await waitFile('network-go');
  const start=performance.now();await assert.rejects(boundedTransaction(prisma,tx=>tx.$queryRawUnsafe('SELECT 1')));assert(performance.now()-start<15000);
  const buffer=app.get(ObservationDatabase).buffer;buffer.add(safeEvent('qr.failed'));await buffer.flush();assert(buffer.failures>0);
  fs.writeFileSync('/tmp/network-failed','observed');await waitFile('network-restored');
  await prisma.$queryRawUnsafe('SELECT 1');await new Promise(r=>setTimeout(r,30500));const written=buffer.written;buffer.add(safeEvent('qr.failed'));await buffer.flush();assert(buffer.written>written);
  await app.close();console.log('PASS actual Docker network loss, bounded real-Prisma rejection and recovery');fs.writeFileSync('/tmp/mode-done','done');return;
 }
 if(mode==='signal'){
  const {ManagedWorker}=require('/app/apps/api/dist/src/common/managed-worker');
  for(const [client,file]of [[prisma,'prisma-closed'],[collections,'collections-closed']]){const close=client.$disconnect.bind(client);client.$disconnect=async()=>{assert(fs.existsSync('/tmp/job-finished'));await close();fs.writeFileSync('/tmp/'+file,'closed');console.log('PASS signal '+file)}}
  const worker=new ManagedWorker('actual-app-signal-fixture',true,5000);
  void worker.run(async()=>{fs.writeFileSync('/tmp/signal-ready','ready');await new Promise(r=>setTimeout(r,1500));await prisma.artist.count();fs.writeFileSync('/tmp/job-finished','finished');console.log('PASS signal job-finished')});
  await new Promise(()=>{});
 }
 async function request(route,body,token){const r=await fetch(origin+route,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(8000)});return{status:r.status,body:await r.json()}}
 try{
  if(mode==='measure-off'||measureOn){
   const auth=app.get(AuthService),artist=await prisma.artist.create({data:{name:'Measure Fixture',slug:'measure-'+randomUUID()}}),owner=await prisma.artistAccount.create({data:{name:'Measure Fixture',email:'measure-'+randomUUID()+'@example.invalid',artistId:artist.id,passwordHash:await hashPassword('MeasureFixture123!')}});
   const session=(await auth.loginArtist({email:owner.email,password:'MeasureFixture123!'})).token;
   const config={template:1,version:0,color:'light',language:'ME',name:'Measure Fixture',instagram:'@fixture',title:'Rad',description:'',signature:'logo',artworkIds:[]};
   const sharp=require('sharp'),{PromotionGenerator}=require('/app/apps/api/dist/src/modules/promotions/promotion.generator'),image=await sharp({create:{width:300,height:400,channels:3,background:'#7264ab'}}).png().toBuffer(),uri='data:image/png;base64,'+image.toString('base64'),renderer=new PromotionGenerator({readQrSourceImage:async()=>uri});
   const snapshot={rendererVersion:14,config:{...config,artworkIds:['work']},source:{name:config.name,avatar:null,form:'n',profileUrl:'https://fixture.invalid/a',shortUrl:'fixture.invalid/a',qrPath:'',qrView:'0 0 1 1',year:2026,works:[{id:'work',title:'Rad',imageUrl:uri}]}};
   const measureSeconds=60,latency=[],start=performance.now(),cpu=process.cpuUsage(),walStart=(await prisma.$queryRawUnsafe('SELECT pg_current_wal_insert_lsn()::text AS lsn'))[0].lsn;let writes=0,renders=0,revision=0,queuePeak=0;
   const pause=()=>new Promise(r=>setTimeout(r,30));
   await Promise.all([
    ...Array.from({length:2},async()=>{while(performance.now()-start<measureSeconds*1000){const at=performance.now();assert.equal((await request('/artists')).status,200);latency.push(performance.now()-at);await pause()}}),
    (async()=>{while(performance.now()-start<measureSeconds*1000){const at=performance.now(),r=await fetch(origin+'/artist/promotions/draft',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session},body:JSON.stringify({config,revision}),signal:AbortSignal.timeout(8000)});assert.equal(r.status,200);revision=(await r.json()).revision;writes++;latency.push(performance.now()-at);if(measureOn){const errors=app.get(ObservationDatabase);errors.buffer.add(safeEvent('qr.failed'));queuePeak=Math.max(queuePeak,errors.buffer.status().queued)}await new Promise(r=>setTimeout(r,3100))}})(),
    (async()=>{while(performance.now()-start<measureSeconds*1000){await renderer.generate(snapshot,async body=>{assert.equal((await sharp(body).metadata()).width,1080);renders++});await pause()}})()
   ]);
   const used=process.cpuUsage(cpu);if(measureOn){await app.get(ObservationDatabase).buffer.flush();await app.get(require('/app/apps/api/dist/src/analytics/database').AnalyticsDatabase).queue.flush()}
   latency.sort((a,b)=>a-b);const wal=(await prisma.$queryRaw`SELECT pg_wal_lsn_diff(pg_current_wal_insert_lsn(),${walStart}::pg_lsn)::text AS bytes`)[0].bytes;
   console.log('MEASURE '+JSON.stringify({mode,seconds:measureSeconds,requests:latency.length,writes,renders,p50:latency[Math.floor(latency.length*.5)],p95:latency[Math.floor(latency.length*.95)],cpuMs:(used.user+used.system)/1000,peakRssKiB:process.resourceUsage().maxRSS,walBytes:wal,queuePeak,...(measureOn?{errors:app.get(ObservationDatabase).status(),analytics:app.get(require('/app/apps/api/dist/src/analytics/database').AnalyticsDatabase).queue.status()}:{} )}));
   console.log('PASS mixed real HTTP read/draft write + native PNG workload '+mode);return;
  }
  await verifyRuntimeDatabaseRole(prisma);assert.equal(await prisma.artist.count(),await collections.artist.count());
  await prisma.adminUser.upsert({where:{id:admin},create:{id:admin,name:'Fixture Admin',email:'fixture-admin@example.invalid',passwordHash:await hashPassword('SyntheticOnly123!')},update:{}});
  const login=await request('/auth/login',{email:'fixture-admin@example.invalid',password:'SyntheticOnly123!'});assert.equal(login.status,201);const token=login.body.token;
  const publicPage=await request('/artists');assert.equal(publicPage.status,200);
  if(auditOn){await boundedTransaction(prisma,verifyAuditRole);await requestContext.run({actorType:'ADMIN',actorId:admin,requestId:admin},()=>boundedTransaction(prisma,tx=>audit(tx,'logs.list',admin)));}
  if(on){
   for(const route of ['/admin/application-logs','/admin/analytics/users','/admin/analytics/features','/admin/analytics/visitors']){
    assert.equal((await request(route)).status,401);const r=await request(route,undefined,token);assert.equal(r.status,200,'Authenticated admin '+route);
   }
   const auth=app.get(AuthService),artist=await prisma.artist.create({data:{slug:'activation-'+randomUUID(),name:'Fixture Artist'}}),account=await prisma.artistAccount.create({data:{email:'activate-'+randomUUID()+'@example.invalid',name:'Fixture Artist',artistId:artist.id,passwordHash:null}});
   const invite=await auth.issueArtistSetupToken(account.id);assert.match(invite.token,/^[a-f0-9]{64}$/);assert.equal(invite.expiresAt.getTime()-Date.now()>86_300_000,true);
   await auth.inspectArtistSetupToken(invite.token);await auth.inspectArtistSetupToken(invite.token);
   assert.equal((await prisma.artistAccountSetupToken.findFirst({where:{artistAccountId:account.id}})).usedAt,null);
   const next=await auth.issueArtistSetupToken(account.id);await assert.rejects(auth.completeArtistSetup({token:invite.token,password:'SyntheticOnly123!'}));
   const attempts=await Promise.allSettled([auth.completeArtistSetup({token:next.token,password:'SyntheticOnly123!'}),auth.completeArtistSetup({token:next.token,password:'OtherSynthetic123!'})]);
   assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);const session=attempts.find(x=>x.status==='fulfilled').value.token;
   await assert.rejects(auth.completeArtistSetup({token:next.token,password:'SyntheticOnly123!'}));
   assert(await auth.getAuthenticatedArtistUser(session));
   await prisma.artistAccount.update({where:{id:account.id},data:{mustChangePassword:true}});
   assert.equal((await request('/artist/dashboard',undefined,session)).status,403);
   assert.equal((await request('/auth/artist/me',undefined,session)).status,200);
   const changed=await auth.changeArtistPassword(account.id,{currentPassword:attempts[0].status==='fulfilled'?'SyntheticOnly123!':'OtherSynthetic123!',newPassword:'ChangedSynthetic123!'});
   await assert.rejects(auth.getAuthenticatedArtistUser(session));
   assert.equal((await auth.getAuthenticatedArtistUser(changed.token)).mustChangePassword,false);
   await auth.requestArtistPasswordReset({email:account.email});
   const resetToken=new URL(sent.at(-1).text.match(/https:\/\/fixture\.invalid\/artist\/reset-password\?token=[a-f0-9]+/)[0]).searchParams.get('token');
   const resets=await Promise.allSettled([auth.resetArtistPassword({token:resetToken,password:'ResetSynthetic123!'}),auth.resetArtistPassword({token:resetToken,password:'OtherResetSynthetic123!'})]);
   assert.equal(resets.filter(x=>x.status==='fulfilled').length,1);await assert.rejects(auth.getAuthenticatedArtistUser(changed.token));
   const pendingArtist=await prisma.artist.create({data:{slug:'pending-'+randomUUID(),name:'Pending'}}),pending=await prisma.artistAccount.create({data:{email:'pending-'+randomUUID()+'@example.invalid',name:'Pending',artistId:pendingArtist.id}});
   await auth.requestArtistActivation({email:pending.email});assert(sent.at(-1).html.includes('/artist/activate#token='));assert(!sent.at(-1).html.includes('Privremena lozinka'));
   const expired=await auth.issueArtistSetupToken(pending.id);await prisma.artistAccountSetupToken.updateMany({where:{artistAccountId:pending.id,usedAt:null},data:{expiresAt:new Date(0)}});await assert.rejects(auth.inspectArtistSetupToken(expired.token));
   const revoked=await auth.issueArtistSetupToken(pending.id);await auth.revokeArtistActivation(pending.id);await assert.rejects(auth.completeArtistSetup({token:revoked.token,password:'SyntheticOnly123!'}));
   await prisma.artistAccount.update({where:{id:pending.id},data:{isActive:false}});await assert.rejects(auth.issueArtistSetupToken(pending.id));
   for(let i=0;i<3;i++)await auth.requestArtistActivation({email:'nonexistent@example.invalid'});
   await assert.rejects(auth.requestArtistActivation({email:'nonexistent@example.invalid'}),e=>e.status===429);
   assert.equal((await request('/auth/artist/setup-password',{token:'x',password:'weak'})).status,400);
   console.log('PASS real Prisma activation: hash-only storage, GET read-only, resend/revoke/expiry, concurrent single use, legacy restriction, session revocation');
   for(const command of ['CREATE TABLE public.forbidden(id int)','DELETE FROM "AuditLog"','TRUNCATE "AuditLog"','ALTER TABLE "AuditLog" DISABLE TRIGGER ALL','SET ROLE artboard_migrator','SELECT * FROM "_prisma_migrations"'])await assert.rejects(prisma.$executeRawUnsafe(command));
   console.log('PASS restricted runtime DDL/audit/membership/migration-table denial');
  }
  const latencies=[],start=performance.now(),cpu=process.cpuUsage();const before=await prisma.$queryRawUnsafe('SELECT pg_current_wal_insert_lsn()::text AS lsn');
  // 8-second actual HTTP mixed reads: not a production capacity claim.
  await Promise.all(Array.from({length:4},async()=>{while(performance.now()-start<8000){const at=performance.now();assert.equal((await request('/artists')).status,200);latencies.push(performance.now()-at);await new Promise(r=>setTimeout(r,20))}}));
  latencies.sort((a,b)=>a-b);const used=process.cpuUsage(cpu),wal=await prisma.$queryRaw`SELECT pg_wal_lsn_diff(pg_current_wal_insert_lsn(),${before[0].lsn}::pg_lsn)::text AS bytes`;
  console.log('MEASURE '+JSON.stringify({mode,seconds:8,requests:latencies.length,concurrency:4,p50:latencies[Math.floor(latencies.length*.5)],p95:latencies[Math.floor(latencies.length*.95)],cpuMs:(used.user+used.system)/1000,peakRssKiB:process.resourceUsage().maxRSS,walBytes:wal[0].bytes,...(dbOn?{errors:app.get(ObservationDatabase).status()}:{} )}));
  if(dbOn){const buffer=app.get(ObservationDatabase).buffer;for(let i=0;i<400;i++)buffer.add(safeEvent('qr.failed'));assert(buffer.dropped>=144);await buffer.flush();console.log('PASS bounded real-Prisma error queue overload and flush');}
  if(on){
   const {PromotionsService}=require('/app/apps/api/dist/src/modules/promotions/promotions.service'),{PromotionGenerator}=require('/app/apps/api/dist/src/modules/promotions/promotion.generator'),{ManagedWorker}=require('/app/apps/api/dist/src/common/managed-worker'),sharp=require('sharp');
   const image=await sharp({create:{width:300,height:400,channels:3,background:'#7254ab'}}).png().toBuffer(),uri='data:image/png;base64,'+image.toString('base64');
   const artist=await prisma.artist.create({data:{name:'Native Fixture',slug:'native-'+randomUUID(),artworks:{create:{title:'Rad',imageUrl:'https://fixture.invalid/fixture.png'}}},include:{artworks:true}}),owner=await prisma.artistAccount.create({data:{name:'Native Fixture',email:'native-'+randomUUID()+'@example.invalid',artistId:artist.id}});
   const objects=new Map(),storage={available:true,write:async(id,slide,body)=>{const key=id+'/'+slide;objects.set(key,body);return key},read:async(id,key)=>objects.get(key)};
   const renderer=new PromotionGenerator({readQrSourceImage:async()=>uri}),service=new PromotionsService(prisma,storage,renderer);
   // Real worker/claims/fencing; only object transport is replaced by memory.
   service.worker=new ManagedWorker('isolated-acceptance-generator',true,5000);
   const config={template:1,version:0,color:'light',language:'ME',name:'Native Fixture',instagram:'@fixture',title:'Rad',description:'',signature:'logo',artworkIds:[artist.artworks[0].id]};
   const key=randomUUID(),generated=await service.generate(owner.id,{config,operationKey:key});assert.equal((await service.generate(owner.id,{config,operationKey:key})).id,generated.id);
   const buffer=app.get(ObservationDatabase).buffer;while(buffer.status().queued)await buffer.flush();
   const holder=new Client(dbConfig.migrationDatabaseConfig(url('artboard_migrator')));await holder.connect();await holder.query('BEGIN');await holder.query('LOCK TABLE "ApplicationError" IN ACCESS EXCLUSIVE MODE');
   const failures=buffer.failures;buffer.add(safeEvent('qr.failed'));
   const flush=buffer.flush();await service.tick();await flush;
   assert(buffer.failures>failures,'Real telemetry lock timeout must be observed');
   assert.equal((await prisma.promotionGeneration.findUnique({where:{id:generated.id}})).status,'READY');assert.equal(await prisma.promotionGeneratedFile.count({where:{generationId:generated.id}}),1);
   assert.equal(await prisma.promotionGeneration.count({where:{artistAccountId:owner.id,status:'READY'}}),1);
   await service.tick();assert.equal(objects.size,1,'No duplicate successful object write');
   const usage=await service.get(owner.id);assert.equal(usage.usage.used,1);assert.equal(usage.usage.reserved,0);
   await holder.query('ROLLBACK');await holder.end();
   // Wait the actual production cooldown rather than shortening its constant.
   await new Promise(r=>setTimeout(r,30500));const written=buffer.written;buffer.add(safeEvent('qr.failed'));await buffer.flush();assert(buffer.written>written);
   await service.onModuleDestroy();console.log('PASS active native PNG + real Prisma job/quota/idempotency during telemetry lock timeout; real cooldown recovery');
   await assert.rejects(boundedTransaction(prisma,tx=>tx.$queryRawUnsafe('SELECT pg_sleep(2)')));
   let opened=0,release;const latch=new Promise(r=>{release=r});
   const heldTransactions=Array.from({length:10},()=>prisma.$transaction(async tx=>{await tx.$queryRawUnsafe('SELECT 1');opened++;await latch},{maxWait:3000,timeout:5000}));
   try{const deadline=Date.now()+3000;while(opened<10){assert(Date.now()<deadline,'Real Prisma pool fill deadline');await new Promise(r=>setTimeout(r,10))}await assert.rejects(boundedTransaction(prisma,tx=>tx.$queryRawUnsafe('SELECT 1')))}finally{release();await Promise.all(heldTransactions)}
   const pool=new Pool({...dbConfig.databasePoolConfig(url('artboard_app')),max:1,connectionTimeoutMillis:250});const held=await pool.connect();await assert.rejects(pool.query('SELECT 1'));held.release();await pool.end();
   await connection({...dbConfig.databasePoolConfig(url('artboard_app')),connectionString:url('artboard_app').replace(':5432',':1')},false);
   console.log('PASS real statement timeout, bounded pool contention, connection refusal');
  }
  console.log('PASS full AppModule flags '+mode+(mode==='off'?' with telemetry tables absent':''));
 }finally{await app.close();global.fetch=realFetch}
}
main().catch(error=>{console.error('Fixture assertion failed:',error?.name,String(error?.message).replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[DB_URL]').slice(0,1600));process.exitCode=1});
