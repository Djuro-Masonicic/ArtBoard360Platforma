// Existing subscription panel + real Next session proxies, synthetic API only.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');const {chromium,expect:baseExpect}=require('@playwright/test');const expect=baseExpect.configure({timeout:20000});
const {randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/premium-subscription-browser'),dir=path.join(out,'harness'),base='http://localhost:3136';
const checks=[],errors=[];let api,next,browser,page,amountChanges=0,cancellations=0,reactivations=0;
const initial={state:'ACTIVE',effectivePlan:'PREMIUM',revision:null,account:{createdAt:'2026-12-01T10:00:00Z',email:'test@example.invalid'},
 billing:{subscriptionId:'77777777-7777-4777-8777-777777777777',provider:'allsecure',cancelAtPeriodEnd:false,activatedAt:'2026-12-01T10:00:00Z',periodStart:'2026-12-01T10:00:00Z',periodEnd:'2099-01-01T07:00:00Z',accessUntil:'2099-01-01T07:00:00Z',lastPremiumStart:null,lastPremiumEnd:null,monthlyAmountCents:890,pendingAmountCents:null,pendingAmountEffectiveAt:null,paymentMethod:null,lastFailedAt:null,failedAmountCents:null,nextRetryAt:null,attempts:0,maxAttempts:3,invoices:[{id:'fixture-invoice',periodStart:'2026-12-01T10:00:00Z',periodEnd:'2027-01-01T07:00:00Z',amountCents:890,status:'PAID',paidAt:'2026-12-01T10:00:00Z',automaticAttempts:0}]},
 usage:{portfolio:{known:true,limit:5,used:2,reserved:0,remaining:3,periodEnd:'2099-01-01T07:00:00Z'},instagram:{known:true,limit:10,used:3,periodEnd:'2099-01-01T07:00:00Z'},qr:{known:true,available:true}},
 capabilities:{canCancel:true,canReactivate:false,canChangeAmount:true,canUpdatePaymentMethod:false,providerConnected:true,generatorConnected:true},prices:{premiumMinimumCents:890,extraExportCents:490,instagramPackCents:490,currency:'EUR'},limitations:[]};
let current=structuredClone(initial);
let review={enabled:true,canRun:true,amountCents:890,attempt:null,message:'Jedna testna recurring naplata.'},reviewCharges=0,reviewTimeout=false;
const write=(file,value)=>{const p=path.join(dir,file);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,value);};
(async()=>{
 api=http.createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json');assert.equal(req.headers.authorization,'Bearer synthetic-artist-session');
  if(req.method==='GET'&&req.url==='/artist-subscriptions/billing/sandbox-renewal'){res.end(JSON.stringify(review));return;}
  if(req.method==='GET') {const q=new URL(req.url,'http://localhost').searchParams;const c=structuredClone(current);c.capabilities.canTestRecurring=q.get('review')==='true';
    if(['suspended','pending'].includes(q.get('state'))){c.state='SUSPENDED';c.effectivePlan='FREE';c.billing.attempts=3;c.billing.accessUntil=null;c.billing.suspendedAt='2027-01-03T07:00:00Z';c.capabilities.canChangeAmount=false;if(q.get('state')==='pending')c.billing.unresolvedAttemptId='77777777-7777-4777-8777-777777777778';}
    res.end(JSON.stringify(c));return;
  }
  let raw='';for await(const chunk of req)raw+=chunk;const data=JSON.parse(raw);
  if(req.url==='/artist-subscriptions/billing/sandbox-renewal'){
    assert.equal(data.consent,true);assert.equal(data.amountCents,890);assert.match(data.operationKey,/^[a-f0-9-]{36}$/i);
    assert.deepEqual(Object.keys(data).sort(),review.attempt?['afterAttemptId','amountCents','consent','operationKey']:['amountCents','consent','operationKey']);
    if(review.attempt)assert.equal(data.afterAttemptId,review.attempt.id);
    reviewCharges++;review={...review,canRun:!reviewTimeout,attempt:{id:randomUUID(),status:reviewTimeout?'PENDING':'PAID'}};
    res.statusCode=reviewTimeout?503:201;res.end(JSON.stringify(reviewTimeout?{message:'Ishod nije potvrđen. Provjeri status.'}:review.attempt));return;
  }
  if(req.url==='/artist-subscriptions/billing/amount'){assert.deepEqual(data,{amountCents:1600});amountChanges++;current.billing.pendingAmountCents=1600;current.billing.pendingAmountEffectiveAt=current.billing.periodEnd;res.end(JSON.stringify({pendingAmountCents:1600,effectiveDate:current.billing.periodEnd}));return;}
  assert.deepEqual(data,{});
  if(req.url==='/artist-subscriptions/cancel'){cancellations++;current.state='CANCELED_PENDING_EXPIRY';current.billing.cancelAtPeriodEnd=true;current.capabilities.canCancel=false;current.capabilities.canReactivate=true;}
  else if(req.url==='/artist-subscriptions/reactivate'){reactivations++;current.state='ACTIVE';current.billing.cancelAtPeriodEnd=false;current.capabilities.canCancel=true;current.capabilities.canReactivate=false;}
  else throw Error('Unexpected API path');res.end(JSON.stringify(current));
 });await new Promise(resolve=>api.listen(0,'127.0.0.1',resolve));
 write('package.json',JSON.stringify({private:true}));write('next.config.js',`module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(path.join(root,'apps/web'))};return c}}`);
 write('tsconfig.json',JSON.stringify({compilerOptions:{target:'ES2022',lib:['DOM','ES2022'],jsx:'preserve',module:'ESNext',moduleResolution:'Bundler',esModuleInterop:true,resolveJsonModule:true,skipLibCheck:true,strict:true,baseUrl:path.join(root,'apps/web'),paths:{'@/*':['*']}},include:['next-env.d.ts','app/**/*.tsx','app/**/*.ts','.next/types/**/*.ts']}));
 write('app/layout.tsx',`export default function Layout({children}:{children:React.ReactNode}){return <html><head><style>{'@media(min-width:640px){main{padding:40px 32px!important}}@media(min-width:1024px){main{padding:48px 40px!important}}'}</style></head><body style={{margin:0,fontFamily:'Arial'}}><main style={{padding:'32px 20px'}}>{children}</main></body></html>}`);
 write('app/page.tsx',`import {ArtistSubscriptionPanel} from '@/components/artist-subscription-panel';export default async function Page({searchParams}:{searchParams:Promise<Record<string,string>>}){const q=await searchParams;const r=await fetch(process.env.INTERNAL_API_BASE_URL+'/overview?state='+encodeURIComponent(q.state||'')+'&review='+encodeURIComponent(q.review||''),{headers:{Authorization:'Bearer synthetic-artist-session'},cache:'no-store'});return <ArtistSubscriptionPanel initialOverview={await r.json()}/>}`);
 write('app/api/artist/subscription/[action]/route.ts',`export {POST} from '@/app/api/artist/subscription/[action]/route';`);
 write('app/api/artist/subscription/billing/[...path]/route.ts',`export {GET,POST} from '@/app/api/artist/subscription/billing/[...path]/route';`);
 next=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'dev','--webpack','-p','3136'],{cwd:dir,env:{...process.env,NODE_ENV:'development',INTERNAL_API_BASE_URL:`http://127.0.0.1:${api.address().port}`,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore',fs.openSync(path.join(out,'next.log'),'w'),fs.openSync(path.join(out,'next.err.log'),'w')]});
 for(let i=0;i<120;i++){try{if((await fetch(base)).ok)break;}catch{}if(i===119)throw Error('Harness did not start');await new Promise(r=>setTimeout(r,500));}
 browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000}});await context.addCookies([{name:'artboard_artist_session',value:'synthetic-artist-session',url:base,httpOnly:true,sameSite:'Lax'}]);page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 await expect(page.getByRole('heading',{name:'Istorija Premium naplate'})).toBeVisible();checks.push('Owned billing history and real monthly amount render');
 await page.getByRole('button',{name:'Promijeni iznos',exact:true}).click();
 await expect(page.getByRole('combobox').getByRole('option',{name:'25,00 EUR'})).toHaveCount(1);
 for(const label of await page.getByRole('combobox').getByRole('option').allTextContents())assert.match(label,/\d+,\d{2}\s+EUR$/);
 await expect(page.getByText(/Iznos članstva biraš od/)).toContainText(/30,00\s+EUR/);
 await page.getByRole('combobox').selectOption('1600');await page.getByRole('button',{name:/Sa.uvaj iznos/}).click();await expect.poll(()=>amountChanges).toBe(1);await expect(page.getByRole('status')).toContainText(/Novi mjese.ni iznos/);assert.equal(current.billing.monthlyAmountCents,890);
 await expect(page.getByText(/Od .*16,00\s+EUR mjesečno/)).toBeVisible();checks.push('All amount choices and next-period summary use two decimal places and EUR');
 current.billing.paymentMethod={brand:'visa',first6:'411111',last4:'1111'};await page.reload();
 await page.getByRole('button',{name:/Otka.i .lanstvo/}).click();
 await expect(page.getByText(/Sačuvanu platnu karticu automatski ćemo ukloniti nakon isteka/)).toBeVisible();
 await page.getByRole('button',{name:'Potvrdi otkazivanje',exact:true}).click();await expect.poll(()=>cancellations).toBe(1);await expect(page.getByRole('button',{name:/Obnovi .lanstvo/,exact:true})).toBeVisible();
 await expect(page.getByText(/Sačuvanu platnu karticu uklanjamo nakon isteka/)).toBeVisible();checks.push('Cancellation discloses automatic card removal after paid expiry and exposes reactivation');
 await page.getByRole('button',{name:/Obnovi .lanstvo/,exact:true}).click();await expect.poll(()=>reactivations).toBe(1);assert.equal(current.billing.periodStart,initial.billing.periodStart);assert.equal(current.billing.periodEnd,initial.billing.periodEnd);checks.push('Reactivation retains the same paid period without a debit');
 await page.goto(base+'/?state=suspended');await expect(page.getByRole('link',{name:'Obnovi Premium novom uplatom',exact:true})).toBeVisible();await expect(page.getByText(/Automatski poku.aji: 3 od 3/)).toBeVisible();await page.screenshot({path:path.join(out,'suspended-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(out,'suspended-mobile.png'),fullPage:true});checks.push('Suspension shows three attempts and explicit recovery; mobile has no overflow');
 await page.goto(base+'/?state=pending');await expect(page.getByRole('link',{name:'Provjeri naplatu u toku',exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Obnovi Premium novom uplatom',exact:true})).toHaveCount(0);checks.push('Unknown outcome offers status, not another payment');
 await expect(page.getByRole('heading',{name:'AllSecure testna obnova'})).toHaveCount(0);checks.push('Ordinary accounts have no review controls or review requests');
 review.canRun=false;review.message='Prvo aktiviraj Premium uspješnom uplatom.';await page.goto(base+'/?review=true');
 await expect(page.getByRole('heading',{name:'AllSecure testna obnova'})).toBeVisible();await expect(page.getByRole('button',{name:/Pokreni testnu obnovu/})).toBeDisabled();await expect(page.getByRole('checkbox')).toHaveCount(0);checks.push('Review account without initial payment cannot trigger renewal');
 review.canRun=true;await page.reload();const consent=page.getByRole('checkbox',{name:/Potvr.ujem testnu recurring naplatu/});
 await expect(consent).toBeVisible();await expect(page.getByRole('button',{name:/Pokreni testnu obnovu/})).toBeDisabled();
 const csrf=await page.evaluate(async()=>{const r=await fetch('/api/artist/subscription/billing/sandbox-renewal',{method:'POST',headers:{'Content-Type':'text/plain'},body:'{}'});return r.status});assert.equal(csrf,415);assert.equal(reviewCharges,0);checks.push('Review BFF rejects unsupported request content before forwarding');
 await consent.check();await page.getByRole('button',{name:/Pokreni testnu obnovu/}).evaluate(button=>{button.click();button.click()});
 await expect.poll(()=>reviewCharges).toBe(1);await expect(page.getByRole('status')).toContainText('Testna recurring naplata je uspješna.');
 await expect(page.getByRole('link',{name:'Otvori detalje transakcije'})).toHaveAttribute('href',new RegExp('narudzbina='+review.attempt.id));
 const firstReviewId=review.attempt.id;
 await page.reload();await expect(page.getByRole('link',{name:'Otvori detalje transakcije'})).toBeVisible();await expect(page.getByRole('button',{name:/Pokreni testnu obnovu/})).toBeDisabled();
 await expect(page.getByRole('checkbox',{name:/Potvr.ujem testnu recurring naplatu/})).not.toBeChecked();assert.equal(reviewCharges,1);checks.push('Confirmed review debit is sent once; reload preserves it and requires fresh consent');
 await page.getByRole('checkbox',{name:/Potvr.ujem testnu recurring naplatu/}).check();await page.getByRole('button',{name:/Pokreni testnu obnovu/}).evaluate(b=>{b.click();b.click()});
 await expect.poll(()=>reviewCharges).toBe(2);assert.notEqual(review.attempt.id,firstReviewId);
 await expect(page.getByRole('status')).toContainText('Testna recurring naplata je uspješna.');
 await expect(page.getByRole('checkbox',{name:/Potvr.ujem testnu recurring naplatu/})).not.toBeChecked();checks.push('A separately confirmed next renewal uses the previous attempt and submits only once');
 for(const width of [1440,390,320]){await page.setViewportSize({width,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.locator('section[aria-labelledby="sandbox-renewal-title"]').screenshot({path:path.join(out,'review-'+width+'.png')});}checks.push('Review confirmation/status fits desktop and mobile');
 review={enabled:true,canRun:true,amountCents:890,attempt:null};reviewTimeout=true;await page.reload();await page.getByRole('checkbox',{name:/Potvr.ujem testnu recurring naplatu/}).check();await page.getByRole('button',{name:/Pokreni testnu obnovu/}).click();
 await expect(page.getByRole('status')).toContainText('Čekamo potvrdu');await expect(page.getByRole('button',{name:/Pokreni testnu obnovu/})).toHaveCount(0);assert.equal(reviewCharges,3);checks.push('Transport uncertainty retains the pending transaction instead of enabling another debit');
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors},null,2));console.info(JSON.stringify({checks,errors},null,2));
})().catch(async e=>{console.error(e);if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});process.exitCode=1;}).finally(async()=>{await browser?.close();next?.kill();if(api)await new Promise(r=>api.close(r));});
