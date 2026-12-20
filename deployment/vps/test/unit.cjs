'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), tls = require('node:tls');
const root = path.resolve(__dirname, '../../..'), api = path.join(root, 'apps/api/dist');
const {readDeploymentProfile} = require(path.join(api, 'src/config/deployment-profile'));
readDeploymentProfile(); // Reject invalid inherited configuration before installing offline fixtures.
delete process.env.ARTBOARD_DEPLOYMENT_PROFILE; // Unit suite never instantiates a production target.
const {readRuntimePolicy} = require(path.join(api, 'src/config/runtime-policy'));
const {verifiedDatabaseConfig, databasePoolConfig} = require(path.join(api, 'src/config/database-connection'));
const policy = () => ({ NODE_ENV:'production', APP_ENV:'production', ARTBOARD_DEPLOYMENT_PROFILE:'vps', VPS_RESOURCE_ACKNOWLEDGEMENT:'dedicated-production-resources',
  ADMIN_AUTO_SEED:'false', PROMOTION_WORKER_ENABLED:'false', PORTFOLIO_RECOVERY_WORKER_ENABLED:'false', WEB_ORIGIN:'https://fixture.invalid', SITE_BASE_URL:'https://fixture.invalid',
  R2_BUCKET_NAME:'fixture-production-public', R2_PRIVATE_PDF_BUCKET_NAME:'fixture-production-private', ADMIN_AUTH_SECRET:'0123456789abcdef'.repeat(4) });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const nativeSnapshot = () => ({rendererVersion:14,config:{template:0,version:0,artworkIds:['work'],name:'Fixture Artist',instagram:'@fixture',language:'ME',color:'light',description:'',signature:'logo'},source:{name:'Fixture Artist',shortUrl:'fixture.invalid/artist',works:[{id:'work',title:'Fixture Work',imageUrl:'https://fixture.invalid/work'}]}});
async function waitForFixture(predicate){const until=Date.now()+5000;while(!predicate()&&Date.now()<until)await delay(1);assert(predicate(),'Fixture did not reach expected lifecycle state within 5 seconds');}


test('one exact deployment profile contract; only undefined selects legacy TEST behavior', () => {
  assert.equal(readDeploymentProfile({}),undefined);
  assert.equal(readDeploymentProfile({ARTBOARD_DEPLOYMENT_PROFILE:'vps'}),'vps');
  assert.equal(readRuntimePolicy({APP_ENV:'test',NODE_ENV:'test'}).vps,false);
  assert.deepEqual(databasePoolConfig('legacy-test-url',{}),{connectionString:'legacy-test-url'});
  for(const value of ['', ' ', ' vps', 'vps ', '\tvps', 'vps\n', 'VPS', 'test', 'production', 'vps/test', 'vps\0', null, 0, ['vps']]) {
    const input={...policy(),ARTBOARD_DEPLOYMENT_PROFILE:value};
    assert.throws(()=>readDeploymentProfile(input),/Invalid ARTBOARD_DEPLOYMENT_PROFILE/);
    assert.throws(()=>readRuntimePolicy(input),/Invalid ARTBOARD_DEPLOYMENT_PROFILE/);
    assert.throws(()=>databasePoolConfig('legacy-test-url',input),/Invalid ARTBOARD_DEPLOYMENT_PROFILE/);
    assert.throws(()=>require('../migration-url.cjs').migrationUrl(input),/Invalid ARTBOARD_DEPLOYMENT_PROFILE/);
  }
  assert.throws(()=>require('../migration-url.cjs').migrationUrl({}),/Explicit VPS/);
});

test('canonical VPS DB paths require a valid CA and the exact restricted target', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'artboard-profile-ca-')),file=path.join(dir,'ca.crt');
  const url='postgresql://artboard_app:fixture@172.29.10.1:5432/artboard';
  const source={ARTBOARD_DEPLOYMENT_PROFILE:'vps',VPS_DATABASE_HOST:'172.29.10.1',PG_TLS_CA_FILE:file};
  try {
    assert.throws(()=>databasePoolConfig(url,{...source,PG_TLS_CA_FILE:undefined}));
    assert.throws(()=>databasePoolConfig(url,source));
    for(const pem of ['', 'not-a-certificate', '-----BEGIN CERTIFICATE-----\ninvalid\n-----END CERTIFICATE-----']) {
      fs.writeFileSync(file,pem);assert.throws(()=>databasePoolConfig(url,source),/Invalid PostgreSQL CA/);
    }
    fs.writeFileSync(file,tls.rootCertificates[0]);
    assert.equal(databasePoolConfig(url,source).ssl.rejectUnauthorized,true);
    for(const target of [url.replace('172.29.10.1','127.0.0.1'),url.replace(':5432',':5433'),url.replace('/artboard','/other'),url.replace('artboard_app:','postgres:'),url+'?sslmode=disable']) assert.throws(()=>databasePoolConfig(target,source));
  } finally {fs.rmSync(dir,{recursive:true});}
});
test('staging keeps legacy seed and worker defaults with no new variables', () => {
  const p = readRuntimePolicy({NODE_ENV:'production', APP_ENV:'staging'});
  assert.equal(p.autoSeedAdmin,true); assert.equal(p.promotionWorkerEnabled,true); assert.equal(p.portfolioRecoveryWorkerEnabled,true);
});
test('business production never enables fallback startup seeding', () => {
  assert.equal(readRuntimePolicy({NODE_ENV:'production',APP_ENV:'production'}).autoSeedAdmin,false);
  assert.throws(()=>readRuntimePolicy({NODE_ENV:'production',APP_ENV:'production',ADMIN_AUTO_SEED:'true'}));
  assert.equal(readRuntimePolicy({NODE_ENV:'production',APP_ENV:' production '}).autoSeedAdmin,false);
  assert.equal(readRuntimePolicy({NODE_ENV:'production',APP_ENV:' '}).autoSeedAdmin,false);
});
test('VPS defaults fail closed; safe explicit fixture accepted', () => {
  const base=policy(); assert.equal(readRuntimePolicy(base).vps,true);
  for(const name of ['APP_ENV','NODE_ENV','ADMIN_AUTO_SEED','PROMOTION_WORKER_ENABLED','PORTFOLIO_RECOVERY_WORKER_ENABLED','VPS_RESOURCE_ACKNOWLEDGEMENT']) {
    const input={...base};delete input[name];assert.throws(()=>readRuntimePolicy(input),name);
  }
});
test('VPS rejects unsafe flags, routing, known TEST buckets and weak secrets', () => {
  for(const [key,value]of Object.entries({ADMIN_SEED_PASSWORD:'unsafe',ALLSECURE_SANDBOX_ENABLED:'true',BILLING_WORKER_ENABLED:'true',EMAIL_TEST_RECIPIENT:'fixture@example.invalid',
    PAYMENT_TEST_COPY_EMAIL:'fixture@example.invalid',WEB_ORIGIN:'http://localhost:3000',R2_BUCKET_NAME:'artboard-platform',ADMIN_AUTH_SECRET:'short',
    WORKER_SHUTDOWN_TIMEOUT_MS:'Infinity',PROMOTION_WORKER_ENABLED:'yes'})) assert.throws(()=>readRuntimePolicy({...policy(),[key]:value}),key);
});
test('pg TLS explicitly verifies CA and actual URL identity without SSL URL overrides', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'artboard-unit-ca-')),file=path.join(dir,'ca.crt');fs.writeFileSync(file,tls.rootCertificates[0]);
  try {
    const config=verifiedDatabaseConfig('postgresql://artboard_app:fixture@172.29.10.1:5432/artboard',file);
    assert.equal(config.ssl.rejectUnauthorized,true);assert.ok(config.ssl.ca.includes('BEGIN CERTIFICATE'));
    assert.equal(config.ssl.checkServerIdentity('ignored',{subjectaltname:'IP Address:172.29.10.1'}),undefined);
    assert.ok(config.ssl.checkServerIdentity('ignored',{subjectaltname:'IP Address:127.0.0.1'}) instanceof Error);
    for(const query of ['sslmode=require','sslaccept=accept_invalid_certs','sslrootcert=x','host=elsewhere','uselibpqcompat=true','user=postgres','password=other','port=5433','options=-c%20search_path=other']) assert.throws(()=>verifiedDatabaseConfig('postgresql://a:b@localhost/a?'+query,file));
    try{verifiedDatabaseConfig('invalid-secret-value',file);assert.fail()}catch(e){assert(!JSON.stringify(e).includes('invalid-secret-value'));assert(!String(e).includes('invalid-secret-value'))}
    assert.throws(()=>readRuntimePolicy({...policy(),WORKER_SHUTDOWN_TIMEOUT_MS:'60001'}));
    assert.throws(()=>databasePoolConfig('postgresql://artboard_app:fixture@db.rlwy.net:5432/artboard',{ARTBOARD_DEPLOYMENT_PROFILE:'vps',VPS_DATABASE_HOST:'db.rlwy.net',PG_TLS_CA_FILE:file}));
    assert.deepEqual(databasePoolConfig('postgresql://legacy'),{connectionString:'postgresql://legacy'});
  }finally{fs.unlinkSync(file);fs.rmdirSync(dir);}
});
test('worker is single flight before asynchronous preflight and drains before DB close', async () => {
  const {ManagedWorker,stopBackgroundWorkers}=require(path.join(api,'src/common/managed-worker'));
  const w=new ManagedWorker('unit-single',true,1000);let calls=0,finish;
  const active=w.run(async()=>{calls++;await new Promise(resolve=>{finish=resolve})});
  await delay(0);await w.run(async()=>{calls++});assert.equal(calls,1);
  let disconnected=false;const drain=stopBackgroundWorkers().then(()=>{disconnected=true});
  await delay(10);assert.equal(disconnected,false);await w.run(async()=>{calls++});finish();await active;await drain;assert.equal(disconnected,true);assert.equal(calls,1);
});
test('disabled workers neither poll nor claim jobs', async () => {
  const {ManagedWorker}=require(path.join(api,'src/common/managed-worker'));let calls=0;const w=new ManagedWorker('unit-disabled',false,100);
  w.start(1,async()=>{calls++});await w.run(async()=>{calls++});await delay(5);await w.stop();assert.equal(calls,0);
});
test('bootstrap validates, hashes and is idempotent without password reset or artist promotion', async () => {
  const {bootstrapAdmin}=require(path.join(api,'scripts/bootstrap-admin'));let row=null,creates=0;
  const db={adminUser:{findUnique:async()=>row,create:async({data})=>{row=data;creates++}},artistAccount:{findUnique:async()=>null}};
  const input={email:'Fixture@Example.invalid',name:'Fixture Admin',password:'FixtureOnly123!'};
  assert.equal(await bootstrapAdmin(db,input),'created');assert.match(row.passwordHash,/^scrypt\$/);assert.notEqual(row.passwordHash,input.password);
  const original=row.passwordHash;assert.equal(await bootstrapAdmin(db,{...input,password:'DifferentFixture123!'}),'already-exists');assert.equal(row.passwordHash,original);assert.equal(creates,1);
  row=null;db.artistAccount.findUnique=async()=>({id:'ordinary'});await assert.rejects(bootstrapAdmin(db,input));assert.equal(creates,1);
  await assert.rejects(bootstrapAdmin(db,{...input,password:'short'}));
});
test('health probes disclose only bounded generic status and deduplicate DB probes', async () => {
  // Set dummy import-time configuration; never load dotenv or bootstrap Nest.
  Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/disposable',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'fixture',R2_PUBLIC_URL:'https://fixture.invalid'});
  const {HealthController}=require(path.join(api,'src/health/health.module'));
  const response=()=>({code:0,body:null,set(){return this},status(n){this.code=n;return this},json(body){this.body=body;return this}});
  let calls=0,release;const controller=new HealthController({$queryRawUnsafe:()=>{calls++;return new Promise(resolve=>{release=resolve})}});
  const a=response(),b=response(),first=controller.ready(a),second=controller.ready(b);release([]);await Promise.all([first,second]);assert.equal(calls,1);assert.equal(a.code,200);assert.deepEqual(a.body,{status:'ready'});
  const down=new HealthController({$queryRawUnsafe:()=>Promise.reject(Error('private stack and credentials'))}),c=response();await down.ready(c);assert.equal(c.code,503);assert.deepEqual(c.body,{status:'not-ready'});
  const d=response();down.live(d);assert.equal(d.code,200);
  down.onModuleDestroy();const e=response();await down.ready(e);assert.equal(e.code,503);
});
test('migration native URL is strict and independent of application service credentials', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'artboard-migrator-ca-')),file=path.join(dir,'ca.crt');fs.writeFileSync(file,tls.rootCertificates[0]);
  try {
    const {migrationUrl}=require('../migration-url.cjs');
    const input={NODE_ENV:'production',APP_ENV:'production',ARTBOARD_DEPLOYMENT_PROFILE:'vps',VPS_RESOURCE_ACKNOWLEDGEMENT:'dedicated-production-resources',
      VPS_DATABASE_HOST:'fixture',DIRECT_URL:'postgresql://artboard_migrator:fixture@fixture:5432/artboard',PG_TLS_CA_FILE:file};
    const result=new URL(migrationUrl(input));assert.equal(result.searchParams.get('sslaccept'),'strict');assert.equal(result.searchParams.get('sslmode'),'require');assert.equal(result.searchParams.get('sslcert'),file);
    assert.throws(()=>migrationUrl({...input,DIRECT_URL:input.DIRECT_URL.replace('artboard_migrator:','artboard_app:')}));assert.throws(()=>migrationUrl({...input,DIRECT_URL:undefined}));assert.throws(()=>migrationUrl({...input,VPS_DATABASE_HOST:'other'}));
  }finally{fs.unlinkSync(file);fs.rmdirSync(dir);}
});

test('active Generator drains once with lease finalization and no second claim', async () => {
  const {PromotionsService}=require(path.join(api,'src/modules/promotions/promotions.service'));
  let release,claims=0,ready=0,files=0;
  const snapshot=nativeSnapshot();
  const tx={$queryRaw:async()=>[{id:'queued'}],artistAccount:{findUnique:async()=>({isActive:true})},
    promotionGeneration:{findUniqueOrThrow:async()=>({id:'queued',attempts:0,snapshot:nativeSnapshot()}),update:async()=>{claims++;return {id:'queued',artistAccountId:'owner',snapshot}},updateMany:async({data})=>{if(data.status==='READY')ready++;return {count:1}}},
    promotionGeneratedFile:{createMany:async({data})=>{files=data.length}}};
  const service=new PromotionsService({$queryRaw:async()=>[{ready:true}],$transaction:async fn=>fn(tx)},
    {available:true,write:async()=> 'fixture/object'},
    {available:true,generate:async(_snapshot,onSlide)=>{await new Promise(resolve=>{release=resolve});await onSlide(Buffer.from('fixture'),0)}});
  const active=service.tick();await waitForFixture(()=>release);await service.tick();assert.equal(claims,1);
  let drained=false;const shutdown=service.onModuleDestroy().then(()=>{drained=true});await delay(5);assert.equal(drained,false);
  release();await active;await shutdown;await service.tick();assert.equal(claims,1);assert.equal(ready,1);assert.equal(files,1);
});

test('shutdown during recovery preflight prevents starting owner transactions', async () => {
  const {PortfolioCommerceService}=require(path.join(api,'src/modules/portfolio-projects/portfolio-commerce.service'));
  let release,queries=0,locks=0,released=0,quota=0;
  const tx={$queryRaw:async()=>{locks++;return []},portfolioExportUsage:{findMany:async()=>[{id:'reserved',quotaPeriodId:'period'}],update:async()=>{released++}},portfolioQuotaPeriod:{update:async()=>{quota++}}};
  const service=new PortfolioCommerceService({portfolioExportUsage:{findMany:async()=>{queries++;await new Promise(resolve=>{release=resolve});return [{artistAccountId:'owner'}]}},$transaction:async fn=>fn(tx)},{});
  const active=service.recover();await waitForFixture(()=>release);await service.recover();assert.equal(queries,1);
  let drained=false;const shutdown=service.onModuleDestroy().then(()=>{drained=true});await delay(5);assert.equal(drained,false);
  release();await active;await shutdown;await service.recover();assert.equal(queries,1);assert.equal(locks,0);assert.equal(released,0);assert.equal(quota,0);
});

test('shutdown between run and its microtask skips the job; rejected jobs drain safely',async()=>{
 const {ManagedWorker}=require(path.join(api,'src/common/managed-worker'));let calls=0;
 const queued=new ManagedWorker('queued-stop',true,1000),a=queued.run(async()=>{calls++});queued.stopAccepting();await a;await queued.stop();assert.equal(calls,0);
 const failed=new ManagedWorker('failed-drain',true,1000);let fail;const active=failed.run(()=>new Promise((_,reject)=>{fail=reject}));active.catch(()=>{});await delay(0);const drain=failed.stop();fail(Error('expected fixture failure'));await drain;assert.equal(failed.acceptingJobs,false);
});

test('Generator preflight cannot claim after the synchronous shutdown barrier',async()=>{
 const {PromotionsService}=require(path.join(api,'src/modules/promotions/promotions.service')),{stopAcceptingBackgroundWork}=require(path.join(api,'src/common/managed-worker'));let ready,claims=0;
 const service=new PromotionsService({$queryRaw:()=>new Promise(resolve=>{ready=resolve}),$transaction:async()=>{claims++}},{available:true},{available:true});
 const active=service.tick();await waitForFixture(()=>ready);stopAcceptingBackgroundWork();ready([{ready:true}]);await active;await service.onModuleDestroy();assert.equal(claims,0);
});

test('in-flight recovery transaction finishes once but the next owner is not started',async()=>{
 const {PortfolioCommerceService}=require(path.join(api,'src/modules/portfolio-projects/portfolio-commerce.service'));let release,locks=0,updates=0;
 const tx={$queryRaw:async()=>{locks++;await new Promise(resolve=>{release=resolve});return []},portfolioExportUsage:{findMany:async()=>[{id:'reserved'}],update:async()=>{updates++}}};
 const service=new PortfolioCommerceService({portfolioExportUsage:{findMany:async()=>[{artistAccountId:'one'},{artistAccountId:'two'}]},$transaction:async fn=>fn(tx)},{});
 const active=service.recover();await waitForFixture(()=>release);const drain=service.onModuleDestroy();release();await active;await drain;assert.equal(locks,1);assert.equal(updates,1);
});

test('Generator stops inside a pending claim update by rolling its transaction back',async()=>{
 const {PromotionsService}=require(path.join(api,'src/modules/promotions/promotions.service'));let service,commits=0,rollbacks=0,renders=0;
 const tx={$queryRaw:async()=>[{id:'queued'}],promotionGeneration:{findUniqueOrThrow:async()=>({id:'queued',attempts:0,snapshot:nativeSnapshot()}),update:async()=>{service.worker.stopAccepting();return {id:'queued'}}}};
 service=new PromotionsService({$queryRaw:async()=>[{ready:true}],$transaction:async fn=>{try{const r=await fn(tx);commits++;return r}catch(e){rollbacks++;throw e}}},{available:true},{available:true,generate:async()=>{renders++}});
 await assert.rejects(service.tick(),/rollback required/);await service.onModuleDestroy();assert.equal(commits,0);assert.equal(rollbacks,1);assert.equal(renders,0);
});

test('Generator waits for a pending single-flight heartbeat before finalization',async()=>{
 const {PromotionsService}=require(path.join(api,'src/modules/promotions/promotions.service'));let heartbeat,releaseBeat,releaseRender,beats=0,finalized=0;
 const realInterval=global.setInterval,realClear=global.clearInterval;const sentinel={unref(){}};
 const snapshot=nativeSnapshot();
 const tx={$queryRaw:async()=>[],artistAccount:{findUnique:async()=>({isActive:true})},promotionGeneration:{findUniqueOrThrow:async()=>({id:'queued',attempts:0,snapshot:nativeSnapshot()}),update:async()=>({id:'queued',artistAccountId:'owner',snapshot}),updateMany:async()=>{finalized++;return {count:1}}},promotionGeneratedFile:{createMany:async()=>{}}};
 let claims=0;const service=new PromotionsService({$queryRaw:async()=>[{ready:true}],promotionGeneration:{updateMany:()=>{beats++;return new Promise(resolve=>{releaseBeat=resolve})}},$transaction:async fn=>{if(!claims++){const claimTx={...tx,$queryRaw:async()=>[{id:'queued'}]};return fn(claimTx)}return fn(tx)}},{available:true,write:async()=> 'fixture/object'},{available:true,generate:async(_s,onSlide)=>{await new Promise(resolve=>{releaseRender=resolve});await onSlide(Buffer.from('fixture'),0)}});
 global.setInterval=fn=>{heartbeat=fn;return sentinel};global.clearInterval=t=>{if(t!==sentinel)realClear(t)};
 try{const active=service.tick();await waitForFixture(()=>releaseRender);heartbeat();heartbeat();assert.equal(beats,1);releaseRender();await delay(3);assert.equal(finalized,0);releaseBeat({count:1});await active;await service.onModuleDestroy();assert.equal(finalized,1)}finally{global.setInterval=realInterval;global.clearInterval=realClear}
});

test('both actual Prisma shutdown hooks await active workers before disconnect', async () => {
  const {ManagedWorker}=require(path.join(api,'src/common/managed-worker'));
  const {PrismaService}=require(path.join(api,'src/prisma/prisma.service'));
  const {CollectionsPrismaService}=require(path.join(api,'src/modules/artist-collections/collections-prisma.service'));
  const worker=new ManagedWorker('unit-prisma-order',true,1000);let release,closes=0;
  const active=worker.run(async()=>new Promise(resolve=>{release=resolve}));await delay(0);
  const hooks=[PrismaService,CollectionsPrismaService].map(Type=>Type.prototype.onModuleDestroy.call({$disconnect:async()=>{closes++}}));
  await delay(5);assert.equal(closes,0);release();await active;await Promise.all(hooks);assert.equal(closes,2);
});
test('timeout aborts active job and prevents an unsafe successful drain', async () => {
  const modulePath=require.resolve(path.join(api,'src/common/managed-worker'));delete require.cache[modulePath];
  const {ManagedWorker}=require(modulePath);const w=new ManagedWorker('unit-timeout',true,10);let aborted=false;
  const active=w.run(signal=>new Promise(resolve=>signal.addEventListener('abort',()=>{aborted=true;resolve()},{once:true})));
  await delay(0);await assert.rejects(w.stop(),/drain failed/);await active;assert.equal(aborted,true);await assert.rejects(w.stop());
});
test('SIGTERM drains before simulated DB close on Linux', {skip:process.platform!=='linux'}, async()=>{
  const {spawn}=require('node:child_process'),child=spawn(process.execPath,[path.join(__dirname,'signal-fixture.cjs')],{stdio:['ignore','pipe','pipe']});let output='',sent=false;
  child.stdout.on('data',b=>{output+=b;if(!sent&&output.includes('ACTIVE')){sent=true;child.kill('SIGTERM')}});
  const code=await new Promise((resolve,reject)=>{child.on('exit',resolve);child.on('error',reject)});
  assert.equal(code,0);assert.ok(output.indexOf('FINISHED')<output.indexOf('DB_DISCONNECTED'));assert.ok(output.includes('DB_DISCONNECTED'));
});
