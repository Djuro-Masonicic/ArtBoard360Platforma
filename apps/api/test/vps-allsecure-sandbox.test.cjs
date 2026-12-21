'use strict';
// Synthetic configuration and mocked transports only. Never load dotenv/AppModule.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const compiled=process.env.ARTBOARD_COMPILED_TEST==='true';
if(!compiled)require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
require('reflect-metadata');
const base=compiled?'/app/apps/api/dist/src/':'../src/';
const policy=()=>({NODE_ENV:'production',APP_ENV:'production',ARTBOARD_DEPLOYMENT_PROFILE:'vps',
  VPS_RESOURCE_ACKNOWLEDGEMENT:'dedicated-production-resources',ADMIN_AUTO_SEED:'false',
  PROMOTION_WORKER_ENABLED:'false',PORTFOLIO_RECOVERY_WORKER_ENABLED:'false',BILLING_WORKER_ENABLED:'false',
  ALLSECURE_SANDBOX_ENABLED:'true',ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT:'sandbox-only-no-real-charges',PREMIUM_RECURRING_ENABLED:'true',
  ALLSECURE_API_ORIGIN:'https://asxgw.paymentsandbox.cloud',ALLSECURE_API_KEY:'synthetic-only',ALLSECURE_API_USERNAME:'synthetic-user',
  ALLSECURE_API_PASSWORD:'synthetic-password',ALLSECURE_SHARED_SECRET:'synthetic-shared-secret',
  DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',
  R2_BUCKET_NAME:'fixture-production-public',R2_PRIVATE_PDF_BUCKET_NAME:'fixture-production-private',R2_PUBLIC_URL:'https://media.example.invalid',
  WEB_ORIGIN:'https://site.example.invalid',SITE_BASE_URL:'https://site.example.invalid',ADMIN_AUTH_SECRET:'0123456789abcdef'.repeat(4)});
Object.assign(process.env,policy());
global.fetch=async()=>{throw Error('No real provider requests allowed')};
const {readRuntimePolicy}=require(base+'config/runtime-policy');
const {env}=require(base+'config/env');
const {allsecureSandboxPaymentsEnabled,oneTimePaymentsEnabled}=require(base+'config/payment-availability');
const {AllSecureGatewayService}=require(base+'modules/payments/allsecure-gateway.service');
const {AllSecureWebhookGuard}=require(base+'modules/payments/allsecure-webhook.guard');
const {PremiumBillingService}=require(base+'modules/payments/premium-billing.service');
const {PortfolioPaymentContextService}=require(base+'modules/portfolio-projects/portfolio-payment-context.service');
const {buildPaymentReceipt}=require(base+'modules/payments/payment-receipt');
const {createAllSecureSignature}=require(base+'modules/payments/allsecure-signature');
const audit={record:async()=>{},markSignature:()=>{},payload:v=>v,body:()=>({}),};

test('VPS explicit sandbox preserves production policy, all other initial workers stay off',()=>{
  const p=readRuntimePolicy(policy());assert.equal(p.vps,true);assert.equal(p.allsecureVpsSandboxEnabled,true);
  assert.equal(p.autoSeedAdmin,false);assert.equal(p.promotionWorkerEnabled,false);assert.equal(p.portfolioRecoveryWorkerEnabled,false);
  assert.equal(env.appEnv,'production');assert.equal(env.premiumRecurringEnabled,true);assert.equal(env.billingWorkerEnabled,false);
  assert.equal(allsecureSandboxPaymentsEnabled(),true);assert.equal(oneTimePaymentsEnabled(),true);
  new AllSecureGatewayService(audit).assertConfigured();
  new PremiumBillingService().enabled();
  const catalog=new PortfolioPaymentContextService().catalog();assert.equal(catalog.allsecureSandboxEnabled,true);assert.equal(catalog.checkoutAvailable,true);
  assert.equal(buildPaymentReceipt({result:'OK'},'synthetic-order','PAID',490,new Date(),'PORTFOLIO').sandbox,true);
});

test('missing/invalid acknowledgement and non-sandbox endpoints fail closed',()=>{
  for(const [key,values]of Object.entries({ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT:[undefined,'',' sandbox-only-no-real-charges','sandbox-only-no-real-charges ','live'],
    ALLSECURE_API_ORIGIN:['https://live.example.invalid','http://asxgw.paymentsandbox.cloud','https://asxgw.paymentsandbox.cloud/','https://asxgw.paymentsandbox.cloud.evil.invalid'],
    ALLSECURE_SANDBOX_ENABLED:['false',undefined],PREMIUM_RECURRING_ENABLED:[undefined,'yes'],ARTBOARD_DEPLOYMENT_PROFILE:[undefined,' vps','VPS']})){
    for(const value of values)assert.throws(()=>readRuntimePolicy({...policy(),[key]:value}),key);
  }
  const disabled={...policy(),ALLSECURE_SANDBOX_ENABLED:'false',PREMIUM_RECURRING_ENABLED:'false'};
  delete disabled.ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT;
  assert.equal(readRuntimePolicy(disabled).allsecureVpsSandboxEnabled,false);
  assert.throws(()=>readRuntimePolicy({...disabled,BILLING_WORKER_ENABLED:'true'}));
});

test('explicit sandbox never relaxes TEST routing, TLS profile, startup seeding or accelerated billing bans',()=>{
  for(const [key,value]of Object.entries({EMAIL_TEST_RECIPIENT:'fixture@example.invalid',PAYMENT_TEST_COPY_EMAIL:'fixture@example.invalid',
    ADMIN_AUTO_SEED:'true',ADMIN_SEED_PASSWORD:'synthetic',APP_ENV:'staging',NODE_ENV:'test',
    R2_BUCKET_NAME:'artboard-platform',R2_PRIVATE_PDF_BUCKET_NAME:'fixture-production-public',
    PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED:'true',PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE:'true'}))assert.throws(()=>readRuntimePolicy({...policy(),[key]:value}),key);
  assert.equal(readRuntimePolicy({...policy(),BILLING_WORKER_ENABLED:'true'}).allsecureVpsSandboxEnabled,true);
});

test('legacy TEST defaults need no new variable, production without the explicit exception stays disabled',()=>{
  assert.equal(readRuntimePolicy({NODE_ENV:'production',APP_ENV:'staging'}).allsecureVpsSandboxEnabled,false);
  const saved=env.runtimePolicy;
  try{env.runtimePolicy={...saved,allsecureVpsSandboxEnabled:false};
    assert.equal(allsecureSandboxPaymentsEnabled(),false);assert.equal(oneTimePaymentsEnabled(),false);
    assert.throws(()=>new AllSecureGatewayService(audit).assertConfigured());assert.throws(()=>new PremiumBillingService().enabled());
    env.appEnv='staging';assert.equal(allsecureSandboxPaymentsEnabled(),true);
  }finally{env.runtimePolicy=saved;env.appEnv='production';}
});

test('gateway refuses live origin and missing credentials even after startup',()=>{
  const gateway=new AllSecureGatewayService(audit);
  for(const key of ['allsecureApiUsername','allsecureApiPassword','allsecureApiKey','allsecureSharedSecret','allsecureApiOrigin']){
    const old=env[key];try{env[key]=undefined;assert.throws(()=>gateway.assertConfigured());}finally{env[key]=old;}
  }
  const old=env.allsecureApiOrigin;try{env.allsecureApiOrigin='https://live.example.invalid';assert.throws(()=>gateway.assertConfigured());}finally{env.allsecureApiOrigin=old;}
});

test('VPS sandbox accepts a signed callback; unsigned, altered and disabled callbacks fail',async()=>{
  const body=Buffer.from(JSON.stringify({result:'OK',merchantTransactionId:'00000000-0000-4000-8000-000000000001'}));
  const date=new Date().toUTCString(),contentType='application/json',requestUri='/payments/allsecure/webhook';
  const signature=createAllSecureSignature({method:'POST',requestUri,body,date,contentType,sharedSecret:env.allsecureSharedSecret});
  const request={method:'POST',originalUrl:requestUri,rawBody:body,body:JSON.parse(body),headers:{'content-type':contentType,'x-date':date,'x-signature':signature}};
  const context={switchToHttp:()=>({getRequest:()=>request})},guard=new AllSecureWebhookGuard(audit);
  assert.equal(await guard.canActivate(context),true);
  request.rawBody=Buffer.from('{}');await assert.rejects(()=>guard.canActivate(context),e=>e.getStatus()===401);
  request.rawBody=body;delete request.headers['x-signature'];await assert.rejects(()=>guard.canActivate(context),e=>e.getStatus()===401);
  const old=env.runtimePolicy;try{env.runtimePolicy={...old,allsecureVpsSandboxEnabled:false};await assert.rejects(()=>guard.canActivate(context),e=>e.getStatus()===503);}finally{env.runtimePolicy=old;}
});
