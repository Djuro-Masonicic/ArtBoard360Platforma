// ARTBOARD_DASHBOARD_TEST_DATABASE_URL must point to a guarded local fixture DB.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/dashboard-plan-browser');
const dir = path.join(out, 'harness');
const base = 'http://localhost:3138';
const checks = [], metrics = [], errors = [];
let h, server, browser;
function write(file, content) {
  const target = path.join(dir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}
function check(name) { checks.push(name); }
(async () => {
  h = await require('../../api/test/artist-dashboard.fixture.cjs').dashboardHarness();
  const data = {};
  for (const plan of ['free', 'premium']) {
    const artist = await h.artist(plan === 'premium');
    const response = await h.request('/artist/dashboard', artist);
    assert.equal(response.status, 200);
    data[plan] = { subscription: response.data.subscription, payments: response.data.payments };
  }
  data.premium.subscription.usage.instagram.purchased = 10;
  data.used = structuredClone(data.free);
  data.used.subscription.usage.portfolio.used = 1;
  data.used.subscription.usage.portfolio.remaining = 0;
  data.used.subscription.usage.instagram.used = 1;
  data.used.subscription.usage.qr.available = false;
  data.unknown = structuredClone(data.free);
  for (const usage of Object.values(data.unknown.subscription.usage)) usage.known = false;
  write('package.json', JSON.stringify({ private: true }));
  write('next.config.js', `const path=require('path');module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=path.resolve(__dirname,'../../../apps/web');return c}}`);
  write('postcss.config.mjs', `export default {plugins:{'@tailwindcss/postcss':{}}}`);
  write('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['DOM','ES2022'], jsx: 'preserve', module: 'ESNext', moduleResolution: 'Bundler', esModuleInterop: true, resolveJsonModule: true, skipLibCheck: true, strict: true, baseUrl: '../../..', paths: { '@/*': ['apps/web/*'] } }, include: ['next-env.d.ts', 'app/**/*.tsx', '.next/types/**/*.ts'] }));
  write('app/harness.css', `@import '../../../../apps/web/app/globals.css';\n@source '../../../../apps/web';\nbody{margin:0}`);
  write('app/layout.tsx', `import './harness.css';export default function Layout({children}:{children:React.ReactNode}){return <html lang="sr"><body>{children}</body></html>}`);
  write('app/fixtures.json', JSON.stringify(data));
  write('app/page.tsx', `import{ArtistDashboardPlan}from'@/components/artist-dashboard-plan';import styles from'@/components/artist-dashboard.module.css';import reference from'@/components/artist-dashboard-reference.module.css';import fixtures from'./fixtures.json';export default async function Page({searchParams}:{searchParams:Promise<{plan?:string;theme?:string}>}){const p=await searchParams;const d=fixtures[(p.plan||'free') as keyof typeof fixtures];return <div className={styles.root+' '+reference.root} data-theme={p.theme||'light'}><main style={{maxWidth:1280,margin:'0 auto',padding:'24px 16px'}}><ArtistDashboardPlan subscription={d.subscription as any} initialPayments={d.payments as any}/></main></div>}`);
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: 'production' };
  if (!process.argv.includes('--reuse-build')) execFileSync(process.execPath, [path.join(root,'node_modules/next/dist/bin/next'),'build','--webpack'], { cwd: dir, env, stdio: ['ignore',fs.openSync(path.join(out,'build.log'),'w'),fs.openSync(path.join(out,'build.err.log'),'w')] });
  server = spawn(process.execPath, [path.join(root,'node_modules/next/dist/bin/next'),'start','-p','3138'], { cwd: dir, env, stdio: ['ignore',fs.openSync(path.join(out,'server.log'),'w'),fs.openSync(path.join(out,'server.err.log'),'w')] });
  let ready = false;
  for (let n=0;n<60;n++) { try { if ((await fetch(base)).ok) { ready=true;break; } } catch {} await new Promise(r=>setTimeout(r,500)); }
  assert(ready, 'Isolated browser server started');
  browser = await chromium.launch({ channel:'chrome',headless:true });
  const page = await browser.newPage();
  // The minimal component harness has no site favicon.
  await page.route('**/favicon.ico',route=>route.fulfill({status:204}));
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', e=>{if(e.type()==='error')errors.push(e.text());});
  for (const width of [1536,1024,390]) for (const theme of ['light','dark']) for (const plan of ['free','premium','used','unknown']) {
    await page.setViewportSize({width,height:960});
    await page.goto(`${base}?plan=${plan}&theme=${theme}`);
    await page.evaluate(()=>document.fonts.ready);
    const section = page.getByRole('region',{name:'Trenutni plan',exact:true});
    const cards = section.getByRole('region');
    await expect(cards).toHaveCount(3);
    await expect(cards.getByRole('img')).toHaveCount(3);
    for (const card of await cards.all()) await expect(card.getByRole('link')).toHaveCount(1);
    const measurements = await cards.evaluateAll(cards=>cards.map(card=>{
      const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};};
      return {card:box(card),bar:box(card.querySelector('[role=img]')),footer:box(card.lastElementChild),button:box(card.querySelector('a'))};
    }));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No horizontal overflow');
    if(width>=1024){
      for(const key of ['height','y']) assert(Math.max(...measurements.map(m=>m.card[key]))-Math.min(...measurements.map(m=>m.card[key]))<1,`Equal desktop cards: ${key}`);
      assert(Math.max(...measurements.map(m=>m.button.bottom))-Math.min(...measurements.map(m=>m.button.bottom))<1,'Aligned purchase buttons');
      assert(Math.max(...measurements.map(m=>m.footer.y))-Math.min(...measurements.map(m=>m.footer.y))<1,'Aligned purchase dividers');
    }else for(let i=1;i<3;i++)assert(measurements[i].card.y>measurements[i-1].card.bottom,'Cards stack on mobile');
    if(plan==='free')for(const card of await cards.all())await expect(card.getByText('0 od 1 iskorišćeno',{exact:true})).toBeVisible();
    if(plan==='used')for(const card of await cards.all())await expect(card.getByText('1 od 1 iskorišćeno',{exact:true})).toBeVisible();
    if(plan==='unknown')for(const card of await cards.all())await expect(card.getByText('Potrošnja trenutno nije dostupna.',{exact:true})).toBeVisible();
    if(plan==='premium'){
      await expect(cards.nth(0).getByText('Kupljene dodatne objave: 10 · ne ističu')).toBeVisible();
      await expect(cards.nth(2).getByRole('link')).toHaveAttribute('href','/qr-vizit-karta');
    }else await expect(cards.nth(2).getByRole('link')).toHaveAttribute('href','/pretplata/placanje?proizvod=premium');
    metrics.push({width,theme,plan,measurements});
    await section.screenshot({path:path.join(out,`plan-${plan}-${theme}-${width}.png`)});
    check(`${plan} / ${theme} / ${width}: cards, quota, links, layout`);
  }
  assert.deepEqual(errors,[],'No browser runtime or console errors');
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,metrics,errors},null,2));
  console.log(JSON.stringify({passed:checks.length,errors,screenshots:out}));
})().catch(e=>{fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.stack,checks,metrics,errors},null,2));console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)server.kill();if(h)await h.close();});
