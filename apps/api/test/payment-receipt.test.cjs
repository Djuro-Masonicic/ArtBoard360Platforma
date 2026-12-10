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
const {paymentReceiptCopy}=require('../src/mail/payment-receipt-copy');
const {ResendMailService}=require('../src/mail/resend-mail.service');
const now=new Date('2026-12-10T08:33:08.148Z'), id='00000000-0000-4000-8000-000000000001';
const raw={uuid:'gateway-test-123',returnData:{_TYPE:'cardData',type:'visa',firstSixDigits:'411111',lastFourDigits:'1111',
  cardNumber:'4111111111111111',cvv:'123',fingerprint:'private-fingerprint',cardHolder:'Private Name'},extraData:{authCode:'001234',referenceId:'private-token'}};
const fixture=(data=raw,status='PAID',service='PORTFOLIO')=>buildPaymentReceipt(data,id,status,490,now,service);

test('verified callback and nested status data yield the same receipt without PAN, CVV, name or token',()=>{
  const flat=fixture(),nested=fixture({...raw,returnData:{creditcardData:raw.returnData}});
  assert.deepEqual(flat,nested);assert.equal(flat.first6,'411111');assert.equal(flat.last4,'1111');
  assert.equal(flat.transactionId,raw.uuid);assert.equal(flat.product,'PORTFOLIO');assert.equal(flat.authorizationCode,'001234');
  const serialized=JSON.stringify(flat);for(const forbidden of ['4111111111111111','private-token','private-fingerprint','Private Name','cardNumber','cvv'])assert(!serialized.includes(forbidden));
});
test('malformed card fragments are rejected and authorization values are never truncated or fabricated',()=>{
  const receipt=fixture({...raw,returnData:{...raw.returnData,firstSixDigits:'4111111111111111',lastFourDigits:'4111111111111111'},extraData:{authCode:'123456-unsafe'}});
  assert.equal(receipt.first6,null);assert.equal(receipt.last4,null);assert.equal(receipt.authorizationCode,null);
  assert.equal(fixture({...raw,extraData:{}}).authorizationCode,null);
  assert.equal(fixture(raw,'FAILED').authorizationCode,null);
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
  for(const{body}of messages){assert.equal((body.html.match(/Informacije o naplati/g)||[]).length,1);assert(body.text.includes(raw.uuid));assert(body.html.includes('411111'));assert(body.html.endsWith('</div></div>'));assert(!body.html.includes(raw.returnData.cardNumber));}
  assert(messages[0].body.html.indexOf('Informacije o naplati')<messages[0].body.html.indexOf('Otvori narudžbinu'));
  assert.equal(messages[0].options.idempotencyKey,`portfolio-purchase-confirmation/${id}`);
  const out=path.resolve(__dirname,'../../../.tmp/legal-payment-ui');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'payment-receipt-email.html'),messages[0].body.html);
  fs.writeFileSync(path.join(out,'payment-receipt-fixture.json'),JSON.stringify(fixture(),null,2));
});
