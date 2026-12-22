'use strict';
// Synthetic configuration, in-memory audit store and mocked provider only. No dotenv.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
require('reflect-metadata');
for(const k of Object.keys(process.env))if(/^(ARTBOARD_DEPLOYMENT_PROFILE|ALLSECURE_|PREMIUM_|BILLING_|EMAIL_TEST_|PAYMENT_TEST_|ADMIN_SEED_)/.test(k))delete process.env[k];
const config=()=>({NODE_ENV:'production',APP_ENV:'production',ARTBOARD_DEPLOYMENT_PROFILE:'vps',
  VPS_RESOURCE_ACKNOWLEDGEMENT:'dedicated-production-resources',ADMIN_AUTO_SEED:'false',
  PROMOTION_WORKER_ENABLED:'false',PORTFOLIO_RECOVERY_WORKER_ENABLED:'false',BILLING_WORKER_ENABLED:'false',
  ALLSECURE_LIVE_ENABLED:'true',ALLSECURE_PAYMENTS_ENABLED:'true',ALLSECURE_VPS_LIVE_ACKNOWLEDGEMENT:'live-real-charges',
  ALLSECURE_SANDBOX_ENABLED:'false',PREMIUM_RECURRING_ENABLED:'true',ALLSECURE_API_ORIGIN:'https://asxgw.com',
  ALLSECURE_API_KEY:'synthetic-only',ALLSECURE_API_USERNAME:'synthetic-user',ALLSECURE_API_PASSWORD:'synthetic-password',ALLSECURE_SHARED_SECRET:'synthetic-secret',
  ALLSECURE_CALLBACK_URL:'https://site.example.invalid/payments/allsecure/webhook',
  DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',
  R2_BUCKET_NAME:'fixture-public',R2_PRIVATE_PDF_BUCKET_NAME:'fixture-private',R2_PUBLIC_URL:'https://media.example.invalid',
  WEB_ORIGIN:'https://site.example.invalid',SITE_BASE_URL:'https://site.example.invalid',ADMIN_AUTH_SECRET:'0123456789abcdef'.repeat(4)});
Object.assign(process.env,config());
const {readRuntimePolicy}=require('../src/config/runtime-policy');
const {env}=require('../src/config/env');
const availability=require('../src/config/payment-availability');
const {AllSecureGatewayService}=require('../src/modules/payments/allsecure-gateway.service');
const {AllSecureWebhookGuard}=require('../src/modules/payments/allsecure-webhook.guard');
const {reservePaymentEnvironment,assertPaymentEnvironment,assertRegistrationEnvironment}=require('../src/modules/payments/allsecure-environment');
const {createAllSecureSignature}=require('../src/modules/payments/allsecure-signature');
const {canReviewSandboxRenewal,sandboxFirstRenewalsEnabled}=require('../src/modules/payments/premium-sandbox-review');
const {buildPaymentReceipt}=require('../src/modules/payments/payment-receipt');

test('LIVE is explicit VPS-only, keeps production protections and does not start workers',()=>{
  const p=readRuntimePolicy(config());assert.equal(p.allsecureLiveEnabled,true);assert.equal(p.allsecurePaymentsEnabled,true);
  assert.equal(p.promotionWorkerEnabled,false);assert.equal(p.portfolioRecoveryWorkerEnabled,false);assert.equal(p.autoSeedAdmin,false);
  assert.equal(env.billingWorkerEnabled,false);assert.equal(availability.allsecurePaymentsEnabled(),true);
  assert.equal(availability.allsecureSandboxPaymentsEnabled(),false);assert.equal(canReviewSandboxRenewal('synthetic@example.invalid'),false);
  assert.equal(sandboxFirstRenewalsEnabled(),false);assert.equal(buildPaymentReceipt({result:'OK'},'fixture','PAID',490,new Date(),'PORTFOLIO').sandbox,false);
});
test('invalid LIVE values, mixed modes, TEST flags, unsafe origins and missing credentials fail closed',()=>{
  const changes={ALLSECURE_LIVE_ENABLED:[' true','true ','TRUE','yes',''],ALLSECURE_PAYMENTS_ENABLED:[' true','TRUE',''],
    ALLSECURE_VPS_LIVE_ACKNOWLEDGEMENT:[undefined,'',' live-real-charges','live-real-charges '],
    ALLSECURE_SANDBOX_ENABLED:[undefined,'true'],ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT:['','sandbox-only-no-real-charges'],
    ALLSECURE_API_ORIGIN:['https://asxgw.com/','https://asxgw.com.evil.invalid','http://asxgw.com','https://asxgw.paymentsandbox.cloud'],
    ALLSECURE_CALLBACK_URL:['http://site.example.invalid/payments/allsecure/webhook','https://evil.invalid/payments/allsecure/webhook','https://site.example.invalid/other'],
    PREMIUM_RECURRING_ENABLED:[undefined,'yes'],BILLING_WORKER_ENABLED:[undefined,'yes'],
    ARTBOARD_DEPLOYMENT_PROFILE:[undefined,' vps','VPS'],APP_ENV:['test','staging'],NODE_ENV:['test'],
    EMAIL_TEST_RECIPIENT:['fixture@example.invalid'],PAYMENT_TEST_COPY_EMAIL:['fixture@example.invalid'],
    PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED:['true'],PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE:['true'],
    ALLSECURE_API_USERNAME:['',undefined],ALLSECURE_API_PASSWORD:['',undefined],ALLSECURE_API_KEY:['',undefined],ALLSECURE_SHARED_SECRET:['',undefined]};
  for(const [k,values]of Object.entries(changes))for(const v of values)assert.throws(()=>readRuntimePolicy({...config(),[k]:v}),k+':'+v);
  assert.equal(readRuntimePolicy({...config(),ALLSECURE_PAYMENTS_ENABLED:undefined}).allsecurePaymentsEnabled,false);
});
test('legacy unset TEST needs no new variables; credentials never implicitly enable LIVE',()=>{
  const p=readRuntimePolicy({NODE_ENV:'test',ALLSECURE_SANDBOX_ENABLED:'true'});
  assert.equal(p.allsecureLiveEnabled,false);assert.equal(p.allsecurePaymentsEnabled,true);
  assert.equal(readRuntimePolicy({NODE_ENV:'production',ALLSECURE_API_ORIGIN:'https://asxgw.com'}).allsecureLiveEnabled,false);
});
test('new attempts are bound atomically to their gateway mode; foreign or unmarked LIVE attempts fail',async()=>{
  let marker=null;
  const reader={allSecureLog:{create:async({data})=>{marker=data;},findFirst:async()=>marker}};
  await assert.rejects(()=>assertPaymentEnvironment(reader,'fixture'));
  await reservePaymentEnvironment(reader,'fixture');assert.equal(marker.sandbox,false);assert.deepEqual(marker.metadata,{merchantTransactionId:'fixture'});
  await assertPaymentEnvironment(reader,'fixture');marker.sandbox=true;await assert.rejects(()=>assertPaymentEnvironment(reader,'fixture'));
});
test('LIVE registration requires a verified paid Premium receipt belonging to the owner',async()=>{
  let receipt=null;
  const reader={allSecureLog:{findFirst:async({where})=>{assert.equal(where.artistAccountId,'owner');assert.equal(where.gatewayTransactionId,'initial-uuid');assert.equal(where.statusAfter,'PAID');return receipt;}}};
  await assert.rejects(()=>assertRegistrationEnvironment(reader,'owner','initial-uuid'));
  receipt={sandbox:true};await assert.rejects(()=>assertRegistrationEnvironment(reader,'owner','initial-uuid'));
  receipt={sandbox:false};await assertRegistrationEnvironment(reader,'owner','initial-uuid');
});
test('pause blocks SINGLE, INITIAL and RECURRING; authenticated STATUS and DEREGISTER still work',async()=>{
  const calls=[],original=global.fetch;
  const audit={run:f=>f(),assertEnvironment:async()=>{},setToken(){},rememberCredentials(){},record:async()=>{},safeUrl:()=>null,
    payload:v=>v,headers:()=>({}),body:()=>({}),text:v=>v};
  global.fetch=async(url,init)=>{const u=new URL(url);assert.equal(u.origin,'https://asxgw.com');calls.push({path:u.pathname,body:init.body&&JSON.parse(init.body)});return Response.json({success:true,uuid:'synthetic-uuid',returnType:'FINISHED'});};
  const gateway=new AllSecureGatewayService(audit),id='00000000-0000-4000-8000-000000000001';
  try{
    for(const transactionIndicator of ['SINGLE','INITIAL','RECURRING'])await gateway.debit({merchantTransactionId:id,transactionIndicator,amount:'8.90',currency:'EUR'});
    env.allsecurePaymentsEnabled=false;gateway.assertConfigured();assert.equal(availability.oneTimePaymentsEnabled(),false);
    for(const transactionIndicator of ['SINGLE','INITIAL','RECURRING'])await assert.rejects(()=>gateway.debit({merchantTransactionId:id,transactionIndicator}));
    assert.equal(calls.length,3);await gateway.status(id);await gateway.deregister({merchantTransactionId:id,referenceUuid:'synthetic-initial'});
    assert.equal(calls.length,5);assert.match(calls[3].path,/status/);assert.match(calls[4].path,/deregister$/);
    env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';assert.throws(()=>gateway.assertConfigured());
  }finally{global.fetch=original;env.allsecurePaymentsEnabled=true;env.allsecureApiOrigin='https://asxgw.com';}
});
test('paused LIVE still accepts only correctly signed webhooks',async()=>{
  env.allsecurePaymentsEnabled=false;
  try{
    const body=Buffer.from('{"result":"OK"}'),date=new Date().toUTCString(),contentType='application/json',requestUri='/payments/allsecure/webhook';
    const signature=createAllSecureSignature({method:'POST',requestUri,body,date,contentType,sharedSecret:env.allsecureSharedSecret});
    const req={method:'POST',originalUrl:requestUri,rawBody:body,headers:{'content-type':contentType,'x-date':date,'x-signature':signature}};
    const guard=new AllSecureWebhookGuard({record:async()=>{},markSignature(){},payload:v=>v,body:()=>({})});
    const ctx={switchToHttp:()=>({getRequest:()=>req})};assert.equal(await guard.canActivate(ctx),true);
    req.rawBody=Buffer.from('{}');await assert.rejects(()=>guard.canActivate(ctx),e=>e.getStatus()===401);
    delete req.headers['x-signature'];await assert.rejects(()=>guard.canActivate(ctx),e=>e.getStatus()===401);
  }finally{env.allsecurePaymentsEnabled=true;}
});
