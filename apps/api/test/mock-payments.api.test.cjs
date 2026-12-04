// Retirement contract: real Nest guard/service, inert dependencies, no database.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://unused:unused@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',ADMIN_AUTH_SECRET:'isolated-test-only'});
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
require('reflect-metadata');
const {env,readMockPaymentsEnabled}=require('../src/config/env');
const {MockPaymentsService}=require('../src/modules/portfolio-projects/mock-payments.service');
const {MockPaymentsGuard}=require('../src/modules/portfolio-projects/mock-payments.controller');
const {PortfolioCommerceService}=require('../src/modules/portfolio-projects/portfolio-commerce.service');
const {ArtistSubscriptionsService}=require('../src/modules/artist-subscriptions/artist-subscriptions.service');
let accesses=0;
const inert=new Proxy({},{get(){accesses++;throw Error('Retired path must not touch a dependency');}});
const service=new MockPaymentsService(inert,inert,inert);
test('legacy configuration remains disabled for every supplied value',()=>{
  for(const value of [undefined,'true','false','invalid','1'])assert.equal(readMockPaymentsEnabled(value),false);
});
test('Nest guard blocks mock routes even with the old parsed flag enabled',()=>{
  env.mockPaymentsEnabled=true;
  assert.throws(()=>new MockPaymentsGuard(service).canActivate({}),e=>e.getStatus()===404);
  assert.equal(accesses,0);
});
for(const outcome of ['success','failure','cancel'])test('mock '+outcome+' cannot create purchases, credits or Premium membership',async()=>{
  for(const nodeEnv of ['production','development','test']){
    env.nodeEnv=nodeEnv;env.mockPaymentsEnabled=true;
    for(const operation of [()=>service.generator('owner','key',outcome),()=>service.premium('owner','key',890,outcome),()=>service.portfolio('id','secret',outcome)])await assert.rejects(operation(),e=>e.getStatus()===404);
  }
  assert.equal(accesses,0);
});
test('forged mock processor proof cannot settle or fail an existing purchase',async()=>{
  const commerce=new PortfolioCommerceService(inert,inert,inert);
  const proof={purchaseId:'id',provider:'mock',eventId:'mock:id',paymentRef:'mock:id',amountCents:490,currency:'EUR',payloadHash:'a'.repeat(64)};
  await assert.rejects(commerce.confirmVerifiedPayment(proof),/Neispravna potvrda procesora/);
  await assert.rejects(commerce.recordVerifiedPaymentFailure(proof),/Neispravna potvrda procesora/);
  assert.equal(accesses,0);
});
test('legacy demo-card approval cannot activate Premium in any environment',async()=>{
  const subscriptions=new ArtistSubscriptionsService(inert);
  for(const mode of ['production','development','test']){
    env.nodeEnv=mode;
    await assert.rejects(subscriptions.completeDemoCheckout('owner',{paymentToken:'demo_card_approved'}),e=>e.getStatus()===404);
  }
  assert.equal(accesses,0);
});
