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
beforeEach(()=>{env.adminNotificationEmail='admin@example.invalid';env.resendNotificationsFromEmail=undefined;env.resendPaymentsFromEmail=undefined;env.resendAccountsFromEmail=undefined;env.appEnv='staging';env.allsecureSandboxEnabled=true;env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';env.paymentTestCopyEmail='copy@example.invalid';env.emailTestRecipient='old-sink@example.invalid';});
function transport(){const messages=[],mail=new ResendMailService();mail.client={emails:{send:async(body,options)=>{messages.push({body,options});return{data:{id:'synthetic'}};}}};return{mail,messages};}
const activation={artistName:'Test Artist',email:'new-artist@example.invalid',activationUrl:'https://example.invalid/artist/activate#token='+'a'.repeat(64),expiresAt:now};

test('purpose-specific senders cover payments, account lifecycle and general notifications without changing recipients or copies',async()=>{
 const {mail,messages}=transport();env.emailTestRecipient=undefined;env.adminNotificationEmail='admin@example.invalid';
 env.resendNotificationsFromEmail='ArtBoard <notifications@artstudio360.me>';
 env.resendPaymentsFromEmail='ArtBoard <payments@artstudio360.me>';
 env.resendAccountsFromEmail='ArtBoard <accounts@artstudio360.me>';
 await mail.sendContactMessage({fullName:'Test Artist',email:common.email,topic:'support',message:'Synthetic contact',receivedAt:now,operationKey:id});
 await mail.sendArtistAccountSetupEmail(activation);
 await mail.sendArtistPasswordResetEmail({artistName:'Test Artist',email:common.email,resetUrl:'https://example.invalid/reset',expiresAt:now});
 await mail.sendArtistSubmissionNotification({submissionId:id,fullName:'Test Artist',email:common.email,biography:'Synthetic biography',disciplines:['Slikarstvo'],portfolioLinks:[],socialLinks:[],artworkUrls:[],submittedAt:now});
 await mail.sendArtistSubmissionRevision({email:common.email,name:'Test Artist',message:'Synthetic correction',url:'https://example.invalid/correction',requestId:id,expiresAt:now,works:[]});
 await mail.sendArtistDeletionAcknowledgement({requestId:id,email:common.email,name:'Test Artist',dueAt:now});
 await mail.sendArtistDeletionNotification({requestId:id,email:common.email,name:'Test Artist',dueAt:now});
 await premium(mail);
 const receipt=buildPaymentReceipt({result:'ERROR',uuid:'synthetic-gateway',errors:[{code:2006}]},id,'FAILED',490,now,'PORTFOLIO');
 await mail.sendPaymentFailureNotice({email:common.email,receipt});
 await mail.sendGeneratorPurchaseConfirmation(common);
 await mail.sendPortfolioPurchaseConfirmation({...common,product:'PORTFOLIO',expiresAt:now});
 assert.equal(messages.length,11);assert.equal(messages[0].body.from,'ArtBoard <notifications@artstudio360.me>');assert.equal(messages[0].body.replyTo,common.email);
 for(const {body}of messages.slice(1,7)){assert.equal(body.from,'ArtBoard <accounts@artstudio360.me>');assert.equal(body.bcc,undefined)}
 for(const {body}of messages.slice(7)){assert.equal(body.from,'ArtBoard <payments@artstudio360.me>');assert.deepEqual(body.to,[common.email]);assert.deepEqual(body.bcc,['copy@example.invalid'])}
 assert.deepEqual(messages[1].body.to,[activation.email]);assert(messages[3].body.to.includes('admin@example.invalid'));
});

test('deployments without sender overrides keep their existing verified sender, and one override does not affect other groups',async()=>{
 const {mail,messages}=transport();env.emailTestRecipient=undefined;
 await mail.sendArtistAccountSetupEmail(activation);await premium(mail);
 await mail.sendContactMessage({fullName:'Test Artist',email:common.email,topic:'other',message:'Synthetic',receivedAt:now,operationKey:id});
 for(const {body}of messages)assert.equal(body.from,'ArtBoard <noreply@example.invalid>');
 env.resendPaymentsFromEmail='ArtBoard <payments@artstudio360.me>';
 await mail.sendArtistAccountSetupEmail(activation);await premium(mail);
 assert.equal(messages[3].body.from,'ArtBoard <noreply@example.invalid>');assert.equal(messages[4].body.from,'ArtBoard <payments@artstudio360.me>');
});
test('approved account credentials go only to the new artist and do not require configured admin recipients',async()=>{
 const {mail,messages}=transport();env.emailTestRecipient=undefined;env.adminNotificationEmail=undefined;
 await mail.sendArtistAccountSetupEmail(activation);
 assert.equal(messages.length,1);const {body}=messages[0];assert.deepEqual(body.to,[activation.email]);assert.equal(body.cc,undefined);assert.equal(body.bcc,undefined);
 assert(!body.text.includes('Privremena lozinka'));assert(!body.html.includes('Privremena lozinka'));assert(body.html.includes(activation.activationUrl));
 assert(!body.subject.includes('[TEST za:'));assert(!body.html.includes('copy@example.invalid'));
});
test('activation preserves the explicit test redirect and identifies the artist as the intended recipient',async()=>{
 const {mail,messages}=transport();env.adminNotificationEmail='admin-one@example.invalid,admin-two@example.invalid';
 await mail.sendArtistAccountSetupEmail(activation);
 const {body}=messages[0];assert.deepEqual(body.to,['old-sink@example.invalid']);assert.equal(body.cc,undefined);assert.equal(body.bcc,undefined);
 assert(body.subject.includes(`[TEST za: ${activation.email}]`));assert(body.text.includes(`Originalni primaoci: ${activation.email}`));
 assert(!body.subject.includes('admin-one@example.invalid'));assert(!body.subject.includes('admin-two@example.invalid'));
});
test('new application notifications continue to reach admins rather than the applicant',async()=>{
 const {mail,messages}=transport();env.emailTestRecipient=undefined;env.adminNotificationEmail='admin-one@example.invalid,admin-two@example.invalid';
 await mail.sendArtistSubmissionNotification({submissionId:id,fullName:'Test Artist',email:activation.email,biography:'Synthetic biography',disciplines:['Slikarstvo'],portfolioLinks:[],socialLinks:[],artworkUrls:[],submittedAt:now});
 assert(messages[0].body.to.includes('admin-one@example.invalid'));assert(messages[0].body.to.includes('admin-two@example.invalid'));assert(!messages[0].body.to.includes(activation.email));
});
const premium=mail=>mail.sendSubscriptionBillingNotice({email:common.email,invoiceId:id,amountCents:890,paid:true,suspended:false,attempts:1,nextRetryDate:null,idempotencyKey:'premium-synthetic'});
test('correction request identifies ArtBoard, reaches only the applicant, escapes the reason and keeps the private link out of payment copies',async()=>{
 const {mail,messages}=transport();env.emailTestRecipient=undefined;
 const correctionUrl='https://example.invalid/prijava/ispravka#'+'a'.repeat(64);
 await mail.sendArtistSubmissionRevision({email:common.email,name:'Test Artist',message:'Zamijeni <script>problematični</script> rad.',url:correctionUrl,requestId:id,expiresAt:new Date('2026-12-24T10:00:00Z'),works:[{number:2,name:'Rad <2>.png'}]});
 const {body,options}=messages[0];assert.deepEqual(body.to,[common.email]);assert.equal(body.bcc,undefined);assert.equal(body.cc,undefined);assert(body.subject.startsWith('ArtBoard'));
 assert(body.html.includes('Ispravi prijavu'));assert(body.html.includes(correctionUrl));assert(!body.html.includes('<script>'));assert(body.html.includes('&lt;script&gt;'));assert(body.html.includes('Rad &lt;2&gt;.png'));assert(body.text.includes('Ostali podaci ostaju sačuvani.'));
 assert.equal(options.idempotencyKey,`submission-revision/${id}`);
});
test('initial Premium failure has no recurring attempt counter or invented automatic retry',async()=>{
 const {mail,messages}=transport();
 await mail.sendSubscriptionBillingNotice({email:common.email,invoiceId:id,amountCents:890,paid:false,suspended:false,attempts:0,attemptKind:'INITIAL',nextRetryDate:null,idempotencyKey:'premium-initial-decline'});
 const {body}=messages[0];
 for(const content of [body.text,body.html]){
  assert(content.includes('Plaćanje Premium članstva nije uspjelo.'));
  assert(!/Poku[sš]aj\s+0\s+od\s+3/i.test(content));assert(!content.includes('Sljedeći pokušaj:'));assert(!content.includes('ručna provjera'));
 }
});
test('recurring failure retains its real attempt count and scheduled retry; paid amounts have two comma decimals',async()=>{
 const {mail,messages}=transport();
 await mail.sendSubscriptionBillingNotice({email:common.email,invoiceId:id,amountCents:890,paid:false,suspended:false,attempts:1,attemptKind:'RECURRING',nextRetryDate:'2026-12-18',idempotencyKey:'premium-recurring-decline'});
 for(const content of [messages[0].body.text,messages[0].body.html]){
  assert(content.includes('Obnova Premium članstva nije uspjela.'));assert(content.includes('Pokušaj 1 od 3.'));assert(content.includes('2026-12-18 u 18:30'));
 }
 await premium(mail);assert(messages[1].body.text.includes('8,90 EUR'));assert(messages[1].body.html.includes('8,90 EUR'));
});
test('successful recurring mail explicitly identifies a Premium renewal in subject, heading, body and period',async()=>{
 const {mail,messages}=transport();
 await mail.sendSubscriptionBillingNotice({email:common.email,invoiceId:id,amountCents:890,paid:true,suspended:false,attempts:1,attemptKind:'RECURRING',nextRetryDate:null,idempotencyKey:'renewal-explicit',periodStart:new Date('2026-12-17T13:42:20Z'),periodEnd:new Date('2027-01-17T17:30:00Z')});
 const {body}=messages[0];assert.equal(body.subject,'ArtBoard — potvrda obnove Premium članstva');assert(body.html.includes('PREMIUM JE OBNOVLJEN.'));
 for(const content of [body.text,body.html]){assert(content.includes('Premium članstvo je uspješno obnovljeno'));assert(content.includes('Ponavljajuća naplata'));assert(content.includes('8,90 EUR'));assert(content.includes('Obnovljeni period članstva'));assert(content.includes('2027'));assert(!content.includes('početna aktivacija'))}
 assert(body.html.includes('potvrda obnove Premium članstva, nije fiskalni račun'));
 await mail.sendSubscriptionBillingNotice({email:common.email,invoiceId:id,amountCents:890,paid:true,suspended:false,attempts:0,attemptKind:'INITIAL',nextRetryDate:null,idempotencyKey:'activation-explicit'});
 assert.equal(messages[1].body.subject,'ArtBoard — potvrda aktivacije Premium članstva');assert(messages[1].body.html.includes('PREMIUM JE AKTIVAN.'));assert(!messages[1].body.text.includes('uspješno obnovljeno'));
});
test('failed recurring mail clearly says renewal failed and preserves verified payment details',async()=>{
 const {mail,messages}=transport();const receipt=buildPaymentReceipt({result:'ERROR',uuid:'synthetic-renewal',errors:[{code:2006,message:'Insufficient funds'}]},id,'FAILED',890,now,'PREMIUM');
 await mail.sendSubscriptionBillingNotice({email:common.email,invoiceId:id,amountCents:890,paid:false,suspended:true,attempts:3,attemptKind:'RECURRING',nextRetryDate:null,idempotencyKey:'renewal-failed-explicit',receipt});
 assert.equal(messages[0].body.subject,'ArtBoard — obnova Premium članstva nije uspjela');assert(messages[0].body.html.includes('OBNOVA NIJE USPJELA.'));assert(messages[0].body.text.includes('Obnova Premium članstva nije uspjela'));
 for(const content of [messages[0].body.text,messages[0].body.html]){assert(content.includes('2006'));assert(content.includes('Insufficient funds'));}
});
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
 env.appEnv='production';await assert.rejects(premium(mail));assert.equal(messages.length,1);env.appEnv='staging';
 for(const override of [{allsecureSandboxEnabled:false},{allsecureApiOrigin:'https://asxgw.com'}]){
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

test('new submission notification includes an authenticated admin deep link in branded HTML and plaintext',async()=>{
 const{mail,messages}=transport();env.adminNotificationEmail='admin@example.invalid';env.emailTestRecipient=undefined;env.siteBaseUrl='https://example.invalid';
 await mail.sendArtistSubmissionNotification({submissionId:id,fullName:'<Synthetic Artist>',email:common.email,biography:'Unused',disciplines:[],portfolioLinks:[],socialLinks:[],artworkUrls:[],submittedAt:now});
 const{body}=messages[0],url=`https://example.invalid/admin/admissions/${id}`;
 assert(body.text.includes(url));assert(body.html.includes(`href="${url}"`));assert(body.html.includes('Pregledaj prijavu'));
 assert(body.html.includes('data-artboard-mail="13"'));assert(body.html.includes('&lt;Synthetic Artist&gt;'));assert(!body.html.includes('<Synthetic Artist>'));
 assert(body.to.includes('admin@example.invalid'));assert(!body.to.includes(common.email));assert(!url.includes('token'));
});
