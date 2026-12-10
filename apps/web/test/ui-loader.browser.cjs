// Isolated UI only: no purchases, external gateway, database or storage.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { build } = require('esbuild'), { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..'), out = path.join(root, '.tmp/ui-loader');
(async () => {
  let server, browser;
  try {
    fs.mkdirSync(out, { recursive: true });
    const bundle = await build({ stdin: { resolveDir: root, loader: 'tsx', contents: `
      import {StrictMode,useState} from 'react';import{createRoot}from'react-dom/client';
      import{UiLoader,UiLoaderMark}from'./apps/web/components/ui-loader';import{UiLoadingOverlay}from'./apps/web/components/ui-loading-overlay';
      import{UiFeedbackProvider,useUiLoadingState}from'./apps/web/components/ui-feedback-provider';
      import DashboardLoading from './apps/web/app/artist/dashboard/loading';
      import SubscriptionLoading from './apps/web/app/artist/subscription/loading';
      import GeneratorLoading from './apps/web/app/generator/loading';
      import QrLoading from './apps/web/app/qr-vizit-karta/loading';
      import PortfolioLoading from './apps/web/app/portfolio-builder/loading';
      import PageLoading from './apps/web/app/loading';
      import PaymentLoading from './apps/web/app/pretplata/loading';
      const routes=[DashboardLoading,SubscriptionLoading,GeneratorLoading,QrLoading,PortfolioLoading,PageLoading,PaymentLoading];
      function App(){const[route,R]=useState(-1),[modal,M]=useState(false),[panel,P]=useState(false),[count,C]=useState(0),[a,A]=useState(false),[b,B]=useState(false);useUiLoadingState(a);useUiLoadingState(b);const RouteLoader=routes[route];
        return <><h1>ArtBoard · Učitavanje</h1><nav><button id="outside" onClick={()=>C(count+1)}>Druga radnja: {count}</button>
        <button id="panel" onClick={()=>{P(true);setTimeout(()=>P(false),1300)}}>Osvježi pregled</button>
        <button id="modal" onClick={()=>{M(true);setTimeout(()=>M(false),1500)}}>Generiši PDF</button>
        <button id="multiple" onClick={()=>{A(true);B(true);setTimeout(()=>A(false),600);setTimeout(()=>B(false),1600)}}>Dvije radnje</button>
        {routes.map((_,i)=><button key={i} id={'route-'+i} onClick={()=>{R(i);setTimeout(()=>R(-1),1300)}}>Stranica {i+1}</button>)}</nav>
        <div className="cards"><section><h2>Pregled portfolija</h2>{panel?<UiLoader label="Pripremamo PDF pregled" detail="Izmjene se obrađuju samo u ovoj kartici."/>:<div className="sample">Tvoj portfolio</div>}</section>
        <section className="dark"><h2>Radovi i kolekcije</h2><UiLoader label="Učitavamo kolekcije" detail="Ostatak stranice je dostupan."/><UiLoader variant="inline" label="Čuvanje…"/><button id="compact" disabled><UiLoader variant="inline" label="Čuvamo…"/></button><div id="payment-pending"><UiLoaderMark/> Provjeravamo uplatu</div></section></div>
        <UiLoadingOverlay active={modal} label="Generišemo tvoj PDF" detail="Pripremamo izabrane stranice i slike za preuzimanje."/>{RouteLoader?<RouteLoader/>:null}</>}
      createRoot(document.getElementById('root')).render(<StrictMode><UiFeedbackProvider><App/></UiFeedbackProvider></StrictMode>);` },
      bundle: true, write: false, outdir: path.join(out, 'bundle'), format: 'esm', jsx: 'automatic',
      tsconfig: path.join(root, 'apps/web/tsconfig.json') });
    const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).contents, css = bundle.outputFiles.find(f => f.path.endsWith('.css')).contents;
    const ssr = await build({ stdin: {resolveDir:root,loader:'tsx',contents:`import{renderToString}from'react-dom/server';import{UiLoadingOverlay}from'./apps/web/components/ui-loading-overlay';export const html=renderToString(<UiLoadingOverlay active label="Serversko učitavanje" detail="Vidljivo prije JavaScripta."/>);`},bundle:true,write:false,outdir:path.join(out,'ssr'),platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom','react-dom/server'],tsconfig:path.join(root,'apps/web/tsconfig.json')});
    const ssrFile=path.join(out,'ssr.cjs');fs.writeFileSync(ssrFile,ssr.outputFiles.find(f=>f.path.endsWith('.js')).contents);
    const initialHtml=require(ssrFile).html;
    assert(initialHtml.includes('data-ui-loading-fallback'), 'Active loader is visible in server HTML instead of returning null');
    assert(initialHtml.includes('data-ui-loader-mark="comet"'));
    server = http.createServer((req, res) => {
      if (req.url === '/ssr') {res.setHeader('Content-Type','text/html');res.end('<!DOCTYPE html><html><head><link rel="stylesheet" href="/app.css"></head><body>'+initialHtml+'</body></html>');}
      else if (req.url === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(js); }
      else if (req.url === '/app.css') { res.setHeader('Content-Type', 'text/css'); res.end(css); }
      else { res.setHeader('Content-Type', 'text/html'); res.end('<!DOCTYPE html><html lang="sr"><head><link rel="stylesheet" href="/app.css"><style>*{box-sizing:border-box}body{margin:0;padding:32px;background:#f7f7f9;font:16px Arial;color:#111318;overflow:scroll}h1{font-size:26px}h2{font-size:18px}nav{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:28px}button{padding:10px 16px;border:1px solid #dce0eb;border-radius:24px;background:white;color:#111318;font:inherit;cursor:pointer}.cards{display:grid;grid-template-columns:1fr 1fr;gap:22px;max-width:1000px}section{background:white;padding:24px;border-radius:24px}.dark{background:#111318;color:white}.sample{height:240px;display:grid;place-items:center;background:#eef0f6;border-radius:16px}@media(max-width:640px){body{padding:16px}.cards{grid-template-columns:1fr}}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>'); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1200, height: 850 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:1200,height:850}}),initialPage=await noJs.newPage();
    await initialPage.goto(`http://127.0.0.1:${server.address().port}/ssr`);
    await expect(initialPage.getByRole('status')).toBeVisible();
    await expect(initialPage.locator('[data-ui-loading-artwork]')).toHaveCount(0);
    await initialPage.screenshot({path:path.join(out,'server-before-hydration.png')});await noJs.close();
    await page.locator('#panel').click();
    await expect(page.getByRole('status').filter({ hasText: 'Pripremamo PDF pregled' })).toBeVisible();
    const panelMark = page.getByRole('status').filter({ hasText: 'Pripremamo PDF pregled' }).locator('[data-ui-loader-mark="comet"]');
    assert.equal(await panelMark.locator('> span').count(), 1, 'Panel uses one comet instead of three orbiting dots');
    const animation = await panelMark.locator('> span').evaluate(el => getComputedStyle(el).animationName);
    assert.notEqual(animation, 'none');
    assert.equal(await page.locator('#compact [data-ui-loader-mark="comet"] > span').evaluate(el => getComputedStyle(el).animationName), animation);
    assert.equal(await page.locator('#payment-pending [data-ui-loader-mark="comet"] > span').evaluate(el => getComputedStyle(el).animationName), animation);
    const compactMark = await page.locator('#compact [data-ui-loader-mark="comet"]').boundingBox(); assert(compactMark.width <= 44 && compactMark.height <= 18);
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await page.locator('#outside').click(); await expect(page.locator('#outside')).toHaveText('Druga radnja: 1');
    await page.screenshot({ path: path.join(out, 'panel-desktop.png') });
    await page.locator('#modal').click();
    const modal = page.getByRole('dialog', { name: 'Generišemo tvoj PDF', exact: true });
    await expect(modal).toBeVisible();
    await expect(modal.locator('[data-ui-loader="fullscreen"]')).toBeVisible();
    assert.equal(await modal.locator('[data-ui-loader-mark="comet"] > span').evaluate(el => getComputedStyle(el).animationName), animation);
    assert.equal(await modal.locator('[data-ui-loader="panel"]').count(), 0, 'Fullscreen does not reuse the panel/card loader');
    await expect(modal.locator('[data-ui-loading-artwork]')).toHaveCount(0);
    assert.equal(await page.locator('[data-ui-loader="panel"] [data-ui-loading-artwork]').count(),0,'Small scoped loaders stay compact');
    assert.equal(await modal.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(247, 247, 250)');
    assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
    await assert.rejects(() => page.locator('#outside').click({ timeout: 200 }));
    await page.keyboard.press('Escape'); await expect(modal).toBeVisible();
    await page.screenshot({ path: path.join(out, 'fullscreen-desktop.png') });
    await expect(modal).toHaveCount(0); await expect(page.locator('#modal')).toBeFocused();
    assert.equal(await page.evaluate(() => document.body.style.overflow), '');
    await page.locator('#multiple').click(); await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForTimeout(850); await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#modal').click(); await expect(modal).toBeVisible();
    const box = await modal.boundingBox(); assert(box.width <= 390 && box.height === 844);
    await page.screenshot({ path: path.join(out, 'fullscreen-mobile.png') });
    assert.equal(await modal.evaluate(el=>el.scrollWidth>el.clientWidth),false,'Mobile loader has no horizontal overflow');
    await expect(modal).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 568 });
    const compactButton = await page.locator('#compact').boundingBox(); assert(compactButton.x >= 0 && compactButton.x + compactButton.width <= 320);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#modal').click(); await expect(modal).toBeVisible();
    const status = modal.locator('[data-ui-loader="fullscreen"]');
    const statusBox = await status.boundingBox(); assert(statusBox.x >= 0 && statusBox.x + statusBox.width <= 320);
    assert.equal(await status.locator('> span:first-child > span').evaluate(el => getComputedStyle(el).animationName), 'none');
    await expect(modal.locator('svg')).toHaveCount(0);
    await page.screenshot({ path: path.join(out, 'fullscreen-small-reduced-motion.png') });
    await expect(modal).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.locator('[data-ui-loader="panel"] > span > span').first().evaluate(el => getComputedStyle(el).animationName), 'none');
    assert.equal(await page.locator('#compact [data-ui-loader-mark="comet"] > span').evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.screenshot({ path: path.join(out, 'panel-mobile-reduced-motion.png') });
    await page.setViewportSize({ width: 1200, height: 850 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const routeLabels = ['Učitavamo tvoj nalog', 'Učitavamo plan i potrošnju', 'Pripremamo Generator', 'Pripremamo tvoju QR vizit kartu', 'Pripremamo Portfolio Builder', 'Učitavamo stranicu', 'Pripremamo podatke o pretplati'];
    for (const [i, label] of routeLabels.entries()) {
      await page.locator('#route-' + i).click();
      const routeDialog = page.getByRole('dialog', { name: label, exact: true });
      await expect(routeDialog).toBeVisible();
      await expect(routeDialog.locator('[data-ui-loader="fullscreen"]')).toBeVisible();
      assert.equal(await routeDialog.locator('[data-ui-loader="panel"]').count(), 0);
      const bounds = await routeDialog.boundingBox(); assert.equal(bounds.width, 1200); assert.equal(bounds.height, 850);
      if (i === 0) await page.screenshot({ path: path.join(out, 'dashboard-loading-desktop.png') });
      await expect(routeDialog).toHaveCount(0); await expect(page.locator('#route-' + i)).toBeFocused();
      assert.equal(await page.evaluate(() => document.body.style.overflow), '');
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ status:'passed', serverRendered:true,routeLoadersVerified: routeLabels.length, creativeIllustrations:0,reducedMotion:true,sharedComet: ['panel-light', 'panel-dark', 'inline', 'button', 'payment-pending', 'fullscreen'], errors, screenshots: out }));
  } finally { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
