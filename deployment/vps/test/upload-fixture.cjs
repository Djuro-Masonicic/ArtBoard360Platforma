process.argv.push('--roles-only');
'use strict';
// No build/pull/ENV loading/provider requests. Uses existing images read-only.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const root=process.cwd(),name='artboard-security-'+randomUUID(),label='artboard.security-fixture='+name;
const imageRelease=process.argv.slice(2).find(arg=>arg.startsWith('--image-release='))?.slice(16);
if(!imageRelease)throw Error('An identity-bound release is required');
if(imageRelease&&!/^artboard-phase1-[a-f0-9]{10}$/.test(imageRelease))throw Error('Invalid actual-image receipt tag');
if(process.argv.slice(2).some(arg=>!['--network-only','--roles-only','--rollback-only'].includes(arg)&&!arg.startsWith('--image-release=')))throw Error('Unknown isolated acceptance argument');
const dir=path.join(root,'.data',name);fs.mkdirSync(dir,{recursive:true});
let network,db;const owned=[];
function docker(args,input,fail=false){const r=spawnSync('docker',args,{input,encoding:'utf8',windowsHide:true,timeout:600000,maxBuffer:4e6});if(r.error)throw r.error;if(r.status&&!fail)throw Error('Isolated Docker command failed: '+String(r.stderr||r.stdout).slice(-2500));return r}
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
 const args=['run','--init','--rm','--pull=never','--name',name+'-app','--label',label,'--network',network,'--network-alias','upload-probe','--user','999:987','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','3g','--memory-swap','3g','--cpus','2','--pids-limit','256','--shm-size','512m','--tmpfs','/tmp:rw,nosuid,nodev,size=768m,uid=999,gid=987,mode=0700',...(imageRelease?[]:[...bind('apps/api/dist','/app/apps/api/dist'),...bind('apps/api/prisma','/app/apps/api/prisma'),...bind('node_modules/.prisma','/app/node_modules/.prisma'),...bind('apps/api/test/security-native.cjs','/app/security-native.cjs'),...bind('deployment/vps','/app/deployment/vps')]),...bind('.data/'+name,'/fixture-ca'),'-e','NODE_OPTIONS=--max-old-space-size=1536','-e','UPLOAD_WEB_FIXTURE=true','-e','SECURITY_FIXTURE=isolated-only','-e','NODE_ENV=test','-e','APP_ENV=test','--entrypoint','node',tool,'/app/security-native.cjs'];
 const candidate=JSON.parse(fs.readFileSync(path.join(root,'deployment/vps/results/build-receipts',imageRelease+'.json'),'utf8'));
 const webImage=candidate.images['artboard-web:'+imageRelease];
 const web=docker(['run','-d','--pull=never','--no-healthcheck','--name',name+'-web','--label',label,'--network',network,'--network-alias','upload-web','--user','997:986','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','1536m','--memory-swap','1536m','--cpus','1.5','--pids-limit','128','--tmpfs','/tmp:rw,nosuid,nodev,size=128m,uid=997,gid=986,mode=0700','-e','NODE_ENV=production','-e','ARTBOARD_DEPLOYMENT_PROFILE=vps','-e','NODE_OPTIONS=--max-old-space-size=768','-e','SITE_BASE_URL=https://fixture.invalid','-e','INTERNAL_API_BASE_URL=http://upload-probe:4000',webImage]).stdout.trim();owned.push(web);
 fs.writeFileSync(path.join(dir,'web-constraints.json'),docker(['inspect',web]).stdout);
 const suite=fs.readFileSync(path.join(root,'deployment/vps/test/upload-qualification.cjs'),'utf8');
 const result=docker([args[0],'-i',...args.slice(1,-1),'-'],suite,true);fs.writeFileSync(path.join(dir,'upload-qualification.log'),result.stdout+'\n'+result.stderr);assert.equal(result.status,0,(result.stdout+result.stderr).slice(-6000));assert(result.stdout.includes('UPLOAD_QUALIFICATION_DONE'));
 fs.writeFileSync(path.join(dir,'web-resources.json'),docker(['exec',web,'node','-e',`const fs=require('fs');console.log(JSON.stringify({memoryPeak:fs.readFileSync('/sys/fs/cgroup/memory.peak','utf8').trim(),pidsPeak:fs.readFileSync('/sys/fs/cgroup/pids.peak','utf8').trim(),security:fs.readFileSync('/proc/self/status','utf8').split('\\n').filter(l=>/^(Cap|NoNewPrivs|Seccomp)/.test(l))}))`]).stdout);
 fs.writeFileSync(path.join(dir,'web.log'),docker(['logs',web],undefined,true).stdout);
 console.log('UPLOAD evidence '+dir);process.stdout.write(result.stdout.split('\n').filter(x=>x.startsWith('UPLOAD')).join('\n')+'\n');
}catch(error){console.error(error.message);process.exitCode=1}
finally{const leftover=docker(['inspect',name+'-app'],undefined,true);if(leftover.status===0){const info=JSON.parse(leftover.stdout)[0];assert.equal(info.Config.Labels['artboard.security-fixture'],name);assert(/^[a-f0-9]{64}$/.test(info.Id));docker(['rm','-f',info.Id],undefined,true)}for(const id of owned.reverse())docker(['rm','-f',id],undefined,true);if(network)docker(['network','rm',network],undefined,true)}
