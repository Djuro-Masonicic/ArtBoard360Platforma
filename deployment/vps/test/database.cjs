'use strict';
// Docker internal network only; the runner additionally refuses non-fixture hosts.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{createRequire}=require('node:module'),{spawnSync,spawn}=require('node:child_process');
const root=path.resolve(__dirname,'../../..'),req=createRequire(path.join(root,'apps/api/package.json'));
const {bootstrapDatabaseConfig,migrationDatabaseConfig,verifiedDatabaseConfig}=require(path.join(root,'apps/api/dist/src/config/database-connection'));
const resources=new Set(),children=new Set();
function own(resource,method){resources.add({resource,method});return resource;}
function killOwned(child,signal='SIGKILL'){try{if(process.platform==='linux')process.kill(-child.pid,signal);else child.kill(signal)}catch(error){if(error.code!=='ESRCH')throw error}}
async function cleanup(){
 for(const child of children)killOwned(child);
 await Promise.all([...resources].map(async({resource,method})=>{let timer;try{await Promise.race([resource[method](),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Fixture connection cleanup deadline')),5000)})])}finally{clearTimeout(timer)}}));
 resources.clear();
}
let closing;function closeOnce(){return closing??=cleanup()}
for(const [signal,code]of [['SIGTERM',143],['SIGINT',130]])process.once(signal,()=>{void closeOnce().finally(()=>process.exit(code))});
const raw='postgresql://artboard_app:fixture-password@postgres:5432/artboard',ca='/run/artboard-certs/postgresql-ca.crt';
if(process.env.DATABASE_URL!==raw || process.env.VPS_DATABASE_HOST!=='postgres')throw Error('Disposable fixture target required');
async function connection(url,cert,success=true,extra={}){
  const client=new(req('pg').Client)({...verifiedDatabaseConfig(url,cert),...extra,connectionTimeoutMillis:3000});let connected=false;
  try{await client.connect();connected=true;await client.query('SELECT 1')}catch(error){if(success)throw error}finally{await client.end().catch(()=>{})}
  assert.equal(connected,success,'TLS acceptance mismatch');
}
function cli(args,env=process.env,success=true,input){
  const r=spawnSync(process.execPath,args,{cwd:root,env,input,encoding:'utf8',timeout:120000,killSignal:'SIGKILL',detached:process.platform==='linux'});
  if(r.error||r.signal){if(r.pid)killOwned({pid:r.pid});throw Error('Disposable CLI execution failed or timed out')}
  const diagnostic=((r.stdout||'')+'\n'+(r.stderr||'')).replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[FIXTURE_DB_URL]').replaceAll('fixture-password','[FIXTURE_PASSWORD]');
  assert(!diagnostic.includes('DisposableOnly123!'));assert(!diagnostic.includes('DifferentDisposable123!'));
  console.log(JSON.stringify({fixtureCli:args.slice(1),exit:r.status,expectedSuccess:success}));
  if((r.status===0)!==success)throw Error('Disposable CLI result unexpected: '+diagnostic.slice(-7000));
  return r.status;
}
(async()=>{
  await connection(raw,ca);await connection(raw,'/run/artboard-certs/wrong-ca.crt',false);await connection(raw.replace('@postgres:', '@wrong-postgres:'),ca,false);
  const plain=new(req('pg').Client)({connectionString:raw,ssl:false,connectionTimeoutMillis:3000});let accepted=false;
  try{await plain.connect();accepted=true}catch{}finally{await plain.end().catch(()=>{})}assert.equal(accepted,false);
  cli(['deployment/vps/migrate.cjs']);
  const migrationDb=own(new(req('pg').Client)(migrationDatabaseConfig(process.env.DIRECT_URL)),'end');await migrationDb.connect();
  if(process.argv.includes('--cleanup-probe')){const p=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{detached:process.platform==='linux',stdio:'ignore'});children.add(p);await migrationDb.query('SELECT 1');throw Error('INTENTIONAL_CLEANUP_PROBE')}
 await migrationDb.query(fs.readFileSync(path.join(root,'deployment/vps/grants.sql'),'utf8'));
  assert.equal(cli(['deployment/vps/migrate.cjs'],{...process.env,DIRECT_URL:undefined},false),2);
  const prismaCli=[req.resolve('prisma/build/index.js'),'migrate','status','--config','deployment/vps/prisma.config.ts'];
  cli(prismaCli);cli(prismaCli,{...process.env,PG_TLS_CA_FILE:'/run/artboard-certs/wrong-ca.crt'},false);
  cli(prismaCli,{...process.env,VPS_DATABASE_HOST:'wrong-postgres',DIRECT_URL:process.env.DIRECT_URL.replace('@postgres:', '@wrong-postgres:')},false);
  const legacyPrismaCli=[req.resolve('prisma/build/index.js'),'migrate','status','--config','apps/api/prisma.config.ts'];
  for(const profile of ['vps',' vps','vps ','','unknown'])cli(legacyPrismaCli,{...process.env,ARTBOARD_DEPLOYMENT_PROFILE:profile},false);
  // Import-time application policy for actual service constructors: tracked dummy values only.
  Object.assign(process.env,{ADMIN_AUTO_SEED:'false',PROMOTION_WORKER_ENABLED:'false',PORTFOLIO_RECOVERY_WORKER_ENABLED:'false',CHROMIUM_SANDBOX_ENABLED:'true',
    WEB_ORIGIN:'https://fixture.invalid',SITE_BASE_URL:'https://fixture.invalid',ADMIN_AUTH_SECRET:'0123456789abcdef'.repeat(4),
    R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'fixture-public',R2_PRIVATE_PDF_BUCKET_NAME:'fixture-private',R2_PUBLIC_URL:'https://fixture.invalid'});
  const {PrismaService}=require(path.join(root,'apps/api/dist/src/prisma/prisma.service'));
  const {CollectionsPrismaService}=require(path.join(root,'apps/api/dist/src/modules/artist-collections/collections-prisma.service'));
  const a=own(new PrismaService(),'$disconnect'),b=own(new CollectionsPrismaService(),'$disconnect');
  try{
    assert.ok(await a.artist.count()===0);assert.ok(await b.artistCollection.count()===0);
    const migrations=(await migrationDb.query('SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL')).rows;
    assert.equal(migrations[0].count,fs.readdirSync(path.join(root,'apps/api/prisma/migrations')).filter(n=>fs.existsSync(path.join(root,'apps/api/prisma/migrations',n,'migration.sql'))).length);
    await assert.rejects(a.$queryRawUnsafe('SELECT * FROM "_prisma_migrations"'));await a.onModuleInit();await b.onModuleInit();
    const roles=await a.$queryRawUnsafe('SELECT rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname=current_user');
    assert.ok(Object.values(roles[0]).every(x=>x===false));
    const before=await a.adminUser.count();assert.equal(before,0);
    const {PrismaClient}=req('@prisma/client'),{PrismaPg}=req('@prisma/adapter-pg');const bootstrapDb=own(new PrismaClient({adapter:new PrismaPg(bootstrapDatabaseConfig(process.env.BOOTSTRAP_DATABASE_URL)),log:[]}),'$disconnect');
    const {bootstrapAdmin}=require(path.join(root,'apps/api/dist/scripts/bootstrap-admin'));
    const input={email:'fixture-admin@example.invalid',name:'Fixture Administrator',password:'DisposableOnly123!'};
    assert.equal(await bootstrapAdmin(bootstrapDb,input),'created');const old=(await a.adminUser.findUnique({where:{email:input.email}})).passwordHash;
    assert.equal(await bootstrapAdmin(bootstrapDb,{...input,password:'DifferentDisposable123!'}),'already-exists');
    assert.equal((await a.adminUser.findUnique({where:{email:input.email}})).passwordHash,old);assert.equal(await a.adminUser.count(),1);
    const bootstrapEnv={...process.env,ADMIN_BOOTSTRAP_CONFIRM:'create-initial-admin',ADMIN_BOOTSTRAP_EMAIL:'cli-admin@example.invalid',ADMIN_BOOTSTRAP_NAME:'Disposable CLI Admin'};
    const bootstrapCli=['apps/api/dist/scripts/bootstrap-admin.js','--password-stdin'];
    cli(bootstrapCli,bootstrapEnv,true,'DisposableOnly123!\n');
    const cliHash=(await a.adminUser.findUnique({where:{email:bootstrapEnv.ADMIN_BOOTSTRAP_EMAIL}})).passwordHash;
    cli(bootstrapCli,bootstrapEnv,true,'DifferentDisposable123!\n');
    assert.equal((await a.adminUser.findUnique({where:{email:bootstrapEnv.ADMIN_BOOTSTRAP_EMAIL}})).passwordHash,cliHash);
    assert.equal(cli(bootstrapCli,bootstrapEnv,false,'short\n'),1);assert.equal(await a.adminUser.count(),2);
    const probe=['deployment/vps/test/profile-database-probe.cjs'];
    for(const client of ['main','collections']) {
      cli([...probe,client,'connect']);
      // No new variable is mandatory in TEST. Construction retains the legacy adapter contract.
      cli([...probe,client,'construct'],{...process.env,ARTBOARD_DEPLOYMENT_PROFILE:undefined,APP_ENV:'test',NODE_ENV:'test',PG_TLS_CA_FILE:undefined});
    }
    const invalidCa='/tmp/fixture-invalid-ca.crt';fs.writeFileSync(invalidCa,'-----BEGIN CERTIFICATE-----\ninvalid\n-----END CERTIFICATE-----\n');
    const negatives=[
      ...['',' ',' vps','vps ','\tvps','vps\n','VPS','test','production','vps/test'].map(value=>({name:'invalid explicit profile '+JSON.stringify(value),override:{ARTBOARD_DEPLOYMENT_PROFILE:value}})),
      {name:'missing CA variable',override:{PG_TLS_CA_FILE:undefined}},
      {name:'missing CA file',override:{PG_TLS_CA_FILE:'/missing-fixture-ca'}},
      {name:'invalid CA PEM',override:{PG_TLS_CA_FILE:invalidCa}},
      {name:'incorrect CA trust',override:{PG_TLS_CA_FILE:'/run/artboard-certs/wrong-ca.crt'}},
      {name:'incorrect server identity',override:{VPS_DATABASE_HOST:'wrong-postgres',DATABASE_URL:raw.replace('@postgres:', '@wrong-postgres:'),DIRECT_URL:process.env.DIRECT_URL.replace('@postgres:', '@wrong-postgres:')}},
      ...[raw.replace('/artboard','/other'),raw.replace('artboard_app:','postgres:'),raw.replace(':5432',':5433'),raw+'?sslmode=disable'].map(value=>({name:'target/SSL override rejected',override:{DATABASE_URL:value,DIRECT_URL:value}})),
      {name:'incorrect expected host',override:{VPS_DATABASE_HOST:'different-fixture-host'}}
    ];
    for(const item of negatives) {
      console.log('Negative fixture case: '+item.name);
      const input={...bootstrapEnv,...item.override};
      if(item.override.DATABASE_URL){input.DIRECT_URL=item.override.DATABASE_URL.replace('artboard_app:','artboard_migrator:');input.BOOTSTRAP_DATABASE_URL=item.override.DATABASE_URL.replace('artboard_app:','artboard_bootstrap:');}
      for(const client of ['main','collections'])cli([...probe,client,'connect'],input,false);
      cli(['deployment/vps/migrate.cjs'],input,false);
      cli(bootstrapCli,input,false,'DisposableOnly123!\n');
    }
    for(const args of [['deployment/vps/migrate.cjs'],bootstrapCli])cli(args,{...bootstrapEnv,ARTBOARD_DEPLOYMENT_PROFILE:undefined},false,'DisposableOnly123!\n');
    fs.unlinkSync(invalidCa);
    console.log(JSON.stringify({profileTlsMatrix:negatives.length,consumers:['PrismaService','CollectionsPrismaService','migrator','bootstrap'],canonicalVps:'PASS',unsetTest:'legacy adapters preserved; VPS-only CLIs rejected',plaintext:'server rejection + all four URL override rejections'}));
    const parallelEnv={...bootstrapEnv,ADMIN_BOOTSTRAP_EMAIL:'parallel@example.invalid'};
    function parallelCli(hold=false){return new Promise((resolve,reject)=>{
      const p=spawn(process.execPath,bootstrapCli,{cwd:root,env:parallelEnv,detached:process.platform==='linux',stdio:['pipe','pipe','pipe']});children.add(p);
      let output='',settled=false;const timer=setTimeout(()=>{killOwned(p);if(!settled){settled=true;reject(Error('Owned bootstrap process deadline'))}},25000);
      const collect=b=>{output+=b;if(output.length>65536){killOwned(p);if(!settled){settled=true;reject(Error('Owned process output bound'))}}};
      p.stdout.on('data',collect);p.stderr.on('data',collect);p.stdin.on('error',()=>{});
      p.on('error',()=>{clearTimeout(timer);children.delete(p);if(!settled){settled=true;reject(Error('Owned process spawn failed'))}});
      p.on('close',code=>{clearTimeout(timer);children.delete(p);if(!settled){settled=true;resolve({code,output})}});
      if(hold)p.stdin.write('DisposableOnly123!');else p.stdin.end('DisposableOnly123!\n');
    })}
    const concurrent=await Promise.all([parallelCli(),parallelCli()]);assert(concurrent.every(r=>r.code===0));
    assert.equal(concurrent.filter(r=>r.output.includes('bootstrap: created')).length,1);assert.equal(concurrent.filter(r=>r.output.includes('bootstrap: already-exists')).length,1);
    assert(concurrent.every(r=>!r.output.includes('DisposableOnly123!')));assert.equal(await a.adminUser.count({where:{email:parallelEnv.ADMIN_BOOTSTRAP_EMAIL}}),1);
    const artist=await a.artist.create({data:{name:'Disposable Artist',slug:'disposable-artist'}});
    await a.artistAccount.create({data:{name:'Disposable Artist',email:'artist@example.invalid',artistId:artist.id,passwordHash:'fixture-not-a-login'}});
    cli(bootstrapCli,{...bootstrapEnv,ADMIN_BOOTSTRAP_EMAIL:'artist@example.invalid'},false,'DisposableOnly123!\n');assert.equal(await a.adminUser.count({where:{email:'artist@example.invalid'}}),0);
    for(const override of [{ADMIN_BOOTSTRAP_EMAIL:'invalid'},{ADMIN_BOOTSTRAP_CONFIRM:''},{PG_TLS_CA_FILE:'/missing-fixture-ca'},{BOOTSTRAP_DATABASE_URL:process.env.BOOTSTRAP_DATABASE_URL+'?user=postgres'}])cli(bootstrapCli,{...bootstrapEnv,...override},false,'DisposableOnly123!\n');
    cli(bootstrapCli,bootstrapEnv,false,'x'.repeat(1025));
    const start=Date.now(),held=await parallelCli(true);assert.equal(held.code,1);assert(Date.now()-start>=14000&&Date.now()-start<25000);assert(!held.output.includes('DisposableOnly123!'));
    const passwordFile='/tmp/fixture-bootstrap-password';fs.writeFileSync(passwordFile,'DisposableOnly123!\n',{mode:0o600});
    const fileEnv={...bootstrapEnv,ADMIN_BOOTSTRAP_PASSWORD_FILE:passwordFile};
    cli(['apps/api/dist/scripts/bootstrap-admin.js'],fileEnv);
    fs.chmodSync(passwordFile,0o644);cli(['apps/api/dist/scripts/bootstrap-admin.js'],fileEnv,false);fs.chmodSync(passwordFile,0o600);
    fs.symlinkSync(passwordFile,passwordFile+'.link');cli(['apps/api/dist/scripts/bootstrap-admin.js'],{...fileEnv,ADMIN_BOOTSTRAP_PASSWORD_FILE:passwordFile+'.link'},false);
    fs.unlinkSync(passwordFile+'.link');fs.writeFileSync(passwordFile,'x'.repeat(1025));cli(['apps/api/dist/scripts/bootstrap-admin.js'],fileEnv,false);fs.unlinkSync(passwordFile);
    assert.equal(await a.adminUser.count(),3);console.log('Bootstrap concurrent CLI / artist refusal / input bounds / permissions / symlink / stdin deadline PASS');
  }finally{/* All registered connections close in the outer failure-safe finally. */}
  console.log(JSON.stringify({postgres:'18.7 fixture',pgTls:'positive + wrong CA + wrong identity + plaintext rejection',migrations:'all deployed',prismaEngineTls:'positive + wrong CA + wrong identity',clients:2,role:'non-superuser',bootstrap:'idempotent'}));
})().catch(error=>{console.error('Disposable database verification failed: '+error.name+': '+String(error.message).replaceAll('fixture-password','[FIXTURE_PASSWORD]'));process.exitCode=1}).finally(async()=>{try{await closeOnce()}catch{console.error('Disposable database cleanup failed');process.exit(1)}});
