// Real PostgreSQL/Nest/guards/signatures. No env files, bank, R2 or mail network.
const assert = require('node:assert/strict');
const { test, before, after, beforeEach } = require('node:test');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const url = new URL(process.env.ARTBOARD_BILLING_TEST_DATABASE_URL || 'postgresql://invalid/invalid');
assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.pathname, '/artboard_recurring_test');
Object.assign(process.env, { NODE_ENV:'test', APP_ENV:'test', DATABASE_URL:url.toString(), DIRECT_URL:url.toString(),
  R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',ADMIN_AUTH_SECRET:'isolated',
  ALLSECURE_SANDBOX_ENABLED:'true',PREMIUM_RECURRING_ENABLED:'true',BILLING_WORKER_ENABLED:'true',ALLSECURE_API_ORIGIN:'https://asxgw.paymentsandbox.cloud',
  ALLSECURE_API_USERNAME:'test-user',ALLSECURE_API_PASSWORD:'test-password',ALLSECURE_API_KEY:'test-key',ALLSECURE_SHARED_SECRET:'test-shared-secret',
  ALLSECURE_CALLBACK_URL:'https://callback.example.invalid/payments/allsecure/webhook',SITE_BASE_URL:'http://localhost:3000',WEB_ORIGIN:'http://localhost:3000',MOCK_PAYMENTS_ENABLED:'true' });
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true}); require('reflect-metadata');
const { Module, ValidationPipe, UnauthorizedException } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { PrismaService } = require('../src/prisma/prisma.service');
const { PremiumBillingService, BillingClock } = require('../src/modules/payments/premium-billing.service');
const { PremiumBillingController } = require('../src/modules/payments/premium-billing.controller');
const { PremiumCardService } = require('../src/modules/payments/premium-card.service');
const { PremiumCardController } = require('../src/modules/payments/premium-card.controller');
const { premiumCardSummary, premiumCardId, expiredCardRemovalKey } = require('../src/modules/payments/premium-card-registration');
const { PREMIUM_CARD_CONSENT_VERSION } = require('../src/modules/payments/premium-card-consent');
const { prepareSandboxDueTest } = require('../src/modules/payments/premium-sandbox-due-test');
const { AllSecureAuditService } = require('../src/modules/payments/allsecure-audit.service');
const { AllSecureAuditMiddleware } = require('../src/modules/payments/allsecure-audit.middleware');
const { AllSecureGatewayService } = require('../src/modules/payments/allsecure-gateway.service');
const { AllSecureWebhookService } = require('../src/modules/payments/allsecure-webhook.service');
const { AllSecureWebhookGuard } = require('../src/modules/payments/allsecure-webhook.guard');
const { AllSecureWebhookController } = require('../src/modules/payments/allsecure-webhook.controller');
const { createAllSecureSignature } = require('../src/modules/payments/allsecure-signature');
const { GuestProcessingGuard } = require('../src/modules/portfolio-projects/portfolio-commerce.controller');
const { ArtistAuthGuard } = require('../src/modules/auth/artist-auth.guard');
const { AuthService } = require('../src/modules/auth/auth.service');
const { env } = require('../src/config/env');
const calendar = require('../src/modules/payments/billing-calendar');
const { hasPremiumAccess, subscriptionQuotaWindow, subscriptionState } = require('../src/modules/artist-subscriptions/subscription-access');
const { PortfolioCommerceService } = require('../src/modules/portfolio-projects/portfolio-commerce.service');
const { promotionUsage } = require('../src/modules/promotions/promotion.access');
const originalFetch = global.fetch, sessions = new Map(), transactions = new Map();
let app, base, prisma, billing, cards, audit, clockDate, calls, statusCalls, failureCode, networkFailure, mailFailure, mails, onDebit, cardCalls, cardMode, onDeregister, debitReturnType;
before(async () => {
  prisma = new PrismaService(); await prisma.$connect(); audit = new AllSecureAuditService(prisma);
  billing = new PremiumBillingService(prisma,new AllSecureGatewayService(audit),audit,{now:()=>new Date(clockDate)}, {async sendSubscriptionBillingNotice(data) { if(mailFailure)throw Error('Synthetic mail failure'); mails.push(data); }});
  cards = new PremiumCardService(prisma,new AllSecureGatewayService(audit),audit,{now:()=>new Date(clockDate)});
  const webhook = new AllSecureWebhookService(prisma, {sendConfirmation(){throw Error('Unexpected one-time mail');}},audit,billing,cards);
  class TestApp {}
  Module({controllers:[PremiumBillingController,PremiumCardController,AllSecureWebhookController],providers:[{provide:PremiumBillingService,useValue:billing}, {provide:PremiumCardService,useValue:cards}, {provide:AllSecureWebhookService,useValue:webhook},
    {provide:AllSecureAuditService,useValue:audit},AllSecureAuditMiddleware,AllSecureWebhookGuard,ArtistAuthGuard,GuestProcessingGuard,
    {provide:AuthService,useValue:{getAuthenticatedArtistUser(token){if(!sessions.has(token))throw new UnauthorizedException();return sessions.get(token);}}}]})(TestApp);
  app = await NestFactory.create(TestApp,{logger:false,rawBody:true});
  const middleware=app.get(AllSecureAuditMiddleware);app.use('/payments/allsecure',middleware.use.bind(middleware));
  app.useGlobalPipes(new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true}));await app.listen(0,'127.0.0.1');base=await app.getUrl();
  global.fetch=async(input, init={})=>{
    const u=new URL(String(input));
    if(['https://asxgw.paymentsandbox.cloud','https://asxgw.com'].includes(u.origin)){
      if(init.method==='GET') {
        const id=u.pathname.split('/').pop();statusCalls.push(id);assert.equal(init.body,undefined);
        assert.equal(init.headers['X-Signature'],createAllSecureSignature({method:'GET',requestUri:u.pathname,body:'',contentType:init.headers['Content-Type'],date:init.headers.Date,sharedSecret:env.allsecureSharedSecret}));
        return Response.json(transactions.get(id) || {success:false,errorCode:8001});
      }
      const data=JSON.parse(init.body);const uuid=randomUUID();
      if(u.pathname.endsWith('/deregister')){
        cardCalls.push(data);assert.deepEqual(Object.keys(data).sort(),['merchantTransactionId','referenceUuid']);
        assert.equal(init.headers['X-Signature'],createAllSecureSignature({method:'POST',requestUri:u.pathname,body:init.body,contentType:init.headers['Content-Type'],date:init.headers.Date,sharedSecret:env.allsecureSharedSecret}));
        transactions.set(data.merchantTransactionId,{success:true,transactionStatus:cardMode==='failure'?'ERROR':cardMode==='success'?'SUCCESS':'PENDING',uuid,
          merchantTransactionId:data.merchantTransactionId,referenceUuid:data.referenceUuid,transactionType:'DEREGISTER',...(cardMode==='failure'?{errors:[{code:2003}]}:{})});
        if(onDeregister)await onDeregister(data,uuid);
        if(cardMode==='unknown')throw new TypeError('Synthetic deregister transport failure');
        if(cardMode==='malformed')return new Response('<html>invalid upstream reply</html>',{status:200});
        return Response.json({success:cardMode!=='failure',uuid,returnType:cardMode==='failure'?'ERROR':cardMode==='success'?'FINISHED':'PENDING',...(cardMode==='failure'?{errors:[{errorCode:2003}]}:{})});
      }
      assert(data.customer?.firstName && data.customer?.lastName && data.customer?.email,'Every debit must carry the buyer identity and email');
      calls.push(data);
      transactions.set(data.merchantTransactionId,{success:true,uuid,merchantTransactionId:data.merchantTransactionId,transactionType:'DEBIT',amount:data.amount,currency:'EUR',transactionStatus:failureCode?'ERROR':'SUCCESS',
        returnData:{type:'visa',firstSixDigits:'411111',lastFourDigits:'1111'},...(failureCode?{errors:[{code:failureCode}]}:{})});
      if(onDebit)await onDebit(data,uuid);
      if(networkFailure)throw new TypeError('Synthetic transport failure');
      return Response.json({success:!failureCode,uuid,returnType:debitReturnType??(failureCode?'ERROR':'FINISHED'),
        ...(debitReturnType==='REDIRECT'?{redirectUrl:'https://3ds.example.invalid/authenticate'}:{})});
    }
    assert.equal(u.hostname,'127.0.0.1','External access forbidden');return originalFetch(input,init);
  };
});
beforeEach(()=>{ clockDate='2026-12-01T11:38:00Z';calls=[];statusCalls=[];failureCode=null;networkFailure=false;mailFailure=false;mails=[];onDebit=null;cardCalls=[];cardMode='success';onDeregister=null;debitReturnType=null;
  env.allsecureLiveEnabled=false;env.allsecurePaymentsEnabled=true;env.runtimePolicy={...env.runtimePolicy,vps:false,allsecureLiveEnabled:false};
  env.premiumRecurringEnabled=true;env.billingWorkerEnabled=true;env.premiumSandboxFirstRenewalEnabled=false;env.premiumSandboxFirstRenewalImmediate=false;env.appEnv='test';env.allsecureSandboxEnabled=true;env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';app.get(GuestProcessingGuard).buckets.clear(); });
after(async()=>{global.fetch=originalFetch;await app?.close();await prisma?.$disconnect();});
async function artist(){const artist=await prisma.artist.create({data:{name:'Billing Test',slug:'billing-'+randomUUID()}});const a=await prisma.artistAccount.create({data:{artistId:artist.id,email:randomUUID()+'@example.invalid',name:'Billing Test'}});const token=randomUUID();sessions.set(token,{id:a.id});return {...a,token};}
async function request(a,path,body,method='POST'){
  const r=await fetch(base+path,{method,headers:{...(a?{Authorization:'Bearer '+a.token}:{}),'Content-Type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body??{})})});return {status:r.status,body:await r.json()};
}
async function intent(a,amountCents=890,key=randomUUID()){const r=await request(a,'/artist-subscriptions/billing/intents',{amountCents,operationKey:key,consent:true,cardStorageConsent:true});assert.equal(r.status,201,JSON.stringify(r));return r.body;}
const testBillingAddress={billingAddress1:'Ulica 1',billingCity:'Podgorica',billingPostcode:'81000',billingCountry:'ME'};
async function pay(a,id,customer={firstName:'Billing',lastName:'Test',...testBillingAddress}){return request(a,`/payments/allsecure/premium/attempts/${id}/debit`,{consent:true,cardStorageConsent:true,termsVersion:require('../src/config/payment-merchant.json').paymentTermsVersion,transactionToken:'synthetic-payment-js-token',customer});}
async function hook(id,result='OK',extra={},tamper=false){const stored=transactions.get(id);const data={...stored,result,...extra};delete data.success;delete data.transactionStatus;
  const body=JSON.stringify(data),date=new Date().toUTCString(),contentType='application/json';const signature=createAllSecureSignature({method:'POST',requestUri:'/payments/allsecure/webhook',body,date,contentType,sharedSecret:env.allsecureSharedSecret});
  const r=await fetch(base+'/payments/allsecure/webhook',{method:'POST',headers:{'Content-Type':contentType,Date:date,'X-Signature':tamper?'invalid':signature},body});return {status:r.status,body:await r.text()};}
async function activated(){const a=await artist(), i=await intent(a);assert.equal((await pay(a,i.id)).status,200);assert.equal((await hook(i.id)).status,200);return {...a,initial:i.id};}
async function sub(a){return prisma.artistSubscription.findUniqueOrThrow({where:{artistAccountId:a.id}});}
function useLiveFixture(){
  // The DB remains the disposable local TEST connection. Only provider policy changes.
  env.appEnv='production';env.allsecureSandboxEnabled=false;env.allsecureLiveEnabled=true;
  env.allsecureApiOrigin='https://asxgw.com';env.siteBaseUrl='https://site.example.invalid';env.webOrigins=['https://site.example.invalid'];
  env.runtimePolicy={...env.runtimePolicy,vps:true,allsecureLiveEnabled:true};
}
test('LIVE fixture: INITIAL -> monthly saved-card renewal -> pause -> Deregister, with immutable references',async()=>{
  useLiveFixture();const a=await activated();await clearDue(a);
  const initial=transactions.get(a.initial).uuid;
  assert.equal(calls[0].transactionIndicator,'INITIAL');assert.equal(calls[0].withRegister,true);
  clockDate='2027-01-01T17:31:00Z';calls=[];
  const report=await billing.runDue();assert.equal(report.processed,1);assert.equal(calls.length,1);
  assert.equal(calls[0].transactionIndicator,'RECURRING');assert.equal(calls[0].referenceUuid,initial);
  assert.equal(calls[0].withRegister,false);assert.equal(calls[0].amount,'8.90');
  const renewed=await sub(a);assert.equal(renewed.registeredTransactionId,initial);assert.equal(renewed.status,'ACTIVE');
  const receipts=await prisma.allSecureLog.findMany({where:{artistAccountId:a.id,operation:'PAYMENT_RECEIPT',stage:'VERIFIED'}});
  assert.equal(receipts.length,2);assert(receipts.every(r=>r.sandbox===false));
  env.allsecurePaymentsEnabled=false;
  const count=await prisma.subscriptionPaymentAttempt.count();await assert.rejects(()=>billing.runDue());
  assert.equal(await prisma.subscriptionPaymentAttempt.count(),count);
  assert.equal((await pay(a,a.initial)).status,503);
  const cards=app.get(PremiumCardService);
  const removed=await cards.remove(a.id,randomUUID(),premiumCardId(renewed),true);
  assert.equal(removed.status,'SUCCEEDED');assert.equal(cardCalls.length,1);assert.equal(cardCalls[0].referenceUuid,initial);
});
test('LIVE pause still settles an existing payment by status; no second debit',async()=>{
  useLiveFixture();const a=await artist(),i=await intent(a);assert.equal((await pay(a,i.id)).status,200);
  env.allsecurePaymentsEnabled=false;env.premiumRecurringEnabled=false;
  clockDate='2026-12-01T11:39:00Z';await billing.reconcile(i.id);
  assert.equal((await billing.getAttempt(a.id,i.id,false)).status,'PAID');assert.equal(calls.length,1);
  assert.equal((await hook(i.id)).status,200);assert.equal(calls.length,1);
});
test('LIVE refuses sandbox card registration before renewal reservation or Deregister',async()=>{
  const a=await activated();await clearDue(a);const s=await sub(a);useLiveFixture();
  clockDate='2027-01-01T17:31:00Z';calls=[];const count=await prisma.subscriptionPaymentAttempt.count();
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);
  assert.equal(await prisma.subscriptionPaymentAttempt.count(),count);
  await assert.rejects(()=>app.get(PremiumCardService).remove(a.id,randomUUID(),premiumCardId(s),true));assert.equal(cardCalls.length,0);
});
async function clearDue(except){ // Fixtures only: cancel older test renewals so each test counts its own calls.
  await prisma.artistSubscription.updateMany({where:{provider:'allsecure',artistAccountId:{not:except.id}},data:{cancelAtPeriodEnd:true}});
}
test('calendar: 18:30 local, DST and short months retain original anchor',()=>{
  assert.equal(calendar.atBillingTime('2027-01-01').toISOString(),'2027-01-01T17:30:00.000Z');assert.equal(calendar.atBillingTime('2027-07-01').toISOString(),'2027-07-01T16:30:00.000Z');
  assert.equal(calendar.nextMonth('2027-01-31',31),'2027-02-28');assert.equal(calendar.nextMonth('2027-02-28',31),'2027-03-31');assert.equal(calendar.nextMonth('2028-01-31',31),'2028-02-29');
});
test('auth, consent, owner spoof and invalid price fail without writes',async()=>{
  const a=await artist();const n=await prisma.subscriptionInvoice.count();
  assert.equal((await request(null,'/artist-subscriptions/billing/intents',{amountCents:890,operationKey:randomUUID(),consent:true})).status,401);
  for(const data of [{amountCents:1,consent:true},{amountCents:890,consent:false},{amountCents:890,consent:true,artistAccountId:a.id}])assert.equal((await request(a,'/artist-subscriptions/billing/intents',{operationKey:randomUUID(),...data})).status,400);
  assert.equal(await prisma.subscriptionInvoice.count(),n);assert.equal(calls.length,0);
});
test('intent is idempotent and private; price frozen before INITIAL debit',async()=>{
  const a=await artist(),b=await artist(),key=randomUUID(),i=await intent(a,1600,key);assert.equal((await intent(a,1600,key)).id,i.id);
  assert.equal((await request(b,`/artist-subscriptions/billing/attempts/${i.id}`,null,'GET')).status,404);assert.equal((await pay(b,i.id)).status,404);
  assert.equal((await pay(a,i.id)).status,200);assert.equal(calls[0].amount,'16.00');assert.equal(calls[0].transactionIndicator,'INITIAL');assert.equal(calls[0].withRegister,true);
  assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),false);assert.equal((await hook(i.id)).status,200);assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),true);
  const c=(await request(a,`/artist-subscriptions/billing/attempts/${i.id}/checkout-context`,null,'GET')).body;assert.equal(c.amountCents,1600);assert.equal(c.purchase.status,'PAID');assert.equal(c.purchase.receipt.transactionId,transactions.get(i.id).uuid);
});
test('LIVE CREATED 23 EUR checkout can select a new amount without debit; old invoice stays immutable',async()=>{
  useLiveFixture();const a=await artist(),key=randomUUID(),first=await intent(a,2300,key);
  const original=await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({where:{id:first.id},include:{invoice:true}});
  const detail=await billing.context(a.id,first.id);assert.equal(detail.amountCents,2300);assert.equal(detail.amountLocked,false);
  const {PortfolioPaymentContextService}=require('../src/modules/portfolio-projects/portfolio-payment-context.service');
  const owner=await new PortfolioPaymentContextService(prisma,new PortfolioCommerceService(prisma,{},{})).owner(a.id,'premium');
  assert.equal(owner.amountLocked,false);assert.equal(owner.purchase.id,first.id);assert.equal(owner.purchase.allsecureStarted,false);
  const replacementKey=randomUUID(),second=await intent(a,890,replacementKey);assert.notEqual(second.id,first.id);
  assert.equal((await intent(a,890,replacementKey)).id,second.id);assert.equal((await intent(a,890)).id,second.id);
  assert.equal((await billing.getAttempt(a.id,first.id,false)).status,'CANCELED');
  const old=await prisma.subscriptionInvoice.findUniqueOrThrow({where:{id:original.invoiceId}});
  assert.equal(old.amountCents,2300);assert.equal(old.status,'CANCELED');assert.equal(calls.length,0);
  assert.equal((await pay(a,first.id)).status,409);assert.equal(calls.length,0);
  assert.equal((await pay(a,second.id)).status,200);assert.equal(calls.length,1);assert.equal(calls[0].amount,'8.90');
  assert.equal((await pay(a,second.id)).status,409);assert.equal(calls.length,1);
  assert.equal((await billing.context(a.id,second.id)).amountLocked,true);
});

test('unresolved SUBMITTED/PENDING/UNKNOWN intents cannot change amount, even from another tab',async()=>{
  for(const status of ['SUBMITTED','PENDING','UNKNOWN']){
    const a=await artist(),i=await intent(a,2300);
    await prisma.subscriptionPaymentAttempt.update({where:{id:i.id},data:{status,submittedAt:new Date(clockDate)}});
    const invoices=await prisma.subscriptionInvoice.count({where:{subscription:{artistAccountId:a.id}}});
    const response=await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,operationKey:randomUUID(),consent:true,cardStorageConsent:true});
    assert.equal(response.status,409);assert.match(response.body.message,/razriješena/);
    assert.equal((await billing.context(a.id,i.id)).amountLocked,true);
    assert.equal(await prisma.subscriptionInvoice.count({where:{subscription:{artistAccountId:a.id}}}),invoices);
    assert.equal(calls.length,0);
  }
});

test('amount replacement racing debit serializes on the owner lock; only the winning attempt can charge',async()=>{
  for(let n=0;n<6;n++){
    app.get(GuestProcessingGuard).buckets.clear(); // Separate synthetic users share one loopback IP.
    const a=await artist(),first=await intent(a,2300);const before=calls.length;
    const [debit,replacement]=await Promise.all([pay(a,first.id),request(a,'/artist-subscriptions/billing/intents',{amountCents:1000,operationKey:randomUUID(),consent:true,cardStorageConsent:true})]);
    if(debit.status===200){assert.equal(replacement.status,409);assert.equal(calls[before].amount,'23.00');}
    else {assert.equal(debit.status,409);assert.equal(replacement.status,201);const results=await Promise.all([pay(a,replacement.body.id),pay(a,replacement.body.id)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(calls[before].amount,'10.00');}
    assert.equal(calls.length,before+1);
  }
});

test('CREATED recovery of a previously sent invoice keeps its original amount',async()=>{
  const a=await artist(),first=await intent(a,2300);failureCode=2009;await pay(a,first.id);await hook(first.id,'ERROR');failureCode=null;
  const retry=await intent(a,2300);assert.equal((await billing.context(a.id,retry.id)).amountLocked,true);
  assert.equal((await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,operationKey:randomUUID(),consent:true,cardStorageConsent:true})).status,409);
  assert.equal((await billing.getAttempt(a.id,retry.id,false)).status,'PENDING');assert.equal(calls.length,1);
});

test('forged amount, bad signature and wrong transaction never activate membership',async()=>{
  const a=await artist(),i=await intent(a);await pay(a,i.id);
  assert.equal((await hook(i.id,'OK',{},true)).status,401);assert.equal((await hook(i.id,'OK',{amount:'1.00'})).status,409);assert.equal((await hook(i.id,'OK',{uuid:randomUUID()})).status,409);
  assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),false);
});
test('parallel checkout and parallel duplicate webhooks produce one debit and one paid period',async()=>{
  const a=await artist(),i=await intent(a);const r=await Promise.all([pay(a,i.id),pay(a,i.id)]);assert.deepEqual(r.map(x=>x.status).sort(),[200,409]);assert.equal(calls.length,1);
  const h=await Promise.all([hook(i.id),hook(i.id)]);assert(h.every(x=>x.status===200));assert.equal(await prisma.subscriptionInvoice.count({where:{subscription:{artistAccountId:a.id},status:'PAID'}}),1);assert.equal(mails.length,1);
});

test('failed Premium status and notification share the exact verified attempt receipt, including reason and receipt time',async()=>{
  const a=await artist(),i=await intent(a);await pay(a,i.id);
  const result=await hook(i.id,'ERROR',{errors:[{code:'2006',message:'Insufficient funds'}],returnData:{type:'visa',lastFourDigits:'1111'},extraData:{authCode:'ABC12300'}});
  assert.equal(result.status,200);assert.equal(mails.length,1);
  const context=(await request(a,`/artist-subscriptions/billing/attempts/${i.id}/checkout-context`,null,'GET')).body;
  assert.equal(context.purchase.receipt.status,'FAILED');assert.equal(context.purchase.receipt.authorizationCode,null);
  assert.equal(context.purchase.receipt.responseCode,'2006');assert.equal(context.purchase.receipt.responseDescription,'Insufficient funds');
  assert.equal(context.purchase.receipt.receivedAt,new Date(clockDate).toISOString());
  assert.deepEqual(mails[0].receipt,context.purchase.receipt);
  await hook(i.id,'ERROR');assert.equal(mails.length,1);assert.equal(calls.length,1);
});

test('successful Premium receipt normalizes the auth suffix and appears identically in the notification',async()=>{
  const a=await artist(),i=await intent(a);await pay(a,i.id);
  await hook(i.id,'OK',{returnData:{type:'visa',lastFourDigits:'1111'},extraData:{authCode:'ABC12300'}});
  const context=(await request(a,`/artist-subscriptions/billing/attempts/${i.id}/checkout-context`,null,'GET')).body;
  assert.equal(context.purchase.receipt.authorizationCode,'ABC123');assert.equal(context.purchase.receipt.responseCode,'OK');
  assert.deepEqual(mails[0].receipt,context.purchase.receipt);
});
test('webhook arriving before debit response cannot be overwritten',async()=>{
  const a=await artist(),i=await intent(a);onDebit=async()=>{assert.equal((await hook(i.id)).status,200);};await pay(a,i.id);assert.equal((await billing.getAttempt(a.id,i.id,false)).status,'PAID');
});
test('3DS: no polling during debit; bare status ERROR stays pending until signed OK, with one activation and mail',async()=>{
  const a=await artist(),i=await intent(a);debitReturnType='REDIRECT';
  onDebit=async()=>{
    transactions.get(i.id).transactionStatus='ERROR';
    const during=await request(a,`/artist-subscriptions/billing/attempts/${i.id}`,null,'GET');
    assert.equal(during.body.status,'PENDING');assert.equal(statusCalls.length,0);assert.equal(mails.length,0);
  };
  const response=await pay(a,i.id);assert.equal(response.status,200);assert.equal(response.body.returnType,'REDIRECT');
  await billing.getAttempt(a.id,i.id);assert.equal(statusCalls.length,0,'Do not race the authentication redirect');
  for(let n=0;n<2;n++){
    clockDate=new Date(new Date(clockDate).getTime()+31000).toISOString();
    const pending=await billing.getAttempt(a.id,i.id);assert.equal(pending.status,'PENDING');assert.equal(pending.receipt,null);
    assert.equal(mails.length,0);assert.equal((await sub(a)).plan,'BASIC');
    const invoice=await prisma.subscriptionInvoice.findFirstOrThrow({where:{attempts:{some:{id:i.id}}}});
    assert.equal(invoice.status,'OPEN');assert.equal(invoice.notificationKey,null);assert.equal(invoice.nextAttemptDate,null);
  }
  assert.equal((await pay(a,i.id)).status,409);assert.equal(calls.length,1);
  assert.equal((await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,operationKey:randomUUID(),consent:true,cardStorageConsent:true})).status,409);
  assert.equal((await hook(i.id,'OK')).status,200);const paid=await billing.getAttempt(a.id,i.id);
  assert.equal(paid.status,'PAID');assert.equal(mails.length,1);assert.equal(mails[0].paid,true);assert.equal(mails[0].attemptKind,'INITIAL');
  const period=(await sub(a)).currentPeriodEnd.toISOString();
  assert.equal((await hook(i.id,'OK')).status,200);assert.equal(mails.length,1);assert.equal(calls.length,1);
  assert.equal((await sub(a)).currentPeriodEnd.toISOString(),period);
  assert.equal(await prisma.allSecureLog.count({where:{operation:'PAYMENT_RECEIPT',metadata:{path:['orderId'],equals:i.id}}}),1);
});
test('3DS: definitive signed decline is final, includes reason and does not activate or retry INITIAL',async()=>{
  const a=await artist(),i=await intent(a);debitReturnType='REDIRECT';await pay(a,i.id);
  assert.equal((await hook(i.id,'ERROR',{errors:[{code:2003,message:'Card declined'}]})).status,200);
  const failed=await billing.getAttempt(a.id,i.id);assert.equal(failed.status,'FAILED');assert.equal(failed.receipt.responseDescription,'Card declined');
  assert.equal(mails.length,1);assert.equal(mails[0].attemptKind,'INITIAL');assert.equal(mails[0].attempts,0);assert.equal(mails[0].nextRetryDate,null);
  assert.equal((await sub(a)).plan,'BASIC');assert.equal((await hook(i.id,'OK')).status,409);
  assert.equal((await hook(i.id,'ERROR')).status,200);assert.equal(mails.length,1);assert.equal(calls.length,1);
});
test('signed ERROR without a reason is final, whereas status ERROR without a reason never is',async()=>{
  const a=await artist(),i=await intent(a);await pay(a,i.id);transactions.get(i.id).transactionStatus='ERROR';
  assert.equal((await billing.getAttempt(a.id,i.id)).status,'PENDING');assert.equal(mails.length,0);
  assert.equal((await hook(i.id,'ERROR')).status,200);assert.equal((await billing.getAttempt(a.id,i.id)).status,'FAILED');
  assert.equal(mails.length,1);assert.equal(mails[0].paid,false);
});
test('structured status decline stays actionable; stale submitted attempts can recover without a new debit',async()=>{
  const a=await artist(),i=await intent(a);await pay(a,i.id);
  transactions.set(i.id,{...transactions.get(i.id),transactionStatus:'ERROR',errors:[{code:2003,message:'Card declined'}]});
  const failed=await billing.getAttempt(a.id,i.id);assert.equal(failed.status,'FAILED');assert.equal(failed.receipt.responseCode,'2003');assert.equal(mails.length,1);
  const b=await artist(),j=await intent(b);await pay(b,j.id);
  // Model a worker crash after sending debit but before binding its response.
  await prisma.subscriptionPaymentAttempt.update({where:{id:j.id},data:{status:'SUBMITTED',gatewayTransactionId:null,nextStatusCheckAt:null}});
  assert.equal((await billing.getAttempt(b.id,j.id)).status,'PENDING');
  clockDate=new Date(new Date(clockDate).getTime()+31000).toISOString();
  assert.equal((await billing.getAttempt(b.id,j.id)).status,'PAID');assert.equal(calls.length,2);
});
test('transport uncertainty blocks resubmit and status lookup safely recovers success',async()=>{
  const a=await artist(),i=await intent(a);networkFailure=true;assert.equal((await pay(a,i.id)).status,503);assert.equal((await pay(a,i.id)).status,409);assert.equal(calls.length,1);
  assert.equal((await request(a,`/artist-subscriptions/billing/attempts/${i.id}`,null,'GET')).body.status,'PAID');assert.equal(statusCalls.length,1);assert.equal(calls.length,1);
});
test('status not found stays unknown; neither worker nor manual retry blindly recharges',async()=>{
  const a=await artist(),i=await intent(a);networkFailure=true;await pay(a,i.id);transactions.delete(i.id);await billing.reconcile(i.id);
  assert.equal((await billing.getAttempt(a.id,i.id,false)).status,'PENDING');assert.equal((await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,operationKey:randomUUID(),consent:true,cardStorageConsent:true})).status,409);assert.equal(calls.length,1);
});
test('renewal at 18:30, parallel workers charge once with registered reference; duplicate settlement grants once',async()=>{
  const a=await activated();await clearDue(a);calls=[];clockDate='2027-01-01T17:29:00Z';assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);
  clockDate='2027-01-01T17:31:00Z';await Promise.all([billing.runDue(),billing.runDue()]);assert.equal(calls.length,1);const d=calls[0];assert.equal(d.transactionIndicator,'RECURRING');assert.equal(d.withRegister,false);assert.equal(d.referenceUuid,transactions.get(a.initial).uuid);
  const s=await sub(a);assert.equal(s.currentPeriodEnd.toISOString(),'2027-02-01T17:30:00.000Z');await hook(d.merchantTransactionId);assert.equal((await sub(a)).currentPeriodEnd.toISOString(),s.currentPeriodEnd.toISOString());
});
test('three insufficient-funds attempts on separate days suspend; grace never renews quota',async()=>{
  const a=await activated();await clearDue(a);const old=await sub(a);calls=[];failureCode=2006;
  for(const day of ['01','02','03']){
    clockDate=`2027-01-${day}T17:31:00Z`;await billing.runDue();await billing.runDue();assert.equal(calls.length,Number(day));
    const current=await sub(a);assert.equal(current.currentPeriodStart.toISOString(),old.currentPeriodStart.toISOString());
    if(day!=='03'){assert.equal(hasPremiumAccess(current,new Date(clockDate)),true);assert.equal(subscriptionQuotaWindow(current,new Date(clockDate)).start.toISOString(),old.currentPeriodStart.toISOString());}
  }
  const s=await sub(a);assert(s.suspendedAt);assert.equal(hasPremiumAccess(s,new Date(clockDate)),false);assert.equal(subscriptionState(s,new Date(clockDate)),'SUSPENDED');clockDate='2027-01-04T17:31:00Z';await billing.runDue();assert.equal(calls.length,3);
});
test('successful second retry renews quota once; first failure preserves paid period counters',async()=>{
  const a=await activated();await clearDue(a);const old=await sub(a);await prisma.portfolioQuotaPeriod.create({data:{artistAccountId:a.id,periodStart:old.currentPeriodStart,periodEnd:old.currentPeriodEnd,committed:4}});
  const commerce=new PortfolioCommerceService(prisma,{},{});failureCode=2006;clockDate='2027-01-01T17:31:00Z';await billing.runDue();assert.equal((await commerce.entitlement(a.id,prisma,new Date(clockDate))).used,4);
  failureCode=null;clockDate='2027-01-02T17:31:00Z';await billing.runDue();assert.equal((await commerce.entitlement(a.id,prisma,new Date(clockDate))).used,0);assert.equal((await promotionUsage(prisma,a.id,await sub(a),new Date(clockDate))).limit,10);
});
test('hard decline and missing error mapping stop automatic retries and offer explicit recovery',async()=>{
  const a=await activated();await clearDue(a);calls=[];failureCode=2009;clockDate='2027-01-01T17:31:00Z';await billing.runDue();assert.equal(calls.length,1);assert((await sub(a)).suspendedAt);
  clockDate='2027-01-02T17:31:00Z';await billing.runDue();assert.equal(calls.length,1);failureCode=null;const i=await intent(a);await pay(a,i.id);await hook(i.id);assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),true);assert.equal((await sub(a)).currentPeriodEnd.toISOString(),'2027-02-02T17:30:00.000Z');
});
test('cancellation stops automatic charge, keeps paid access; reactivation does not charge',async()=>{
  const a=await activated();await clearDue(a);calls=[];await billing.setRenewal(a.id,false);assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),true);await billing.setRenewal(a.id,true);assert.equal(calls.length,0);await billing.setRenewal(a.id,false);clockDate='2027-01-01T17:31:00Z';await billing.runDue();assert.equal(calls.length,0);assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),false);
});
test('next-period amount is validated, immutable on current invoice, used by worker',async()=>{
  const a=await activated();await clearDue(a);assert.equal((await request(a,'/artist-subscriptions/billing/amount',{amountCents:901})).status,400);
  await billing.changeAmount(a.id,1600);assert.equal((await sub(a)).monthlyAmountCents,890);calls=[];clockDate='2027-01-01T17:31:00Z';await billing.runDue();assert.equal(calls[0].amount,'16.00');assert.equal((await sub(a)).monthlyAmountCents,1600);assert.equal((await sub(a)).pendingAmountCents,null);
});
test('disabled worker, feature flag and actual production fail closed',async()=>{
  env.billingWorkerEnabled=false;await assert.rejects(()=>billing.runDue());env.billingWorkerEnabled=true;env.premiumRecurringEnabled=false;await assert.rejects(()=>billing.runDue());env.premiumRecurringEnabled=true;env.appEnv='production';await assert.rejects(()=>billing.runDue());assert.equal(calls.length,0);
});
test('mail error never rolls back payment; retry uses durable idempotency key',async()=>{
  const a=await artist(),i=await intent(a);await pay(a,i.id);mailFailure=true;assert.equal((await hook(i.id)).status,200);assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),true);assert.equal(mails.length,0);
  mailFailure=false;clockDate='2026-12-01T12:00:00Z';await hook(i.id);assert.equal(mails.length,1);assert(mails[0].idempotencyKey.includes('PAID'));
});
test('audit has Premium owner, invoice and attempt; secrets and registered reference never logged',async()=>{
  const a=await activated();const logs=await prisma.allSecureLog.findMany({where:{artistAccountId:a.id}});assert(logs.length>0);assert(logs.every(x=>x.product==='PREMIUM'));assert(logs.some(x=>x.metadata?.invoiceId));
  const text=JSON.stringify(logs);assert(!text.includes('synthetic-payment-js-token'));assert(!text.includes(env.allsecureSharedSecret));assert(!text.includes('referenceUuid'));
});
test('manual recovery racing with worker reserves exactly one outstanding attempt',async()=>{
  const a=await activated();await clearDue(a);calls=[];clockDate='2027-01-01T17:31:00Z';
  const r=await Promise.allSettled([billing.createIntent(a.id,890,randomUUID(),true,true),billing.runDue()]);
  const rows=await prisma.subscriptionPaymentAttempt.findMany({where:{invoice:{subscription:{artistAccountId:a.id}},kind:'RECURRING'}});
  assert(rows.length<=1);assert(calls.length<=1);
  assert(r.some(x=>x.status==='fulfilled'));
});
test('cancellation while renewal is in flight cannot be undone by its later settlement',async()=>{
  const a=await activated();await clearDue(a);clockDate='2027-01-01T17:31:00Z';onDebit=async()=>{await billing.setRenewal(a.id,false);};await billing.runDue();
  assert.equal((await sub(a)).cancelAtPeriodEnd,true);assert.equal((await sub(a)).status,'ACTIVE');calls=[];clockDate='2027-02-01T17:31:00Z';await billing.runDue();assert.equal(calls.length,0);
});
test('missed billing beyond grace requires explicit payment instead of charging old months',async()=>{
  const a=await activated();await clearDue(a);calls=[];clockDate='2027-02-10T17:31:00Z';await billing.runDue();assert.equal(calls.length,0);assert((await sub(a)).suspendedAt);
});
test('unresolved renewal is suspended when bounded grace expires, without another debit',async()=>{
  const a=await activated();await clearDue(a);calls=[];networkFailure=true;clockDate='2027-01-01T17:31:00Z';await billing.runDue();const id=calls[0].merchantTransactionId;transactions.delete(id);
  clockDate='2027-01-04T17:31:00Z';await billing.runDue();assert.equal(calls.length,1);assert((await sub(a)).suspendedAt);
  assert.equal((await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,consent:true,cardStorageConsent:true,operationKey:randomUUID()})).status,409);
});
test('database constraints prohibit a fourth automatic attempt and a second active attempt',async()=>{
  const a=await artist(),i=await intent(a);const attempt=await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({where:{id:i.id}});
  await assert.rejects(()=>prisma.subscriptionInvoice.update({where:{id:attempt.invoiceId},data:{automaticAttempts:4}}));
  await assert.rejects(()=>prisma.subscriptionPaymentAttempt.create({data:{invoiceId:attempt.invoiceId,kind:'INITIAL',operationKey:randomUUID(),attemptDate:calendar.dateLabel('2026-12-01')}}));
});
test('existing mock membership access and monthly quota behavior remain unchanged',()=>{
  const s={plan:'PLATINUM',status:'ACTIVE',provider:'mock',currentPeriodStart:new Date('2026-12-01T11:38:00Z'),currentPeriodEnd:new Date('2027-01-01T11:38:00Z')};
  assert.equal(hasPremiumAccess(s,new Date('2026-12-31T23:59:00Z')),true);assert.equal(hasPremiumAccess(s,new Date('2027-01-01T11:39:00Z')),false);
  assert.equal(subscriptionQuotaWindow(s,new Date('2026-12-15T12:00:00Z')).start.toISOString(),s.currentPeriodStart.toISOString());
});
test('failed INITIAL payment retains its invoice price when reopening checkout',async()=>{
  const a=await artist(),i=await intent(a,1600);failureCode=2009;await pay(a,i.id);await hook(i.id,'ERROR');
  const {PortfolioPaymentContextService}=require('../src/modules/portfolio-projects/portfolio-payment-context.service');
  const context=await new PortfolioPaymentContextService(prisma,new PortfolioCommerceService(prisma,{},{})).owner(a.id,'premium');
  assert.equal(context.amountCents,1600);assert.equal(context.amountLocked,true);assert.equal(context.purchase,null);assert.equal(context.checkoutAvailable,true);
  failureCode=null;const retry=await intent(a,context.amountCents);assert.notEqual(retry.id,i.id);await pay(a,retry.id);await hook(retry.id);
  assert.equal((await sub(a)).monthlyAmountCents,1600);assert.equal(await prisma.subscriptionInvoice.count({where:{subscription:{artistAccountId:a.id}}}),1);
});

test('mock and demo cannot overwrite a prepared bank payment, including concurrent activation',async()=>{
  const {MockPaymentsService}=require('../src/modules/portfolio-projects/mock-payments.service');
  const {ArtistSubscriptionsService}=require('../src/modules/artist-subscriptions/artist-subscriptions.service');
  const mock=new MockPaymentsService(prisma,new PortfolioCommerceService(prisma,{},{}),{}),demo=new ArtistSubscriptionsService(prisma,billing);
  const a=await artist(),i=await intent(a);const before=await sub(a);
  await assert.rejects(()=>mock.premium(a.id,randomUUID(),890,'success'));
  await assert.rejects(()=>demo.completeDemoCheckout(a.id,{paymentToken:'demo_card_approved'}));
  assert.equal((await sub(a)).provider,before.provider);assert.equal((await billing.getAttempt(a.id,i.id,false)).status,'PENDING');assert.equal(calls.length,0);
  const b=await artist();const results=await Promise.allSettled([billing.createIntent(b.id,890,randomUUID(),true,true),mock.premium(b.id,randomUUID(),890,'success')]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  const current=await sub(b),pending=await prisma.subscriptionPaymentAttempt.count({where:{invoice:{subscriptionId:current.id},status:'CREATED'}});
  assert.equal(current.provider==='mock'?pending:pending-1,0);
});

test('legacy remote subscriptions cannot be locally canceled or repriced as managed recurring',async()=>{
  const a=await activated();await prisma.artistSubscription.update({where:{artistAccountId:a.id},data:{providerSubscriptionId:'remote-plan-'+randomUUID()}});
  const before=await sub(a);await assert.rejects(()=>billing.setRenewal(a.id,false));await assert.rejects(()=>billing.changeAmount(a.id,1600));
  assert.equal((await sub(a)).cancelAtPeriodEnd,before.cancelAtPeriodEnd);assert.equal((await sub(a)).pendingAmountCents,before.pendingAmountCents);assert.equal(calls.length,1);
  await clearDue(a);calls=[];clockDate='2027-01-01T17:31:00Z';await billing.runDue();assert.equal(calls.length,0);
});

test('worker pagination processes more than one hundred due memberships without starving later rows',async()=>{
  await clearDue({id:randomUUID()});const accountIds=[];
  try {
    for(let n=0;n<105;n++){
      const a=await artist();accountIds.push(a.id);
      await prisma.artistSubscription.create({data:{artistAccountId:a.id,plan:'PLATINUM',status:'ACTIVE',provider:'allsecure',monthlyAmountCents:890,
        currentPeriodStart:new Date('2026-12-01T11:38:00Z'),currentPeriodEnd:calendar.atBillingTime('2027-01-01'),nextBillingDate:calendar.dateLabel('2027-01-01'),
        renewalAnchorDay:1,registeredTransactionId:randomUUID(),recurringConsentAt:new Date(clockDate),recurringConsentVersion:calendar.RECURRING_CONSENT_VERSION}});
    }
    calls=[];clockDate='2027-01-01T17:31:00Z';const result=await billing.runDue();assert.equal(result.processed,105);assert.equal(calls.length,105);
    assert.equal(await prisma.subscriptionInvoice.count({where:{subscription:{artistAccountId:{in:accountIds}},status:'PAID'}}),105);
  } finally {await prisma.artistSubscription.updateMany({where:{artistAccountId:{in:accountIds}},data:{cancelAtPeriodEnd:true}});}
});

test('actual Payments and subscription modules boot together with real DI on isolated database',async()=>{
  const {PrismaModule}=require('../src/prisma/prisma.module');
  const {ArtistSubscriptionsModule}=require('../src/modules/artist-subscriptions/artist-subscriptions.module');
  class FullModule {} Module({imports:[PrismaModule,ArtistSubscriptionsModule]})(FullModule);
  const full=await NestFactory.createApplicationContext(FullModule,{logger:false,abortOnError:false});
  try {
    assert(full.get(PremiumBillingService));assert(full.get(AllSecureWebhookService));assert(full.get(PremiumCardService));
    const {SubscriptionOverviewService}=require('../src/modules/artist-subscriptions/subscription-overview.service');
    const a=await activated(),s=await sub(a),overview=full.get(SubscriptionOverviewService);
    const before=await overview.get(a.id);assert.equal(before.billing.paymentMethod.first6,'411111');assert.equal(before.capabilities.canDeleteCard,true);
    assert(!JSON.stringify(before).includes(s.registeredTransactionId));
    await removeCard(a);const after=await overview.get(a.id);
    assert.equal(after.billing.paymentMethod,null);assert.equal(after.billing.cardRemoval.status,'SUCCEEDED');
    assert.equal(after.capabilities.canReactivate,false);assert.equal(after.capabilities.canChangeAmount,false);
    assert.equal(after.effectivePlan,before.effectivePlan);assert.equal(after.billing.accessUntil.toISOString(),before.billing.accessUntil.toISOString());
    assert.deepEqual(after.usage,before.usage);
  }
  finally {await full.close();}
});

async function reviewAccount(a, email='allsecureprovera@gmail.com') {
  const previous=await prisma.artistAccount.findUnique({where:{email},select:{id:true}});
  if(previous)await prisma.artistAccount.update({where:{id:previous.id},data:{email:randomUUID()+'@example.invalid'}});
  await prisma.artistAccount.update({where:{id:a.id},data:{email}});
  return a;
}
async function reviewActivated(email) {
  const a=await reviewAccount(await activated(),email);
  clockDate=new Date(new Date(clockDate).getTime()+60000).toISOString();calls=[];mails=[];
  return a;
}
const reviewPath='/artist-subscriptions/billing/sandbox-renewal';
const reviewBody=(operationKey=randomUUID(),amountCents=890,afterAttemptId)=>({operationKey,amountCents,consent:true,...(afterAttemptId?{afterAttemptId}:{})});

test('review renewal requires authenticated allowlisted account and confirmed INITIAL',async()=>{
  assert.equal((await request(null,reviewPath,reviewBody())).status,401);
  const ordinary=await activated();calls=[];
  assert.deepEqual((await request(ordinary,reviewPath,undefined,'GET')).body,{enabled:false});
  assert.equal((await request(ordinary,reviewPath,reviewBody())).status,403);
  const free=await reviewAccount(await artist());
  assert.equal((await request(free,reviewPath,undefined,'GET')).body.canRun,false);
  assert.equal((await request(free,reviewPath,reviewBody())).status,409);
  assert.equal(calls.length,0);
});

test('review renewal fails closed outside sandbox and rejects unconfirmed or spoofed payloads',async()=>{
  const a=await reviewActivated();const count=await prisma.subscriptionInvoice.count();
  for(const override of [{consent:false},{artistAccountId:randomUUID()},{operationKey:'not-a-uuid'}])
    assert.equal((await request(a,reviewPath,{...reviewBody(),...override})).status,400);
  for(const [key,value] of [['appEnv','production'],['allsecureSandboxEnabled',false],['premiumRecurringEnabled',false],['allsecureApiOrigin','https://live.example.invalid']]) {
    const before=env[key];env[key]=value;
    assert.deepEqual((await request(a,reviewPath,undefined,'GET')).body,{enabled:false});
    assert.equal((await request(a,reviewPath,reviewBody())).status,403);env[key]=before;
  }
  assert.equal(await prisma.subscriptionInvoice.count(),count);assert.equal(calls.length,0);
});

test('explicit internal test alias can review recurring only after INITIAL and never outside sandbox',async()=>{
  const a=await reviewAccount(await artist(),'djuromas+test@gmail.com');
  let view=await request(a,reviewPath,undefined,'GET');assert.equal(view.body.enabled,true);assert.equal(view.body.canRun,false);
  assert.equal((await request(a,reviewPath,reviewBody())).status,409);assert.equal(calls.length,0);
  const i=await intent(a);assert.equal((await pay(a,i.id)).status,200);assert.equal((await hook(i.id)).status,200);
  clockDate=new Date(new Date(clockDate).getTime()+60000).toISOString();calls=[];
  view=await request(a,reviewPath,undefined,'GET');assert.equal(view.body.canRun,true);
  for(const [key,value] of [['appEnv','production'],['allsecureApiOrigin','https://live.example.invalid']]){
    const original=env[key];env[key]=value;
    assert.deepEqual((await request(a,reviewPath,undefined,'GET')).body,{enabled:false});
    assert.equal((await request(a,reviewPath,reviewBody())).status,403);env[key]=original;
  }
  const renewal=await request(a,reviewPath,reviewBody());assert.equal(renewal.body.status,'PAID');assert.equal(calls.length,1);
  assert.equal(calls[0].transactionIndicator,'RECURRING');assert.equal(calls[0].transactionToken,undefined);
  assert.equal((await request(a,reviewPath,reviewBody())).body.id,renewal.body.id);assert.equal(calls.length,1);
});

test('review renewal submits true RECURRING before billing time with existing reference and settles normally',async()=>{
  const a=await reviewActivated();const before=await sub(a),initial=await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({where:{id:a.initial},include:{invoice:true}});
  env.billingWorkerEnabled=false;
  const view=await request(a,reviewPath,undefined,'GET');assert.equal(view.body.canRun,true);assert.equal(view.body.amountCents,890);
  const r=await request(a,reviewPath,reviewBody());assert.equal(r.status,201);assert.equal(r.body.status,'PAID');assert.equal(calls.length,1);
  assert.equal(calls[0].transactionIndicator,'RECURRING');assert.equal(calls[0].withRegister,false);assert.equal(calls[0].referenceUuid,before.registeredTransactionId);assert.equal(calls[0].transactionToken,undefined);
  assert.equal(calls[0].amount,'8.90');assert.equal(calls[0].currency,'EUR');assert.equal(mails.length,1);
  const after=await sub(a);assert.equal(after.currentPeriodStart.toISOString(),new Date(clockDate).toISOString());assert(hasPremiumAccess(after,new Date(clockDate)));
  assert.equal((await prisma.subscriptionInvoice.findUniqueOrThrow({where:{id:initial.invoiceId}})).periodStart.toISOString(),initial.invoice.periodStart.toISOString());
  const detail=await request(a,`/artist-subscriptions/billing/attempts/${r.body.id}`,undefined,'GET');assert.equal(detail.body.receipt.status,'PAID');
  const logs=await prisma.allSecureLog.findMany({where:{artistAccountId:a.id,operation:'PREMIUM_SANDBOX_RENEWAL'}});assert.equal(logs.length,1);
});

test('review renewal concurrent clicks, new keys and page reload never submit another debit',async()=>{
  const a=await reviewActivated(),key=randomUUID();
  const results=await Promise.all([request(a,reviewPath,reviewBody(key)),request(a,reviewPath,reviewBody(key))]);
  results.push(await request(a,reviewPath,reviewBody()));
  assert(results.every(r=>r.status===201));assert.equal(new Set(results.map(r=>r.body.id)).size,1);assert.equal(calls.length,1);
  const reloaded=await request(a,reviewPath,undefined,'GET');assert.equal(reloaded.body.canRun,true);assert.equal(reloaded.body.attempt.status,'PAID');
  const again=await request(a,reviewPath,reviewBody());assert.equal(again.body.id,results[0].body.id);assert.equal(calls.length,1);
});

test('review renewal rejects canceled membership, changed price and cross-account operation key',async()=>{
  const a=await reviewActivated();await billing.setRenewal(a.id,false);
  assert.equal((await request(a,reviewPath,reviewBody())).status,409);await billing.setRenewal(a.id,true);
  await billing.changeAmount(a.id,1600);assert.equal((await request(a,reviewPath,reviewBody())).status,409);assert.equal(calls.length,0);
  const key=randomUUID(),paid=await request(a,reviewPath,reviewBody(key,1600));assert.equal(paid.body.status,'PAID');assert.equal(calls[0].amount,'16.00');
  const b=await reviewActivated('allprovera@gmail.com');
  assert.equal((await request(b,reviewPath,reviewBody(key,1600))).status,409);assert.equal(calls.length,0);
});

test('review renewal unknown transport result and decline stay durable without resubmission',async()=>{
  const a=await reviewActivated();networkFailure=true;
  const first=await request(a,reviewPath,reviewBody());assert.equal(first.body.status,'PENDING');transactions.delete(first.body.id);
  assert.equal((await request(a,reviewPath,reviewBody())).body.id,first.body.id);assert.equal(calls.length,1);
  assert.equal((await request(a,reviewPath,undefined,'GET')).body.attempt.status,'PENDING');assert.equal(calls.length,1);
  networkFailure=false;const b=await reviewActivated('allprovera@gmail.com');failureCode=2009;
  const declined=await request(b,reviewPath,reviewBody());assert.equal(declined.body.status,'FAILED');assert((await sub(b)).suspendedAt);
  assert.equal((await request(b,reviewPath,reviewBody())).body.id,declined.body.id);assert.equal(calls.length,1);
});

const removalPath='/artist-subscriptions/billing/card-removals';
async function savedCard(a){return premiumCardSummary(prisma,await sub(a));}
async function removeCard(a,key=randomUUID(),cardId){const s=await sub(a);return request(a,removalPath,{operationKey:key,cardId:cardId??premiumCardId(s),consent:true});}
async function removalRecord(key){return prisma.subscriptionCardRemoval.findUniqueOrThrow({where:{operationKey:key}});}

test('Premium card registration needs a separate explicit consent on preparation and on debit',async()=>{
  const a=await artist(),before=await prisma.subscriptionInvoice.count();
  for(const consent of [undefined,false]){
    const result=await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,operationKey:randomUUID(),consent:true,...(consent===undefined?{}:{cardStorageConsent:consent})});
    assert.equal(result.status,400);assert.equal(calls.length,0);
  }
  assert.equal(await prisma.subscriptionInvoice.count(),before);
  const i=await intent(a);const initial=await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({where:{id:i.id}});
  assert.equal(initial.cardStorageConsentVersion,PREMIUM_CARD_CONSENT_VERSION);assert(initial.cardStorageConsentAt);
  const path=`/payments/allsecure/premium/attempts/${i.id}/debit`,body={consent:true,termsVersion:require('../src/config/payment-merchant.json').paymentTermsVersion,transactionToken:'synthetic-payment-js-token'};
  assert.equal((await request(a,path,body)).status,400);assert.equal((await request(a,path,{...body,cardStorageConsent:false})).status,400);assert.equal(calls.length,0);
  // A checkout prepared before this update still needs fresh card-storage consent.
  await prisma.subscriptionPaymentAttempt.update({where:{id:i.id},data:{cardStorageConsentAt:null,cardStorageConsentVersion:null}});
  assert.equal((await pay(a,i.id)).status,200);const charged=await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({where:{id:i.id}});
  assert.equal(charged.cardStorageConsentVersion,PREMIUM_CARD_CONSENT_VERSION);assert(charged.cardStorageConsentAt);assert.equal(calls.length,1);
});

test('saved-card summary reads the current INITIAL receipt and never exposes the reusable reference',async()=>{
  const a=await activated(),s=await sub(a),view=await savedCard(a);
  assert.equal(view.paymentMethod.brand,'visa');assert.equal(view.paymentMethod.first6,'411111');assert.equal(view.paymentMethod.last4,'1111');assert.match(view.paymentMethod.id,/^[a-f0-9]{64}$/);
  assert.equal(view.canDeleteCard,true);assert.equal(view.cardRemoval,null);
  assert(!JSON.stringify(view).includes(s.registeredTransactionId));assert(!JSON.stringify(view).includes('synthetic-payment-js-token'));
});

test('removal endpoints reject missing auth, forged owner/reference, missing consent and a stale card',async()=>{
  const a=await activated(),b=await activated(),body={operationKey:randomUUID(),cardId:premiumCardId(await sub(a)),consent:true};
  assert.equal((await request(null,removalPath,body)).status,401);
  for(const invalid of [{...body,consent:false},{...body,referenceUuid:(await sub(a)).registeredTransactionId},{...body,artistAccountId:a.id}])assert.equal((await request(a,removalPath,invalid)).status,400);
  assert.equal((await request(b,removalPath,body)).status,409);assert.equal((await removeCard(a,randomUUID(),'0'.repeat(64))).status,409);
  assert.equal(cardCalls.length,0);assert.equal((await sub(a)).cancelAtPeriodEnd,false);
});

test('Deregister succeeds once, preserves the paid period/quotas, and blocks all recurring reuse paths',async()=>{
  const a=await reviewAccount(await activated()),before=await sub(a),window=subscriptionQuotaWindow(before,new Date(clockDate));
  const key=randomUUID(),result=await removeCard(a,key);assert.equal(result.status,201);assert.equal(result.body.status,'SUCCEEDED');assert(result.body.confirmedAt);
  assert.equal(cardCalls.length,1);assert.equal(cardCalls[0].referenceUuid,before.registeredTransactionId);assert.equal(cardCalls[0].amount,undefined);
  const after=await sub(a);assert.equal(after.cancelAtPeriodEnd,true);assert.equal(after.currentPeriodStart.getTime(),before.currentPeriodStart.getTime());assert.equal(after.currentPeriodEnd.getTime(),before.currentPeriodEnd.getTime());
  assert(hasPremiumAccess(after,new Date(clockDate)));assert.deepEqual(subscriptionQuotaWindow(after,new Date(clockDate)),window);
  const view=await savedCard(a);assert.equal(view.paymentMethod,null);assert.equal(view.cardRemoval.status,'SUCCEEDED');assert.equal(view.canDeleteCard,false);
  await assert.rejects(()=>billing.setRenewal(a.id,true),e=>e.getStatus()===409);await assert.rejects(()=>billing.changeAmount(a.id,1600),e=>e.getStatus()===409);
  assert.equal((await request(a,reviewPath,reviewBody())).status,409);
  assert.equal((await request(a,removalPath+'/'+key,null,'GET')).body.status,'SUCCEEDED');
  const foreign=await artist();assert.equal((await request(foreign,removalPath+'/'+key,null,'GET')).status,404);
  // Defense in depth: even an independent stale flag write cannot charge this card.
  await prisma.artistSubscription.update({where:{id:after.id},data:{cancelAtPeriodEnd:false}});await clearDue(a);clockDate='2027-01-01T17:31:00Z';calls=[];
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);assert.equal(cardCalls.length,1);
});

test('parallel deletion requests and new operation keys collapse to a single remote removal',async()=>{
  const a=await activated(),key=randomUUID();
  const results=await Promise.all([removeCard(a,key),removeCard(a,key)]);
  results.push(await removeCard(a));
  assert(results.every(r=>r.status===201));assert.equal(new Set(results.map(r=>r.body.id)).size,1);assert.equal(cardCalls.length,1);
  const b=await activated();assert.equal((await removeCard(b,key)).status,404);assert.equal(cardCalls.length,1);
});

test('unknown Deregister result remains visible as pending, stops renewals, and is never automatically resubmitted',async()=>{
  const a=await activated();cardMode='unknown';const key=randomUUID(),r=await removeCard(a,key);
  assert.equal(r.body.status,'UNKNOWN');assert.equal(r.body.confirmedAt,null);assert.equal((await sub(a)).cancelAtPeriodEnd,true);
  const view=await savedCard(a);assert.equal(view.paymentMethod.last4,'1111');assert.equal(view.blocked,true);assert.equal(view.canDeleteCard,false);
  assert.equal((await removeCard(a,key)).body.id,key);assert.equal((await removeCard(a)).body.id,key);assert.equal(cardCalls.length,1);
  await assert.rejects(()=>billing.setRenewal(a.id,true),e=>e.getStatus()===409);
  clockDate='2027-01-02T17:31:00Z';assert.equal((await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,operationKey:randomUUID(),consent:true,cardStorageConsent:true})).status,409);
  const op=await removalRecord(key);transactions.delete(op.id);
  assert.equal((await request(a,removalPath+'/'+key,null,'GET')).body.status,'UNKNOWN');assert.equal(cardCalls.length,1);
});

test('authenticated status lookup can confirm a delayed deletion without another Deregister',async()=>{
  const a=await activated();cardMode='pending';const r=await removeCard(a),op=await removalRecord(r.body.id);
  assert.equal(r.body.status,'PENDING');transactions.set(op.id,{...transactions.get(op.id),transactionStatus:'SUCCESS'});
  const status=await request(a,removalPath+'/'+r.body.id,null,'GET');assert.equal(status.body.status,'SUCCEEDED');assert.equal(cardCalls.length,1);assert.equal((await savedCard(a)).paymentMethod,null);
});

test('a foreign or DEBIT status response cannot confirm a card deletion',async()=>{
  const a=await activated();cardMode='pending';const r=await removeCard(a),op=await removalRecord(r.body.id),valid=transactions.get(op.id);
  for(const wrong of [{...valid,transactionType:'DEBIT'},{...valid,merchantTransactionId:randomUUID()},{...valid,referenceUuid:'wrong-reference'},{...valid,uuid:'foreign-gateway-id'}]){
    transactions.set(op.id,{...wrong,transactionStatus:'SUCCESS'});clockDate=new Date(new Date(clockDate).getTime()+31000).toISOString();
    assert.equal((await request(a,removalPath+'/'+r.body.id,null,'GET')).body.status,'PENDING');
  }
  assert((await savedCard(a)).paymentMethod);assert.equal(cardCalls.length,1);
});

test('signed Deregister callbacks require the exact operation/card and never enter the payment settlement flow',async()=>{
  const a=await activated();cardMode='pending';const r=await removeCard(a),op=await removalRecord(r.body.id);
  assert.equal((await hook(op.id,'OK',{},true)).status,401);
  assert.equal((await hook(op.id,'OK',{referenceUuid:'foreign-reference'})).status,409);
  assert.equal((await hook(op.id,'OK',{uuid:'foreign-gateway-id'})).status,409);
  assert.equal((await hook(op.id)).status,200);assert.equal((await hook(op.id)).status,200);
  assert.equal((await removalRecord(r.body.id)).status,'SUCCEEDED');assert.equal(await prisma.subscriptionInvoice.count({where:{subscription:{artistAccountId:a.id},status:'PAID'}}),1);
  assert.equal(mails.length,1);assert.equal(cardCalls.length,1);
});

test('explicit failed removal can be retried only with a new confirmed operation key',async()=>{
  const a=await activated();cardMode='failure';const first=await removeCard(a);assert.equal(first.body.status,'FAILED');assert.equal(first.body.errorCode,2003);
  assert((await savedCard(a)).paymentMethod);assert.equal((await savedCard(a)).canDeleteCard,true);assert.equal((await sub(a)).cancelAtPeriodEnd,true);
  assert.equal((await removeCard(a,first.body.id)).body.status,'FAILED');assert.equal(cardCalls.length,1);
  cardMode='success';const second=await removeCard(a);assert.equal(second.body.status,'SUCCEEDED');assert.notEqual(second.body.id,first.body.id);assert.equal(cardCalls.length,2);
});

test('malformed gateway reply is uncertain; a verified callback wins a lost synchronous response',async()=>{
  const a=await activated();cardMode='malformed';const first=await removeCard(a);assert.equal(first.body.status,'UNKNOWN');assert((await savedCard(a)).paymentMethod);
  const b=await activated();cardMode='unknown';onDeregister=async(data)=>assert.equal((await hook(data.merchantTransactionId)).status,200);
  const second=await removeCard(b);assert.equal(second.body.status,'SUCCEEDED');assert.equal(second.body.errorCode,null);assert.equal((await savedCard(b)).paymentMethod,null);
});

test('in-flight charges block deletion, while expired subscriptions can still remove a saved card',async()=>{
  const a=await activated(),s=await sub(a);await clearDue(a);clockDate='2027-01-01T17:31:00Z';networkFailure=true;await billing.runDue();
  assert.equal((await removeCard(a)).status,409);assert.equal(cardCalls.length,0);
  networkFailure=false;const b=await activated();clockDate='2027-03-02T17:31:00Z';
  assert.equal(hasPremiumAccess(await sub(b),new Date(clockDate)),false);assert.equal((await removeCard(b)).body.status,'SUCCEEDED');
});

test('each new confirmed sandbox renewal uses the latest attempt as its basis; parallel and stale requests do not charge twice',async()=>{
  const a=await reviewActivated('djuromas+test@gmail.com');
  assert.equal((await request(a,reviewPath,reviewBody(undefined,890,randomUUID()))).status,409);assert.equal(calls.length,0);
  const first=await request(a,reviewPath,reviewBody());assert.equal(first.body.status,'PAID');
  clockDate=new Date(new Date(clockDate).getTime()+1000).toISOString();
  const key=randomUUID(),secondBody=reviewBody(key,890,first.body.id);
  const second=await Promise.all([request(a,reviewPath,secondBody),request(a,reviewPath,reviewBody(undefined,890,first.body.id))]);
  assert(second.every(r=>r.status===201));assert.equal(new Set(second.map(r=>r.body.id)).size,1);assert.notEqual(second[0].body.id,first.body.id);assert.equal(calls.length,2);
  assert.equal((await request(a,reviewPath,secondBody)).body.id,second[0].body.id);
  assert.equal((await request(a,reviewPath,reviewBody())).body.id,second[0].body.id);assert.equal(calls.length,2);
  const view=await request(a,reviewPath,undefined,'GET');assert.equal(view.body.canRun,true);assert.equal(view.body.attempt.id,second[0].body.id);
  clockDate=new Date(new Date(clockDate).getTime()+1000).toISOString();
  const third=await request(a,reviewPath,reviewBody(undefined,890,view.body.attempt.id));assert.equal(third.body.status,'PAID');assert.equal(calls.length,3);
  assert(calls.every(c=>c.transactionIndicator==='RECURRING'&&c.withRegister===false&&!c.transactionToken));
  assert.equal(new Set(calls.map(c=>c.referenceUuid)).size,1);
  app.get(GuestProcessingGuard).buckets.clear();
  await billing.setRenewal(a.id,false);assert.equal((await request(a,reviewPath,reviewBody(undefined,890,third.body.id))).status,409);
  await billing.setRenewal(a.id,true);await removeCard(a);
  assert.equal((await request(a,reviewPath,reviewBody(undefined,890,third.body.id))).status,409);assert.equal(calls.length,3);
});

test('an uncertain or failed repeated sandbox renewal cannot enable another debit',async()=>{
  const a=await reviewActivated(),first=await request(a,reviewPath,reviewBody());
  clockDate=new Date(new Date(clockDate).getTime()+1000).toISOString();networkFailure=true;
  const pending=await request(a,reviewPath,reviewBody(undefined,890,first.body.id));assert.equal(pending.body.status,'PENDING');transactions.delete(pending.body.id);
  assert.equal((await request(a,reviewPath,reviewBody(undefined,890,first.body.id))).body.id,pending.body.id);
  assert.equal((await request(a,reviewPath,reviewBody(undefined,890,pending.body.id))).status,409);
  assert.equal((await request(a,reviewPath,undefined,'GET')).body.canRun,false);assert.equal(calls.length,2);
  app.get(GuestProcessingGuard).buckets.clear();
  networkFailure=false;const b=await reviewActivated('allprovera@gmail.com');const paid=await request(b,reviewPath,reviewBody());
  clockDate=new Date(new Date(clockDate).getTime()+1000).toISOString();failureCode=2009;
  const declined=await request(b,reviewPath,reviewBody(undefined,890,paid.body.id));assert.equal(declined.body.status,'FAILED');
  assert.equal((await request(b,reviewPath,undefined,'GET')).body.canRun,false);
  assert.equal((await request(b,reviewPath,reviewBody(undefined,890,declined.body.id))).status,409);
});

const dashboardPayments=owner=>new (require('../src/modules/artist-dashboard/artist-dashboard.service').ArtistDashboardService)(prisma,null,null,null,null).payments(owner,1);
test('dashboard history combines INITIAL, RECURRING and one-off purchases, excludes foreign/unpaid rows, and links Premium details',async()=>{
  const a=await reviewActivated(),foreign=await activated();
  await request(a,reviewPath,reviewBody());const before=await sub(a);
  const purchase=await prisma.portfolioPurchase.create({data:{artistAccountId:a.id,product:'GENERATOR_PACK',status:'PAID',amountCents:490,currency:'EUR',snapshot:{test:true},snapshotHash:'0'.repeat(64),paidAt:new Date(clockDate)}});
  await prisma.portfolioPurchase.create({data:{artistAccountId:a.id,product:'PORTFOLIO',status:'PENDING',amountCents:490,currency:'EUR',snapshot:{test:true},snapshotHash:'0'.repeat(64)}});
  const result=await dashboardPayments(a.id);assert.equal(result.meta.total,3);assert.equal(result.items.length,3);
  const premium=result.items.filter(p=>p.product==='PREMIUM');assert.equal(premium.length,2);assert.deepEqual(new Set(premium.map(p=>p.paymentKind)),new Set(['INITIAL','RECURRING']));
  assert(premium.every(p=>/^\/pretplata\/placanje\?proizvod=premium&narudzbina=/.test(p.detailsUrl)&&p.receiptUrl===null));
  assert.equal(result.items.find(p=>p.id===purchase.id).detailsUrl,null);assert.equal((await dashboardPayments(foreign.id)).meta.total,1);
  assert(!JSON.stringify(result).includes(before.registeredTransactionId));
  await removeCard(a);assert.equal((await dashboardPayments(a.id)).meta.total,3);
});

test('mixed payment history paginates globally with a stable ordering and no duplicate invoice for multiple attempts',async()=>{
  const a=await artist(),s=await prisma.artistSubscription.create({data:{artistAccountId:a.id}});
  const expected=[];
  for(let n=0;n<24;n++){
    const time=new Date(Date.UTC(2026,10,1,0,n));
    const p=await prisma.portfolioPurchase.create({data:{artistAccountId:a.id,product:'CV',status:'PAID',amountCents:490,currency:'EUR',snapshot:{test:true},snapshotHash:'0'.repeat(64),paidAt:time}});
    const i=await prisma.subscriptionInvoice.create({data:{subscriptionId:s.id,periodStart:time,periodEnd:new Date(Date.UTC(2026,11,1,0,n)),dueDate:time,amountCents:890,status:'PAID',paidAt:time}});
    expected.push({id:p.id,time:time.getTime()},{id:i.id,time:time.getTime()});
  }
  expected.sort((a,b)=>b.time-a.time||b.id.localeCompare(a.id));
  const service=new (require('../src/modules/artist-dashboard/artist-dashboard.service').ArtistDashboardService)(prisma,null,null,null,null);
  const pages=await Promise.all([1,2,3].map(page=>service.payments(a.id,page)));
  assert(pages.every(p=>p.meta.total===48&&p.meta.totalPages===3));
  assert.deepEqual(pages.flatMap(p=>p.items.map(i=>i.id)),expected.map(i=>i.id));
  assert.equal((await service.payments(a.id,4)).items.length,0);
});

async function prepareDueFixture(){
  const a=await reviewActivated('djuromas+test@gmail.com');await clearDue(a);
  // All rows belong to this guarded disposable database. Other scenarios leave
  // fake unknown attempts; remove those from this test's global worker queue.
  await prisma.subscriptionPaymentAttempt.updateMany({where:{invoice:{subscription:{artistAccountId:{not:a.id}}},status:{in:['SUBMITTED','PENDING','UNKNOWN']}},data:{status:'ABANDONED'}});
  clockDate='2026-12-01T17:31:00Z';calls=[];return {...a,email:'djuromas+test@gmail.com'};
}
test('sandbox due preparation previews without changes and rejects ordinary or production accounts',async()=>{
  const a=await prepareDueFixture(),before=await sub(a),logs=await prisma.allSecureLog.count({where:{artistAccountId:a.id}});
  const preview=await prepareSandboxDueTest(prisma,a.email,{now:new Date(clockDate)});
  assert.equal(preview.applied,false);assert.equal(preview.readyToRunNow,true);assert.equal(preview.dueAt,'2026-12-01T17:30:00.000Z');assert.equal(preview.amountCents,890);
  assert.deepEqual(await sub(a),before);assert.equal(await prisma.allSecureLog.count({where:{artistAccountId:a.id}}),logs);assert.equal(calls.length,0);
  await assert.rejects(()=>prepareSandboxDueTest(prisma,'ordinary@example.invalid',{now:new Date(clockDate),apply:true,saveBackup:async()=>{throw Error('Must not write');}}),/SANDBOX_REVIEW_ACCOUNT_REQUIRED/);
  env.appEnv='production';try{await assert.rejects(()=>prepareSandboxDueTest(prisma,a.email,{now:new Date(clockDate)}),/SANDBOX_REVIEW_ACCOUNT_REQUIRED/);}finally{env.appEnv='test';}
});

test('preparing one due test preserves invoice history and backup, then the actual worker charges exactly once',async()=>{
  const a=await prepareDueFixture(),before=await sub(a),invoices=await prisma.subscriptionInvoice.findMany({where:{subscriptionId:before.id}});
  const snapshots=[];
  const prepared=await prepareSandboxDueTest(prisma,a.email,{now:new Date(clockDate),apply:true,saveBackup:async backup=>{snapshots.push(backup);}});
  assert.equal(prepared.applied,true);assert.equal(snapshots.length,1);assert.equal(snapshots[0].before.currentPeriodEnd,before.currentPeriodEnd.toISOString());
  assert(!JSON.stringify(snapshots).includes(before.registeredTransactionId));
  assert.deepEqual(await prisma.subscriptionInvoice.findMany({where:{subscriptionId:before.id}}),invoices);
  const due=await sub(a);assert.equal(due.currentPeriodEnd.toISOString(),'2026-12-01T17:30:00.000Z');assert.equal(due.currentPeriodStart.toISOString(),'2026-11-01T17:30:00.000Z');assert.equal(calls.length,0);
  const again=await prepareSandboxDueTest(prisma,a.email,{now:new Date(clockDate),apply:true,saveBackup:async backup=>{snapshots.push(backup);}});
  assert.equal(again.alreadyDue,true);assert.equal(again.applied,false);assert.equal(snapshots.length,1);
  assert.equal(await prisma.allSecureLog.count({where:{artistAccountId:a.id,operation:'PREMIUM_SANDBOX_TEST',stage:'DUE_PREPARED'}}),1);
  assert.equal((await billing.runDue()).processed,1);assert.equal(calls.length,1);assert.equal(calls[0].transactionIndicator,'RECURRING');assert.equal(calls[0].referenceUuid,before.registeredTransactionId);
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,1);
  await assert.rejects(()=>prepareSandboxDueTest(prisma,a.email,{now:new Date(clockDate),apply:true,saveBackup:async()=>{}}),/TODAYS_BILLING_TEST_ALREADY_EXISTS/);
});

test('due preparation refuses a failed backup, before billing time, other due accounts and an unfinished charge',async()=>{
  const a=await prepareDueFixture(),before=await sub(a);
  await assert.rejects(()=>prepareSandboxDueTest(prisma,a.email,{now:new Date('2026-12-01T12:00:00Z'),apply:true,saveBackup:async()=>{}}),/PREPARATION_AVAILABLE_AFTER_1830/);
  await assert.rejects(()=>prepareSandboxDueTest(prisma,a.email,{now:new Date(clockDate),apply:true,saveBackup:async()=>{throw Error('Synthetic backup failure');}}),/Synthetic backup failure/);
  assert.deepEqual(await sub(a),before);assert.equal(calls.length,0);
  const b=await activated();await prisma.artistSubscription.update({where:{artistAccountId:b.id},data:{nextBillingDate:calendar.dateLabel('2026-12-01')}});
  await assert.rejects(()=>prepareSandboxDueTest(prisma,a.email,{now:new Date(clockDate),apply:true,saveBackup:async()=>{}}),/OTHER_BILLING_WORK_REQUIRES_REVIEW/);
  await prisma.artistSubscription.update({where:{artistAccountId:b.id},data:{cancelAtPeriodEnd:true}});
  const i=await prisma.subscriptionInvoice.findFirstOrThrow({where:{subscriptionId:before.id}});
  await prisma.subscriptionPaymentAttempt.create({data:{invoiceId:i.id,kind:'RECURRING',status:'UNKNOWN',operationKey:randomUUID(),attemptDate:calendar.dateLabel('2026-12-01')}});
  await assert.rejects(()=>prepareSandboxDueTest(prisma,a.email,{now:new Date(clockDate),apply:true,saveBackup:async()=>{}}),/UNFINISHED_BILLING_MUST_BE_RESOLVED/);
  assert.deepEqual(await sub(a),before);assert.equal(calls.length,1); // Only the foreign fixture's INITIAL.
});

async function firstRenewalFixture(email='allprovera@gmail.com') {
  const a=await reviewActivated(email);await clearDue(a);calls=[];mails=[];
  env.premiumSandboxFirstRenewalEnabled=true;
  return a;
}

test('accelerated first renewal is opt-in and sandbox-only; ordinary Premium accounts qualify without gaining manual review access',async()=>{
  const a=await firstRenewalFixture();clockDate='2026-12-01T12:08:00Z';
  const before=await sub(a);
  env.premiumSandboxFirstRenewalEnabled=false;
  assert.deepEqual(await billing.sandboxFirstRenewalReadiness(),{enabled:false,delayMinutes:30,due:0});
  assert.equal((await billing.runDue()).processed,0);
  env.premiumSandboxFirstRenewalEnabled=true;
  env.allsecureApiOrigin='https://live.example.invalid';assert.equal((await billing.sandboxFirstRenewalReadiness()).enabled,false);
  assert.equal((await billing.runDue()).processed,0);
  env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';env.appEnv='production';
  assert.equal((await billing.sandboxFirstRenewalReadiness()).enabled,false);await assert.rejects(()=>billing.runDue());
  env.appEnv='test';env.billingWorkerEnabled=false;assert.equal((await billing.sandboxFirstRenewalReadiness()).enabled,false);
  env.billingWorkerEnabled=true;
  await prisma.artistAccount.update({where:{id:a.id},data:{email:randomUUID()+'@ordinary.invalid'}});
  assert.equal(calls.length,0);assert.deepEqual(await sub(a),before);
  assert.equal((await request(a,reviewPath,undefined,'GET')).body.enabled,false);
  assert.equal((await request(a,reviewPath,reviewBody())).status,403);
  assert.equal((await billing.sandboxFirstRenewalReadiness()).due,1);
  assert.equal((await billing.runDue()).firstRenewalsProcessed,1);assert.equal(calls.length,1);
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,1);
});

test('thirty-minute readiness is read-only; parallel workers charge once before 18:30 and later ticks do not repeat it',async()=>{
  const a=await firstRenewalFixture('djuromas@gmail.com'),before=await sub(a);
  clockDate='2026-12-01T12:07:59Z';assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);
  clockDate='2026-12-01T12:08:00Z';
  const invoiceCount=await prisma.subscriptionInvoice.count({where:{subscriptionId:before.id}});
  assert.deepEqual(await billing.sandboxFirstRenewalReadiness(),{enabled:true,delayMinutes:30,due:1});
  assert.equal(await prisma.subscriptionInvoice.count({where:{subscriptionId:before.id}}),invoiceCount);
  assert.deepEqual(await sub(a),before);assert.equal(calls.length,0);
  const results=await Promise.all([billing.runDue(),billing.runDue()]);
  assert.equal(results.reduce((n,r)=>n+r.firstRenewalsProcessed,0),1);assert.equal(calls.length,1);
  assert.equal(calls[0].referenceUuid,before.registeredTransactionId);assert.equal(calls[0].transactionIndicator,'RECURRING');assert.equal(calls[0].withRegister,false);
  const next=await sub(a);assert.equal(next.currentPeriodEnd.toISOString(),'2027-01-01T17:30:00.000Z');
  assert.equal(await prisma.allSecureLog.count({where:{artistAccountId:a.id,operation:'PREMIUM_SANDBOX_FIRST_RENEWAL',stage:'RESERVED'}}),1);
  assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);
  for(const time of ['2026-12-01T12:38:00Z','2026-12-01T17:38:00Z','2026-12-02T12:38:00Z']){
    clockDate=time;assert.equal((await billing.runDue()).processed,0);
  }
  assert.equal(calls.length,1);assert.equal((await dashboardPayments(a.id)).meta.total,2);
  clockDate='2027-01-01T17:31:00Z';
  const monthly=await billing.runDue();assert.equal(monthly.firstRenewalsProcessed,0);assert.equal(monthly.processed,1);
  assert.equal(calls.length,2);assert.equal((await sub(a)).currentPeriodEnd.toISOString(),'2027-02-01T17:30:00.000Z');
});

test('cancelled subscription and removed card cannot receive an accelerated renewal',async()=>{
  const a=await firstRenewalFixture();clockDate='2026-12-01T12:08:00Z';await billing.setRenewal(a.id,false);
  assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);assert.equal((await billing.runDue()).processed,0);
  await billing.setRenewal(a.id,true);assert.equal((await billing.sandboxFirstRenewalReadiness()).due,1);
  await removeCard(a);assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);
});

test('an uncertain accelerated attempt is reconciled without sending another debit',async()=>{
  await firstRenewalFixture();clockDate='2026-12-01T12:08:00Z';networkFailure=true;
  assert.equal((await billing.runDue()).firstRenewalsProcessed,1);assert.equal(calls.length,1);
  const id=calls[0].merchantTransactionId;transactions.delete(id);
  clockDate='2026-12-01T12:38:00Z';assert.equal((await billing.runDue()).firstRenewalsProcessed,0);assert.equal(calls.length,1);
  assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);
});

test('a failed accelerated attempt is not repeated on the next scheduler ticks',async()=>{
  await firstRenewalFixture();clockDate='2026-12-01T12:08:00Z';failureCode=2006;
  assert.equal((await billing.runDue()).firstRenewalsProcessed,1);assert.equal(calls.length,1);
  clockDate='2026-12-01T12:38:00Z';assert.equal((await billing.runDue()).processed,0);
  clockDate='2026-12-02T17:38:00Z';assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,1);
});

test('a manual recurring test consumes the accelerated slot and a new INITIAL gets its own slot',async()=>{
  const a=await firstRenewalFixture();await request(a,reviewPath,reviewBody());
  clockDate='2026-12-01T12:08:00Z';assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,1);
  clockDate='2027-02-02T11:38:00Z';const i=await intent(a);assert.equal((await pay(a,i.id)).status,200);assert.equal((await hook(i.id)).status,200);
  calls=[];clockDate='2027-02-02T12:08:00Z';assert.equal((await billing.sandboxFirstRenewalReadiness()).due,1);
  assert.equal((await billing.runDue()).firstRenewalsProcessed,1);assert.equal(calls.length,1);
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,1);
});

test('a manual first renewal racing the scheduler shares one debit and invoice',async()=>{
  const a=await firstRenewalFixture();clockDate='2026-12-01T12:08:00Z';
  const results=await Promise.all([billing.runDue(),request(a,reviewPath,reviewBody())]);
  assert.equal(results[1].status,201);assert.equal(calls.length,1);
  assert.equal((await dashboardPayments(a.id)).meta.total,2);
  assert.equal((await billing.runDue()).firstRenewalsProcessed,0);assert.equal(calls.length,1);
});

test('first-renewal readiness pages through more than one hundred ordinary Premium accounts without reserving a debit',async()=>{
  await clearDue({id:randomUUID()});env.premiumSandboxFirstRenewalEnabled=true;
  const accountIds=[];clockDate='2026-12-01T12:08:00Z';
  try{
    for(let n=0;n<101;n++){
      const a=await artist(),reference=randomUUID();accountIds.push(a.id);
      await prisma.artistSubscription.create({data:{artistAccountId:a.id,plan:'PLATINUM',status:'ACTIVE',provider:'allsecure',monthlyAmountCents:890,
        currentPeriodStart:new Date('2026-12-01T11:38:00Z'),currentPeriodEnd:calendar.atBillingTime('2027-01-01'),nextBillingDate:calendar.dateLabel('2027-01-01'),
        renewalAnchorDay:1,registeredTransactionId:reference,recurringConsentAt:new Date('2026-12-01T11:38:00Z'),recurringConsentVersion:calendar.RECURRING_CONSENT_VERSION,
        invoices:{create:{amountCents:890,status:'PAID',paidAt:new Date('2026-12-01T11:38:00Z'),periodStart:new Date('2026-12-01T11:38:00Z'),
          periodEnd:calendar.atBillingTime('2027-01-01'),dueDate:calendar.dateLabel('2026-12-01'),attempts:{create:{kind:'INITIAL',status:'SUCCEEDED',operationKey:randomUUID(),
            gatewayTransactionId:reference,attemptDate:calendar.dateLabel('2026-12-01'),settledAt:new Date('2026-12-01T11:38:00Z')}}}}}});
    }
    calls=[];const before=await prisma.subscriptionPaymentAttempt.count();
    assert.equal((await billing.sandboxFirstRenewalReadiness()).due,101);
    assert.equal(await prisma.subscriptionPaymentAttempt.count(),before);assert.equal(calls.length,0);
  }finally{await prisma.artistSubscription.updateMany({where:{artistAccountId:{in:accountIds}},data:{cancelAtPeriodEnd:true}});}
});

test('inactive accounts, Free memberships, unconfirmed payments and mock providers are excluded from automatic first renewal',async()=>{
  const a=await firstRenewalFixture();clockDate='2026-12-01T12:08:00Z';
  await prisma.artistAccount.update({where:{id:a.id},data:{email:randomUUID()+'@ordinary.invalid',isActive:false}});
  assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);
  await prisma.artistAccount.update({where:{id:a.id},data:{isActive:true}});
  await prisma.artistSubscription.update({where:{artistAccountId:a.id},data:{plan:'BASIC'}});
  assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);
  await prisma.artistSubscription.update({where:{artistAccountId:a.id},data:{plan:'PLATINUM',provider:'mock'}});
  assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);
  await prisma.artistSubscription.update({where:{artistAccountId:a.id},data:{provider:'allsecure'}});
  await prisma.subscriptionPaymentAttempt.update({where:{id:a.initial},data:{status:'FAILED'}});
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);
});

test('manual workflow mode previews and sends one immediate first renewal for an ordinary Premium account without changing billing dates',async()=>{
  const a=await firstRenewalFixture();await prisma.artistAccount.update({where:{id:a.id},data:{email:randomUUID()+'@ordinary.invalid'}});
  env.premiumSandboxFirstRenewalImmediate=true;
  const before=await sub(a),paid=await prisma.subscriptionInvoice.findFirstOrThrow({where:{subscriptionId:before.id,status:'PAID'}});
  assert.deepEqual(await billing.sandboxFirstRenewalReadiness(),{enabled:true,delayMinutes:0,due:1});
  assert.deepEqual(await sub(a),before);assert.equal(calls.length,0);
  const results=await Promise.all([billing.runDue(),billing.runDue()]);
  assert.equal(results.reduce((n,r)=>n+r.firstRenewalsProcessed,0),1);assert.equal(calls.length,1);
  assert.equal(calls[0].transactionIndicator,'RECURRING');assert.equal(calls[0].withRegister,false);assert.equal(calls[0].referenceUuid,before.registeredTransactionId);
  assert.deepEqual(await prisma.subscriptionInvoice.findUniqueOrThrow({where:{id:paid.id}}),paid);
  assert.equal((await sub(a)).currentPeriodEnd.toISOString(),'2027-01-01T17:30:00.000Z');
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,1);
  const log=await prisma.allSecureLog.findFirstOrThrow({where:{artistAccountId:a.id,operation:'PREMIUM_SANDBOX_FIRST_RENEWAL',stage:'RESERVED'}});
  assert.equal(log.metadata.delayMinutes,0);
  env.premiumSandboxFirstRenewalImmediate=false;clockDate='2026-12-01T12:08:00Z';
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,1);
});

test('immediate workflow mode does not bypass settlement timing, sandbox switches, cancellation or card deletion',async()=>{
  const a=await firstRenewalFixture();env.premiumSandboxFirstRenewalImmediate=true;
  clockDate='2026-12-01T11:38:00Z';assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);
  clockDate='2026-12-01T11:39:00Z';env.premiumSandboxFirstRenewalEnabled=false;
  assert.equal((await billing.sandboxFirstRenewalReadiness()).enabled,false);assert.equal((await billing.runDue()).processed,0);
  env.premiumSandboxFirstRenewalEnabled=true;env.appEnv='production';
  assert.equal((await billing.sandboxFirstRenewalReadiness()).enabled,false);await assert.rejects(()=>billing.runDue());
  env.appEnv='test';env.allsecureApiOrigin='https://live.example.invalid';
  assert.equal((await billing.sandboxFirstRenewalReadiness()).enabled,false);assert.equal((await billing.runDue()).processed,0);
  env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';await billing.setRenewal(a.id,false);
  assert.equal((await billing.sandboxFirstRenewalReadiness()).due,0);assert.equal((await billing.runDue()).processed,0);
  await billing.setRenewal(a.id,true);await removeCard(a);
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);
});

async function resetWithSql(a){
  const fs=require('node:fs'),{Client}=require('pg');
  let sql=fs.readFileSync(path.resolve(__dirname,'../../../scripts/sql/reset-premium-renewal-test.sql'),'utf8');
  sql=sql.replace("SET LOCAL artboard.test_email = 'milicadjuro1@gmail.com';",`SET LOCAL artboard.test_email = '${a.email}';`)
    .replace('v_now timestamptz := clock_timestamp();',`v_now timestamptz := TIMESTAMPTZ '${new Date(clockDate).toISOString()}';`);
  const client=new Client({connectionString:url.toString()});await client.connect();
  try{return await client.query(sql);}finally{await client.query('ROLLBACK');await client.end();}
}
async function repeatedResetFixture(){
  const a=await activated();await clearDue(a);
  env.premiumSandboxFirstRenewalEnabled=true;env.premiumSandboxFirstRenewalImmediate=true;
  clockDate='2026-12-01T11:39:00Z';assert.equal((await billing.runDue()).firstRenewalsProcessed,1);
  calls=[];mails=[];clockDate='2026-12-01T11:40:00Z';return a;
}

test('SQL reset closes only unused invoices, preserves paid history and supports repeated SQL then manual-workflow cycles',async()=>{
  const a=await repeatedResetFixture(),s=await sub(a);
  const paid=await prisma.subscriptionInvoice.findMany({where:{subscriptionId:s.id,status:'PAID'},orderBy:{id:'asc'}});
  for(const start of ['2027-01-01T17:30:00Z','2026-12-01T14:00:00Z'])await prisma.subscriptionInvoice.create({data:{subscriptionId:s.id,
    amountCents:890,periodStart:new Date(start),periodEnd:new Date('2027-02-01T17:30:00Z'),dueDate:calendar.dateLabel('2027-01-01'),nextAttemptDate:calendar.dateLabel('2027-01-01')}});
  await resetWithSql(a);assert.equal(calls.length,0);
  const prepared=await sub(a);assert.equal(prepared.currentPeriodEnd.toISOString(),'2026-12-01T11:40:00.000Z');
  assert.equal(await prisma.subscriptionInvoice.count({where:{subscriptionId:s.id,status:'CANCELED'}}),2);
  assert.deepEqual(await prisma.subscriptionInvoice.findMany({where:{subscriptionId:s.id,status:'PAID'},orderBy:{id:'asc'}}),paid);
  assert.equal(await prisma.allSecureLog.count({where:{artistAccountId:a.id,operation:'PREMIUM_SANDBOX_TEST',stage:'DUE_RESET'}}),1);
  clockDate='2026-12-01T11:40:01Z';await resetWithSql(a);assert.deepEqual(await sub(a),prepared);
  assert.equal(await prisma.allSecureLog.count({where:{artistAccountId:a.id,operation:'PREMIUM_SANDBOX_TEST',stage:'DUE_RESET'}}),1);
  const result=await billing.runDue();assert.equal(result.processed,1);assert.equal(result.firstRenewalsProcessed,0);assert.equal(calls.length,1);
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,1);
  clockDate='2026-12-01T11:41:00Z';await resetWithSql(a);clockDate='2026-12-01T11:41:01Z';
  assert.equal((await billing.runDue()).processed,1);assert.equal(calls.length,2);assert.equal((await billing.runDue()).processed,0);
  assert(calls.every(c=>c.transactionIndicator==='RECURRING'&&c.withRegister===false));
  assert.deepEqual(await prisma.subscriptionInvoice.findMany({where:{id:{in:paid.map(i=>i.id)}},orderBy:{id:'asc'}}),paid);
});

test('a SQL-prepared repeat is reserved for a manual workflow, even when the normal daily cutoff has passed',async()=>{
  const a=await repeatedResetFixture();clockDate='2026-12-01T17:31:00Z';await resetWithSql(a);
  env.premiumSandboxFirstRenewalImmediate=false;clockDate='2026-12-01T17:32:00Z';
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);
  env.premiumSandboxFirstRenewalImmediate=true;
  const results=await Promise.all([billing.runDue(),billing.runDue()]);assert.equal(results.reduce((n,r)=>n+r.processed,0),1);
  assert.equal(calls.length,1);assert.equal((await billing.runDue()).processed,0);
});

test('SQL reset refuses in-flight transactions and rolls back without rewriting or canceling their invoices',async()=>{
  const a=await repeatedResetFixture(),s=await sub(a);
  await prisma.subscriptionInvoice.create({data:{subscriptionId:s.id,amountCents:890,status:'OPEN',periodStart:new Date('2026-12-01T11:39:30Z'),
    periodEnd:new Date('2027-01-01T17:30:00Z'),dueDate:calendar.dateLabel('2026-12-01'),automaticAttempts:1,
    attempts:{create:{operationKey:randomUUID(),kind:'RECURRING',status:'UNKNOWN',attemptDate:calendar.dateLabel('2026-12-01')}}}});
  const invoices=await prisma.subscriptionInvoice.findMany({where:{subscriptionId:s.id},orderBy:{id:'asc'}}),logs=await prisma.allSecureLog.count({where:{artistAccountId:a.id}});
  await assert.rejects(()=>resetWithSql(a),/UNFINISHED_BILLING_MUST_BE_RESOLVED/);
  assert.deepEqual(await sub(a),s);assert.deepEqual(await prisma.subscriptionInvoice.findMany({where:{subscriptionId:s.id},orderBy:{id:'asc'}}),invoices);
  assert.equal(await prisma.allSecureLog.count({where:{artistAccountId:a.id}}),logs);assert.equal(calls.length,0);
});

// These final fixtures isolate the expiry sweep from older, deliberately cancelled fixtures.
async function expiredCardFixture(){
  const a=await activated();
  await prisma.artistAccount.updateMany({where:{id:{not:a.id}},data:{isActive:false}});
  await billing.setRenewal(a.id,false);calls=[];mails=[];cardCalls=[];statusCalls=[];
  return a;
}

test('cancel retains the registered card until paid expiry; resuming before expiry prevents automatic removal',async()=>{
  const a=await expiredCardFixture(),s=await sub(a);
  clockDate='2027-01-01T17:29:59Z';
  assert.deepEqual(await cards.expiredCancellationReadiness(),{enabled:true,due:0,pending:0,failed:0});
  assert.equal((await cards.cleanupExpiredCancellations()).requested,0);assert.equal(cardCalls.length,0);
  assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),true);assert((await savedCard(a)).paymentMethod);
  await billing.setRenewal(a.id,true);clockDate='2027-01-01T17:30:00Z';
  assert.equal((await cards.cleanupExpiredCancellations()).requested,0);assert.equal(cardCalls.length,0);
  assert.equal((await sub(a)).registeredTransactionId,s.registeredTransactionId);assert.equal((await sub(a)).cancelAtPeriodEnd,false);
});

test('expired cancelled cards are removed once across parallel workers and retries; paid history is unchanged',async()=>{
  const a=await expiredCardFixture(),s=await sub(a);
  const invoices=await prisma.subscriptionInvoice.findMany({where:{subscriptionId:s.id},orderBy:{id:'asc'}});
  const key=expiredCardRemovalKey(s);assert.match(key,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.equal(expiredCardRemovalKey({...s}),key);assert.notEqual(expiredCardRemovalKey({...s,registeredTransactionId:randomUUID()}),key);
  clockDate='2027-01-01T17:30:00Z';
  const before=await prisma.subscriptionCardRemoval.count();
  assert.deepEqual(await cards.expiredCancellationReadiness(),{enabled:true,due:1,pending:0,failed:0});
  assert.equal(await prisma.subscriptionCardRemoval.count(),before);assert.equal(cardCalls.length,0);
  const results=await Promise.all([cards.cleanupExpiredCancellations(),cards.cleanupExpiredCancellations()]);
  assert.equal(results.reduce((n,r)=>n+r.requested,0),1);assert.equal(cardCalls.length,1);
  assert.equal(cardCalls[0].referenceUuid,s.registeredTransactionId);assert.equal((await removalRecord(key)).status,'SUCCEEDED');
  assert.equal(await prisma.allSecureLog.count({where:{artistAccountId:a.id,operation:'PREMIUM_CARD_EXPIRY',stage:'RESERVED'}}),1);
  assert.equal((await cards.cleanupExpiredCancellations()).requested,0);assert.equal(cardCalls.length,1);
  assert.deepEqual(await cards.expiredCancellationReadiness(),{enabled:true,due:0,pending:0,failed:0});
  assert.equal((await savedCard(a)).paymentMethod,null);assert.equal(hasPremiumAccess(await sub(a),new Date(clockDate)),false);
  assert.equal((await sub(a)).currentPeriodEnd.toISOString(),s.currentPeriodEnd.toISOString());
  assert.deepEqual(await prisma.subscriptionInvoice.findMany({where:{subscriptionId:s.id},orderBy:{id:'asc'}}),invoices);
  assert.equal(calls.length,0);assert.equal(mails.length,0);
});

test('expiry cleanup reconciles an uncertain Deregister without sending it again',async()=>{
  const a=await expiredCardFixture();clockDate='2027-01-01T17:30:00Z';cardMode='unknown';
  assert.deepEqual(await cards.cleanupExpiredCancellations(),{requested:1,confirmed:0,pending:1,failed:0,deferred:0});
  const id=cardCalls[0].merchantTransactionId,valid=transactions.get(id);transactions.delete(id);
  assert.deepEqual(await cards.expiredCancellationReadiness(),{enabled:true,due:0,pending:1,failed:0});
  await cards.cleanupExpiredCancellations();assert.equal(cardCalls.length,1);assert((await savedCard(a)).paymentMethod);
  transactions.set(id,{...valid,transactionStatus:'SUCCESS'});clockDate='2027-01-01T17:30:31Z';
  assert.deepEqual(await cards.cleanupExpiredCancellations(),{requested:0,confirmed:1,pending:0,failed:0,deferred:0});
  assert.equal(cardCalls.length,1);assert.equal((await savedCard(a)).paymentMethod,null);
  await cards.cleanupExpiredCancellations();assert.equal(cardCalls.length,1);
});

test('definitive automatic removal failure is reported without repeated POSTs; explicit manual retry still works',async()=>{
  const a=await expiredCardFixture();clockDate='2027-01-01T17:30:00Z';cardMode='failure';
  assert.equal((await cards.cleanupExpiredCancellations()).failed,1);assert.equal(cardCalls.length,1);
  assert.deepEqual(await cards.expiredCancellationReadiness(),{enabled:true,due:0,pending:0,failed:1});
  cardMode='success';assert.equal((await cards.cleanupExpiredCancellations()).failed,1);assert.equal(cardCalls.length,1);
  assert.equal((await removeCard(a)).body.status,'SUCCEEDED');assert.equal(cardCalls.length,2);
  assert.equal((await cards.cleanupExpiredCancellations()).requested,0);assert.equal(cardCalls.length,2);
  assert.equal((await savedCard(a)).paymentMethod,null);
});

test('expiry worker checks an existing manual pending deletion instead of creating a second operation',async()=>{
  const a=await expiredCardFixture();cardMode='pending';const r=await removeCard(a),op=await removalRecord(r.body.id);
  clockDate='2027-01-01T17:30:00Z';const valid=transactions.get(op.id);
  transactions.set(op.id,{...valid,transactionStatus:'SUCCESS'});
  assert.equal((await cards.cleanupExpiredCancellations()).confirmed,1);assert.equal(cardCalls.length,1);
  assert.equal(await prisma.subscriptionCardRemoval.count({where:{subscriptionId:(await sub(a)).id}}),1);
});

test('in-flight payment defers expiry removal; resolving it allows one subsequent Deregister',async()=>{
  const a=await expiredCardFixture(),s=await sub(a);clockDate='2027-01-01T17:30:00Z';
  const invoice=await prisma.subscriptionInvoice.create({data:{subscriptionId:s.id,amountCents:890,status:'OPEN',periodStart:s.currentPeriodEnd,
    periodEnd:new Date('2027-02-01T17:30:00Z'),dueDate:calendar.dateLabel('2027-01-01'),
    attempts:{create:{operationKey:randomUUID(),kind:'RECURRING',status:'UNKNOWN',attemptDate:calendar.dateLabel('2027-01-01')}}},include:{attempts:true}});
  assert.equal((await cards.cleanupExpiredCancellations()).deferred,1);assert.equal(cardCalls.length,0);
  await prisma.subscriptionPaymentAttempt.update({where:{id:invoice.attempts[0].id},data:{status:'FAILED'}});
  assert.equal((await cards.cleanupExpiredCancellations()).requested,1);assert.equal(cardCalls.length,1);
});

test('reservation rechecks cancellation, paid expiry and current card after candidate selection',async()=>{
  const a=await expiredCardFixture(),s=await sub(a);clockDate='2027-01-01T17:30:00Z';
  const page=cards.expiredCancellationPage.bind(cards);
  for(const change of [{cancelAtPeriodEnd:false},{currentPeriodEnd:new Date('2027-02-01T17:30:00Z')},{registeredTransactionId:randomUUID()}]){
    await prisma.artistSubscription.update({where:{id:s.id},data:{cancelAtPeriodEnd:true,currentPeriodEnd:s.currentPeriodEnd,registeredTransactionId:s.registeredTransactionId}});
    let changed=false;
    cards.expiredCancellationPage=async(...args)=>{const rows=await page(...args);if(rows.length&&!changed){changed=true;await prisma.artistSubscription.update({where:{id:s.id},data:change});}return rows;};
    try{await cards.cleanupExpiredCancellations();assert.equal(cardCalls.length,0);}finally{cards.expiredCancellationPage=page;}
  }
});

test('expiry cleanup is restricted to the opted-in sandbox worker and excludes active or inactive-account registrations',async()=>{
  const a=await expiredCardFixture();clockDate='2027-01-01T17:30:00Z';
  for(const [key,value] of [['billingWorkerEnabled',false],['appEnv','production'],['allsecureSandboxEnabled',false],['allsecureApiOrigin','https://live.example.invalid']]){
    const old=env[key];env[key]=value;
    assert.deepEqual(await cards.expiredCancellationReadiness(),{enabled:false,due:0,pending:0,failed:0});
    await assert.rejects(()=>cards.cleanupExpiredCancellations());env[key]=old;
  }
  await prisma.artistAccount.update({where:{id:a.id},data:{isActive:false}});
  assert.equal((await cards.expiredCancellationReadiness()).due,0);assert.equal((await cards.cleanupExpiredCancellations()).requested,0);
  await prisma.artistAccount.update({where:{id:a.id},data:{isActive:true}});
  await prisma.artistSubscription.update({where:{artistAccountId:a.id},data:{cancelAtPeriodEnd:false}});
  assert.equal((await cards.cleanupExpiredCancellations()).requested,0);assert.equal(cardCalls.length,0);
});

test('expiry sweep pages over one hundred cancelled registrations and ignores deletions of an older card',async()=>{
  const a=await expiredCardFixture(),s=await sub(a);clockDate='2027-01-01T17:30:00Z';
  await prisma.subscriptionCardRemoval.create({data:{subscriptionId:s.id,operationKey:randomUUID(),referenceUuid:randomUUID(),status:'SUCCEEDED',submittedAt:new Date(clockDate)}});
  for(let n=0;n<100;n++){
    const b=await artist();await prisma.artistSubscription.create({data:{artistAccountId:b.id,plan:'PLATINUM',provider:'allsecure',cancelAtPeriodEnd:true,
      currentPeriodStart:new Date('2026-12-01T11:38:00Z'),currentPeriodEnd:s.currentPeriodEnd,registeredTransactionId:randomUUID()}});
  }
  assert.equal((await cards.expiredCancellationReadiness()).due,101);assert.equal(cardCalls.length,0);
  assert.equal((await cards.cleanupExpiredCancellations()).confirmed,101);assert.equal(cardCalls.length,101);
  assert.equal((await cards.expiredCancellationReadiness()).due,0);await cards.cleanupExpiredCancellations();assert.equal(cardCalls.length,101);
});

test('Premium validates buyer identity before reserving or submitting a payment',async()=>{
  const a=await artist(),i=await intent(a),s=await sub(a);
  for(const customer of [null,{},[],{firstName:' ',lastName:'Buyer'},{firstName:'Buyer',lastName:'x'.repeat(51)},
    {firstName:'Buyer',lastName:'Test',email:'forged@example.invalid'},{firstName:'Buyer',lastName:'Test',billingCountry:'ZZ'},
    {firstName:'Buyer',lastName:'Test',billingAddress1:{value:'Bad'}},{firstName:'Buyer',lastName:'<script>'}]){
    assert.equal((await pay(a,i.id,customer)).status,400);assert.equal(calls.length,0);
  }
  assert.equal((await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({where:{id:i.id}})).status,'CREATED');
  assert.equal((await sub(a)).billingCustomer,s.billingCustomer);
});

test('initial and recurring debits carry the buyer-entered name/address and server-owned email',async()=>{
  const a=await artist(),i=await intent(a),customer={firstName:'  Ana Marija ',lastName:' Đurić ',billingAddress1:' Ulica 1 ',billingCity:' Podgorica ',billingPostcode:'81000',billingCountry:'me',billingPhone:'00 382 (67) 123-456'};
  assert.equal((await pay(a,i.id,customer)).status,200);assert.equal((await hook(i.id)).status,200);await clearDue(a);
  const expected={firstName:'Ana Marija',lastName:'Đurić',billingAddress1:'Ulica 1',billingCity:'Podgorica',billingPostcode:'81000',billingCountry:'ME',billingPhone:'+38267123456'};
  assert.deepEqual(calls[0].customer,{...expected,email:a.email});assert.deepEqual((await sub(a)).billingCustomer,expected);
  const email=randomUUID()+'@example.invalid';await prisma.artistAccount.update({where:{id:a.id},data:{name:'Other Displayname',email}});
  calls=[];env.premiumSandboxFirstRenewalEnabled=true;clockDate='2026-12-01T12:08:00Z';
  assert.equal((await billing.runDue()).firstRenewalsProcessed,1);assert.deepEqual(calls[0].customer,{...expected,email});
  calls=[];clockDate='2027-01-01T17:31:00Z';assert.equal((await billing.runDue()).processed,1);
  assert.deepEqual(calls[0].customer,{...expected,email});assert.equal(calls[0].transactionIndicator,'RECURRING');
});

test('legacy renewals use the real stored full name; missing surname never creates a new bank attempt',async()=>{
  const {Prisma}=require('@prisma/client'),a=await activated();await clearDue(a);
  await prisma.artistSubscription.update({where:{artistAccountId:a.id},data:{billingCustomer:Prisma.DbNull}});
  await prisma.artistAccount.update({where:{id:a.id},data:{name:'Legacy'}});
  calls=[];clockDate='2027-01-01T17:31:00Z';const before=await prisma.subscriptionPaymentAttempt.count();
  assert.equal((await billing.runDue()).processed,0);assert.equal(calls.length,0);assert.equal(await prisma.subscriptionPaymentAttempt.count(),before);
  await prisma.artistAccount.update({where:{id:a.id},data:{name:'Legacy Real Surname'}});
  assert.equal((await billing.runDue()).processed,1);assert.deepEqual(calls[0].customer,{firstName:'Legacy',lastName:'Real Surname',email:a.email});
});

test('every address field is required for new Premium checkout before any bank reservation',async()=>{
  const a=await artist(),i=await intent(a);
  for(const key of Object.keys(testBillingAddress))for(const value of [undefined,null,'','   ']){
    app.get(GuestProcessingGuard).buckets.clear();
    const customer={firstName:'Real',lastName:'Buyer',...testBillingAddress,[key]:value};
    assert.equal((await pay(a,i.id,customer)).status,400,key+' '+String(value));assert.equal(calls.length,0);
  }
  assert.equal((await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({where:{id:i.id}})).status,'CREATED');
  assert.equal((await sub(a)).billingCustomer,null);
  app.get(GuestProcessingGuard).buckets.clear();
  assert.equal((await pay(a,i.id)).status,200);assert.equal(calls.length,1);
});

test('Premium pre-fills an approved account phone and includes it in INITIAL and legacy RECURRING debits',async()=>{
  const {Prisma}=require('@prisma/client'),a=await artist();
  await prisma.artistSubmission.create({data:{approvedArtistId:a.artistId,fullName:a.name,email:a.email,biography:'Fixture biography',confirmedRules:true,status:'APPROVED',phone:'+382 (69) 111-222'}});
  const i=await intent(a),context=await request(a,`/artist-subscriptions/billing/attempts/${i.id}/checkout-context`,null,'GET');
  assert.equal(context.body.account.phone,'+38269111222');
  assert.equal((await pay(a,i.id)).status,200);await hook(i.id);assert.equal(calls[0].customer.billingPhone,'+38269111222');
  assert.equal((await sub(a)).billingCustomer.billingPhone,'+38269111222');
  await clearDue(a);await prisma.artistSubscription.update({where:{artistAccountId:a.id},data:{billingCustomer:Prisma.DbNull}});
  calls=[];clockDate='2027-01-01T17:31:00Z';assert.equal((await billing.runDue()).processed,1);assert.equal(calls[0].customer.billingPhone,'+38269111222');
});
test('Premium accepts no phone but rejects malformed supplied numbers before submitting a debit',async()=>{
  const a=await artist(),i=await intent(a);
  for(const phone of ['abc','+12','+1234567890123456',1234567,{},'+382<script>']){
    app.get(GuestProcessingGuard).buckets.clear();
    assert.equal((await pay(a,i.id,{firstName:'Real',lastName:'Buyer',...testBillingAddress,billingPhone:phone})).status,400);
  }
  assert.equal(calls.length,0);assert.equal((await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({where:{id:i.id}})).status,'CREATED');
  assert.equal((await pay(a,i.id,{firstName:'Real',lastName:'Buyer',...testBillingAddress,billingPhone:'   '})).status,200);
  assert.equal(calls[0].customer.billingPhone,undefined);
});
