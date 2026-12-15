// Synthetic data only: no .env loading, database, gateway or real email calls.
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const {test}=require('node:test');
Object.assign(process.env, {NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://test:test@127.0.0.1:1/unused',
  R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',
  ADMIN_AUTH_SECRET:'isolated-test-only',ALLSECURE_SANDBOX_ENABLED:'true',SITE_BASE_URL:'https://example.invalid',
  RESEND_API_KEY:'re_synthetic_test_key',RESEND_FROM_EMAIL:'ArtBoard <noreply@example.invalid>',EMAIL_TEST_RECIPIENT:''});
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
require('reflect-metadata');
const {buildPaymentReceipt,storePaymentReceipt,readPaymentReceipt}=require('../src/modules/payments/payment-receipt');
const {paymentReceiptRows}=require('../src/modules/payments/payment-receipt-summary');
const {paymentResultDescription}=require('../src/modules/payments/payment-result-description');
const {paymentReceiptCopy}=require('../src/mail/payment-receipt-copy');
const {ResendMailService}=require('../src/mail/resend-mail.service');
const now=new Date('2026-12-10T08:33:08.148Z'), id='00000000-0000-4000-8000-000000000001';
const raw={result:'OK',uuid:'gateway-test-123',returnData:{_TYPE:'cardData',type:'visa',firstSixDigits:'411111',lastFourDigits:'1111',
  cardNumber:'4111111111111111',cvv:'123',fingerprint:'private-fingerprint',cardHolder:'Private Name'},extraData:{authCode:'001234',referenceId:'private-token'}};
const fixture=(data=raw,status='PAID',service='PORTFOLIO')=>buildPaymentReceipt(data,id,status,490,now,service);

test('verified callback and nested status data yield the same receipt without PAN, CVV, name or token',()=>{
  const flat=fixture(),nested=fixture({...raw,returnData:{creditcardData:raw.returnData}});
  assert.deepEqual(flat,nested);assert.equal(flat.first6,'411111');assert.equal(flat.last4,'1111');
  assert.equal(flat.transactionId,raw.uuid);assert.equal(flat.product,'PORTFOLIO');assert.equal(flat.authorizationCode,'001234');
  const serialized=JSON.stringify(flat);for(const forbidden of ['4111111111111111','private-token','private-fingerprint','Private Name','cardNumber','cvv'])assert(!serialized.includes(forbidden));
});
test('authorization uses exactly six characters and never fabricates a code or truncates a PAN into one',()=>{
  const receipt=fixture({...raw,returnData:{...raw.returnData,firstSixDigits:'4111111111111111',lastFourDigits:'4111111111111111'},extraData:{authCode:'12-456-invalid'}});
  assert.equal(receipt.first6,null);assert.equal(receipt.last4,null);assert.equal(receipt.authorizationCode,null);
  assert.equal(fixture({...raw,extraData:{}}).authorizationCode,null);
  assert.equal(fixture(raw,'FAILED').authorizationCode,null);
  assert.equal(fixture({...raw,extraData:{authCode:'ABC12300-extra'}}).authorizationCode,'ABC123');
  assert.equal(fixture({...raw,extraData:{},resultDetails:{ConnectorTxID3:'XYZ98700'}}).authorizationCode,'XYZ987');
  assert.equal(fixture({...raw,extraData:{ConnectorTxID3:'A1B2C300'}}).authorizationCode,'A1B2C3');
  assert.equal(fixture({...raw,extraData:{authCode:raw.returnData.cardNumber}}).authorizationCode,null);
  assert.equal(fixture({...raw,extraData:{authCode:'123'}}).authorizationCode,null);
});

test('provider result codes and descriptions support callbacks, status errors and explicit missing data',()=>{
  assert.equal(fixture().responseCode,'OK');
  assert.equal(fixture({...raw,result:undefined,transactionStatus:'SUCCESS'}).responseCode,'SUCCESS');
  const failed=fixture({...raw,result:'ERROR',errors:[{code:'2006',message:'Payment declined',adapterMessage:'Insufficient funds'}]},'FAILED');
  assert.equal(failed.responseCode,'2006');assert.equal(failed.responseDescription,'Payment declined · Insufficient funds');
  assert.equal(fixture({...raw,result:'ERROR',errorCode:0,errorMessage:'Rejected'},'FAILED').responseCode,'0');
  const missing=fixture({...raw,result:undefined,extraData:{}});assert.equal(missing.responseCode,null);assert.equal(missing.authorizationCode,null);
  assert(fixture({...raw,result:'ERROR'},'FAILED').responseDescription.includes('nije dostavio detaljan razlog'));
  const masked=fixture({...raw,result:'ERROR',errorMessage:'isolated-test-only 4111111111111111 <b>declined</b>\nretry',transactionToken:'secret-transaction-token',message:'token=secret-transaction-token'},'FAILED');
  for(const forbidden of ['isolated-test-only','4111111111111111','secret-transaction-token','<b>'])assert(!masked.responseDescription.includes(forbidden));
});
test('store and read expose only a validated projection of durable receipt metadata',async()=>{
  let saved;const writer={allSecureLog:{create:async input=>{saved=input.data;}}};await storePaymentReceipt(writer,fixture(),raw.uuid,{purchaseId:id});
  assert.equal(saved.operation,'PAYMENT_RECEIPT');assert.equal(saved.stage,'VERIFIED');assert.equal(saved.product,'PORTFOLIO');
  assert.equal(saved.metadata.first6,'411111');assert(!JSON.stringify(saved).includes('private-token'));
  const reader={allSecureLog:{findFirst:async()=>({metadata:{...saved.metadata,cardNumber:raw.returnData.cardNumber,transactionToken:'private-token'},gatewayTransactionId:raw.uuid})}};
  const read=await readPaymentReceipt(reader,{purchaseId:id});assert.deepEqual(read,fixture());
  reader.allSecureLog.findFirst=async()=>({metadata:{...saved.metadata,receivedAt:'not-a-date'},gatewayTransactionId:raw.uuid});
  assert.equal(await readPaymentReceipt(reader,{purchaseId:id}),null);
});

test('Exchange error containers preserve the real code and issuer reason in every supported JSON shape',()=>{
  const error={code:2006,message:'Payment declined',adapterMessage:'Issuer: insufficient funds',adapterCode:'51'};
  for(const errors of [[error],error,{error},{error:[error]}]){
    const receipt=fixture({...raw,result:'ERROR',errors},'FAILED');
    assert.equal(receipt.responseCode,'2006');assert.equal(receipt.responseDescription,'Payment declined · Issuer: insufficient funds');
  }
  const single=fixture({...raw,result:'ERROR',error:{errorCode:'2021',errorMessage:'3DS authentication failed'}},'FAILED');
  assert.equal(single.responseCode,'2021');assert.equal(single.responseDescription,'3DS authentication failed');
  const adapter=fixture({...raw,result:'ERROR',errors:[{adapterCode:'issuer-new-code',adapterMessage:'Issuer supplied a new reason'}]},'FAILED');
  assert.equal(adapter.responseCode,'issuer-new-code');assert.equal(adapter.responseDescription,'Issuer supplied a new reason');
});

test('code-only declines get customer-readable fallbacks without guessing an unknown issuer reason',()=>{
  for(const [code,reason]of [['2006','Nema dovoljno raspoloživih sredstava za plaćanje.'],['2009','Kartica je istekla.'],['2021','3D Secure potvrda nije uspjela.'],['3003','Platni sistem je privremeno nedostupan.']]){
    const receipt=fixture({...raw,result:'ERROR',errors:[{errorCode:code}]},'FAILED');
    assert.equal(receipt.responseCode,code);assert.equal(receipt.responseDescription,reason);
    assert.equal(paymentReceiptRows(receipt).find(r=>r.label==='Opis rezultata').value,reason);
    assert(paymentReceiptCopy(receipt,'buyer@example.invalid').text.includes(reason));
  }
  const supplied=fixture({...raw,result:'ERROR',errors:[{code:'2006',message:'Custom issuer explanation'}]},'FAILED');
  assert.equal(supplied.responseDescription,'Custom issuer explanation');
  for(const code of ['issuer-new-code','constructor']){
    const unknown=fixture({...raw,result:'ERROR',errors:[{code}]},'FAILED');
    assert.equal(unknown.responseCode,code);assert.equal(typeof unknown.responseDescription,'string');
    assert(unknown.responseDescription.includes('nije dostavio detaljan razlog'));
  }
  assert(paymentResultDescription({status:'FAILED',responseCode:'2006',responseDescription:'ERROR'}).includes('Nema dovoljno'));
  assert(paymentResultDescription({status:'FAILED',responseCode:'2006',responseDescription:'Payment declined'}).includes('Nema dovoljno'));
  assert(paymentResultDescription({status:'FAILED',responseCode:'__proto__'}).includes('nije dostavio detaljan razlog'));
});

test('previously stored code-only receipts gain the same reason on reads and in email without a migration',async()=>{
  const old={...fixture(raw,'FAILED'),responseCode:'2006',responseDescription:'Plaćanje nije uspjelo. Sistem nije dostavio detaljan razlog odbijanja.'};
  const reader={allSecureLog:{findFirst:async()=>({metadata:old,gatewayTransactionId:raw.uuid})}};
  const receipt=await readPaymentReceipt(reader,{purchaseId:id});
  assert.equal(receipt.responseDescription,'Nema dovoljno raspoloživih sredstava za plaćanje.');
  assert(paymentReceiptCopy(old,'buyer@example.invalid').text.includes(receipt.responseDescription));
});
test('legacy paid orders use settlement evidence and preserve its sandbox flag without inventing card data',async()=>{
  const reader={allSecureLog:{findFirst:async q=>q.where.operation==='PAYMENT_RECEIPT'?null:{sandbox:true}},
    portfolioPurchase:{findUnique:async()=>({id,product:'CV',status:'PAID',provider:'allsecure',providerPaymentRef:raw.uuid,amountCents:490,currency:'EUR',paidAt:now})}};
  const receipt=await readPaymentReceipt(reader,{purchaseId:id});assert.equal(receipt.product,'CV');assert.equal(receipt.transactionId,raw.uuid);
  assert.equal(receipt.first6,null);assert.equal(receipt.last4,null);assert.equal(receipt.authorizationCode,null);assert.equal(receipt.receivedAt,now.toISOString());
  reader.allSecureLog.findFirst=async()=>null;assert.equal(await readPaymentReceipt(reader,{purchaseId:id}),null);
});
test('legacy Premium fallback is restricted to the owner and a verified settlement',async()=>{
  let query;const reader={allSecureLog:{findFirst:async q=>q.where.operation==='PAYMENT_RECEIPT'?null:{sandbox:false}},
    subscriptionPaymentAttempt:{findFirst:async q=>{query=q;return{id,status:'SUCCEEDED',gatewayTransactionId:raw.uuid,settledAt:now,invoice:{amountCents:890,currency:'EUR',subscription:{provider:'allsecure'}}};}}};
  const receipt=await readPaymentReceipt(reader,{orderId:id,artistAccountId:'owner'});assert.equal(receipt.product,'PREMIUM');assert.equal(receipt.sandbox,false);
  assert.equal(query.where.invoice.subscription.artistAccountId,'owner');
});
test('front and email share labels, amounts, Montenegro time and explicit missing-data values',()=>{
  const receipt=fixture(),rows=paymentReceiptRows(receipt),copy=paymentReceiptCopy(receipt,'buyer@example.invalid');
  for(const row of rows){assert(copy.text.includes(`${row.label}: ${row.value}`));assert(copy.html.includes(row.label));}
  assert(copy.text.includes('4,90 EUR'));assert(copy.text.includes('09:33:08'));assert(copy.text.includes('•••• 1111'));
  assert.equal(rows.at(-1).label,'Datum potvrde (Crna Gora)');
  assert.equal(rows.find(row=>row.label==='Kod rezultata (response code)').value,'OK');
  assert(copy.text.indexOf('Broj narudžbine:')<copy.text.indexOf('Iznos:'));
  const missing=paymentReceiptRows(fixture({...raw,returnData:{},extraData:{}}));assert.equal(missing.find(x=>x.label==='Kod autorizacije').value,'Nije dostavljeno');
  const attack=paymentReceiptCopy({...receipt,merchantName:'<script>alert(1)</script>'},'<img onerror=alert(1)>');
  assert(!attack.html.includes('<script>'));assert(!attack.html.includes('<img onerror'));assert(attack.html.includes('&lt;script&gt;'));
});
test('Portfolio, Generator and Premium emails contain one complete receipt inside the main card',async()=>{
  const mail=new ResendMailService(),messages=[];mail.client={emails:{send:async(body,options)=>{messages.push({body,options});return{data:{id:'synthetic-message'}}}}};
  const common={purchaseId:id,email:'buyer@example.invalid',amountCents:490,currency:'EUR',paidAt:now,orderUrl:'https://example.invalid/order#access=synthetic',testPayment:true};
  await mail.sendPortfolioPurchaseConfirmation({...common,product:'PORTFOLIO',expiresAt:new Date('2026-12-17T08:33:08Z'),receipt:fixture()});
  await mail.sendGeneratorPurchaseConfirmation({...common,receipt:fixture(raw,'PAID','GENERATOR_PACK')});
  await mail.sendSubscriptionBillingNotice({email:common.email,invoiceId:'invoice-test',amountCents:490,paid:true,suspended:false,attempts:1,nextRetryDate:null,idempotencyKey:'isolated-premium',receipt:fixture(raw,'PAID','PREMIUM')});
  for(const{body}of messages){assert.equal((body.html.match(/Informacije o naplati/g)||[]).length,1);assert(body.text.includes(raw.uuid));assert(body.html.includes('411111'));assert.equal((body.html.match(/data-artboard-mail="13"/g)||[]).length,1);assert(body.html.endsWith('</html>'));assert(body.html.includes('/email/artboard-gradient.png'));assert.equal(body.from,'ArtBoard <noreply@example.invalid>');assert(!body.html.includes(raw.returnData.cardNumber));}
  assert(messages[0].body.html.indexOf('Otvori narudžbinu')<messages[0].body.html.indexOf('Informacije o naplati'));
  assert.equal(messages[0].options.idempotencyKey,`portfolio-purchase-confirmation/${id}`);
  const out=path.resolve(__dirname,'../../../.tmp/legal-payment-ui');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'payment-receipt-email.html'),messages[0].body.html);
  fs.writeFileSync(path.join(out,'payment-receipt-fixture.json'),JSON.stringify(fixture(),null,2));
});

test('failed Portfolio, CV, Generator and Premium emails use the same full receipt without delivery links',async()=>{
  const mail=new ResendMailService(),messages=[];
  mail.client={emails:{send:async(body,options)=>{messages.push({body,options});return{data:{id:'synthetic-message'}}}}};
  const failure={...raw,result:'ERROR',errors:[{code:'2006',message:'Insufficient funds'}]};
  for(const product of ['PORTFOLIO','CV','GENERATOR_PACK'])await mail.sendPaymentFailureNotice({email:'buyer@example.invalid',receipt:fixture(failure,'FAILED',product)});
  await mail.sendSubscriptionBillingNotice({email:'buyer@example.invalid',invoiceId:'invoice-test',amountCents:890,paid:false,suspended:false,attempts:1,nextRetryDate:'2026-12-11',idempotencyKey:'isolated-premium-failure',receipt:fixture(failure,'FAILED','PREMIUM')});
  assert.equal(messages.length,4);
  for(const{body}of messages){for(const required of ['2006','Insufficient funds','Neuspješno','09:33:08','Nije odobrena'])assert(body.text.includes(required),required);assert(!body.html.includes('access='));assert(!body.text.includes('potvrda kupovine'));}
  assert.equal(messages[0].options.idempotencyKey,`payment-failure/${id}/${raw.uuid}`);
  await assert.rejects(()=>mail.sendPaymentFailureNotice({email:'buyer@example.invalid',receipt:fixture()}));
});
