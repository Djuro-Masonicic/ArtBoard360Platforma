'use strict';
// Offline only: mock SDK transport, mock Prisma writer; HTTP binds loopback only.
// Run twice: node <file> and node <file> --capture-off. Never load dotenv.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),http=require('node:http');
const capture=!process.argv.includes('--capture-off');
if(process.env.ARTBOARD_DEPLOYMENT_PROFILE!==undefined)throw Error('Run outside a deployment profile');
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://fixture.invalid',ADMIN_AUTH_SECRET:'offline-fixture',RESEND_API_KEY:'re_SYNTHETIC_ONLY',RESEND_FROM_EMAIL:'ArtBoard <sender@example.invalid>',ADMIN_NOTIFICATION_EMAIL:'admin@example.invalid',EMAIL_TEST_RECIPIENT:'',PAYMENT_TEST_COPY_EMAIL:'',OBSERVABILITY_ENABLED:String(capture),OBSERVABILITY_DB_ENABLED:String(capture),OBSERVABILITY_AUDIT_ENABLED:String(capture),OBSERVABILITY_ADMIN_ENABLED:'false',OBSERVABILITY_RETENTION_ENABLED:'false'});
global.fetch=async()=>{throw Error('External requests forbidden in mail privacy regression')};
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const {env}=require('../src/config/env'),{ResendMailService}=require('../src/mail/resend-mail.service');
const {attachErrorSink,safeNestLogger,safeEvent}=require('../src/observability/telemetry');
const {ObservationDatabase,audit}=require('../src/observability/database'),{requestContext}=require('../src/observability/request-context');
const {readRuntimePolicy}=require('../src/config/runtime-policy');
const nest=require('@nestjs/common'),{NestFactory}=require('@nestjs/core'),{GlobalHttpExceptionFilter}=require('../src/common/filters/http-exception.filter');
const {observeHttp}=require('../src/observability/http');
const id='10000000-0000-4000-8000-000000000001',now=new Date('2026-12-20T10:00:00Z');
const secrets=['buyer-private@example.invalid','cc-private@example.invalid','test-private@example.invalid','SYNTHETIC_PASSWORD_9274','SYNTHETIC_PROVIDER_TOKEN_7913','https://private.invalid/reset#SYNTHETIC_LINK_9284','SUBJECT_PRIVATE_1832','BODY_PRIVATE_6293','provider-private-id'];
const rawSecret=secrets.join(' ');
function fixture(handler=async()=>({data:{id:'provider-private-id'},error:null})){
 env.adminNotificationEmail='admin@example.invalid';env.emailTestRecipient=undefined;env.paymentTestCopyEmail=undefined;env.appEnv='staging';env.allsecureSandboxEnabled=true;env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';
 env.resendFromEmail='ArtBoard <sender@example.invalid>';env.resendNotificationsFromEmail=undefined;env.resendAccountsFromEmail=undefined;env.resendPaymentsFromEmail=undefined;
 const messages=[],mail=new ResendMailService();mail.client={emails:{send:async(body,options)=>{messages.push({body,options});return handler(body,options)}}};return{mail,messages};
}
const submission=mail=>mail.sendArtistSubmissionNotification({submissionId:id,fullName:'Synthetic Artist',email:secrets[0],biography:'Synthetic',disciplines:[],portfolioLinks:[],socialLinks:[],artworkUrls:[],submittedAt:now});
const input={mailType:'opportunity application',recipients:[secrets[0]],cc:[secrets[1]],subject:secrets[6],text:secrets[7]+' '+secrets[3],html:'<p>'+secrets[5]+'</p>',replyTo:secrets[0],idempotencyKey:'synthetic-only'};
async function inspect(action){
 await new Promise(resolve=>setImmediate(resolve)); // drain node:test reporting before intercepting application streams
 let output='',stderr='';const stdoutWrite=process.stdout.write,stderrWrite=process.stderr.write;const events=[],writes=[];
 const tx={$executeRaw:async(_strings,...values)=>{writes.push(values);return 1}};
 const db=new ObservationDatabase({$transaction:async fn=>fn(tx)});
 const detach=attachErrorSink(event=>{events.push(event);db.buffer.add(event)});
 process.stdout.write=function(chunk,_encoding,callback){output+=String(chunk);if(typeof _encoding==='function')_encoding();else callback?.();return true};
 process.stderr.write=function(chunk,_encoding,callback){stderr+=String(chunk);if(typeof _encoding==='function')_encoding();else callback?.();return true};
 let value;
 try{
  value=await requestContext.run({requestId:id,actorId:id,actorType:'ADMIN'},()=>action());
  await db.buffer.flush();
  await requestContext.run({requestId:id,actorId:id,actorType:'ADMIN'},()=>audit(tx,'logs.list',id,rawSecret,rawSecret));
 }finally{detach();await db.buffer.close();process.stdout.write=stdoutWrite;process.stderr.write=stderrWrite}
 const persisted=JSON.stringify(writes),diagnostics=output+stderr+JSON.stringify(events)+persisted;
 for(const secret of secrets)assert(!diagnostics.includes(secret),'Sensitive value in diagnostics/persistence');
 assert(!diagnostics.includes('admin@example.invalid'));assert(!diagnostics.includes('stack-private'));
 for(const event of events){assert(Buffer.byteLength(JSON.stringify(event))<4096);if(event.eventName.startsWith('email.'))assert(event.metadata.mailOperation);}
 if(capture){assert(writes.some(values=>values.includes('logs.list')));}
 else {assert.equal(events.length,0);assert.equal(writes.length,0);assert((output+stderr).includes('email.'));}
 return{value,events,writes,output,stderr};
}
test('administrative recipient configuration: one, multiple, trim, case-insensitive deduplication; no implicit destination',async()=>{
 for(const [configured,expected] of [['one@example.invalid',['one@example.invalid']],[' one@example.invalid , two@example.invalid ',['one@example.invalid','two@example.invalid']],['One@example.invalid,one@example.invalid,TWO@example.invalid,two@example.invalid',['One@example.invalid','TWO@example.invalid']]]){
  const{mail,messages}=fixture();env.adminNotificationEmail=configured;await inspect(()=>submission(mail));assert.deepEqual(messages[0].body.to,expected);
  assert(!JSON.stringify(messages[0].body.to).includes('gmail'));assert.equal(messages[0].body.cc,undefined);assert.equal(messages[0].body.bcc,undefined);
 }
});
test('missing and malformed admin configuration rejects before provider delivery, including contact notifications',async()=>{
 for(const configured of [undefined,'',' ','broken','one@example.invalid,','one@example.invalid,,two@example.invalid','Person <one@example.invalid>','one@example.invalid\r\nBcc: victim@example.invalid',Array(51).fill('one@example.invalid').join(',')]){
  const{mail,messages}=fixture();env.adminNotificationEmail=configured;
  await inspect(async()=>{await assert.rejects(submission(mail),error=>error.getStatus()===500&&error.message==='Administrative email recipients are not configured correctly. Set ADMIN_NOTIFICATION_EMAIL.');});assert.equal(messages.length,0);
 }
 const{mail,messages}=fixture();env.adminNotificationEmail=undefined;await inspect(async()=>{await assert.rejects(mail.sendContactMessage({fullName:'Fixture',email:secrets[0],topic:'support',message:'Synthetic',receivedAt:now,operationKey:id}));});assert.equal(messages.length,0);
});
test('customer credentials are delivered only to customer, without requiring admin config; sender groups and idempotency preserved',async()=>{
 const{mail,messages}=fixture();env.adminNotificationEmail=undefined;env.resendAccountsFromEmail='ArtBoard <accounts@example.invalid>';env.resendPaymentsFromEmail='ArtBoard <payments@example.invalid>';env.resendNotificationsFromEmail='ArtBoard <notifications@example.invalid>';
 await inspect(async()=>{
  await mail.sendArtistAccountSetupEmail({artistName:'Fixture',email:secrets[0],activationUrl:secrets[5],expiresAt:now});
  await mail.sendSubscriptionBillingNotice({email:secrets[0],invoiceId:id,amountCents:890,paid:true,suspended:false,attempts:1,nextRetryDate:null,idempotencyKey:'fixture-renewal'});
  env.adminNotificationEmail='admin@example.invalid';await submission(mail);
 });
 assert.deepEqual(messages.map(x=>x.body.from),['ArtBoard <accounts@example.invalid>','ArtBoard <payments@example.invalid>','ArtBoard <accounts@example.invalid>']);
 assert.deepEqual(messages[0].body.to,[secrets[0]]);assert(messages[0].body.text.includes(secrets[5])&&!messages[0].body.text.includes(secrets[3]));assert.equal(messages[1].options.idempotencyKey,'fixture-renewal');
 await inspect(()=>mail.sendContactMessage({fullName:'Fixture',email:secrets[0],topic:'support',message:'Synthetic',receivedAt:now,operationKey:id}));assert.equal(messages[3].body.from,'ArtBoard <notifications@example.invalid>');assert.deepEqual(messages[3].body.to,['admin@example.invalid']);
});
test('existing nonproduction TEST redirection and sandbox payment copy remain compatible but private in logs',async()=>{
 const{mail,messages}=fixture();env.emailTestRecipient=secrets[2];await inspect(()=>mail.sendWithLogging(input));assert.deepEqual(messages[0].body.to,[secrets[2]]);assert.equal(messages[0].body.cc,undefined);assert(messages[0].body.subject.includes(secrets[0]));
 env.paymentTestCopyEmail=secrets[1];await inspect(()=>mail.sendWithLogging({...input,paymentNotice:true}));assert.deepEqual(messages[1].body.to,[secrets[0]]);assert.equal(messages[1].body.bcc,undefined); // copy already in CC
 await inspect(()=>mail.sendWithLogging({...input,cc:undefined,paymentNotice:true}));assert.deepEqual(messages[2].body.bcc,[secrets[1]]);assert.equal(messages[2].options.idempotencyKey,'synthetic-only');
});
test('production refuses either TEST route; VPS runtime policy independently refuses both at startup',async()=>{
 for(const setting of ['emailTestRecipient','paymentTestCopyEmail']){
  const{mail,messages}=fixture();env.appEnv='production';env[setting]=secrets[2];await inspect(async()=>{await assert.rejects(mail.sendWithLogging(input));});assert.equal(messages.length,0);
 }
 for(const setting of ['EMAIL_TEST_RECIPIENT','PAYMENT_TEST_COPY_EMAIL'])assert.throws(()=>readRuntimePolicy({ARTBOARD_DEPLOYMENT_PROFILE:'vps',APP_ENV:'production',NODE_ENV:'production',ADMIN_AUTO_SEED:'false',VPS_RESOURCE_ACKNOWLEDGEMENT:'dedicated-production-resources',[setting]:'synthetic@example.invalid'}),/TEST email routing forbidden/);
});
test('missing provider key or base sender fails safely at the common boundary, even for account mail',async()=>{
 for(const missing of ['client','sender']){
  const{mail,messages}=fixture();if(missing==='client')mail.client=null;else env.resendFromEmail=undefined;
  const result=await inspect(async()=>{await assert.rejects(mail.sendArtistAccountSetupEmail({artistName:'Fixture',email:secrets[0],activationUrl:secrets[5],expiresAt:now}),error=>error.getStatus()===500&&error.message==='Email could not be accepted. Check email configuration and provider availability.');});
  assert.equal(messages.length,0);if(capture)assert(result.events.some(event=>event.errorCode==='EMAIL_CONFIGURATION'));
 }
});
test('sensitive and ordinary provider failures cannot escape into logs, persisted errors, audit or propagated exceptions',async()=>{
 const cases=[
  ()=>({error:{name:'validation_error',statusCode:422,message:rawSecret,body:rawSecret}}),
  ()=>({error:{name:'invalid_api_key',statusCode:401,message:rawSecret}}),
  ()=>({error:{name:'rate_limit_exceeded',statusCode:429,message:rawSecret}}),
  ()=>({error:{statusCode:503,message:rawSecret}}),
  ()=>{throw Object.assign(Error(rawSecret),{code:'ECONNRESET',stack:'stack-private '+rawSecret})},
  ()=>{throw new nest.InternalServerErrorException(rawSecret)},
  ()=>({data:{id:'bad '+rawSecret}}),
 ];
 for(const sensitive of [false,true])for(const handler of cases){
  const{mail}=fixture(handler);const observed=await inspect(async()=>{try{await mail.sendWithLogging({...input,sensitive});assert.fail('Expected failure')}catch(error){assert.equal(error.getStatus(),500);assert.equal(error.message,'Email could not be accepted. Check email configuration and provider availability.');assert.equal(error.cause,undefined);for(const secret of secrets)assert(!JSON.stringify(error.getResponse()).includes(secret));safeNestLogger.error(error);}});
  if(capture)assert(observed.events.some(event=>event.eventName==='email.failed'));assert(!observed.output.includes('email.accepted'));
 }
});
test('provider getters, serialization hooks, proxies and unsolicited response fields remain unobserved',async()=>{
 let called=0;
 const hostile={get name(){called++;throw Error(rawSecret)},get message(){called++;throw Error(rawSecret)},get stack(){called++;throw Error(rawSecret)},get cause(){called++;throw Error(rawSecret)},toJSON(){called++;throw Error(rawSecret)}};
 for(const handler of [()=>({error:hostile}),()=>({get error(){called++;throw Error(rawSecret)}}),()=>{throw new Proxy({},{getOwnPropertyDescriptor(){throw Error(rawSecret)}})}]){
  const{mail}=fixture(handler);await inspect(async()=>{await assert.rejects(mail.sendWithLogging(input));});
 }
 assert.equal(called,0);
 const{mail}=fixture(()=>({data:{id:'provider-private-id',secret:rawSecret},error:null,headers:{authorization:rawSecret},body:rawSecret}));
 const{value}=await inspect(()=>mail.sendWithLogging(input));assert.deepEqual(value,{data:{id:'provider-private-id'},error:null});
 assert(!JSON.stringify(value).includes(secrets[4]));
 const event=safeEvent('email.failed',{mailOperation:secrets[0],error:{code:secrets[4]}});assert.equal(event.metadata.mailOperation,undefined);assert.equal(event.errorCode,'UNKNOWN');
});
test('actual Nest HTTP error response and global exception diagnostics never expose a malicious SDK error',async()=>{
 const{mail}=fixture(()=>{throw Error(rawSecret)});
 class Controller{async send(){return mail.sendWithLogging({...input,sensitive:true})}}
 nest.Controller('fixture-mail')(Controller);nest.Post()(Controller.prototype,'send',Object.getOwnPropertyDescriptor(Controller.prototype,'send'));
 class Module{}nest.Module({controllers:[Controller]})(Module);
 await inspect(async()=>{
  const app=await NestFactory.create(Module,{logger:safeNestLogger});app.use(observeHttp);app.useGlobalFilters(new GlobalHttpExceptionFilter());
  try{
   await app.listen(0,'127.0.0.1');const port=app.getHttpServer().address().port;
   const response=await new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port,path:'/fixture-mail',method:'POST'},res=>{let body='';res.on('data',x=>body+=x);res.on('end',()=>resolve({status:res.statusCode,body}))});req.on('error',reject);req.end()});
   assert.equal(response.status,500);const body=JSON.parse(response.body);assert.equal(body.message,'Email could not be accepted. Check email configuration and provider availability.');for(const secret of secrets)assert(!response.body.includes(secret));
  }finally{await app.close()}
 });
});
