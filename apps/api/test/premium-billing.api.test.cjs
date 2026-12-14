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
let app, base, prisma, billing, audit, clockDate, calls, statusCalls, failureCode, networkFailure, mailFailure, mails, onDebit;
before(async () => {
  prisma = new PrismaService(); await prisma.$connect(); audit = new AllSecureAuditService(prisma);
  billing = new PremiumBillingService(prisma,new AllSecureGatewayService(audit),audit,{now:()=>new Date(clockDate)}, {async sendSubscriptionBillingNotice(data) { if(mailFailure)throw Error('Synthetic mail failure'); mails.push(data); }});
  const webhook = new AllSecureWebhookService(prisma, {sendConfirmation(){throw Error('Unexpected one-time mail');}},audit,billing);
  class TestApp {}
  Module({controllers:[PremiumBillingController,AllSecureWebhookController],providers:[{provide:PremiumBillingService,useValue:billing}, {provide:AllSecureWebhookService,useValue:webhook},
    {provide:AllSecureAuditService,useValue:audit},AllSecureAuditMiddleware,AllSecureWebhookGuard,ArtistAuthGuard,GuestProcessingGuard,
    {provide:AuthService,useValue:{getAuthenticatedArtistUser(token){if(!sessions.has(token))throw new UnauthorizedException();return sessions.get(token);}}}]})(TestApp);
  app = await NestFactory.create(TestApp,{logger:false,rawBody:true});
  const middleware=app.get(AllSecureAuditMiddleware);app.use('/payments/allsecure',middleware.use.bind(middleware));
  app.useGlobalPipes(new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true}));await app.listen(0,'127.0.0.1');base=await app.getUrl();
  global.fetch=async(input, init={})=>{
    const u=new URL(String(input));
    if(u.origin==='https://asxgw.paymentsandbox.cloud'){
      if(init.method==='GET') {
        const id=u.pathname.split('/').pop();statusCalls.push(id);assert.equal(init.body,undefined);
        assert.equal(init.headers['X-Signature'],createAllSecureSignature({method:'GET',requestUri:u.pathname,body:'',contentType:init.headers['Content-Type'],date:init.headers.Date,sharedSecret:env.allsecureSharedSecret}));
        return Response.json(transactions.get(id) || {success:false,errorCode:8001});
      }
      const data=JSON.parse(init.body);calls.push(data);const uuid=randomUUID();
      transactions.set(data.merchantTransactionId,{success:true,uuid,merchantTransactionId:data.merchantTransactionId,transactionType:'DEBIT',amount:data.amount,currency:'EUR',transactionStatus:failureCode?'ERROR':'SUCCESS',...(failureCode?{errors:[{code:failureCode}]}:{})});
      if(onDebit)await onDebit(data,uuid);
      if(networkFailure)throw new TypeError('Synthetic transport failure');
      return Response.json({success:!failureCode,uuid,returnType:failureCode?'ERROR':'FINISHED'});
    }
    assert.equal(u.hostname,'127.0.0.1','External access forbidden');return originalFetch(input,init);
  };
});
beforeEach(()=>{ clockDate='2026-12-01T11:38:00Z';calls=[];statusCalls=[];failureCode=null;networkFailure=false;mailFailure=false;mails=[];onDebit=null;
  env.premiumRecurringEnabled=true;env.billingWorkerEnabled=true;env.appEnv='test';env.allsecureSandboxEnabled=true;env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';app.get(GuestProcessingGuard).buckets.clear(); });
after(async()=>{global.fetch=originalFetch;await app?.close();await prisma?.$disconnect();});
async function artist(){const artist=await prisma.artist.create({data:{name:'Billing Test',slug:'billing-'+randomUUID()}});const a=await prisma.artistAccount.create({data:{artistId:artist.id,email:randomUUID()+'@example.invalid',name:'Billing Test'}});const token=randomUUID();sessions.set(token,{id:a.id});return {...a,token};}
async function request(a,path,body,method='POST'){
  const r=await fetch(base+path,{method,headers:{...(a?{Authorization:'Bearer '+a.token}:{}),'Content-Type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body??{})})});return {status:r.status,body:await r.json()};
}
async function intent(a,amountCents=890,key=randomUUID()){const r=await request(a,'/artist-subscriptions/billing/intents',{amountCents,operationKey:key,consent:true});assert.equal(r.status,201,JSON.stringify(r));return r.body;}
async function pay(a,id){return request(a,`/payments/allsecure/premium/attempts/${id}/debit`,{consent:true,termsVersion:require('../src/config/payment-merchant.json').paymentTermsVersion,transactionToken:'synthetic-payment-js-token'});}
async function hook(id,result='OK',extra={},tamper=false){const stored=transactions.get(id);const data={...stored,result,...extra};delete data.success;delete data.transactionStatus;
  const body=JSON.stringify(data),date=new Date().toUTCString(),contentType='application/json';const signature=createAllSecureSignature({method:'POST',requestUri:'/payments/allsecure/webhook',body,date,contentType,sharedSecret:env.allsecureSharedSecret});
  const r=await fetch(base+'/payments/allsecure/webhook',{method:'POST',headers:{'Content-Type':contentType,Date:date,'X-Signature':tamper?'invalid':signature},body});return {status:r.status,body:await r.text()};}
async function activated(){const a=await artist(), i=await intent(a);assert.equal((await pay(a,i.id)).status,200);assert.equal((await hook(i.id)).status,200);return {...a,initial:i.id};}
async function sub(a){return prisma.artistSubscription.findUniqueOrThrow({where:{artistAccountId:a.id}});}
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
test('transport uncertainty blocks resubmit and status lookup safely recovers success',async()=>{
  const a=await artist(),i=await intent(a);networkFailure=true;assert.equal((await pay(a,i.id)).status,503);assert.equal((await pay(a,i.id)).status,409);assert.equal(calls.length,1);
  assert.equal((await request(a,`/artist-subscriptions/billing/attempts/${i.id}`,null,'GET')).body.status,'PAID');assert.equal(statusCalls.length,1);assert.equal(calls.length,1);
});
test('status not found stays unknown; neither worker nor manual retry blindly recharges',async()=>{
  const a=await artist(),i=await intent(a);networkFailure=true;await pay(a,i.id);transactions.delete(i.id);await billing.reconcile(i.id);
  assert.equal((await billing.getAttempt(a.id,i.id,false)).status,'PENDING');assert.equal((await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,operationKey:randomUUID(),consent:true})).status,409);assert.equal(calls.length,1);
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
  const r=await Promise.allSettled([billing.createIntent(a.id,890,randomUUID(),true),billing.runDue()]);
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
  assert.equal((await request(a,'/artist-subscriptions/billing/intents',{amountCents:890,consent:true,operationKey:randomUUID()})).status,409);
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
  const b=await artist();const results=await Promise.allSettled([billing.createIntent(b.id,890,randomUUID(),true),mock.premium(b.id,randomUUID(),890,'success')]);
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
  try {assert(full.get(PremiumBillingService));assert(full.get(AllSecureWebhookService));}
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
const reviewBody=(operationKey=randomUUID(),amountCents=890)=>({operationKey,amountCents,consent:true});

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
  const reloaded=await request(a,reviewPath,undefined,'GET');assert.equal(reloaded.body.canRun,false);assert.equal(reloaded.body.attempt.status,'PAID');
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
