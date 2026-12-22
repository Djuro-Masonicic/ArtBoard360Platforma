// Isolated Next dev harness + synthetic Payment.js + local fake API.
// No real credentials, purchases, gateway requests, database or storage access.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { spawn, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const liveMode=process.argv.includes('--live'),cardLabel=liveMode?'Plaćanje karticom':'AllSecure sandbox plaćanje',payLabel=liveMode?'Plati karticom':'Plati testnom karticom';
const out = path.join(root, liveMode?'.tmp/allsecure-live-browser':'.tmp/allsecure-browser'), dir = path.join(out, 'harness');
const base = 'http://localhost:3135', checks = [], errors = [];
const productionBuild = process.env.ARTBOARD_CHECKOUT_BUILD === '1';
const id = randomUUID(), generatorId = randomUUID(), secret = 'e'.repeat(64);
const premiumId = randomUUID();
const savedCard = {id:'a'.repeat(64),brand:'visa',first6:'411111',last4:'1111'};
let cardRemoval=null, cardMode='success', cardPosts=[], cardReads=0, cardFinish=false;
const publicCardState = () => ({card:cardRemoval?.status==='SUCCEEDED'?null:savedCard,removal:cardRemoval,
  canDelete:!cardRemoval||cardRemoval.status==='FAILED',accessUntil:'2027-01-15T15:00:00Z'});
const freshProjectId = randomUUID(), freshPurchaseId = randomUUID();
const retryId = randomUUID(), generatorRetryId = randomUUID(), retrySecret = 'd'.repeat(64);
let retryState = {status:'PENDING',allsecureStarted:false}, generatorRetryState = {status:'PENDING',allsecureStarted:false};
let retries = 0, generatorRetries = 0;
let premiumState = { status: 'PENDING', allsecureStarted: false }, premiumCalls = 0, premiumIntents = 0, premiumAmount = 890;
let generatorState = { status: 'PENDING', allsecureStarted: false }, generatorCalls = 0, generatorIntents = 0;
let browser, next, api, page, state, calls = 0, tokenizations = 0, statusReads = 0, statusFailure = false, redirectDebit = false, pdfDownloads = 0, lastDebitCustomer;
const write = (file, value) => { const p = path.join(dir, file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, value); };
const check = name => checks.push(name);
async function fillBillingAddress(){
  await page.getByLabel('Adresa',{exact:true}).fill('Ulica 1');await page.getByLabel('Grad',{exact:true}).fill('Podgorica');
  await page.getByLabel('Poštanski broj',{exact:true}).fill('81000');await page.getByLabel('Država',{exact:true}).selectOption('ME');
}
const declineReceipt = (orderId, product, responseCode, responseDescription = null) => ({
  orderId, product, status:'FAILED', amountCents:product==='PREMIUM'?890:490, currency:'EUR',
  receivedAt:'2026-12-15T09:00:00.000Z', sandbox:!liveMode, cardBrand:'visa', first6:'411111', last4:'1111',
  transactionId:'synthetic-decline', authorizationCode:null, responseCode, responseDescription,
  merchantName:'Test merchant', merchantAddress:'Test address', merchantTaxId:'test',
});
const context = {
  product: 'portfolio', variant: 'PORTFOLIO_GUEST', amountCents: 490, checkoutAvailable: true, status: 'UNAVAILABLE',
  catalog: { currency: 'EUR', guestExportCents: 490, extraExportCents: 490, premiumAmountsCents: [890, ...Array.from({length:21},(_,i)=>(10+i)*100)],
    generatorPackCents: 490, generatorPackSize: 10, generatorAvailable: true, checkoutAvailable: true,
    mockPaymentsEnabled: true, allsecureSandboxEnabled: !liveMode, allsecureAvailable:true, allsecureLiveEnabled:liveMode },
  account: null, quota: null, portfolio: { id: null, title: 'Isolated test portfolio', style: 'Minimal', format: 'A4', language: 'Crnogorski', pageCount: 3 },
  purchase: { id, status: 'PENDING', allsecureStarted: false }, paymentMethod: null, buyerEmail: 'guest@example.invalid',
};
(async () => {
  state = { status: 'PENDING', allsecureStarted: false };
  api = http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if(req.url==='/test-card-overview'){res.end(JSON.stringify(publicCardState()));return;}
    if(req.url.startsWith('/artist-subscriptions/billing/card-removals')){
      if(req.headers.authorization!=='Bearer synthetic-artist-session'){res.writeHead(401);res.end('{}');return;}
      if(req.method==='POST'){
        let raw='';for await(const chunk of req)raw+=chunk;const data=JSON.parse(raw);
        assert.deepEqual(Object.keys(data).sort(),['cardId','consent','operationKey']);assert.equal(data.cardId,savedCard.id);assert.equal(data.consent,true);
        assert.match(data.operationKey,/^[a-f0-9-]{36}$/i);cardPosts.push(data);
        if(!cardRemoval||cardRemoval.status==='FAILED')cardRemoval={id:data.operationKey,status:cardMode==='success'?'SUCCEEDED':cardMode==='failure'?'FAILED':'PENDING',requestedAt:'2026-12-15T15:00:00Z',confirmedAt:cardMode==='success'?'2026-12-15T15:00:01Z':null,errorCode:cardMode==='failure'?2003:null};
        if(cardMode==='lost'){res.writeHead(503);res.end(JSON.stringify({message:'Synthetic lost response'}));return;}
      }else{
        cardReads++;if(!cardRemoval||!req.url.endsWith('/'+cardRemoval.id)){res.writeHead(404);res.end('{}');return;}
        if(cardFinish)cardRemoval={...cardRemoval,status:'SUCCEEDED',confirmedAt:'2026-12-15T15:00:02Z'};
      }
      res.end(JSON.stringify(cardRemoval));return;
    }
    const retryProduct = req.url.includes(generatorRetryId) ? 'generator' : req.url.includes(retryId) ? 'portfolio' : null;
    if (retryProduct) {
      const owned = retryProduct === 'generator', current = owned ? generatorRetryState : retryState, currentId = owned ? generatorRetryId : retryId;
      if (owned ? req.headers.authorization !== 'Bearer synthetic-artist-session' : req.headers['x-portfolio-delivery'] !== retrySecret) {
        res.writeHead(404);res.end('{}');return;
      }
      if(req.url.endsWith('/checkout-context')){
        res.end(JSON.stringify({...context,product:retryProduct,variant:owned?'GENERATOR_FREE':'PORTFOLIO_GUEST',
          account:owned?{name:'Test Artist',email:'artist@example.invalid'}:null,portfolio:owned?null:context.portfolio,
          status:current.status,purchase:{id:currentId,...current}}));return;
      }
      if(req.method==='POST' && req.url.endsWith('/debit')){
        let raw='';for await(const c of req)raw+=c;const body=JSON.parse(raw);
        assert.equal(body.transactionToken,'synthetic-payment-js-token');assert.equal(body.returnOrigin,base);
        current.allsecureStarted=true;if(owned)generatorCalls++;else calls++;
        res.end(JSON.stringify({success:true,returnType:'PENDING'}));return;
      }
      res.end(JSON.stringify({id:currentId,...current}));return;
    }
    if (req.method==='POST' && req.url.endsWith('/retry')) {
      const owned=req.url.includes('/generator/'), old=owned?generatorState:state;
      if(owned ? req.headers.authorization !== 'Bearer synthetic-artist-session' : req.headers['x-portfolio-delivery'] !== secret){res.writeHead(404);res.end('{}');return;}
      let raw='';for await(const c of req)raw+=c;assert.deepEqual(JSON.parse(raw),{});
      if(old.status!=='FAILED'){res.writeHead(409);res.end(JSON.stringify({message:'Prvo provjeri status.'}));return;}
      if(owned)generatorRetries++;else retries++;
      res.end(JSON.stringify({id:owned?generatorRetryId:retryId,...(owned?generatorRetryState:retryState),amountCents:490,...(!owned?{deliverySecret:retrySecret}:{})}));return;
    }
    if (req.url.includes('/artist-subscriptions/') || req.url.includes('/allsecure/premium/')) {
      if (req.headers.authorization !== 'Bearer synthetic-artist-session') { res.writeHead(401);res.end('{}');return; }
      if(req.method==='POST' && req.url==='/artist-subscriptions/billing/intents') {
        let raw='';for await(const part of req)raw+=part;const data=JSON.parse(raw);
        assert.equal(data.consent,true);assert.match(data.operationKey,/^[a-f0-9-]{36}$/i);assert(context.catalog.premiumAmountsCents.includes(data.amountCents));
        assert.equal(data.cardStorageConsent,true);assert.deepEqual(Object.keys(data).sort(),['amountCents','cardStorageConsent','consent','operationKey']);premiumAmount=data.amountCents;premiumIntents++;
        res.end(JSON.stringify({id:premiumId,...premiumState,amountCents:premiumAmount}));return;
      }
      if(req.method==='POST' && req.url===`/payments/allsecure/premium/attempts/${premiumId}/debit`) {
        let raw='';for await(const part of req)raw+=part;const data=JSON.parse(raw);
        assert.equal(data.transactionToken,'synthetic-payment-js-token');assert.equal(data.returnOrigin,base);assert.equal(data.cardStorageConsent,true);
        premiumCalls++;premiumState.allsecureStarted=true;res.end(JSON.stringify({success:true,returnType:'PENDING'}));return;
      }
      if(req.method==='GET' && req.url===`/artist-subscriptions/billing/attempts/${premiumId}`) {res.end(JSON.stringify({id:premiumId,...premiumState}));return;}
      if(req.method==='GET' && req.url===`/artist-subscriptions/billing/attempts/${premiumId}/checkout-context`) {
        res.end(JSON.stringify({...context,product:'premium',variant:'PREMIUM',amountCents:premiumAmount,account:{name:'Test Artist',email:'artist@example.invalid'},quota:null,portfolio:null,status:premiumState.status,amountLocked:premiumState.allsecureStarted,purchase:{id:premiumId,...premiumState},catalog:{...context.catalog,premiumRecurringEnabled:true}}));return;
      }
      res.writeHead(404);res.end('{}');return;
    }
    const generator = req.url.includes('/generator-purchases/') || req.url.includes('/artist/promotions') || req.url.includes('/allsecure/generator/');
    if (generator) {
      if (req.headers.authorization !== 'Bearer synthetic-artist-session') { res.writeHead(401); res.end('{}'); return; }
      if (req.method === 'POST' && req.url === '/artist/promotions/purchases') {
        let body=''; for await(const chunk of req)body+=chunk;
        const data=JSON.parse(body);assert.deepEqual(Object.keys(data),['operationKey']);assert.match(data.operationKey,/^[a-f0-9-]{36}$/i);
        generatorIntents++;res.end(JSON.stringify({id:generatorId,amountCents:490,currency:'EUR',...generatorState}));return;
      }
      if (req.method === 'POST' && req.url === '/payments/allsecure/generator/purchases/'+generatorId+'/debit') {
        let body='';for await(const chunk of req)body+=chunk;const data=JSON.parse(body);
        assert.equal(data.transactionToken,'synthetic-payment-js-token');assert.equal(data.returnOrigin,base);
        generatorCalls++;generatorState.allsecureStarted=true;res.end(JSON.stringify({purchaseId:generatorId,success:true,returnType:'PENDING'}));return;
      }
      if (req.method === 'GET' && req.url === '/artist/promotions/purchases/'+generatorId) {
        res.end(JSON.stringify({id:generatorId,...generatorState}));return;
      }
      if (req.method === 'GET' && req.url === '/portfolio-commerce/generator-purchases/'+generatorId+'/checkout-context') {
        res.end(JSON.stringify({...context,product:'generator',variant:'GENERATOR_FREE',account:{name:'Test Artist',email:'artist@example.invalid'},
          quota:{plan:'FREE',limit:1,used:1,reserved:0,remaining:0},portfolio:null,status:generatorState.status,
          catalog:{...context.catalog,mockPaymentsEnabled:false},purchase:{id:generatorId,...generatorState}}));return;
      }
      res.writeHead(404);res.end('{}');return;
    }
    if (req.headers['x-portfolio-delivery'] !== secret) { res.writeHead(404); res.end('{}'); return; }
    if (req.method === 'GET' && req.url === `/portfolio-commerce/purchases/${id}/checkout-context`) {
      res.end(JSON.stringify({ ...context, status: state.status, purchase: { id, ...state } })); return;
    }
    if (req.method === 'GET' && req.url === `/portfolio-commerce/purchases/${id}/pdf`) {
      if (state.status !== 'PAID') { res.writeHead(403); res.end('{}'); return; }
      pdfDownloads++;
      res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', 'attachment; filename="portfolio.pdf"');
      res.setHeader('Cache-Control', 'no-store'); res.end('%PDF-1.7\n% isolated transport fixture\n%%EOF'); return;
    }
    if (req.method === 'POST' && req.url === `/payments/allsecure/purchases/${id}/debit`) {
      let body = ''; for await (const chunk of req) body += chunk;
      const data = JSON.parse(body);
      assert.equal(data.transactionToken, 'synthetic-payment-js-token');
      assert.equal(data.customer.firstName,'Test');assert.equal(data.customer.lastName,'Guest');assert.equal(data.customer.email,undefined);
      const {billingPhone,...identity}=data.customer;lastDebitCustomer=data.customer;
      if(identity.billingCity)assert.deepEqual(identity,{firstName:'Test',lastName:'Guest',billingAddress1:'Ulica 1',billingCity:'Podgorica',billingPostcode:'81000',billingCountry:'ME'});
      if(billingPhone)assert.match(billingPhone,/^\+?\d{6,15}$/);
      assert.equal(data.returnOrigin, base);
      calls++; state.allsecureStarted = true;
      await new Promise(resolve => setTimeout(resolve, 600));
      if (redirectDebit) { res.end(JSON.stringify({purchaseId:id,success:true,returnType:'REDIRECT',redirectUrl:'https://bank-confirmation.example.invalid/3ds'}));return; }
      res.end(JSON.stringify({ purchaseId: id, success: true, returnType: 'PENDING' })); return;
    }
    if (req.method === 'GET' && req.url === `/portfolio-commerce/purchases/${id}`) {
      statusReads++;
      if (statusFailure) { res.writeHead(503); res.end('{}'); return; }
      res.end(JSON.stringify({ id, ...state })); return;
    }
    res.writeHead(404); res.end('{}');
  });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  write('package.json', JSON.stringify({ private: true }));
  fs.cpSync(path.join(root, 'apps/web/public/payments'), path.join(dir, 'public/payments'), { recursive: true });
  write('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['DOM', 'ES2022'], jsx: 'preserve', module: 'ESNext',
    moduleResolution: 'Bundler', esModuleInterop: true, resolveJsonModule: true, skipLibCheck: true, strict: true,
    baseUrl: path.join(root, 'apps/web'), paths: { '@/*': ['*'] } }, include: ['next-env.d.ts', 'app/**/*.tsx', 'app/**/*.ts', '.next/types/**/*.ts'] }));
  write('next.config.js', `const path=require('path');module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(path.join(root, 'apps/web'))};return c}}`);
  write('app/layout.tsx', `export default function Layout({children}:{children:React.ReactNode}){return <html lang="sr"><head><style>{'*{box-sizing:border-box}main{padding:32px 20px}@media(min-width:640px){main{padding:40px 32px}}@media(min-width:1024px){main{padding:48px 40px}}'}</style></head><body style={{margin:0,fontFamily:'Arial,sans-serif'}}><main>{children}</main></body></html>}`);
  write('app/page.tsx', `import {PaymentWorkspace} from '@/components/payment-workspace';import {PaymentPurchaseLoader} from '@/components/payment-purchase-loader';export default async function Page({searchParams}:{searchParams:Promise<Record<string,string>>}){const q=await searchParams;const c:any=${JSON.stringify(context)};const product=q.product||q.proizvod;if(product==='generator'){if(q.narudzbina)return <PaymentPurchaseLoader id={q.narudzbina} product="generator"/>;c.product='generator';c.variant='GENERATOR_FREE';c.purchase=null;c.portfolio=null;c.account={name:'Test Artist',email:'artist@example.invalid'};c.quota={plan:'FREE',limit:1,used:1,remaining:0,reserved:0};c.catalog.mockPaymentsEnabled=false;}if(product==='premium'){c.product='premium';c.variant='PREMIUM';c.purchase=null;c.amountCents=890;if(q.recurring||q.narudzbina){c.account={name:'Test Artist',email:'artist@example.invalid'};c.catalog.premiumRecurringEnabled=true;}if(q.narudzbina)return <PaymentPurchaseLoader id={q.narudzbina} product="premium"/>;}if(q.started){c.purchase.allsecureStarted=true;}return <PaymentWorkspace context={c}/> }`);
  write('app/preparation/page.tsx', `import {PaymentWorkspace} from '@/components/payment-workspace';export default function Page(){return <PaymentWorkspace context={${JSON.stringify({ ...context, variant:'PORTFOLIO_FREE', purchase:null, account:{name:'Test Artist',email:'artist@example.invalid'}, quota:{plan:'FREE',used:1,limit:1,remaining:0,reserved:0,periodEnd:null}, portfolio:{...context.portfolio,id:freshProjectId} })} as any}/>}`);
  write('app/branding/page.tsx', `import {PaymentBranding} from '@/components/payment-branding';export default function Page(){return <><PaymentBranding/><div style={{background:'#0b0d12',padding:24}}><PaymentBranding variant="footer" tone="dark"/></div></>}`);
  write('app/saved-card/page.tsx', `import {PremiumSavedCard} from '@/components/premium-saved-card';export const dynamic='force-dynamic';export default async function Page(){const r=await fetch(process.env.INTERNAL_API_BASE_URL+'/test-card-overview',{cache:'no-store'});return <PremiumSavedCard {...await r.json()}/>}`);
  write('app/api/artist/subscription/billing/[...path]/route.ts', `export const runtime='nodejs';export {GET,POST} from '@/app/api/artist/subscription/billing/[...path]/route';`);
  write('app/api/artist/promotions/purchases/[id]/allsecure-payment/route.ts', `export const runtime='nodejs';export {POST} from '@/app/api/artist/promotions/purchases/[id]/allsecure-payment/route';`);
  write('app/api/artist/promotions/purchases/[id]/retry/route.ts', `export {POST} from '@/app/api/artist/promotions/purchases/[id]/retry/route';`);
  write('app/api/portfolio-commerce/purchases/[id]/retry/route.ts', `export {POST} from '@/app/api/portfolio-commerce/purchases/[id]/retry/route';`);
  write('app/pretplata/placanje/page.tsx', `import Page from '../../page';import {PaymentPurchaseLoader} from '@/components/payment-purchase-loader';export default async function PaymentPage({searchParams}:{searchParams:Promise<Record<string,string>>}){const q=await searchParams;if(q.narudzbina&&q.proizvod==='portfolio')return <PaymentPurchaseLoader id={q.narudzbina} product="portfolio"/>;return <Page searchParams={Promise.resolve(q)}/>}`);
  write('app/portfolio-delivery/[id]/page.tsx', `export {default} from '@/app/portfolio-delivery/[id]/page';`);
  write('app/api/portfolio-commerce/purchases/[id]/email-access/route.ts', `export {POST} from '@/app/api/portfolio-commerce/purchases/[id]/email-access/route';`);
  write('app/api/artist/promotions/[[...path]]/route.ts', `export const runtime='nodejs';export {GET,POST,PUT} from '@/app/api/artist/promotions/[[...path]]/route';`);
  write('app/api/portfolio-commerce/purchases/[id]/allsecure-payment/route.ts', `export const runtime='nodejs';export {POST} from '@/app/api/portfolio-commerce/purchases/[id]/allsecure-payment/route';`);
  write('app/api/portfolio-commerce/[...operation]/route.ts', `export const runtime='nodejs';export {GET,POST} from '@/app/api/portfolio-commerce/[...operation]/route';`);
  const env = { ...process.env, NODE_ENV: productionBuild ? 'production' : 'development', INTERNAL_API_BASE_URL: `http://127.0.0.1:${api.address().port}`,
    NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY: 'synthetic-public-key', NEXT_TELEMETRY_DISABLED: '1' };
  if (productionBuild) {
    const build = spawnSync(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'build', '--webpack'], {
      cwd: dir, env, timeout: 180000,
      stdio: ['ignore', fs.openSync(path.join(out, 'build.log'), 'w'), fs.openSync(path.join(out, 'build.err.log'), 'w')],
    });
    assert.equal(build.status, 0, 'Production harness build failed; see build logs');
    check('Optimized Next production build succeeds and exposes sandbox via the test API catalog');
  }
  next = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), ...(productionBuild ? ['start'] : ['dev', '--webpack']), '-p', '3135'], {
    cwd: dir, env, stdio: ['ignore', fs.openSync(path.join(out, 'next.log'), 'w'), fs.openSync(path.join(out, 'next.err.log'), 'w')],
  });
  for (let n = 0; n < 120; n++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (next.exitCode !== null) throw Error('Next harness exited; see next.err.log');
    if (n === 119) throw Error('Next harness did not start');
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const browserContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await browserContext.addCookies([{ name: `portfolio_delivery_${id}`, value: secret, domain: 'localhost', path: `/api/portfolio-commerce/purchases/${id}`, httpOnly: true, sameSite: 'Strict' }]);
  page = await browserContext.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.exposeFunction('testTokenized', () => tokenizations++);
  await page.route(liveMode?'https://asxgw.com/**':'https://asxgw.paymentsandbox.cloud/**', route => route.fulfill({ contentType: 'application/javascript', body: `
    window.PaymentJs=class {
      init(key,number,cvv,ready){for(const id of [number,cvv]){const f=document.createElement('iframe');f.title=id.includes('number')?'Test card number':'Test CVV';document.getElementById(id).append(f);}setTimeout(ready,0);}
      tokenize(data,ok){window.testTokenized();setTimeout(()=>ok('synthetic-payment-js-token'),250);}
    };
  ` }));
  await page.goto(base);
  await expect(page.locator('[data-payment-branding="checkout"] img')).toHaveCount(3);
  assert.deepEqual(await page.locator('[data-payment-branding="checkout"] img').evaluateAll(es=>es.map(e=>e.alt)),['Visa','Maestro','Mastercard']);
  check('Card entry displays only Visa, Maestro and Mastercard');
  await expect(page.getByRole('button', { name: /Simuliraj|Mock/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Simuliraj uspješnu/ })).toHaveCount(0);
  const pay = page.getByRole('button', { name: payLabel+' · 4,90 EUR' });
  if(liveMode){await expect(page.getByText('AllSecure sandbox · bez stvarne naplate',{exact:true})).toHaveCount(0);check('LIVE card fields use the LIVE Payment.js source without a sandbox banner');}
  await expect(pay).toHaveCount(0);
  check('Legacy mock flag cannot show simulation controls; direct AllSecure checkout requires consent');
  for (const operation of ['mock/premium', 'mock/generator', `purchases/${id}/mock-payment`]) {
    const response = await browserContext.request.post(`${base}/api/portfolio-commerce/${operation}`, { data: { outcome: 'success' } });
    assert.equal(response.status(), 404);
    assert.equal(await response.text(), '');
  }
  check('Retired Next mock routes return 404 locally without forwarding a simulated confirmation');
  await page.getByRole('checkbox').check();
  await expect(pay).toBeEnabled();
  await pay.click();
  await expect(page.locator('section[aria-label="'+cardLabel+'"] [role="alert"]')).toContainText('ispravan mjesec');
  assert.equal(tokenizations, 0); assert.equal(calls, 0);
  check('Invalid expiry/name never tokenize or start payment');
  await page.getByPlaceholder('Ime i prezime', { exact: true }).fill('Test Guest');
  await page.getByPlaceholder('MM', { exact: true }).fill('12');
  await page.getByPlaceholder('GGGG', { exact: true }).fill(String(new Date().getFullYear() + 2));
  await pay.click();await expect(page.locator('section[aria-label="'+cardLabel+'"] [role="alert"]')).toContainText('ime i prezime kupca');
  assert.equal(tokenizations,0);assert.equal(calls,0);
  await page.getByLabel('Ime kupca',{exact:true}).fill('Test');await page.getByLabel('Prezime kupca',{exact:true}).fill('Guest');
  await expect(page.getByLabel('Adresa',{exact:true})).toBeVisible();await expect(page.getByText('Dodaj adresu za plaćanje · opciono',{exact:true})).toHaveCount(0);
  for(const label of ['Adresa','Grad','Poštanski broj','Država'])assert.equal(await page.getByLabel(label,{exact:true}).getAttribute('required'),'');
  await pay.click();await expect(page.locator('section[aria-label="'+cardLabel+'"] [role="alert"]')).toContainText('Unesi adresu');
  assert.equal(tokenizations,0);assert.equal(calls,0);
  await fillBillingAddress();
  await page.getByLabel('Država',{exact:true}).selectOption('');await pay.click();
  await expect(page.locator('section[aria-label="'+cardLabel+'"] [role="alert"]')).toContainText('Unesi adresu');assert.equal(tokenizations,0);
  await page.getByLabel('Država',{exact:true}).selectOption('ME');check('Address fields stay visible and every new checkout requires a complete address before tokenization');
  const phoneField=page.getByLabel('Telefon (opciono)',{exact:true});assert.equal(await phoneField.getAttribute('required'),null);
  await phoneField.fill('not a phone');await pay.click();await expect(page.locator('section[aria-label="'+cardLabel+'"] [role="alert"]')).toContainText('Provjeri broj telefona');
  assert.equal(tokenizations,0);assert.equal(calls,0);await phoneField.fill('00 382 (67) 123-456');
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.screenshot({ path: path.join(out, 'sandbox-mobile.png'), fullPage: true });
  check('Mobile sandbox layout has no horizontal overflow');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await pay.click();
  await expect(page.locator('[data-payment-progress="tokenizing"]')).toBeVisible();
  await expect(page.locator('[data-payment-progress="submitting"]')).toBeVisible();
  await page.screenshot({ path: path.join(out, 'payment-submitting-desktop.png') });
  check('Tokenization and bank submission have visible progress before the status screen');
  await expect(page.getByRole('button', { name: 'Provjeri status', exact: true })).toBeVisible();
  await expect.poll(() => calls, { timeout: 15000 }).toBe(1);
  assert.equal(tokenizations, 1);
  assert.equal(lastDebitCustomer.billingPhone,'+38267123456');check('Optional phone validates before tokenization and is normalized through the real BFF');
  await expect(page.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toHaveCount(0);
  assert(!(await page.evaluate(() => document.cookie)).includes(secret));
  check('Payment.js token crosses the real Next proxy; HttpOnly secret is never exposed; pending does not unlock PDF');
  await page.screenshot({ path: path.join(out, 'sandbox-pending-desktop.png'), fullPage: true });
  await page.reload();
  // A return/refresh loads this flag from the server context in the real application.
  await page.goto(base + '/?started=1');
  await expect(page.getByRole('button', { name: payLabel+' · 4,90 EUR' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Simuliraj uspješnu/ })).toHaveCount(0);
  assert.equal(calls, 1);
  check('An already submitted order cannot be resubmitted or switched to mock after reload');
  state.status = 'PAID';
  await expect(page.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toBeVisible({ timeout: 10000 });
  await expect(page.locator('[data-payment-result="paid"]')).toContainText('Plaćanje je uspješno');
  await page.screenshot({ path: path.join(out, 'sandbox-paid-desktop.png'), fullPage: true });
  check('Server status polling reveals download only after PAID');
  await page.clock.install({ time: new Date('2026-12-02T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-02T12:00:01Z'));
  const paidReads = statusReads;
  await page.clock.runFor(10_000);
  assert.equal(statusReads, paidReads);
  check('PAID stops automatic status requests');
  state.status = 'PENDING';
  await page.goto(base + '/?started=1');
  await page.waitForFunction(() => Object.keys(document.querySelector('form') || {}).some(key => key.startsWith('__reactProps')));
  await page.clock.runFor(2000);
  await expect.poll(() => statusReads).toBeGreaterThan(paidReads);
  await page.clock.fastForward(125_000);
  await expect(page.locator('p[role="status"]')).toContainText('Automatska provjera je zaustavljena');
  const stoppedReads = statusReads;
  await page.clock.runFor(60_000);
  assert.equal(statusReads, stoppedReads);
  assert.equal(calls, 1);
  await expect(page.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toHaveCount(0);
  check('PENDING stops within two minutes, stays unpaid and never sends another debit');
  state.status = 'PAID';
  await page.getByRole('button', { name: 'Provjeri status', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toBeVisible();
  assert.equal(statusReads, stoppedReads + 1); assert.equal(calls, 1);
  check('Manual status check still reveals a late verified payment after automatic polling stops');
  state.status = 'PENDING'; statusFailure = true;
  await page.goto(base + '/?started=1');
  await page.waitForFunction(() => Object.keys(document.querySelector('form') || {}).some(key => key.startsWith('__reactProps')));
  await page.clock.runFor(2000);
  await expect(page.locator('p[role="status"]')).toContainText('Automatska provjera statusa trenutno nije dostupna');
  const failedReads = statusReads;
  await page.clock.runFor(125_000);
  assert.equal(statusReads, failedReads); assert.equal(calls, 1);
  statusFailure = false;
  check('Status API failure stops automatic requests and leaves the payment unchanged');
  const operation = `/api/portfolio-commerce/purchases/${id}/allsecure-payment`;
  assert.equal((await browserContext.request.post(base + operation, { headers: { Origin: 'https://forged.invalid' }, data: { transactionToken: 'x' } })).status(), 403);
  assert.equal((await browserContext.request.post(base + operation, { headers: { Origin: base, 'Content-Type': 'text/plain' }, data: 'x' })).status(), 415);
  assert.equal((await browserContext.request.post(base + operation, { headers: { Origin: base }, data: { transactionToken: 'x'.repeat(9000) } })).status(), 413);
  assert.equal((await browserContext.request.post(base + operation, { headers: { Origin: base }, data: { transactionToken: 'x', returnOrigin: 'https://forged.invalid' } })).status(), 400);
  assert.equal((await browserContext.request.post(base + operation, { headers: { Origin: base, 'Content-Type': 'application/json' }, data: '{broken' })).status(), 400);
  const anonymous = await browser.newContext();
  assert.equal((await anonymous.request.post(base + operation, { headers: { Origin: base }, data: { transactionToken: 'x' } })).status(), 404);
  await anonymous.close();
  assert.equal(calls, 1);
  check('Real Next route derives return origin itself and rejects forged origins, malformed bodies, oversized body and missing cookie');
  await page.clock.resume();
  await browserContext.addCookies([{name:'artboard_artist_session',value:'synthetic-artist-session',domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await page.goto(base+'/?product=generator');
  const generatorPay=page.getByRole('button',{name:payLabel+' '+String.fromCharCode(183)+' 4,90 EUR'});
  await expect(generatorPay).toHaveCount(0);
  const prepareGenerator = page.getByRole('button', { name: 'Nastavi na unos kartice', exact: true });
  await expect(prepareGenerator).toBeDisabled();
  await page.getByRole('checkbox').check();
  await page.route('**/api/artist/promotions/purchases', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Synthetic preparation failure' }) }));
  await prepareGenerator.click();
  await expect(page.locator('form p[role="alert"]')).toContainText('Synthetic preparation failure');
  await expect(generatorPay).toHaveCount(0);
  assert.equal(generatorIntents, 0); assert.equal(generatorCalls, 0);
  await page.unroute('**/api/artist/promotions/purchases');
  await prepareGenerator.click();
  await expect(generatorPay).toBeVisible();
  await expect(page.getByLabel('Sažetak narudžbine')).toContainText(generatorId);
  assert.equal(generatorIntents, 1); assert.equal(generatorCalls, 0);
  check('Generator preparation failure keeps card fields hidden; retry prepares one order without a debit');
  await page.reload();
  await expect(prepareGenerator).toHaveCount(0);
  await expect(page.getByLabel('Sažetak narudžbine')).toContainText(generatorId);
  await expect(generatorPay).toHaveCount(0);
  assert.equal(generatorIntents, 1); assert.equal(generatorCalls, 0);
  await page.getByRole('checkbox').check();
  check('Refreshing a prepared order preserves its reference, requests fresh consent and creates no additional order');
  await page.getByPlaceholder('Ime i prezime',{exact:true}).fill('Test Artist');
  await page.getByLabel('Ime kupca',{exact:true}).fill('Test');await page.getByLabel('Prezime kupca',{exact:true}).fill('Artist');
  await fillBillingAddress();
  await page.getByPlaceholder('MM',{exact:true}).fill('12');
  await page.getByPlaceholder('GGGG',{exact:true}).fill(String(new Date().getFullYear()+2));
  await expect(generatorPay).toBeEnabled();
  await generatorPay.dblclick();
  await expect.poll(()=>generatorCalls,{timeout:15000}).toBe(1);assert.equal(generatorIntents,1);
  assert.equal(calls,1);assert(!(await page.evaluate(()=>document.cookie)).includes('synthetic-artist-session'));
  await expect(page.getByRole('link',{name:'Preuzmi PDF',exact:true})).toHaveCount(0);
  assert((await page.url()).includes('proizvod=generator&narudzbina='+generatorId));
  check('Generator bank flow works without mock: one authenticated intent, one debit, no PDF access');
  await page.reload();
  await expect(page.getByRole('button',{name:'Provjeri status',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:/Plati (?:testnom )?karticom/})).toHaveCount(0);
  assert.equal(generatorIntents,1);assert.equal(generatorCalls,1);
  check('Generator return and refresh load the same owned order without another purchase/debit');
  generatorState.status='PAID';
  await page.getByRole('button',{name:'Provjeri status',exact:true}).click();
  await expect(page.locator('p[role="status"]')).toContainText('Dodato je 10 objava');
  await expect(page.getByRole('link',{name:'Otvori Generator i provjeri kredite',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Preuzmi PDF',exact:true})).toHaveCount(0);
  await page.screenshot({path:path.join(out,'generator-paid-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.screenshot({path:path.join(out,'generator-paid-mobile.png'),fullPage:true});
  await page.setViewportSize({width:1440,height:1000});
  check('Server-confirmed Generator success shows credits/account action with responsive layout');
  generatorState.status='FAILED';generatorState.receipt=declineReceipt(generatorId,'GENERATOR_PACK','2003','Issuer: payment limit exceeded');await page.reload();
  await expect(page.locator('[data-payment-result="failed"]')).toContainText('Razlog odbijanja: Issuer: payment limit exceeded');
  await expect(page.locator('[data-payment-result="failed"]')).toContainText('Kod rezultata: 2003');
  check('Generator failure prominently displays the supplied issuer reason and response code');
  await expect(page.locator('p[role="status"]')).toContainText('Krediti');
  await expect(page.getByRole('link',{name:'Otvori Generator i provjeri kredite',exact:true})).toHaveCount(0);
  check('Generator failed payment does not claim granted credits');
  const generatorOperation='/api/artist/promotions/purchases/'+generatorId+'/allsecure-payment';
  assert.equal((await browserContext.request.post(base+generatorOperation,{headers:{Origin:'https://forged.invalid'},data:{transactionToken:'x'}})).status(),403);
  assert.equal((await browserContext.request.post(base+generatorOperation,{headers:{Origin:base},data:{transactionToken:'x',returnOrigin:'https://forged.invalid'}})).status(),400);
  const guestContext=await browser.newContext();
  assert.equal((await guestContext.request.post(base+generatorOperation,{headers:{Origin:base},data:{transactionToken:'x'}})).status(),401);
  assert.equal((await guestContext.request.get(base+'/api/portfolio-commerce/generator-purchases/'+generatorId+'/checkout-context')).status(),401);
  assert.equal((await guestContext.request.get(base+'/api/artist/promotions/purchases/'+generatorId)).status(),401);
  await guestContext.close();assert.equal(generatorCalls,1);
  check('Generator Next routes protect session-only status, context and debit and reject forged return origin');
  await page.goto(base + '/?product=premium');
  await expect(page.getByRole('button', { name: 'AllSecure sandbox', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Simuliraj uspješnu uplatu/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Plaćanje trenutno nije dostupno' })).toBeDisabled();
  check('Premium cannot fall back to mock when the bank checkout is unavailable');
  await page.goto(base+'/?product=premium&recurring=1');
  const premiumPay=page.getByRole('button',{name:/Plati (?:testnom )?karticom/});
  await expect(premiumPay).toHaveCount(0);
  const preparePremium = page.getByRole('button', { name: 'Nastavi na unos kartice', exact: true });
  await expect(preparePremium).toBeDisabled();
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  const monthlyConsent=page.getByRole('checkbox',{name:/Saglasan\/na sam sa mjesečnom/});
  const storageConsent=page.getByRole('checkbox',{name:/Saglasan\/na sam da AllSecure sačuva/});
  await expect(monthlyConsent).not.toBeChecked();await expect(storageConsent).not.toBeChecked();
  await monthlyConsent.check();await expect(preparePremium).toBeDisabled();await expect(premiumPay).toHaveCount(0);
  await storageConsent.check();await monthlyConsent.uncheck();await expect(preparePremium).toBeDisabled();await monthlyConsent.check();
  check('Premium requires two separate unchecked consents, including approved card-storage text');
  const amountTrack = await page.getByRole('slider').boundingBox();
  await page.mouse.click(amountTrack.x + 13 + (amountTrack.width - 26) * .72, amountTrack.y + amountTrack.height / 2);
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow','23');
  await preparePremium.click();
  await expect(premiumPay).toBeVisible();
  await expect(page.getByLabel('Sažetak narudžbine')).toContainText(premiumId);
  await expect(page.getByRole('slider')).toHaveAttribute('aria-disabled','false');
  await page.getByRole('slider').press('ArrowRight');
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow','24');
  await expect(premiumPay).toHaveCount(0);assert.equal(premiumCalls,0);
  await preparePremium.click();await expect(premiumPay).toBeVisible();assert.equal(premiumIntents,2);assert.equal(premiumAmount,2400);
  // Reload an existing CREATED attempt at the reported 23 EUR price.
  premiumAmount=2300;await page.reload();
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow','23');
  await monthlyConsent.check();await storageConsent.check();await expect(premiumPay).toBeVisible();
  await page.getByRole('slider').press('Home');await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow','8.9');
  await expect(premiumPay).toHaveCount(0);await preparePremium.click();await expect(premiumPay).toBeVisible();
  assert.equal(premiumIntents,3);assert.equal(premiumCalls,0);assert.equal(premiumAmount,890);
  check('Premium amount remains editable before debit, including a reloaded CREATED 23 EUR attempt; changing it requires explicit re-preparation');
  await page.getByPlaceholder('Ime i prezime',{exact:true}).fill('Test Subscriber');await page.getByLabel('Ime kupca',{exact:true}).fill('Test');await page.getByLabel('Prezime kupca',{exact:true}).fill('Subscriber');await page.getByPlaceholder('MM',{exact:true}).fill('12');await page.getByPlaceholder('GGGG',{exact:true}).fill(String(new Date().getFullYear()+2));
  await fillBillingAddress();
  await expect(premiumPay).toBeEnabled();await premiumPay.dblclick();
  await expect.poll(()=>premiumCalls).toBe(1);assert.equal(premiumIntents,3);
  await expect(page.getByRole('button',{name:'Provjeri status',exact:true})).toBeVisible();
  await expect(page.getByRole('slider')).toHaveAttribute('aria-disabled','true');
  await expect(page.locator('#premium-amount-lock')).toContainText('čekamo potvrdu prethodne naplate');
  await expect(page.getByRole('link',{name:'Preuzmi PDF',exact:true})).toHaveCount(0);
  check('Premium requires recurring consent and sends one owned price-frozen intent and INITIAL debit through real BFF');
  await page.reload();await expect(page.getByRole('button',{name:'Provjeri status',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:/Plati (?:testnom )?karticom/})).toHaveCount(0);assert.equal(premiumCalls,1);assert.equal(premiumIntents,3);
  check('Premium redirect/refresh restores the same attempt and never submits another debit');
  premiumState.status='PAID';await page.getByRole('button',{name:'Provjeri status',exact:true}).click();
  await expect(page.locator('p[role="status"]')).toContainText('Premium uplata');
  await expect(page.getByRole('link',{name:/Pregledaj testno Premium/})).toBeVisible();
  await page.screenshot({path:path.join(out,'premium-paid-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.screenshot({path:path.join(out,'premium-paid-mobile.png'),fullPage:true});await page.setViewportSize({width:1440,height:1000});
  check('Server-confirmed Premium activation has responsive success UI and membership action');
  premiumState.status='FAILED';premiumState.receipt=declineReceipt(premiumId,'PREMIUM','2021');await page.reload();await expect(page.locator('p[role="status"]')).toContainText('Premium nije aktiviran');
  await expect(page.locator('[data-payment-result="failed"]')).toContainText('Razlog odbijanja: 3D Secure potvrda nije uspjela.');
  await expect(page.locator('[data-payment-result="failed"]')).toContainText('Kod rezultata: 2021');
  check('Premium code-only failure displays its documented reason beside the failed status');
  await expect(page.getByRole('button',{name:'Pokušaj ponovo',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Pokušaj ponovo',exact:true}).click();
  await expect(premiumPay).toHaveCount(0);await expect(preparePremium).toBeDisabled();
  await expect(monthlyConsent).not.toBeChecked();await expect(storageConsent).not.toBeChecked();
  assert.equal(premiumCalls,1);assert.equal(premiumIntents,3);
  check('Definitive Premium failure offers a new explicit card payment without claiming activation');
  const premiumOperation=`/api/artist/subscription/billing/attempts/${premiumId}/allsecure-payment`;
  assert.equal((await browserContext.request.post(base+premiumOperation,{headers:{Origin:'https://forged.invalid'},data:{transactionToken:'x'}})).status(),403);
  assert.equal((await browserContext.request.post(base+premiumOperation,{headers:{Origin:base},data:{transactionToken:'x',returnOrigin:'https://forged.invalid'}})).status(),400);
  const anonPremium=await browser.newContext();assert.equal((await anonPremium.request.post(base+premiumOperation,{headers:{Origin:base},data:{transactionToken:'x'}})).status(),401);
  assert.equal((await anonPremium.request.get(base+`/api/artist/subscription/billing/attempts/${premiumId}`)).status(),401);await anonPremium.close();
  assert.equal(premiumCalls,1);check('Premium Next routes reject missing session, forged origin and browser-supplied return URL');

  // Synthetic bank redirect and return: never contacts a real bank or writes a real purchase.
  state={status:'PENDING',allsecureStarted:false};redirectDebit=true;
  await page.route('https://bank-confirmation.example.invalid/**',route=>route.fulfill({contentType:'text/html',body:'<h1>Test bank confirmation</h1>'}));
  await page.goto(base);await page.getByRole('checkbox').check();
  await page.getByPlaceholder('Ime i prezime',{exact:true}).fill('Test Guest');await page.getByLabel('Ime kupca',{exact:true}).fill('Test');await page.getByLabel('Prezime kupca',{exact:true}).fill('Guest');await page.getByPlaceholder('MM',{exact:true}).fill('12');await page.getByPlaceholder('GGGG',{exact:true}).fill(String(new Date().getFullYear()+2));
  await fillBillingAddress();
  const beforeRedirect=calls;
  await page.getByRole('button',{name:/Plati (?:testnom )?karticom/}).click();
  await expect(page).toHaveURL('https://bank-confirmation.example.invalid/3ds');
  assert.equal(calls,beforeRedirect+1);
  await page.goto(base+'/?started=1');
  await expect(page.locator('[data-payment-result="pending"]')).toContainText('Provjeravamo uplatu');
  await expect(page.locator('[data-payment-progress]')).toHaveCount(0);
  await expect(page.getByRole('button',{name:/Plati (?:testnom )?karticom/})).toHaveCount(0);
  state.status='CANCELED';await page.getByRole('button',{name:'Provjeri status',exact:true}).click();
  await expect(page.locator('[data-payment-result="failed"]')).toContainText('Plaćanje je otkazano');
  await expect(page.getByRole('link',{name:'Preuzmi PDF',exact:true})).toHaveCount(0);
  assert.equal(calls,beforeRedirect+1);
  check('Bank redirect returns to explicit verification; cancellation is clear and never unlocks or resubmits payment');
  state = { status: 'PAID', allsecureStarted: true }; statusFailure = false;
  await browserContext.clearCookies();
  const deliveryRequests = [];
  page.on('request', request => { if (request.url().startsWith(base)) deliveryRequests.push(request.url()); });
  await page.goto(`${base}/portfolio-delivery/${id}#access=${secret}`);
  await expect(page).toHaveURL(`${base}/pretplata/placanje?proizvod=portfolio&narudzbina=${id}`);
  await expect(page.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toBeVisible();
  assert.equal(pdfDownloads, 0, 'Opening an email does not consume a download');
  assert(deliveryRequests.every(url => !url.includes(secret)), 'Mail capability never appears in HTTP URLs');
  const deliveryCookie = (await browserContext.cookies()).find(c => c.name === `portfolio_delivery_${id}`);
  assert(deliveryCookie?.httpOnly && deliveryCookie.sameSite === 'Strict' && deliveryCookie.path === `/api/portfolio-commerce/purchases/${id}`);
  assert(!(await page.evaluate(() => document.cookie)).includes(secret));
  check('Email fragment is exchanged through the real Next route for a scoped HttpOnly cookie without exposing it in request URLs');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Preuzmi PDF', exact: true }).click();
  const file = await downloaded;
  assert.equal(file.suggestedFilename(), 'portfolio.pdf');
  await file.saveAs(path.join(out, 'isolated-delivery.pdf'));
  assert.equal(fs.readFileSync(path.join(out, 'isolated-delivery.pdf')).subarray(0, 5).toString(), '%PDF-');
  assert.equal(pdfDownloads, 1);
  await page.screenshot({ path: path.join(out, 'email-paid-delivery.png'), fullPage: true });
  check('Paid email delivery downloads PDF bytes through the real protected Next proxy');
  await browserContext.clearCookies();
  assert.equal((await browserContext.request.get(`${base}/api/portfolio-commerce/purchases/${id}/pdf`)).status(), 404);
  await page.goto(`${base}/portfolio-delivery/${id}#access=${'f'.repeat(64)}`);
  await expect(page.locator('p[role="alert"]')).toBeVisible();
  assert.equal(new URL(page.url()).hash, ''); assert(!(await browserContext.cookies()).some(c => c.name === `portfolio_delivery_${id}`));
  state.status = 'PENDING';
  await page.goto(`${base}/portfolio-delivery/${id}#access=${secret}`); await expect(page.locator('p[role="alert"]')).toBeVisible();
  assert(!(await browserContext.cookies()).some(c => c.name === `portfolio_delivery_${id}`)); assert.equal(pdfDownloads, 1);
  const foreignAccess = await browserContext.request.post(`${base}/api/portfolio-commerce/purchases/${id}/email-access`, { headers: { Origin: 'https://foreign.example.invalid' }, data: { token: secret } });
  assert.equal(foreignAccess.status(), 403);
  check('Wrong email token, unpaid purchase, missing cookie and foreign origin cannot unlock or consume a PDF');
  // Repeat payment preparation uses the actual new Next routes and fresh scoped
  // cookies. No real API, gateway, mailbox, database or storage is involved.
  state={status:'FAILED',allsecureStarted:true,receipt:declineReceipt(id,'PORTFOLIO','2006')};statusFailure=false;redirectDebit=false;
  await browserContext.addCookies([{name:`portfolio_delivery_${id}`,value:secret,domain:'localhost',path:`/api/portfolio-commerce/purchases/${id}`,httpOnly:true,sameSite:'Strict'}]);
  await page.goto(base+`/pretplata/placanje?proizvod=portfolio&narudzbina=${id}`);
  await expect(page.locator('[data-payment-result="failed"]')).toContainText('Razlog odbijanja: Nema dovoljno raspoloživih sredstava za plaćanje.');
  await expect(page.locator('[data-payment-result="failed"]')).toContainText('Kod rezultata: 2006');
  await page.screenshot({path:path.join(out,'decline-reason-desktop.png')});
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('[data-payment-result="failed"]')).toBeVisible();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:path.join(out,'decline-reason-mobile.png')});await page.setViewportSize({width:1440,height:1000});
  check('Guest Portfolio failure shows the reason and code immediately on desktop and mobile');
  await expect(page.getByRole('button',{name:'Pokušaj ponovo',exact:true})).toBeVisible();
  const beforeRetry=calls;
  await page.getByRole('button',{name:'Pokušaj ponovo',exact:true}).click();
  await expect(page).toHaveURL(base+`/pretplata/placanje?proizvod=portfolio&narudzbina=${retryId}`);
  await expect(page.getByRole('button',{name:/Plati (?:testnom )?karticom/})).toHaveCount(0);
  assert.equal(calls,beforeRetry);assert.equal(retries,1);
  const retryCookie=(await browserContext.cookies()).find(c=>c.name===`portfolio_delivery_${retryId}`);
  assert(retryCookie?.httpOnly && retryCookie.path===`/api/portfolio-commerce/purchases/${retryId}`);
  assert(!(await page.content()).includes(retrySecret));
  const retryPath=base+`/api/portfolio-commerce/purchases/${id}/retry`;
  const retryResponse=await browserContext.request.post(retryPath,{headers:{Origin:base},data:{}});
  assert.equal(retryResponse.status(),200);assert(!JSON.stringify(await retryResponse.json()).includes(retrySecret));
  assert.equal((await browserContext.request.post(retryPath,{headers:{Origin:'https://forged.invalid'},data:{}})).status(),403);
  assert.equal((await browserContext.request.post(retryPath,{headers:{Origin:base},data:{amountCents:1}})).status(),400);
  check('Portfolio failure offers retry; real proxy installs a private successor cookie without exposing its secret or submitting a debit');
  await page.getByRole('checkbox').check();
  await page.getByPlaceholder('Ime i prezime',{exact:true}).fill('Retry Guest');await page.getByLabel('Ime kupca',{exact:true}).fill('Retry');await page.getByLabel('Prezime kupca',{exact:true}).fill('Guest');await page.getByPlaceholder('MM',{exact:true}).fill('12');await page.getByPlaceholder('GGGG',{exact:true}).fill(String(new Date().getFullYear()+2));
  await fillBillingAddress();
  await page.getByRole('button',{name:/Plati (?:testnom )?karticom/}).click();
  await expect.poll(()=>calls).toBe(beforeRetry+1);
  await expect(page.getByRole('button',{name:'Provjeri status',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Pokušaj ponovo',exact:true})).toHaveCount(0);
  retryState.status='PAID';await page.getByRole('button',{name:'Provjeri status',exact:true}).click();
  await expect(page.getByRole('link',{name:'Preuzmi PDF',exact:true})).toBeVisible();
  await page.screenshot({path:path.join(out,'retry-paid-portfolio.png'),fullPage:true});
  check('Retry requires fresh consent and card submission; pending cannot retry and only confirmed successor success unlocks PDF');
  await browserContext.addCookies([{name:'artboard_artist_session',value:'synthetic-artist-session',domain:'localhost',path:'/',httpOnly:true}]);
  generatorState={status:'FAILED',allsecureStarted:true};
  await page.goto(base+`/pretplata/placanje?proizvod=generator&narudzbina=${generatorId}`);
  const beforeGeneratorRetry=generatorCalls;
  await page.getByRole('button',{name:'Pokušaj ponovo',exact:true}).click();
  await expect(page).toHaveURL(base+`/pretplata/placanje?proizvod=generator&narudzbina=${generatorRetryId}`);
  await expect(page.getByRole('button',{name:/Plati (?:testnom )?karticom/})).toHaveCount(0);
  assert.equal(generatorCalls,beforeGeneratorRetry);assert.equal(generatorRetries,1);
  const anonRetry=await browser.newContext();
  assert.equal((await anonRetry.request.post(base+`/api/artist/promotions/purchases/${generatorId}/retry`,{headers:{Origin:base},data:{}})).status(),401);
  assert.equal((await anonRetry.request.post(retryPath,{headers:{Origin:base},data:{}})).status(),404);
  await anonRetry.close();
  check('Generator failure also opens a new explicit checkout; retry routes preserve owner/capability authorization');
  const beforePreparationCalls = calls, beforePreparationTokens = tokenizations;
  let portfolioPreparations = 0;
  await page.route(`**/api/portfolio-commerce/projects/${freshProjectId}/purchase`, async route => {
    portfolioPreparations++;
    const body = route.request().postDataJSON();
    assert.match(body.operationKey, /^[a-f0-9-]{36}$/i);
    assert.match(body.deliverySecret, /^[a-f0-9]{64}$/i);
    const message = 'Sadržaj narudžbine je sačuvan. ' + (liveMode ? 'Plaćanje karticom je dostupno.' : 'Dostupno je testno plaćanje; stvarni novac se ne naplaćuje.');
    await route.fulfill({ contentType:'application/json', body:JSON.stringify({id:freshPurchaseId,status:'PENDING',amountCents:490,checkoutAvailable:true,message}) });
  });
  await page.goto(base + '/preparation');
  await expect(page.getByRole('button',{name:/Plati (?:testnom )?karticom/})).toHaveCount(0);
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'Nastavi na unos kartice',exact:true}).click();
  await expect(page.getByRole('button',{name:/Plati (?:testnom )?karticom/})).toBeVisible();
  await expect(page.getByLabel('Sažetak narudžbine')).toContainText(freshPurchaseId);
  if (liveMode) await expect(page.getByText(/testno plaćanje; stvarni novac se ne naplaćuje/)).toHaveCount(0);
  const orderBeforeFields = await page.locator('[aria-label="Sažetak narudžbine"]').evaluate((summary,label) => Boolean(summary.compareDocumentPosition(document.querySelector('[aria-label="'+label+'"]')) & Node.DOCUMENT_POSITION_FOLLOWING),cardLabel);
  assert(orderBeforeFields);assert.equal(portfolioPreparations,1);assert.equal(calls,beforePreparationCalls);assert.equal(tokenizations,beforePreparationTokens);
  check('Fresh owner Portfolio checkout shows a real order reference before card fields without tokenizing or charging');
  await page.goto(base+'/branding');
  for(const width of [1440,768,390,320]){
    await page.setViewportSize({width,height:1000});
    assert.deepEqual(await page.locator('[data-payment-branding="checkout"] img').evaluateAll(es=>es.map(e=>e.alt)),['Visa','Maestro','Mastercard']);
    assert.deepEqual(await page.locator('[data-payment-branding="footer"] img').evaluateAll(es=>es.map(e=>e.alt)),['Visa','Maestro','Mastercard','Hipotekarna banka','AllSecure','Visa Secure','Mastercard Identity Check']);
    await expect.poll(()=>page.locator('[data-payment-branding] img').evaluateAll(es=>es.every(e=>e.complete&&e.naturalWidth>0))).toBe(true);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  check('Checkout contains only three card brands; all seven required footer marks remain loaded in order at four widths');
  // Real saved-card UI and BFF; synthetic gateway state only. No real deletion.
  await page.setViewportSize({width:1440,height:1000});await page.goto(base+'/saved-card');
  const cardSection=page.locator('[data-saved-premium-card]');
  await expect(cardSection).toContainText('411111');await expect(cardSection).toContainText('1111');await expect(cardSection).toContainText('VISA');
  await page.getByRole('button',{name:'Obriši karticu',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Obrisati sačuvanu karticu?'})).toBeFocused();
  await page.getByRole('button',{name:'Odustani',exact:true}).click();assert.equal(cardPosts.length,0);
  await page.getByRole('button',{name:'Obriši karticu',exact:true}).click();
  await page.getByRole('button',{name:'Potvrdi brisanje kartice',exact:true}).click();
  await expect(cardSection).toContainText('AllSecure je potvrdio brisanje kartice.');
  await expect(cardSection).toContainText('Već plaćeni Premium ostaje aktivan');
  assert.equal(cardPosts.length,1);await expect(page.getByRole('button',{name:'Obriši karticu',exact:true})).toHaveCount(0);
  await page.reload();await expect(cardSection).toContainText('AllSecure je potvrdio brisanje kartice.');assert.equal(cardPosts.length,1);
  check('Saved Premium card shows brand and first6/last4; explicit confirmed deletion persists after refresh and retains paid access');
  cardRemoval=null;cardMode='pending';cardFinish=false;await page.reload();
  await page.getByRole('button',{name:'Obriši karticu',exact:true}).click();await page.getByRole('button',{name:'Potvrdi brisanje kartice',exact:true}).click();
  await expect(cardSection).toContainText('Brisanje čeka potvrdu AllSecurea.');await expect(cardSection).toContainText('411111');
  await expect(page.getByRole('button',{name:'Obriši karticu',exact:true})).toHaveCount(0);
  const pendingPostCount=cardPosts.length;cardFinish=true;
  await page.getByRole('button',{name:'Provjeri status brisanja',exact:true}).click();
  await expect(cardSection).toContainText('AllSecure je potvrdio brisanje kartice.');assert.equal(cardPosts.length,pendingPostCount);assert(cardReads>0);
  check('Pending deletion retains the card and confirms only through a status read, without sending another removal');
  cardRemoval=null;cardMode='failure';cardFinish=false;await page.reload();
  await page.getByRole('button',{name:'Obriši karticu',exact:true}).click();await page.getByRole('button',{name:'Potvrdi brisanje kartice',exact:true}).click();
  await expect(cardSection).toContainText('AllSecure nije potvrdio brisanje kartice');await expect(cardSection).toContainText('411111');
  const failedKey=cardRemoval.id;cardMode='success';
  await page.getByRole('button',{name:'Obriši karticu',exact:true}).click();await page.getByRole('button',{name:'Potvrdi brisanje kartice',exact:true}).click();
  await expect(cardSection).toContainText('AllSecure je potvrdio brisanje kartice.');assert.notEqual(cardRemoval.id,failedKey);
  check('Definitive failure keeps the card; a new explicit confirmation is required to retry');
  cardRemoval=null;cardMode='lost';await page.reload();
  await page.getByRole('button',{name:'Obriši karticu',exact:true}).click();await page.getByRole('button',{name:'Potvrdi brisanje kartice',exact:true}).click();
  await expect(cardSection).toContainText('Brisanje čeka potvrdu AllSecurea.');const lostCount=cardPosts.length;
  cardFinish=true;await page.getByRole('button',{name:'Provjeri status brisanja',exact:true}).click();
  await expect(cardSection).toContainText('AllSecure je potvrdio brisanje kartice.');assert.equal(cardPosts.length,lostCount);
  check('Lost removal response is recovered by status without duplicate deletion');
  const removalUrl=base+'/api/artist/subscription/billing/card-removals',body={operationKey:randomUUID(),cardId:savedCard.id,consent:true};
  assert.equal((await browserContext.request.post(removalUrl,{headers:{Origin:'https://foreign.invalid'},data:body})).status(),403);
  assert.equal((await browserContext.request.post(removalUrl,{headers:{Origin:base},data:{...body,padding:'x'.repeat(2200)}})).status(),413);
  const noSession=await browser.newContext();assert.equal((await noSession.request.post(removalUrl,{headers:{Origin:base},data:body})).status(),401);await noSession.close();
  assert.equal(cardPosts.length,lostCount);
  check('Saved-card BFF rejects foreign origin, anonymous access and oversized requests before contacting backend');
  cardRemoval=null;cardMode='success';await page.reload();
  for(const width of [1440,768,390,320]){
    await page.setViewportSize({width,height:1000});await expect(cardSection).toBeVisible();
    await page.getByRole('button',{name:'Obriši karticu',exact:true}).click();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:path.join(out,'saved-card-'+width+'.png'),fullPage:true});
    await page.getByRole('button',{name:'Odustani',exact:true}).click();
  }
  check('Saved-card confirmation fits desktop, tablet and both phone widths without horizontal overflow');
  assert.deepEqual(errors, []);
  check('No browser runtime errors');
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ checks, errors }, null, 2));
  console.log(JSON.stringify({ checks, errors }, null, 2));
})().catch(async error => {
  console.error(error);
  if (page) await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }).catch(() => {});
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  next?.kill();
  if (api) await new Promise(resolve => api.close(resolve));
});
