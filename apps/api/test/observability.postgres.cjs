'use strict';
// Exact owned disposable container only. No host DB URL, ports, volumes or secrets.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),{randomUUID}=require('node:crypto');
const token='artboard-observation-'+randomUUID(),label='artboard.observability-test='+token;
let id;
function docker(args,input,allowFailure=false){
 const r=spawnSync('docker',args,{input,encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024,windowsHide:true});
 if(r.error)throw r.error;
 if(r.status!==0&&!allowFailure)throw Error('Docker fixture command failed: '+(r.stderr||'').slice(0,600));
 return r;
}
function sql(input,allowFailure=false){return docker(['exec','-i',id,'psql','--no-psqlrc','-U','postgres','-d','observation_fixture','-v','ON_ERROR_STOP=1','-qtA'],input,allowFailure)}
(async()=>{try{
 docker(['image','inspect','postgres:18-alpine']);
 id=docker(['run','-d','--pull=never','--name',token,'--label',label,'--network','none','--read-only','--user','70:70','--cap-drop','ALL','--security-opt','no-new-privileges:true','--cpus','1','--memory','512m','--memory-swap','512m','--pids-limit','64','--shm-size','64m','--tmpfs','/var/lib/postgresql:rw,nosuid,nodev,noexec,size=256m,uid=70,gid=70,mode=0700','--tmpfs','/var/run/postgresql:rw,nosuid,nodev,noexec,size=16m,uid=70,gid=70,mode=0700','--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=16m,uid=70,gid=70,mode=0700','-e','POSTGRES_PASSWORD='+randomUUID(),'-e','POSTGRES_DB=observation_fixture','postgres:18-alpine','postgres','-c',"listen_addresses=",'-c','max_connections=12']).stdout.trim();
 assert.match(id,/^[0-9a-f]{64}$/);
 let ready=false;
 // The image starts a temporary init server first. Its ready socket disappears
 // during handoff; wait for completed initialization before checking the final server.
 for(let i=0;i<60;i++){const logs=docker(['logs',id]).stdout;if(logs.includes('PostgreSQL init process complete; ready for start up.')&&docker(['exec',id,'pg_isready','-U','postgres','-d','observation_fixture'],undefined,true).status===0){ready=true;break}Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500)}
 assert(ready,'Fixture did not become ready');
 assert.match(sql('SHOW server_version;').stdout,/^18\./);
 const constraints=JSON.parse(docker(['inspect',id]).stdout)[0];assert.equal(constraints.HostConfig.NetworkMode,'none');assert.equal(constraints.HostConfig.ReadonlyRootfs,true);assert.equal(constraints.Config.User,'70:70');assert.deepEqual(constraints.HostConfig.CapDrop,['ALL']);assert.equal(constraints.HostConfig.CapAdd,null);
 sql('CREATE ROLE artboard_app NOLOGIN; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO artboard_app; CREATE TABLE "ExistingBusiness" (id int PRIMARY KEY, value int NOT NULL); INSERT INTO "ExistingBusiness" VALUES (1,10);');
 sql(fs.readFileSync(path.join(__dirname,'../prisma/migrations/20261220180000_add_application_errors_and_audit_logs/migration.sql'),'utf8'));
 assert.equal(sql("SELECT has_table_privilege('artboard_app','\"AuditLog\"','SELECT'),has_table_privilege('artboard_app','\"AuditLog\"','INSERT'),has_table_privilege('artboard_app','\"AuditLog\"','UPDATE'),has_table_privilege('artboard_app','\"AuditLog\"','DELETE'),has_table_privilege('artboard_app','\"AuditLog\"','TRUNCATE');").stdout.trim(),'t|t|f|f|f');
 const uuid=randomUUID();
 const insert=`INSERT INTO "AuditLog" ("actorId","action","release") VALUES ('${uuid}','logs.list','unknown');`;
 sql(insert);
 for(const command of ['UPDATE "AuditLog" SET "release"=\'unknown\';','DELETE FROM "AuditLog";','TRUNCATE "AuditLog";']){
  const result=sql(command,true);assert.notEqual(result.status,0);assert.match(result.stderr,/append-only/);
 }
 sql(`CREATE ROLE observation_app NOLOGIN; GRANT SELECT,INSERT ON "AuditLog" TO observation_app;`);
 assert.equal(sql("SELECT has_table_privilege('observation_app','\"AuditLog\"','SELECT'),has_table_privilege('observation_app','\"AuditLog\"','INSERT'),has_table_privilege('observation_app','\"AuditLog\"','UPDATE'),has_table_privilege('observation_app','\"AuditLog\"','DELETE'),has_table_privilege('observation_app','\"AuditLog\"','TRUNCATE');").stdout.trim(),'t|t|f|f|f');
 const failure=sql(`BEGIN; UPDATE "ExistingBusiness" SET value=99 WHERE id=1; INSERT INTO "AuditLog" ("actorId","action","release") VALUES ('${uuid}','INVALID_ACTION','unknown'); COMMIT;`,true);
 assert.notEqual(failure.status,0);assert.equal(sql('SELECT value FROM "ExistingBusiness" WHERE id=1;').stdout.trim(),'10');
 const eventId=randomUUID(),fingerprint='a'.repeat(64);
 const base=`INSERT INTO "ApplicationError" ("id","occurredAt","service","environment","module","eventName","level","message","errorCode","actorType","release","fingerprint","metadata") VALUES ('${eventId}',date_trunc('milliseconds',now()),'api','test','qr','qr.failed','ERROR','QR card export failed','UNKNOWN','SYSTEM','unknown','${fingerprint}',`;
 assert.notEqual(sql(base+`'{"password":"not-allowed"}'::jsonb);`,true).status,0);
 assert.notEqual(sql(base+`'{"routeId":"${'x'.repeat(2100)}"}'::jsonb);`,true).status,0);
 sql(base+`'{"routeId":"/qr/:id"}'::jsonb);`);
 sql(fs.readFileSync(path.join(__dirname,'../prisma/migrations/20261220210000_email_diagnostics_allowlist/migration.sql'),'utf8'));
 assert.equal(sql(`SELECT count(*) FROM "ApplicationError";`).stdout.trim(),'1'); // existing metadata preserved
 assert.notEqual(sql(base.replace(eventId,randomUUID())+`'{"mailOperation":"private@example.invalid"}'::jsonb);`,true).status,0);
 assert.notEqual(sql(base.replace(eventId,randomUUID())+`'{"mailOperation":null}'::jsonb);`,true).status,0);
 sql(base.replace(eventId,randomUUID())+`'{"mailOperation":"password_reset"}'::jsonb);`);
 sql(`UPDATE "ApplicationError" SET "occurredAt"=now()-interval '31 days'; DELETE FROM "ApplicationError" WHERE "id" IN (SELECT "id" FROM "ApplicationError" WHERE "occurredAt"<now()-interval '30 days' ORDER BY "occurredAt","id" LIMIT 1000);`);
 assert.equal(sql('SELECT count(*) FROM "ApplicationError";').stdout.trim(),'0');assert.equal(sql('SELECT count(*) FROM "AuditLog";').stdout.trim(),'1');
 assert.equal(sql('SELECT value FROM "ExistingBusiness" WHERE id=1;').stdout.trim(),'10');
 // A database owner can bypass triggers: prove the runtime role cannot own, alter,
 // drop, disable triggers, grant itself an owner role, or truncate the audit.
 sql('CREATE ROLE observation_owner NOLOGIN; ALTER DATABASE observation_fixture OWNER TO observation_owner; REVOKE CREATE ON SCHEMA public FROM PUBLIC; REVOKE CREATE ON SCHEMA public FROM artboard_app; ALTER TABLE "AuditLog" OWNER TO observation_owner; REVOKE TRIGGER ON "AuditLog" FROM artboard_app;');
 for(const command of ['ALTER TABLE "AuditLog" DISABLE TRIGGER ALL','DROP TABLE "AuditLog"','TRUNCATE "AuditLog"','GRANT observation_owner TO artboard_app','ALTER FUNCTION public.artboard_audit_append_only() OWNER TO artboard_app']) {
  assert.notEqual(sql('SET ROLE artboard_app; '+command+';',true).status,0,command);
 }
 const source=fs.readFileSync(path.join(__dirname,'../src/observability/database.ts'),'utf8');
 const gate=source.split('export async function verifyAuditRole')[1].split('`')[1];
 assert.equal(sql('SET ROLE artboard_app; '+gate+';').stdout.trim(),'t');
 assert.equal(sql(gate+';').stdout.trim(),'f');
 sql('GRANT observation_owner TO artboard_app;');
 assert.equal(sql('SET ROLE artboard_app; '+gate+';').stdout.trim(),'f');
 sql('REVOKE observation_owner FROM artboard_app;');
 assert.equal(sql('SET ROLE artboard_app; SELECT public.artboard_purge_application_errors();').stdout.trim(),'0');
 sql(fs.readFileSync(path.join(__dirname,'../prisma/migrations/20261220190000_add_privacy_analytics/migration.sql'),'utf8'));
 const visitor=randomUUID(),session=randomUUID(),operation=randomUUID();
 const page=`INSERT INTO "AnalyticsEvent" (id,kind,"visitorId","sessionId",page) VALUES ('${randomUUID()}','page','${visitor}','${session}','artist');`;
 sql('SET ROLE artboard_app; '+page);
 assert.notEqual(sql(`SET ROLE artboard_app; DELETE FROM "AnalyticsEvent";`,true).status,0);
 assert.notEqual(sql(`SET ROLE artboard_app; TRUNCATE "AnalyticsEvent";`,true).status,0);
 sql(`INSERT INTO "AnalyticsEvent" (id,kind,"operationId",outcome) VALUES ('${randomUUID()}','guest','${operation}','completed');
 INSERT INTO "AnalyticsEvent" (id,kind,"operationId",outcome) VALUES ('${randomUUID()}','guest','${operation}','completed') ON CONFLICT DO NOTHING;`);
 assert.equal(sql(`SELECT count(*) FROM "AnalyticsEvent" WHERE kind='guest';`).stdout.trim(),'1');
 assert.notEqual(sql(`INSERT INTO "AnalyticsEvent" (id,kind,"actorId",page) VALUES ('${randomUUID()}','page','${visitor}','secret-url');`,true).status,0);
 assert.notEqual(sql(`INSERT INTO "AnalyticsEvent" (id,kind,"visitorId","sessionId") VALUES ('${randomUUID()}','page','${visitor}','${session}');`,true).status,0);
 assert.notEqual(sql(`INSERT INTO "AnalyticsEvent" (id,kind,"operationId") VALUES ('${randomUUID()}','guest','${operation}');`,true).status,0);
 // Batch retention accumulates exactly deleted rows; repetition is idempotent.
 sql(`INSERT INTO "AnalyticsEvent" (id,"occurredAt",kind,"visitorId","sessionId",page)
 SELECT gen_random_uuid(),now()-interval '91 days','page','${visitor}','${session}','artist' FROM generate_series(1,1501);`);
 assert.equal(sql('SET ROLE artboard_app; SELECT public.artboard_retain_analytics();').stdout.trim(),'1000');
 assert.equal(sql('SET ROLE artboard_app; SELECT public.artboard_retain_analytics();').stdout.trim(),'501');
 assert.equal(sql('SET ROLE artboard_app; SELECT public.artboard_retain_analytics();').stdout.trim(),'0');
 assert.equal(sql('SELECT total FROM "AnalyticsDaily" WHERE kind=\'page\';').stdout.trim(),'1501');
 assert.equal(sql('SELECT count(*) FROM "AuditLog";').stdout.trim(),'1');
 assert.notEqual(sql('BEGIN; SET LOCAL statement_timeout=\'100ms\'; SELECT pg_sleep(2); COMMIT;',true).status,0);
 // Test actual SQL query definitions on synthetic source tables, not a real app DB.
 sql('CREATE TABLE "ArtistAccount" (id uuid PRIMARY KEY,"createdAt" timestamp NOT NULL); CREATE TABLE "PromotionGeneration" (id uuid PRIMARY KEY,status text,"createdAt" timestamptz); CREATE TABLE "QrCardExport" (LIKE "PromotionGeneration" INCLUDING ALL); CREATE TABLE "PortfolioExportUsage" (LIKE "PromotionGeneration" INCLUDING ALL); CREATE TABLE "ArtistSubmission" (id uuid PRIMARY KEY,status text,"createdAt" timestamp);');
 sql(fs.readFileSync(path.join(__dirname,'../prisma/migrations/20261220200000_index_analytics_cohorts/migration.sql'),'utf8'));
 sql(`INSERT INTO "ArtistAccount" VALUES ('${visitor}','2026-12-19 12:00:00');
 INSERT INTO "AnalyticsEvent" (id,"occurredAt",kind,"actorId") VALUES
 ('${randomUUID()}','2026-12-20T10:00:00Z','activity','${visitor}'),
 ('${randomUUID()}','2026-12-20T11:00:00Z','activity','${visitor}'),
 ('${randomUUID()}','2026-12-19T10:00:00Z','activity','${visitor}');
 INSERT INTO "PromotionGeneration" VALUES ('${operation}','READY','2026-12-20T10:00:00Z');`);
 require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
 const{userMetrics,featureMetrics}=require('../src/analytics/queries');
 const literal=v=>v instanceof Date?`'${v.toISOString()}'::timestamptz`:"'"+String(v).replaceAll("'","''")+"'";
 const tx={$queryRaw:async(strings,...values)=>{let query=strings[0];values.forEach((v,i)=>query+=literal(v)+strings[i+1]);return JSON.parse(sql('SELECT coalesce(json_agg(t),\'[]\') FROM ('+query+') t;').stdout.trim())}};
 const verify=async()=>{const range={from:new Date('2026-12-20T00:00:00Z'),to:new Date('2026-12-20T12:00:00Z')};const result=await userMetrics(tx,range);assert.equal(result.summary[0].dau,'1');assert.equal(result.summary[0].wau,'1');assert.equal(result.period[0].active,'1');assert.equal(result.period[0].returning,'1');assert.equal((await featureMetrics(tx,range))[0].total,'1');};
 // Query adapter is synchronous psql; wait for the async result before fixture cleanup.
 // The outer fixture is async below so a rejected assertion is never lost.
 await verify();
 // Real PostgreSQL local-calendar boundaries cover the 23h/25h DST days.
 assert.equal(sql(`SELECT extract(epoch FROM (('2026-03-30'::date::timestamp AT TIME ZONE 'Europe/Podgorica')-('2026-03-29'::date::timestamp AT TIME ZONE 'Europe/Podgorica')))/3600;`).stdout.trim(),'23.0000000000000000');
 assert.equal(sql(`SELECT extract(epoch FROM (('2026-10-26'::date::timestamp AT TIME ZONE 'Europe/Podgorica')-('2026-10-25'::date::timestamp AT TIME ZONE 'Europe/Podgorica')))/3600;`).stdout.trim(),'25.0000000000000000');
 // Rehearse the complete historical migration chain in a second disposable DB.
 // This is SQL compatibility, not a live old-application/Prisma connection test.
 sql('CREATE DATABASE observation_chain;');
 const chain=text=>docker(['exec','-i',id,'psql','--no-psqlrc','-U','postgres','-d','observation_chain','-v','ON_ERROR_STOP=1','-qtA'],text);
 const migrationRoot=path.join(__dirname,'../prisma/migrations');
 const directories=fs.readdirSync(migrationRoot,{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>entry.name).sort();
 for(const migration of directories.filter(name=>name<'20261220180000'))chain(fs.readFileSync(path.join(migrationRoot,migration,'migration.sql'),'utf8'));
 chain(`INSERT INTO "Artist" (id,name,slug,"updatedAt") VALUES ('${visitor}','Synthetic Artist','synthetic-artist',now());`);
 for(const migration of directories.filter(name=>name>='20261220180000'))chain(fs.readFileSync(path.join(migrationRoot,migration,'migration.sql'),'utf8'));
 assert.equal(chain(`SELECT name FROM "Artist" WHERE id='${visitor}';`).stdout.trim(),'Synthetic Artist');
 chain(`SELECT id,email,"passwordHash" FROM "ArtistAccount" LIMIT 0; SELECT id,status FROM "PromotionGeneration" LIMIT 0; SELECT id,"artistAccountId" FROM "PortfolioPurchase" LIMIT 0;`);
 chain(`INSERT INTO "PortfolioPurchase" (id,product,"amountCents",snapshot,"snapshotHash") VALUES ('${operation}','PORTFOLIO',490,'{}','${'b'.repeat(64)}');
 INSERT INTO "AnalyticsEvent" (id,kind,"operationId",outcome) VALUES ('${randomUUID()}','guest','${operation}','completed');`);
 const chainTx={$queryRaw:async(strings,...values)=>{let query=strings[0];values.forEach((v,i)=>query+=literal(v)+strings[i+1]);return JSON.parse(chain('SELECT coalesce(json_agg(t),\'[]\') FROM ('+query+') t;').stdout.trim())}};
 const{guestDeliveryMetrics}=require('../src/analytics/queries');
 assert.equal((await guestDeliveryMetrics(chainTx,{from:new Date(Date.now()-86400000),to:new Date(Date.now()+60000)}))[0].total,'1');
 await userMetrics(chainTx,{from:new Date(Date.now()-86400000),to:new Date(Date.now()+60000)});
 await featureMetrics(chainTx,{from:new Date(Date.now()-86400000),to:new Date(Date.now()+60000)});
 console.log('PASS: complete historical + new migration chain, legacy business SQL/data and actual Guest/feature/user query compatibility.');
 console.log('PASS: PostgreSQL 18 additive migration, bounded JSON, audit UPDATE/DELETE/TRUNCATE rejection, app privileges, transactional rollback, retention isolation, existing data preserved.');
}finally{
 if(id&&/^[0-9a-f]{64}$/.test(id)){
  assert.equal(docker(['inspect',id,'--format','{{index .Config.Labels "artboard.observability-test"}}']).stdout.trim(),token);
  docker(['rm','--force','--volumes',id]);
  console.log('Removed only the exact owned observation fixture container. No image deletion or changes.');
 }
}})().catch(error=>{console.error(error);process.exitCode=1});
