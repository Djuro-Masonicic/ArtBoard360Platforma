// Fake provider only. No .env, database, bank, or real email requests.
const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://test:test@127.0.0.1:1/unused',
 R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',
 ADMIN_AUTH_SECRET:'synthetic-routing-only',SITE_BASE_URL:'https://example.invalid',RESEND_API_KEY:'re_synthetic_test_key',RESEND_FROM_EMAIL:'ArtBoard <noreply@example.invalid>',
 EMAIL_TEST_RECIPIENT:'',PAYMENT_TEST_COPY_EMAIL:'',ALLSECURE_SANDBOX_ENABLED:'true',ALLSECURE_API_ORIGIN:'https://asxgw.paymentsandbox.cloud'});
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const {env}=require('../src/config/env'),{ResendMailService}=require('../src/mail/resend-mail.service');
const {buildPaymentReceipt}=require('../src/modules/payments/payment-receipt');
const id='00000000-0000-4000-8000-000000000001',now=new Date('2026-12-15T18:00:00Z');
const common={purchaseId:id,email:'buyer@example.invalid',amountCents:490,currency:'EUR',paidAt:now,orderUrl:'https://example.invalid/order',testPayment:true};
beforeEach(()=>{env.appEnv='staging';env.allsecureSandboxEnabled=true;env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';env.paymentTestCopyEmail='copy@example.invalid';env.emailTestRecipient='old-sink@example.invalid';});
function transport(){const messages=[],mail=new ResendMailService();mail.client={emails:{send:async(body,options)=>{messages.push({body,options});return{data:{id:'synthetic'}};}}};return{mail,messages};}
const premium=mail=>mail.sendSubscriptionBillingNotice({email:common.email,invoiceId:id,amountCents:890,paid:true,suspended:false,attempts:1,nextRetryDate:null,idempotencyKey:'premium-synthetic'});
test('payment confirmations and failures go to the customer with a sandbox BCC instead of the old redirect',async()=>{
 const {mail,messages}=transport();
 await premium(mail);await mail.sendGeneratorPurchaseConfirmation(common);
 await mail.sendPortfolioPurchaseConfirmation({...common,product:'PORTFOLIO',expiresAt:new Date('2026-12-22T18:00:00Z')});
 const receipt=buildPaymentReceipt({result:'ERROR',uuid:'synthetic-gateway',errors:[{code:2006}]},id,'FAILED',490,now,'PORTFOLIO');
 await mail.sendPaymentFailureNotice({email:common.email,receipt});assert.equal(messages.length,4);
 for(const {body,options} of messages){assert.deepEqual(body.to,[common.email]);assert.deepEqual(body.bcc,['copy@example.invalid']);assert.equal(body.cc,undefined);assert(!body.subject.includes('[TEST za:'));assert(!body.html.includes('copy@example.invalid'));assert(options.idempotencyKey);}
 assert.equal(messages[0].options.idempotencyKey,'premium-synthetic');
});
test('disabling the copy preserves legacy test redirection; live/production never receives a sandbox BCC',async()=>{
 const {mail,messages}=transport();env.paymentTestCopyEmail=undefined;await premium(mail);
 assert.deepEqual(messages[0].body.to,['old-sink@example.invalid']);assert.equal(messages[0].body.bcc,undefined);assert(messages[0].body.subject.includes('[TEST za:'));
 env.emailTestRecipient=undefined;env.paymentTestCopyEmail='copy@example.invalid';
 for(const override of [{appEnv:'production'},{allsecureSandboxEnabled:false},{allsecureApiOrigin:'https://asxgw.com'}]){
  const original={};for(const[key,value]of Object.entries(override)){original[key]=env[key];env[key]=value;}
  await premium(mail);const {body}=messages.at(-1);assert.deepEqual(body.to,[common.email]);assert.equal(body.bcc,undefined);Object.assign(env,original);
 }
});
test('a copy address matching the customer or an existing CC is not sent twice',async()=>{
 const {mail,messages}=transport();env.paymentTestCopyEmail='BUYER@example.invalid';await premium(mail);
 assert.deepEqual(messages[0].body.to,[common.email]);assert.equal(messages[0].body.bcc,undefined);
 env.paymentTestCopyEmail='copy@example.invalid';
 await mail.sendWithLogging({mailType:'synthetic payment',paymentNotice:true,recipients:[common.email],cc:['COPY@example.invalid'],subject:'ArtBoard test',text:'test',html:'<p>test</p>',sensitive:true});
 assert.deepEqual(messages[1].body.cc,['COPY@example.invalid']);assert.equal(messages[1].body.bcc,undefined);
});
test('password reset and unrelated notifications never acquire the payment BCC',async()=>{
 const {mail,messages}=transport();env.emailTestRecipient=undefined;
 await mail.sendArtistPasswordResetEmail({artistName:'Test Artist',email:common.email,resetUrl:'https://example.invalid/reset?token=synthetic-private',expiresAt:now});
 assert.deepEqual(messages[0].body.to,[common.email]);assert.equal(messages[0].body.bcc,undefined);
 await mail.sendWithLogging({mailType:'contact message',recipients:['contact@example.invalid'],subject:'Contact',text:'test',html:'<p>test</p>',sensitive:true});
 assert.deepEqual(messages[1].body.to,['contact@example.invalid']);assert.equal(messages[1].body.bcc,undefined);
});
