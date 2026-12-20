'use strict';
// No build/pull/ENV loading/provider requests. Uses existing images read-only.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),name='artboard-security-'+randomUUID(),label='artboard.security-fixture='+name;
const imageRelease=process.argv.slice(2).find(arg=>arg.startsWith('--image-release='))?.slice(16);
if(imageRelease&&!/^artboard-phase1-[a-f0-9]{10}$/.test(imageRelease))throw Error('Invalid actual-image receipt tag');
if(process.argv.slice(2).some(arg=>!['--network-only','--roles-only','--rollback-only'].includes(arg)&&!arg.startsWith('--image-release=')))throw Error('Unknown isolated acceptance argument');
const dir=path.join(root,'.data',name);fs.mkdirSync(dir,{recursive:true});
let network,db;const owned=[];
function docker(args,input,fail=false){const r=spawnSync('docker',args,{input,encoding:'utf8',windowsHide:true,timeout:180000,maxBuffer:4e6});if(r.error)throw r.error;if(r.status&&!fail)throw Error('Isolated Docker command failed: '+String(r.stderr||r.stdout).slice(-2500));return r}
const bind=(source,target)=>['--mount',`type=bind,source=${path.resolve(root,source)},target=${target},readonly`];
function sql(text,fail=false){return docker(['exec','-i',db,'psql','-X','-U','postgres','-d','artboard','-v','ON_ERROR_STOP=1','-qtA'],text,fail)}
try{
 const pg=JSON.parse(docker(['image','inspect','artboard-fixture-postgres:artboard-phase1-98d663397a']).stdout)[0].Id;
 let tool=JSON.parse(docker(['image','inspect','artboard-migrator:artboard-phase1-98d663397a']).stdout)[0].Id;
 const frozenRoot=path.resolve(root,'../vps-generator-integration');
 const receipt=JSON.parse(fs.readFileSync(path.join(frozenRoot,'deployment/vps/results/build-receipts/artboard-phase1-98d663397a.json'),'utf8'));
 assert.equal(require(path.join(frozenRoot,'deployment/vps/test/source-fingerprint.cjs'))(frozenRoot),receipt.sourceHash,'Frozen source receipt mismatch');
 assert.equal(receipt.images['artboard-migrator:artboard-phase1-98d663397a'],tool);assert.equal(receipt.images['artboard-fixture-postgres:artboard-phase1-98d663397a'],pg);
 if(imageRelease){
  const candidate=JSON.parse(fs.readFileSync(path.join(root,'deployment/vps/results/build-receipts',imageRelease+'.json'),'utf8'));
  assert.equal(candidate.sourceHash,require(path.join(root,'deployment/vps/test/source-fingerprint.cjs'))(root),'Actual-image source mismatch');
  assert.deepEqual(candidate.buildInputs,{publicApiOrigin:'https://artstudio360.me',publicSiteOrigin:'https://artstudio360.me',publicAllsecureIntegrationKey:''});
  tool=candidate.images['artboard-render-smoke:'+imageRelease];assert(tool,'Actual-image smoke identity required');
  for(const [tag,id]of Object.entries(candidate.images))assert.equal(JSON.parse(docker(['image','inspect',tag]).stdout)[0].Id,id);
  fs.writeFileSync(path.join(dir,'candidate-receipt.json'),JSON.stringify(candidate,null,2));
 }
 network=docker(['network','create','--internal','--label',label,name]).stdout.trim();
 db=docker(['run','-d','--pull=never','--name',name+'-db','--label',label,'--network',network,'--network-alias','postgres','--network-alias','wrong-postgres','--user','999:987','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','512m','--memory-swap','512m','--cpus','1','--pids-limit','96','--tmpfs','/var/lib/postgresql:rw,nosuid,nodev,size=320m,uid=999,gid=987,mode=0700','--tmpfs','/tmp:rw,nosuid,nodev,size=32m,uid=999,gid=987,mode=0700',...bind('apps/api/test/security-fixture.sh','/fixture.sh'),'-e','PGHOST=/tmp','--entrypoint','sh',pg,'/fixture.sh']).stdout.trim();owned.push(db);
 let ready=false;for(let i=0;i<80;i++){if(docker(['exec',db,'pg_isready','-U','postgres'],undefined,true).status===0){ready=true;break}if(!JSON.parse(docker(['inspect',db]).stdout)[0].State.Running)break;Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500)}if(!ready){const log=docker(['logs',db],undefined,true);fs.writeFileSync(path.join(dir,'db.log'),log.stdout+log.stderr);throw Error('TLS fixture readiness: '+(log.stdout+log.stderr).slice(-1800))}
 docker(['exec','-i',db,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],'CREATE DATABASE artboard;');
 sql('CREATE ROLE artboard_app LOGIN PASSWORD \'SyntheticFixtureOnlyPassword\'; ALTER DATABASE artboard OWNER TO artboard_app;');
 sql('CREATE TABLE public."_prisma_migrations"(id varchar(36) PRIMARY KEY,checksum varchar(64) NOT NULL,finished_at timestamptz,migration_name varchar(255) NOT NULL,logs text,rolled_back_at timestamptz,started_at timestamptz NOT NULL DEFAULT now(),applied_steps_count integer NOT NULL DEFAULT 0);');
 // Full historical SQL, as DBA; no modification of a real database.
 for(const item of fs.readdirSync(path.join(root,'apps/api/prisma/migrations')).sort()){
  const file=path.join(root,'apps/api/prisma/migrations',item,'migration.sql');if(fs.existsSync(file)){const body=fs.readFileSync(file,'utf8');sql(body);const digest=require('node:crypto').createHash('sha256').update(body).digest('hex');sql(`INSERT INTO "_prisma_migrations"(id,checksum,finished_at,migration_name,applied_steps_count) VALUES ('${randomUUID()}','${digest}',now(),'${item}',1);`);}
 }
 const roleSql=fs.readFileSync(path.join(root,'deployment/vps/roles.sql'),'utf8');
 sql("GRANT UPDATE(action) ON public.\"AuditLog\" TO artboard_app; CREATE FUNCTION public.promotion_immutable(integer) RETURNS integer LANGUAGE sql AS 'SELECT $1';");
 assert.notEqual(sql(roleSql,true).status,0,'Unreviewed function overload must abort ownership transition');
 sql('DROP FUNCTION public.promotion_immutable(integer);');
 sql(roleSql);
 assert.equal(sql("SELECT has_any_column_privilege('artboard_app','public.\"AuditLog\"','UPDATE');").stdout.trim(),'f');
 assert.equal(sql("BEGIN;SET LOCAL ROLE artboard_migrator;CREATE TABLE public._default_probe(x integer);RESET ROLE;SELECT has_table_privilege('artboard_app','public._default_probe','SELECT,INSERT,UPDATE,DELETE');ROLLBACK;").stdout.trim(),'f');
 console.log('PASS ownership manifest rejects function drift, clears column ACLs, and denies new-table defaults');
 sql(fs.readFileSync(path.join(root,'deployment/vps/grants.sql'),'utf8'));
 sql("ALTER ROLE artboard_migrator PASSWORD 'SyntheticFixtureOnlyPassword'; ALTER ROLE artboard_bootstrap PASSWORD 'SyntheticFixtureOnlyPassword';");
 for(const item of ['ca.crt','wrong.crt'])fs.writeFileSync(path.join(dir,item),docker(['exec',db,'cat','/tmp/certs/'+item]).stdout);
 const args=['run','--init','--rm','--pull=never','--name',name+'-app','--label',label,'--network',network,'--user','999:987','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','1536m','--memory-swap','1536m','--cpus','2','--pids-limit','128','--tmpfs','/tmp:rw,nosuid,nodev,size=128m,uid=999,gid=987,mode=0700',...(imageRelease?[]:[...bind('apps/api/dist','/app/apps/api/dist'),...bind('apps/api/prisma','/app/apps/api/prisma'),...bind('node_modules/.prisma','/app/node_modules/.prisma'),...bind('apps/api/test/security-native.cjs','/app/security-native.cjs'),...bind('deployment/vps','/app/deployment/vps')]),...bind('.data/'+name,'/fixture-ca'),'-e','SECURITY_FIXTURE=isolated-only','-e','NODE_ENV=test','-e','APP_ENV=test','--entrypoint','node',tool,'/app/security-native.cjs'];
 if(!process.argv.includes('--roles-only')){
 if(!process.argv.includes('--rollback-only')){
 for(const mode of (process.argv.includes('--network-only')?[]:['off','audit','logs','analytics',imageRelease?'runtime-all':'all','measure-off','measure-on'])){
  if(mode==='off')for(const table of ['ApplicationError','AuditLog','AnalyticsEvent','AnalyticsDaily'])sql(`ALTER TABLE "${table}" RENAME TO "${table}_acceptance_hidden";`);
  const result=docker([...args,mode],undefined,true);fs.writeFileSync(path.join(dir,mode+'.log'),result.stdout+'\n'+result.stderr);
  if(mode==='off')for(const table of ['ApplicationError','AuditLog','AnalyticsEvent','AnalyticsDaily'])sql(`ALTER TABLE "${table}_acceptance_hidden" RENAME TO "${table}";`);
  if(result.status)throw Error('Native fixture failed ('+mode+'): '+String(result.stdout+result.stderr).slice(-5000));
  process.stdout.write(result.stdout.split('\n').filter(line=>line.startsWith('PASS')||line.startsWith('MEASURE')).join('\n')+'\n');
 }
 // Real network failure and Linux SIGTERM, only this fixture's exact resources.
 const detached=[...args];detached.splice(detached.indexOf('--rm'),1,'-d');
 function marker(id,file,seconds=70){const deadline=Date.now()+seconds*1000;while(Date.now()<deadline){if(docker(['exec',id,'test','-f','/tmp/'+file],undefined,true).status===0)return;const state=JSON.parse(docker(['inspect',id]).stdout)[0].State;if(!state.Running){const log=docker(['logs',id],undefined,true);fs.writeFileSync(path.join(dir,file+'-exit.log'),log.stdout+log.stderr);if(file==='mode-done'&&state.ExitCode===0&&log.stdout.includes('PASS actual Docker network loss'))return;throw Error('Detached fixture exited before '+file+': '+(log.stdout+log.stderr).slice(-1600))};Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,250)}throw Error('Fixture marker deadline: '+file)}
 function completed(id,expected){const deadline=Date.now()+15000;while(Date.now()<deadline){const state=JSON.parse(docker(['inspect',id]).stdout)[0].State;if(!state.Running){assert.equal(state.ExitCode,expected);return}Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,250)}throw Error('Fixture shutdown deadline')}
 const partition=docker([...detached,'network']).stdout.trim();owned.push(partition);marker(partition,'network-ready');
 docker(['network','disconnect',network,db]);docker(['exec',partition,'touch','/tmp/network-go']);marker(partition,'network-failed',35);
 docker(['network','connect','--alias','postgres','--alias','wrong-postgres',network,db]);docker(['exec',partition,'touch','/tmp/network-restored']);marker(partition,'mode-done');completed(partition,0);
 const partitionLog=docker(['logs',partition],undefined,true);fs.writeFileSync(path.join(dir,'network.log'),partitionLog.stdout+partitionLog.stderr);console.log('PASS actual network partition/recovery');
 docker(['rm',partition]);owned.splice(owned.indexOf(partition),1);
 const signal=docker([...detached,'signal']).stdout.trim();owned.push(signal);marker(signal,'signal-ready');docker(['kill','--signal','TERM',signal]);completed(signal,143);
 const signalLog=docker(['logs',signal],undefined,true);fs.writeFileSync(path.join(dir,'signal.log'),signalLog.stdout+signalLog.stderr);assert(signalLog.stdout.includes('PASS signal job-finished')&&signalLog.stdout.includes('PASS signal prisma-closed')&&signalLog.stdout.includes('PASS signal collections-closed'));console.log('PASS actual AppModule SIGTERM: active job finishes before both Prisma clients disconnect');
 // Backup/restore in the owned server. Never alter audit records during backup.
 const dump=docker(['exec',db,'pg_dump','-U','postgres','-d','artboard','--format=plain']).stdout;
 sql('CREATE DATABASE artboard_restore;');
 docker(['exec','-i',db,'psql','-X','-U','postgres','-d','artboard_restore','-v','ON_ERROR_STOP=1'],dump);
 const restored=docker(['exec',db,'psql','-X','-U','postgres','-d','artboard_restore','-qtA','-c',`SELECT pg_get_userbyid(c.relowner),has_table_privilege('artboard_app',c.oid,'INSERT'),has_table_privilege('artboard_app',c.oid,'DELETE'),(SELECT count(*) FROM "AuditLog") FROM pg_class c WHERE c.oid='public."AuditLog"'::regclass`]).stdout.trim();
 assert(restored.startsWith('artboard_migrator|t|f|'));console.log('PASS backup/restore: owners, grants and audit evidence preserved');
 sql('ALTER ROLE artboard_bootstrap NOLOGIN;');assert.equal(sql("SELECT rolcanlogin FROM pg_roles WHERE rolname='artboard_bootstrap';").stdout.trim(),'f');
 console.log('PASS bootstrap LOGIN disabled by DBA, not by runtime');
 }
 const frozenId=receipt.images['artboard-api:artboard-phase1-98d663397a'];assert.equal(JSON.parse(docker(['image','inspect',frozenId]).stdout)[0].Id,frozenId);
 const frozenEnv={NODE_ENV:'production',APP_ENV:'production',ARTBOARD_DEPLOYMENT_PROFILE:'vps',VPS_RESOURCE_ACKNOWLEDGEMENT:'dedicated-production-resources',VPS_DATABASE_HOST:'postgres',PG_TLS_CA_FILE:'/fixture-ca/ca.crt',DATABASE_URL:'postgresql://artboard_app:SyntheticFixtureOnlyPassword@postgres:5432/artboard',ADMIN_AUTO_SEED:'false',PROMOTION_WORKER_ENABLED:'false',PORTFOLIO_RECOVERY_WORKER_ENABLED:'false',BILLING_WORKER_ENABLED:'false',ADMIN_AUTH_SECRET:'SYNTHETIC-NOT-PRODUCTION-SECRET-ONLY-12345678',SITE_BASE_URL:'https://fixture.invalid',WEB_ORIGIN:'https://fixture.invalid',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'fixture-public',R2_PRIVATE_PDF_BUCKET_NAME:'fixture-private',R2_PUBLIC_URL:'https://fixture.invalid'};
 const frozenCode="let stage='imports';(async()=>{const a=require('node:assert/strict'),{NestFactory}=require('node:module').createRequire('/app/apps/api/package.json')('@nestjs/core'),{AppModule}=require('./apps/api/dist/src/app.module'),{PrismaService}=require('./apps/api/dist/src/prisma/prisma.service');stage='create';const app=await NestFactory.create(AppModule,{logger:false,abortOnError:false});const {ValidationPipe}=require('node:module').createRequire('/app/apps/api/package.json')('@nestjs/common');app.useGlobalPipes(new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true}));try{stage='listen';await app.listen(0,'127.0.0.1');const p=app.get(PrismaService);stage='accounts';await p.artistAccount.findMany({include:{artist:true}});stage='portfolios';await p.portfolioProject.findMany();stage='promotions';await p.promotionGeneration.findMany();stage='http';a.equal((await fetch('http://127.0.0.1:'+app.getHttpServer().address().port+'/artists')).status,200);console.log('PASS frozen API rollback under restricted grants and additive schema')}finally{await app.close()}})().catch(e=>{console.error('Frozen rollback fixture failed at '+stage+': '+(e.code==='MODULE_NOT_FOUND'?'missing-module':e.name==='AssertionError'?'assertion':'startup-or-business-query'));process.exitCode=1})";
 const frozenResult=docker(['run','--init','--rm','--pull=never','--label',label,'--network',network,'--user','999:987','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','1536m','--memory-swap','1536m','--cpus','2','--pids-limit','128','--tmpfs','/tmp:rw,nosuid,nodev,size=128m,uid=999,gid=987,mode=0700',...bind('.data/'+name,'/fixture-ca'),...Object.entries(frozenEnv).flatMap(([k,v])=>['-e',k+'='+v]),'--entrypoint','node',frozenId,'-e',frozenCode]);assert(frozenResult.stdout.includes('PASS frozen API'));console.log('PASS unchanged frozen API image business reads/HTTP on additive schema and restricted runtime');
 }
}finally{
 // App --rm is gone on completion. Exact name/label only if it was interrupted.
 const app=docker(['inspect',name+'-app'],undefined,true);if(app.status===0){const item=JSON.parse(app.stdout)[0];assert.equal(item.Config.Labels['artboard.security-fixture'],name);docker(['rm','-f',item.Id]);const index=owned.indexOf(item.Id);if(index>=0)owned.splice(index,1)}
 for(const item of owned){assert.equal(JSON.parse(docker(['inspect',item]).stdout)[0].Config.Labels['artboard.security-fixture'],name);docker(['rm','-f',item])}
 if(network){assert.equal(JSON.parse(docker(['network','inspect',network]).stdout)[0].Labels['artboard.security-fixture'],name);docker(['network','rm',network])}
 fs.writeFileSync(path.join(dir,'evidence-kind.json'),JSON.stringify({actualImage:Boolean(imageRelease),imageRelease:imageRelease||null,applicationSourceMounts:!imageRelease}));
 console.log('Evidence directory: '+dir);
 console.log('Removed only owned disposable containers/network; no images changed. Evidence is ignored local data.');
}
