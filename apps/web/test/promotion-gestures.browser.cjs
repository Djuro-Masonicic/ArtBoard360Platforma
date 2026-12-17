// Actual editors with in-memory fixtures: no email, database, payments or storage writes.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { build } = require('esbuild'), { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..'), out = path.join(root, '.tmp/promotion-gestures');
fs.mkdirSync(out, { recursive: true });
let server, browser;
(async () => { try {
  const bundle = await build({ stdin: { resolveDir: root, loader: 'tsx', contents: `
    import React from 'react';import{createRoot}from'react-dom/client';
    import{PromotionEditor}from'./apps/web/components/promotion-editor';
    import{ArtistArtworkGallery}from'./apps/web/components/artist-artwork-gallery';
    const params=new URLSearchParams(location.search),theme=params.get('theme')||'light',template=Number(params.get('template')||0);
    const works=Array.from({length:4},(_,i)=>({id:'00000000-0000-4000-8000-00000000000'+i,title:'Rad '+(i+1),description:'Opis '+(i+1),imageUrl:'data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="hsl('+i*85+',60%,50%)"/></svg>')}));
    window.__calls=[];
    const initial={source:{name:'Test Artist',avatar:works[0].imageUrl,form:'n',profileUrl:'https://example.invalid/artist',shortUrl:'example.invalid/artist',works},theme,draft:{config:{artworkIds:works.map(w=>w.id).slice(0,template===9?1:4),template,version:0,color:theme,language:'ME',name:'Test Artist',instagram:'@test',title:null,publicationTitle:'Test objava',description:'',signature:'instagram'},revision:0,savedAt:null},usage:{plan:'PREMIUM',used:0,reserved:0,limit:10,remaining:10,purchased:0},available:true,history:{items:[],total:0,page:1,totalPages:1}};
    createRoot(document.getElementById('root')).render(params.has('gallery')?<ArtistArtworkGallery artistName="Test Artist" artworks={works}/>:<PromotionEditor initial={initial}/>);
  ` }, bundle: true, write: false, outdir: out, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error', plugins: [{ name: 'memory', setup(b) {
    b.onResolve({ filter: /^\// }, args => ({ path: args.path, external: true }));
    b.onResolve({ filter: /^@\/services\/promotions$/ }, () => ({ path: 'requests', namespace: 'mock' }));
    b.onResolve({ filter: /^@\/lib\/use-account-theme$/ }, () => ({ path: 'theme', namespace: 'mock' }));
    b.onResolve({ filter: /^next\/(link|navigation)$/ }, args => ({ path: args.path, namespace: 'mock' }));
    b.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path: name }) => ({ resolveDir: root, loader: 'tsx', contents: name === 'requests' ? `export async function promotionRequest(path,method,body){window.__calls.push({path,method,body});return{config:body.config,revision:body.revision+1,savedAt:'2026-12-17T20:00:00Z'}}` : name === 'theme' ? `import{useState}from'react';export function useAccountTheme(initial){const[theme,changeTheme]=useState(initial);return{theme,changeTheme,error:''}}` : name === 'next/link' ? `export const useLinkStatus=()=>({pending:false});export default function Link({children,...props}){return <a {...props}>{children}</a>}` : `export const useRouter=()=>({push(){}});export const usePathname=()=>'/generator';export const useSearchParams=()=>new URLSearchParams();` }));
  } }] });
  const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).text, css = bundle.outputFiles.find(f => f.path.endsWith('.css')).text;
  server = http.createServer((req, res) => { res.setHeader('Content-Type', req.url === '/app.js' ? 'text/javascript' : req.url === '/app.css' ? 'text/css' : 'text/html'); res.end(req.url === '/app.js' ? js : req.url === '/app.css' ? css : '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>*{box-sizing:border-box}body{margin:0}body:has([role="dialog"]){background:#eee}</style><div id="root"></div><script src="/app.js"></script>'); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }), errors = [], checks = [];
  page.on('pageerror', e => errors.push(e.message));
  for (const template of [0, 6, 9]) for (const theme of ['light', 'dark']) {
    await page.goto(base + '/?template=' + template + '&theme=' + theme);
    const stage = page.locator('[data-ab="promo-swipe"]'), nav = page.getByRole('group', { name: 'Navigacija slajdova' });
    await stage.hover();
    const surface = stage.locator('.promotion-preview-gesture');
    await surface.evaluate(el => { window.__gestureSurface = el; });
    for (const expected of [2, 3]) { await page.waitForTimeout(240); await page.mouse.wheel(65, 2); await expect(nav).toContainText('Slajd ' + expected + ' od'); }
    for (const expected of [2, 1]) { await page.waitForTimeout(240); await page.mouse.wheel(-65, 2); await expect(nav).toContainText('Slajd ' + expected + ' od'); }
    await page.mouse.wheel(1, 65); await expect(nav).toContainText('Slajd 1 od');
    assert.equal(await surface.evaluate(el => el === window.__gestureSurface), true, 'Wheel target must survive graphic replacement');
    // Replay hardware timestamps, independent of test runner/rendering latency.
    await surface.evaluate(el => {
      const start = performance.now() + 500;
      window.__wheel = (dx, offset) => { const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: dx, deltaY: 1 }); Object.defineProperty(event, 'timeStamp', { value: start + offset }); el.dispatchEvent(event); };
      for (const [dx, offset] of [[65, 0], [24, 80], [12, 160], [6, 240], [3, 320]]) window.__wheel(dx, offset);
    });
    await expect(nav).toContainText('Slajd 2 od');
    await page.evaluate(() => window.__wheel(65, 360)); await expect(nav).toContainText('Slajd 3 od');
    await stage.evaluate(el => el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: -80, ctrlKey: true })));
    await expect(nav).toContainText('Slajd 3 od');
    checks.push('Repeated stationary-pointer gestures: ' + template + '/' + theme);
  }
  await page.goto(base + '/');
  await page.getByRole('navigation', { name: 'Koraci' }).getByRole('button', { name: /Prilagodi/ }).click();
  async function range(name, value) { const slider = page.getByRole('slider', { name, exact: true }); await slider.fill(String(value)); }
  const zoom = page.getByRole('slider', { name: 'Uvećanje rada', exact: true });
  await expect(zoom).toHaveAttribute('max', '6'); await range('Uvećanje rada', 5.5); await range('Horizontalni položaj rada', -80); await range('Vertikalni položaj rada', 180);
  await page.getByRole('navigation', { name: 'Koraci' }).getByRole('button', { name: /Preuzmi/ }).click();
  await page.locator('[data-ab="promo-save"]').click();
  await expect.poll(() => page.evaluate(() => window.__calls.length)).toBe(1);
  assert.deepEqual(await page.evaluate(() => window.__calls[0].body.config.artworkEdits[0].crop), { fit: 'cover', zoom: 5.5, x: -80, y: 180 });
  checks.push('Extended artwork crop survives save');
  await page.goto(base + '/?template=9'); await page.getByRole('navigation', { name: 'Koraci' }).getByRole('button', { name: /Prilagodi/ }).click();
  await expect(page.getByRole('slider', { name: 'Uvećanje', exact: true })).toHaveAttribute('max', '6');
  await range('Uvećanje', 6); await range('Horizontalni položaj', -100); await range('Vertikalni položaj', 200);
  checks.push('Panorama exposes the same extended ranges');
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mobile.goto(base + '/?gallery'); await mobile.getByRole('button', { name: 'Otvori rad Rad 1', exact: true }).click();
  const dialog = mobile.getByRole('dialog', { name: 'Pregled radova' });
  async function swipe(from, to) { await dialog.locator('[data-artwork-swipe]').evaluate((el, { from, to }) => {
    const touch = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(...from)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(...to)] }));
  }, { from, to }); }
  await swipe([300, 200], [80, 210]); await expect(dialog.getByText('2 / 4', { exact: true })).toBeVisible();
  await swipe([80, 200], [300, 210]); await expect(dialog.getByText('1 / 4', { exact: true })).toBeVisible();
  await swipe([200, 200], [210, 400]); await expect(dialog.getByText('1 / 4', { exact: true })).toBeVisible();
  await swipe([300, 200], [285, 210]); await expect(dialog.getByText('1 / 4', { exact: true })).toBeVisible();
  await dialog.locator('[data-artwork-swipe]').evaluate(el => {
    const touch = x => new Touch({ identifier: x, target: el, clientX: x * 100, clientY: 200 });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(1)] }));
    el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [touch(1), touch(2)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(3)] }));
  });
  await expect(dialog.getByText('1 / 4', { exact: true })).toBeVisible();
  await swipe([80, 200], [300, 210]); await expect(dialog.getByText('4 / 4', { exact: true })).toBeVisible();
  await swipe([300, 200], [80, 210]); await expect(dialog.getByText('1 / 4', { exact: true })).toBeVisible();
  checks.push('Mobile gallery swipes both ways, ignores vertical scroll and taps');
  await mobile.getByRole('button', { name: 'Zatvori galeriju' }).click(); await expect(dialog).toHaveCount(0);
  assert.deepEqual(errors, []); console.log(JSON.stringify({ passed: checks.length, checks, errors }, null, 2));
} catch (e) { console.error(e); process.exitCode = 1; } finally { await browser?.close(); if (server) await new Promise(r => server.close(r)); } })();
