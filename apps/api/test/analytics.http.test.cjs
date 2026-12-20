'use strict';
// Isolated loopback HTTP + actual Nest guards/controllers. All providers mocked.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const reader='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://fixture.invalid',ADMIN_AUTH_SECRET:'offline-fixture',RESEND_API_KEY:'',OBSERVABILITY_ENABLED:'false',OBSERVABILITY_AUDIT_ENABLED:'true',ANALYTICS_USERS_ENABLED:'true',ANALYTICS_FEATURES_ENABLED:'true',ANALYTICS_VISITORS_ENABLED:'true',ANALYTICS_ADMIN_ENABLED:'true',ANALYTICS_READER_ADMIN_IDS:reader,ANALYTICS_INGEST_SECRET:'synthetic-offline-analytics-secret-12345'});
if(process.env.ARTBOARD_DEPLOYMENT_PROFILE!==undefined)throw Error('Run outside deployment profile');
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const nest=require('@nestjs/common'),{NestFactory}=require('@nestjs/core');
const {AnalyticsController,AnalyticsIngestController,AnalyticsReadGuard}=require('../src/analytics/analytics.controller');
const {AnalyticsDatabase}=require('../src/analytics/database'),{analyticsIngress}=require('../src/analytics/ingress');
const {AdminAuthGuard}=require('../src/modules/auth/admin-auth.guard'),{AuthService}=require('../src/modules/auth/auth.service');
const {PrismaService}=require('../src/prisma/prisma.service'),{observeHttp}=require('../src/observability/http'),{GlobalHttpExceptionFilter}=require('../src/common/filters/http-exception.filter');
const {attachAnalyticsSink}=require('../src/analytics/capture');
let app,base,reads=0,audits=0,dbFailure=false,auditFailure=false;
const tx={$queryRaw:async()=>{reads++;if(dbFailure)throw Error('private SQL secret');return[]},$executeRaw:async(strings)=>{if(strings.join('').includes('INSERT INTO "AuditLog"')){if(auditFailure)throw Error('private audit secret');audits++}return 1}};
class FixtureModule{}
nest.Module({controllers:[AnalyticsController,AnalyticsIngestController],providers:[AdminAuthGuard,AnalyticsReadGuard,{provide:AuthService,useValue:{getAuthenticatedAdminUser:async token=>{if(token==='reader')return{id:reader};if(token==='other')return{id:other};throw new nest.UnauthorizedException()}}},{provide:PrismaService,useValue:{$transaction:async fn=>fn(tx)}},{provide:AnalyticsDatabase,useValue:{queue:{status:()=>({queued:0,dropped:0,failures:0})},retentionFailed:false}}]})(FixtureModule);
before(async()=>{app=await NestFactory.create(FixtureModule,{logger:false});app.use(observeHttp);app.use('/internal/analytics',analyticsIngress);app.useGlobalFilters(new GlobalHttpExceptionFilter());await app.listen(0,'127.0.0.1');base=await app.getUrl()});
after(async()=>{await app?.close()});
const get=(suffix='',token)=>fetch(base+'/admin/analytics/users'+suffix,{headers:token?{Authorization:'Bearer '+token}:{}});
test('analytics HTTP requires verified admin AND explicit independent capability before DB',async()=>{
 const previous=reads;for(const[token,status]of[[undefined,401],['artist',401],['other',403]])assert.equal((await get('',token)).status,status);assert.equal(reads,previous);
});
test('analytics reads audit same transaction; malformed range rejected; outage is 503 without raw details',async()=>{
 assert.equal((await get('?unknown=private','reader')).status,400);
 const ok=await get('','reader');assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'private, no-store');assert.equal(audits,1);
 try{dbFailure=true;const fail=await get('','reader');assert.equal(fail.status,503);assert(!(await fail.text()).includes('private SQL'));dbFailure=false;auditFailure=true;assert.equal((await get('','reader')).status,503)}finally{dbFailure=false;auditFailure=false}
});
test('internal ingress authenticates before parsing; bounds JSON at 512 bytes; no PII forwarding',async()=>{
 const rows=[],detach=attachAnalyticsSink(row=>rows.push(row));
 const post=(body,authenticated=true)=>fetch(base+'/internal/analytics/page',{method:'POST',headers:{'content-type':'application/json',...(authenticated?{'x-artboard-analytics':process.env.ANALYTICS_INGEST_SECRET}:{})},body});
 try{assert.equal((await post('x'.repeat(700),false)).status,403);assert.equal((await post(JSON.stringify({x:'x'.repeat(600)}))).status,413);assert.equal((await post('{broken')).status,400);assert.equal((await post(JSON.stringify({id:reader,visitorId:reader,sessionId:reader,page:'artist',email:'private@example.invalid'}))).status,400);assert.equal((await post(JSON.stringify({id:reader,visitorId:reader,sessionId:reader,page:'artist'}))).status,202);assert.equal(rows.length,1);assert(!JSON.stringify(rows).includes('@'))}finally{detach()}
});
test('analytics reader rate is bounded independently at 30/minute',async()=>{
 const guard=new AnalyticsReadGuard(),context={switchToHttp:()=>({getRequest:()=>({adminUser:{id:reader}})})};for(let i=0;i<30;i++)assert.equal(guard.canActivate(context),true);assert.throws(()=>guard.canActivate(context),error=>error.getStatus()===429);
});
