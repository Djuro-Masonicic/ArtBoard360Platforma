'use strict';
// Offline/mocked services only. Never load dotenv or connect a Prisma client.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{randomUUID}=require('node:crypto');
const reader='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://fixture.invalid',ADMIN_AUTH_SECRET:'offline-fixture',RESEND_API_KEY:'',OBSERVABILITY_ENABLED:'true',OBSERVABILITY_DB_ENABLED:'true',OBSERVABILITY_AUDIT_ENABLED:'true',OBSERVABILITY_ADMIN_ENABLED:'true',OBSERVABILITY_READER_ADMIN_IDS:reader});
if(process.env.ARTBOARD_DEPLOYMENT_PROFILE!==undefined)throw Error('Run only outside a deployment profile');
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const {readObservabilityConfig}=require('../src/observability/config');
const {safeEvent,emit,attachErrorSink,classifyError,routeTemplate,safeNestLogger}=require('../src/observability/telemetry');
const {requestContext}=require('../src/observability/request-context');
const {ErrorBuffer}=require('../src/observability/error-buffer');
const {parseLogQuery}=require('../src/observability/log-query');
const {audit,ObservationDatabase}=require('../src/observability/database');
const {ApplicationLogsController,ObservationReadGuard,LogReadLimiter}=require('../src/observability/application-logs.controller');
const {observeHttp}=require('../src/observability/http');
const {AdminAuthGuard}=require('../src/modules/auth/admin-auth.guard');
const {AuthService}=require('../src/modules/auth/auth.service');
const {PrismaService}=require('../src/prisma/prisma.service');
const {GlobalHttpExceptionFilter}=require('../src/common/filters/http-exception.filter');
const nest=require('@nestjs/common'),{NestFactory}=require('@nestjs/core');

test('optional configuration defaults OFF, rejects malformed enablement and reader identities',()=>{
 const off=readObservabilityConfig({});assert.equal(off.enabled,false);assert.equal(off.admin,false);assert.equal(off.readers.size,0);
 for(const source of [{OBSERVABILITY_ENABLED:' true'},{OBSERVABILITY_ENABLED:'yes'},{OBSERVABILITY_ADMIN_ENABLED:'true'},{OBSERVABILITY_DB_ENABLED:'true'},{OBSERVABILITY_READER_ADMIN_IDS:'someone@example.invalid'},{OBSERVABILITY_READER_ADMIN_IDS:' '+reader},{APP_RELEASE_SHA:'secret'}])assert.throws(()=>readObservabilityConfig(source));
 assert.equal(readObservabilityConfig({OBSERVABILITY_ENABLED:'true',OBSERVABILITY_DB_ENABLED:'true'}).database,true);
});
test('redaction uses catalog/allowlist; never copies secrets, payload, stack, private paths or error messages',()=>{
 const secret='SYNTHETIC-SECRET';const error=Error(`token=${secret} user@example.invalid PAN 4111111111111111`);error.code='ECONNRESET';
 const event=safeEvent('storage.failed',{error,body:{email:secret},headers:{Authorization:secret},metadata:{url:secret},actorId:secret,entityId:secret,requestId:secret,release:secret,method:secret,routeId:'/private?token='+secret});
 const text=JSON.stringify(event);assert(!text.includes(secret));assert(!text.includes('411111'));assert(!text.includes('@'));assert.equal(event.errorCode,'ECONNRESET');assert.equal(event.metadata.routeId,'unmatched');assert(Buffer.byteLength(text)<4096);
 assert.equal(event.actorId,null);assert.equal(event.release,'unknown');
});
test('classification does not invoke getters/cause/toJSON and handles hostile proxies and cycles',()=>{
 let called=0;const error={get code(){called++;throw Error('secret')},get name(){called++;throw Error('secret')},get cause(){called++},toJSON(){called++}};error.self=error;
 assert.equal(classifyError(error),'UNKNOWN');safeEvent('http.failed',{error});assert.equal(called,0);
 assert.equal(classifyError(new Proxy({},{getOwnPropertyDescriptor(){throw Error('secret')}})),'UNKNOWN');
 assert.equal(classifyError(new TypeError('secret')),'TypeError');
});
test('only bounded identifiers/numbers and fixed route patterns enter the event',()=>{
 const event=safeEvent('generator.attempt.failed',{attempt:Infinity,durationMs:-1,method:'PATCH',statusCode:503,routeId:'/jobs/:id',correlationId:reader});
 assert.equal(event.attempt,null);assert.equal(event.durationMs,null);assert.equal(event.correlationId,reader);assert.equal(event.metadata.statusCode,503);
 assert.equal(routeTemplate('/setup?token=secret'),'unmatched');assert.equal(routeTemplate('/'+ 'x'.repeat(200)),'unmatched');
 assert.notEqual(safeEvent('http.failed',{statusCode:500}).fingerprint,safeEvent('http.failed',{statusCode:503}).fingerprint);
});
test('ALS context stays isolated across asynchronous concurrent work',async()=>{
 const ids=Array.from({length:40},()=>randomUUID());const values=await Promise.all(ids.map(id=>requestContext.run({requestId:id,actorType:'ARTIST',actorId:id},async()=>{await new Promise(r=>setImmediate(r));return safeEvent('qr.failed')})));
 assert.deepEqual(values.map(v=>v.requestId),ids);assert.deepEqual(values.map(v=>v.actorId),ids);assert.equal(requestContext.getStore(),undefined);
});
test('bounded buffer drops overflow, prevents overlap, and closes without retaining events',async()=>{
 let finish,active=0,peak=0;const b=new ErrorBuffer(async()=>{active++;peak=Math.max(peak,active);await new Promise(r=>finish=r);active--});
 for(let i=0;i<300;i++)b.add(safeEvent('qr.failed'));assert.equal(b.status().queued,256);assert.equal(b.dropped,44);
 const a=b.flush(),c=b.flush();assert.equal(a,c);await new Promise(r=>setImmediate(r));assert.equal(peak,1);finish();await a;
 const closing=b.close();await new Promise(r=>setImmediate(r));finish();await closing;assert.equal(b.status().queued,0);assert.equal(b.status().bytes,0);assert.equal(b.written,50);
});
test('buffer failure uses cooldown/drop accounting and resumes without recursive retry',async()=>{
 let now=1000,fail=true;const b=new ErrorBuffer(async()=>{if(fail)throw Error('database password')},()=>now);
 b.add(safeEvent('qr.failed'));await b.flush();assert.equal(b.failures,1);assert.equal(b.dropped,1);b.add(safeEvent('qr.failed'));assert.equal(b.dropped,2);
 now+=30_001;fail=false;b.add(safeEvent('qr.failed'));await b.flush();assert.equal(b.written,1);assert.equal(b.status().cooldown,false);await b.close();
});
test('telemetry sink throwing after completion cannot change the caller result',()=>{
 const detach=attachErrorSink(()=>{throw Error('database secret')});try{assert.doesNotThrow(()=>emit('qr.failed'));assert.doesNotThrow(()=>emit('generator.completed'))}finally{detach()}
});
test('Nest logger never serializes framework payload or raw stack',()=>{
 let visited=false;const unsafe={toString(){visited=true;throw Error('secret')}};
 safeNestLogger.error(unsafe,'private stack');safeNestLogger.warn(unsafe);assert.equal(visited,false);
});
test('filters require exact ranges, UUIDs, bounded limits and cursor; no SQL interpolation of input',()=>{
 const now=new Date('2026-12-20T12:00:00.000Z');
 const q=parseLogQuery({},now);assert.equal(+q.to-+q.from,86400000);assert.equal(q.limit,50);
 for(const input of [{from:'2026-12-20'},{to:'2026-02-30T00:00:00.000Z'},{from:'2026-01-01T00:00:00.000Z'},{to:'2027-01-01T00:00:00.000Z'},{level:'error'},{module:"x';DROP TABLE test;--"},{requestId:'email@example.invalid'},{limit:'101'},{limit:'1e2'},{limit:['5']},{cursor:'garbage'},{unexpected:'value'}])assert.throws(()=>parseLogQuery(input,now));
 const cursor='2026-12-20T11:00:00.000Z~'+reader;
 assert.equal(parseLogQuery({cursor},now).pageWhere.values.at(-1),reader);
 const precise='2026-12-20T11:00:00.123456Z~'+reader;
 assert(parseLogQuery({cursor:precise},now).pageWhere.values.includes('2026-12-20T11:00:00.123456Z'));
});
test('rate limit is per verified admin, recovers by window and bounds cardinality',()=>{
 const limiter=new LogReadLimiter();for(let i=0;i<30;i++)assert(limiter.allow(reader,0));assert(!limiter.allow(reader,0));assert(limiter.allow(other,0));assert(limiter.allow(reader,60_001));
 for(let i=0;i<1023;i++)limiter.allow('fixture-'+i,60_001);assert(!limiter.allow('overflow',60_001));assert(limiter.allow('new',120_002));
});
test('critical audit needs verified actor and rejects writes without it',async()=>{
 let written=false;const tx={$executeRaw:async()=>{written=true}};
 await assert.rejects(audit(tx,'submission.review',reader));assert.equal(written,false);
 await requestContext.run({actorType:'ADMIN',actorId:reader,requestId:other},()=>audit(tx,'submission.review',other,'PENDING','APPROVED'));assert(written);
});
test('Generator READY/file finalization survives a failing telemetry sink with the same lease fencing',async()=>{
 const {PromotionsService}=require('../src/modules/promotions/promotions.service');
 const snapshot={rendererVersion:14,config:{template:1,version:0,color:'light',language:'ME',name:'Fixture Artist',instagram:'@fixture',title:'Work',description:'',signature:'logo',artworkIds:['work']},source:{name:'Fixture Artist',shortUrl:'fixture.invalid',works:[{id:'work',title:'Work',imageUrl:'https://fixture.invalid/work'}]}};
 const row={id:reader,artistAccountId:other,snapshot,attempts:1};let ready=0,failed=0,files=0;
 const tx={$queryRaw:async()=>[{id:reader}],artistAccount:{findUnique:async()=>({isActive:true})},promotionGeneration:{findUniqueOrThrow:async()=>({...row,attempts:0}),update:async()=>row,updateMany:async query=>{assert.equal(query.where.leaseToken.length,36);assert(query.where.leaseUntil.gt instanceof Date);assert.equal(query.data.status,'READY');ready++;return{count:1}}},promotionGeneratedFile:{createMany:async()=>{files++}}};
 const prisma={$queryRaw:async()=>[{ready:true}],$transaction:async fn=>fn(tx),promotionGeneration:{updateMany:async()=>{failed++;return{count:1}}}};
 const service=new PromotionsService(prisma,{available:true,write:async()=> 'synthetic-private-key'},{available:true,generate:async(_snapshot,write)=>{await write(Buffer.from('fixture'),0)}});
 const detach=attachErrorSink(()=>{throw Error('telemetry database unavailable')});
 try{await service.tick();assert.equal(ready,1);assert.equal(files,1);assert.equal(failed,0)}finally{detach();await service.onModuleDestroy()}
});
test('stdout backpressure drops without retaining or blocking a business operation',()=>{
 const descriptor=Object.getOwnPropertyDescriptor(process.stdout,'writableNeedDrain');
 Object.defineProperty(process.stdout,'writableNeedDrain',{configurable:true,value:true});
 const before=require('../src/observability/telemetry').stdoutDrops();
 try{assert.doesNotThrow(()=>emit('generator.completed'));assert.equal(require('../src/observability/telemetry').stdoutDrops(),before+1)}finally{if(descriptor)Object.defineProperty(process.stdout,'writableNeedDrain',descriptor);else delete process.stdout.writableNeedDrain}
});
test('unfinished HTTP response is recorded once as aborted, never with raw URL or incoming ID',()=>{
 const {EventEmitter}=require('node:events'),response=new EventEmitter();response.setHeader=()=>{};response.statusCode=200;response.writableFinished=false;
 const captured=[],detach=attachErrorSink(e=>captured.push(e));
 try{observeHttp({method:'GET',route:{path:'/fixture/:id'},originalUrl:'/secret?token=unsafe'},response,()=>{});response.emit('close');response.emit('close');assert.equal(captured.length,1);assert.equal(captured[0].eventName,'http.aborted');assert(!JSON.stringify(captured).includes('unsafe'))}finally{detach()}
});
test('mock email acceptance is distinct from delivery, and neither recipient nor provider message is logged',async()=>{
 const {ResendMailService}=require('../src/mail/resend-mail.service'),{env}=require('../src/config/env'),mail=new ResendMailService();
 const previous=env.resendFromEmail,writes=[process.stdout.write,process.stderr.write],lines=[];
 const capture=(original,stream)=>(chunk,...args)=>{if(typeof chunk==='string'&&chunk.startsWith('{"id":')){lines.push(chunk);return true}return original.call(stream,chunk,...args)};
 try{
  env.resendFromEmail='ArtBoard <fixture@example.invalid>';mail.assertConfigured=()=>{};mail.client={emails:{send:async()=>({data:{id:'synthetic-provider-id'},error:null})}};
  process.stdout.write=capture(writes[0],process.stdout);process.stderr.write=capture(writes[1],process.stderr);
  const input={mailType:'fixture notification',recipients:['SECRET-RECIPIENT@example.invalid'],subject:'SYNTHETIC-SECRET',text:'SYNTHETIC-SECRET',html:'<p>SYNTHETIC-SECRET</p>'};
  await mail.sendWithLogging(input);assert(lines.some(line=>JSON.parse(line).eventName==='email.accepted'));assert(!lines.some(line=>line.includes('email.delivered')));
  mail.client.emails.send=async()=>{throw Object.assign(Error('SYNTHETIC-SECRET'),{code:'ECONNRESET'})};await assert.rejects(mail.sendWithLogging(input));
  assert(!lines.join('').includes('SYNTHETIC-SECRET'));assert(!lines.join('').includes('SECRET-RECIPIENT'));assert(!lines.join('').includes('synthetic-provider-id'));
  assert(lines.some(line=>JSON.parse(line).errorCode==='ECONNRESET'));
 }finally{env.resendFromEmail=previous;process.stdout.write=writes[0];process.stderr.write=writes[1]}
});

let app,base;let dbFailure=false,auditFailure=false,reads=0;
const tx={
 $executeRaw:async(strings)=>{if(String(strings).includes('INSERT INTO "AuditLog"')&&auditFailure)throw Error('private-audit-cause');return 1},
 $queryRaw:async()=>{reads++;if(dbFailure)throw Error('private database password');return[]},
};
const prisma={$transaction:async fn=>fn(tx)};
const auth={getAuthenticatedAdminUser:async token=>{if(token==='reader')return{id:reader};if(token==='other')return{id:other};throw new nest.UnauthorizedException('Invalid admin token')}};
class FixtureController {
 async fail(){throw Error('SYNTHETIC-SECRET body password')}
 async unavailable(){throw new nest.ServiceUnavailableException('Temporary fixture failure')}
 async accepted(){return{ok:true}}
}
nest.Controller('fixture')(FixtureController);
for(const [name,route]of[['fail','fail'],['unavailable','unavailable'],['accepted','accepted']])nest.Get(route)(FixtureController.prototype,name,Object.getOwnPropertyDescriptor(FixtureController.prototype,name));
class TestModule{}
nest.Module({controllers:[ApplicationLogsController,FixtureController],providers:[AdminAuthGuard,ObservationReadGuard,{provide:AuthService,useValue:auth},{provide:PrismaService,useValue:prisma},{provide:ObservationDatabase,useValue:{status:()=>({enabled:true,databaseEnabled:true})}}]})(TestModule);
before(async()=>{app=await NestFactory.create(TestModule,{logger:false});app.use(observeHttp);app.useGlobalFilters(new GlobalHttpExceptionFilter());await app.listen(0,'127.0.0.1');base=await app.getUrl()});
after(async()=>{await app?.close()});
async function get(route,token,headers={}){return fetch(base+route,{headers:{...(token?{Authorization:'Bearer '+token}:{}),...headers}})}
test('real HTTP guard chain rejects anonymous, artist token, and unlisted admin before DB access',async()=>{
 const before=reads;
 for(const [token,status]of[[undefined,401],['artist',401],['other',403]]){const response=await get('/admin/application-logs',token);assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'private, no-store')}
 assert.equal(reads,before);
});
test('authorized list/detailed lookup uses bounded transaction and audits reads; invalid filters are 400',async()=>{
 const response=await get('/admin/application-logs','reader');assert.equal(response.status,200);assert.deepEqual((await response.json()).items,[]);assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal((await get('/admin/application-logs?limit=999','reader')).status,400);assert.equal((await get('/admin/application-logs/not-uuid','reader')).status,404);
});
test('database/audit outage is 503, never an empty successful log view',async()=>{
 try{dbFailure=true;assert.equal((await get('/admin/application-logs','reader')).status,503);dbFailure=false;auditFailure=true;assert.equal((await get('/admin/application-logs','reader')).status,503)}finally{dbFailure=false;auditFailure=false}
});
test('HTTP completion captures final 500/503, ignores spoofed IDs and avoids duplicate ERROR',async()=>{
 const events=[],detach=attachErrorSink(event=>events.push(event));
 try{
  const response=await get('/fixture/fail?token=SYNTHETIC-SECRET',undefined,{'x-request-id':reader});assert.equal(response.status,500);assert.notEqual(response.headers.get('x-request-id'),reader);
  await response.arrayBuffer();await new Promise(r=>setImmediate(r));
  const matches=events.filter(e=>e.eventName==='http.failed'&&e.requestId===response.headers.get('x-request-id'));assert.equal(matches.length,1);assert.equal(matches[0].metadata.statusCode,500);assert(!JSON.stringify(events).includes('SYNTHETIC-SECRET'));
  assert.equal((await get('/fixture/unavailable')).status,503);
 }finally{detach()}
});
test('missing tables do not break public requests while the error sink fails',async()=>{
 const detach=attachErrorSink(()=>{throw Error('missing table')});try{assert.equal((await get('/fixture/accepted')).status,200)}finally{detach()}
});
