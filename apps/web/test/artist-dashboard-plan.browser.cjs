// Real plan component, global styles and session BFF; synthetic ledger only.
// Backend union/pagination and recurring safety are covered by premium-billing.api.test.cjs.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{randomUUID}=require('node:crypto');
const {chromium,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/dashboard-plan-browser'),dir=path.join(out,'harness'),base='http://localhost:3138';
const checks=[],errors=[];let api,server,browser,page,historyReads=0;
const write=(f,v)=>{const p=path.join(dir,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,v);};
const row=(product,kind,amount,status='PAID')=>({id:randomUUID(),product,paymentKind:kind,amountCents:amount,currency:'EUR',status,paidAt:'2026-12-15T17:00:00Z',createdAt:'2026-12-15T16:59:00Z',receiptUrl:null,detailsUrl:product==='PREMIUM'?'/pretplata/placanje?proizvod=premium&narudzbina='+randomUUID():null});
const rows=[row('PREMIUM','RECURRING',2000),row('PREMIUM','INITIAL',2000),row('GENERATOR_PACK',null,490),row('CV',null,490,'REFUNDED')];
const payments={items:rows.slice(0,3),meta:{page:1,pageSize:3,total:4,totalPages:2}};
const sub={state:'ACTIVE',effectivePlan:'PREMIUM',billing:{monthlyAmountCents:2000,cancelAtPeriodEnd:false,accessUntil:'2027-01-15T17:30:00Z',periodEnd:'2027-01-15T17:30:00Z',paymentMethod:{brand:'visa',last4:'1111'}},
 usage:{portfolio:{known:true,limit:5,used:2,reserved:0,periodEnd:'2027-01-15T17:30:00Z'},instagram:{known:true,limit:10,used:3,reserved:0,purchased:10,periodEnd:'2027-01-15T17:30:00Z'},qr:{known:true,available:true}},
 prices:{premiumMinimumCents:890,extraExportCents:490,instagramPackCents:490}};
(async()=>{
 api=http.createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');assert.equal(req.headers.authorization,'Bearer synthetic-artist-session');
  assert.equal(req.url,'/artist/dashboard/payments?page=2');historyReads++;
  res.end(JSON.stringify({items:[rows[3]],meta:{...payments.meta,page:2}}));
 });await new Promise(r=>api.listen(0,'127.0.0.1',r));
 write('package.json',JSON.stringify({private:true}));write('next.config.js',`module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(path.join(root,'apps/web'))};return c}}`);
 write('tsconfig.json',JSON.stringify({compilerOptions:{target:'ES2022',lib:['DOM','ES2022'],jsx:'preserve',module:'ESNext',moduleResolution:'Bundler',esModuleInterop:true,resolveJsonModule:true,skipLibCheck:true,strict:true,baseUrl:path.join(root,'apps/web'),paths:{'@/*':['*']}},include:['next-env.d.ts','app/**/*.tsx','app/**/*.ts','.next/types/**/*.ts']}));
 write('postcss.config.mjs',`export default {plugins:{'@tailwindcss/postcss':{}}}`);
 write('app/harness.css',`@import '../../../../apps/web/app/globals.css';\n@import '../../../../apps/web/app/artboard/typography.css';\n@import '../../../../apps/web/app/artboard/ui.css';\n@source '../../../../apps/web';\nbody{margin:0}button,a{-webkit-tap-highlight-color:transparent}`);
 write('app/layout.tsx',`import './harness.css';export default function Layout({children}:{children:React.ReactNode}){return <html lang="sr" data-artboard-ui=""><body>{children}</body></html>}`);
 write('app/page.tsx',`import {ArtistDashboardPlan} from '@/components/artist-dashboard-plan';import styles from '@/components/artist-dashboard.module.css';export default async function Page({searchParams}:{searchParams:Promise<Record<string,string>>}){const q=await searchParams,s:any=${JSON.stringify(sub)},p:any=${JSON.stringify(payments)};if(q.state==='free'){s.effectivePlan='FREE';s.state='FREE';s.billing.paymentMethod=null;for(const u of [s.usage.instagram,s.usage.portfolio]){u.limit=1;u.used=0;u.periodEnd=null;}p.items=[];p.meta={page:1,pageSize:20,total:0,totalPages:1};}if(q.state==='canceled'){s.billing.cancelAtPeriodEnd=true;s.state='CANCELED_PENDING_EXPIRY';s.billing.paymentMethod=null;}return <main className={styles.root} data-theme={q.theme||'light'} style={{padding:24}}><div style={{maxWidth:1180,margin:'0 auto'}}><ArtistDashboardPlan subscription={s} initialPayments={p}/></div></main>}`);
 write('app/api/artist/dashboard/[...path]/route.ts',`export {GET,PATCH,POST} from '@/app/api/artist/dashboard/[...path]/route';`);
 const env={...process.env,NODE_ENV:'production',INTERNAL_API_BASE_URL:`http://127.0.0.1:${api.address().port}`,NEXT_TELEMETRY_DISABLED:'1'};
 const built=spawnSync(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'build','--webpack'],{cwd:dir,env,timeout:180000,stdio:['ignore',fs.openSync(path.join(out,'build.log'),'w'),fs.openSync(path.join(out,'build.err.log'),'w')]});
 assert.equal(built.status,0,'Optimized dashboard harness build failed');checks.push('Optimized Next build with real dashboard/global CSS succeeds');
 server=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'start','-p','3138'],{cwd:dir,env,stdio:['ignore',fs.openSync(path.join(out,'next.log'),'w'),fs.openSync(path.join(out,'next.err.log'),'w')]});
 for(let n=0;n<120;n++){try{if((await fetch(base)).ok)break;}catch{}if(n===119)throw Error('Plan harness did not start');await new Promise(r=>setTimeout(r,500));}
 browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext();
 await context.addCookies([{name:'artboard_artist_session',value:'synthetic-artist-session',url:base,httpOnly:true,sameSite:'Lax'}]);
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 for(const theme of ['light','dark'])for(const width of [1440,1024,768,390,320]){
  await page.setViewportSize({width,height:1000});await page.goto(base+'/?theme='+theme);
  await expect(page.getByRole('region',{name:'Trenutni plan'})).toContainText('20 €');
  const tools=page.getByRole('region',{name:'Tvoji alati i potrošnja'});await expect(tools.getByRole('region')).toHaveCount(3);
  await expect(tools.getByRole('progressbar')).toHaveCount(2);await expect(tools.getByRole('img',{name:'Neograničeno'})).toHaveCount(1);
  assert(await tools.locator('[data-filled="true"]').evaluateAll(es=>es.every(e=>getComputedStyle(e).backgroundImage.includes('linear-gradient'))));
  assert.equal(await page.getByRole('link',{name:'Upravljaj pretplatom',exact:true}).evaluate(e=>getComputedStyle(e).color),'rgb(255, 255, 255)');
  const history=page.getByRole('region',{name:'Istorija plaćanja'});await expect(history.getByRole('listitem')).toHaveCount(3);
  await expect(history).toContainText('Prva uplata');await expect(history).toContainText('Automatska obnova');
  await expect(history.getByRole('link',{name:/Detalji: Premium/})).toHaveCount(2);await expect(history.getByRole('button',{name:'Račun'})).toHaveCount(0);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const cards=await tools.getByRole('region').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return{y:r.y,height:r.height,bottom:r.bottom}}));
  if(width>=1024)assert(Math.max(...cards.map(c=>c.height))-Math.min(...cards.map(c=>c.height))<1);else assert(cards[1].y>cards[0].bottom);
  await page.screenshot({path:path.join(out,`plan-${theme}-${width}.png`),fullPage:true});checks.push(`${theme} ${width}: Premium history, quotas, responsive layout`);
 }
 await page.getByRole('button',{name:'Učitaj još',exact:true}).click();await expect(page.getByRole('listitem')).toHaveCount(4);assert.equal(historyReads,1);await expect(page.getByText('Refundirano',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Učitaj još',exact:true})).toHaveCount(0);checks.push('Pagination uses the real authenticated BFF and adds the next payment once');
 for(const state of ['free','canceled']){
  await page.goto(base+'/?state='+state);await expect(page.getByRole('region',{name:'Trenutni plan'})).toBeVisible();
  if(state==='free'){await expect(page.getByText('Još nema evidentiranih uplata')).toBeVisible();await expect(page.getByRole('link',{name:'Aktiviraj Premium',exact:true})).toHaveCount(2);}
  else {await expect(page.getByText('Obnova isključena',{exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'Trenutni plan'})).toContainText('Pristup do');}
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));checks.push(state+' state remains clear at phone width');
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,checks,errors},null,2));
})().catch(async e=>{console.error(e);if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});process.exitCode=1;}).finally(async()=>{await browser?.close();server?.kill();if(api)await new Promise(r=>api.close(r));});
