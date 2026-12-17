// Actual UI + Next proxies against an in-memory HTTP fixture. No database,
// R2 objects, credentials or AllSecure/payment requests are used by this test.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/checkout-navigation'), dir = path.join(out, 'harness');
const base = 'http://localhost:3136', checks = [], errors = [], calls = [];
const purchases = new Map(), keys = new Map(), projectId = randomUUID();
const catalog = { currency: 'EUR', guestExportCents: 490, extraExportCents: 490,
  premiumAmountsCents: [890, 1000], generatorPackCents: 490, generatorPackSize: 10,
  generatorAvailable: true, checkoutAvailable: true, mockPaymentsEnabled: true, allsecureSandboxEnabled: false };
let api, next, browser, page, rejectNext = false, loseNextResponse = false;
const write = (file, text) => { const p = path.join(dir, file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
const check = name => checks.push(name);
// Hold the real App Router response after purchase preparation succeeds.
// The old bug closed the modal in this gap, exposing an enabled editor again.
async function navigateWithLoader(trigger, button, screenshot) {
  let release, arrived;
  const gate = new Promise(resolve => { release = resolve; });
  const navigation = new Promise(resolve => { arrived = resolve; });
  const match = url => url.pathname === '/pretplata/placanje';
  await page.route(match, async route => { arrived(); await gate; await route.continue(); });
  try {
    await trigger();
    await Promise.race([navigation, new Promise((_, reject) => {
      const timer = setTimeout(() => reject(Error('Checkout navigation did not start')), 30000);
      timer.unref();
    })]);
    const overlay = page.getByRole('dialog', { name: 'Pripremamo plaćanje' });
    await expect(overlay).toBeVisible();
    await expect(button).toBeDisabled();
    // Observe several painted frames while the route is held, not just the
    // click's optimistic render. No overlay-free frame may reveal the builder.
    const keptOpen = await page.evaluate(async () => {
      for (let n = 0; n < 20; n++) {
        await new Promise(requestAnimationFrame);
        if (!document.querySelector('dialog[open][aria-label="Pripremamo plaćanje"]')) return false;
      }
      return true;
    });
    assert(keptOpen, 'Checkout loader disappeared before navigation committed');
    await page.screenshot({ path: path.join(out, screenshot) });
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
  await expect(page).toHaveURL(/\/pretplata\/placanje\?proizvod=portfolio&narudzbina=/);
  await expect(page.getByRole('dialog', { name: 'Pripremamo plaćanje' })).toHaveCount(0);
}
function checkout(p) {
  return { product: 'portfolio', variant: p.owner ? 'PORTFOLIO_FREE' : 'PORTFOLIO_GUEST',
    amountCents: 490, catalog, checkoutAvailable: true, status: p.status,
    account: p.owner ? { name: 'Fixture Owner', email: 'owner@example.invalid' } : null,
    quota: null, portfolio: { id: p.owner ? projectId : null, title: 'Navigation fixture', style: 'Minimal', format: 'A4', language: 'Crnogorski', pageCount: 3 },
    purchase: { id: p.id, status: p.status }, paymentMethod: null, buyerEmail: 'fixture@example.invalid' };
}
(async () => {
  api = http.createServer(async (req, res) => {
    try {
      calls.push({ method: req.method, url: req.url });
      const json = (value, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
      if (req.url === '/portfolio-commerce/checkout-catalog') return json(catalog);
      if (req.method === 'POST' && ['/portfolio-commerce/guest/preview', '/portfolio-commerce/guest/purchase', `/portfolio-commerce/projects/${projectId}/purchase`].includes(req.url)) {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const owner = req.url.includes('/projects/');
        if (owner) assert.equal(req.headers.authorization, 'Bearer fixture-session');
        const raw = Buffer.concat(chunks);
        const body = owner ? JSON.parse(raw) : await new Request('http://fixture.invalid', { method: 'POST', headers: { 'Content-Type': req.headers['content-type'] }, body: raw }).formData();
        if (req.url.endsWith('/preview')) { res.writeHead(200, { 'Content-Type': 'application/pdf' }); res.end('%PDF-1.4\n%fixture'); return; }
        if (rejectNext) { rejectNext = false; return json({ message: 'Provjeri podatke prije plaćanja.' }, 400); }
        const key = owner ? body.operationKey : body.get('operationKey');
        let p = keys.get(key);
        if (!p) {
          p = { id: randomUUID(), secret: owner ? body.deliverySecret : body.get('deliverySecret'), owner, status: 'PENDING' };
          purchases.set(p.id, p); keys.set(key, p);
        }
        await new Promise(resolve => setTimeout(resolve, 150));
        if (loseNextResponse) { loseNextResponse = false; return json({ message: 'Privremena greška.' }, 503); }
        return json({ id: p.id, message: 'Prepared fixture' });
      }
      const match = /^\/portfolio-commerce\/purchases\/([^/]+)(?:\/(checkout-context|pdf))?$/.exec(req.url);
      if (match) {
        const p = purchases.get(match[1]);
        if (!p || req.headers['x-portfolio-delivery'] !== p.secret) return json({ message: 'Narudžbina nije dostupna.' }, 404);
        if (match[2] === 'checkout-context') return json(checkout(p));
        if (match[2] === 'pdf') return json({ message: 'Plaćanje nije potvrđeno.' }, 403);
        return json({ id: p.id, status: p.status });
      }
      return json({ message: 'Unexpected fixture route' }, 404);
    } catch (e) { errors.push(e.message); res.writeHead(500); res.end('{}'); }
  });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  write('package.json', JSON.stringify({ private: true }));
  write('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['DOM', 'ES2022'], jsx: 'preserve', module: 'ESNext', moduleResolution: 'Bundler', esModuleInterop: true, skipLibCheck: true, strict: true, baseUrl: path.join(root, 'apps/web'), paths: { '@/*': ['*'] } }, include: ['next-env.d.ts', 'app/**/*.tsx', 'app/**/*.ts', '.next/types/**/*.ts'] }));
  write('next.config.js', `const path=require('path');module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(path.join(root, 'apps/web'))};return c}}`);
  write('postcss.config.mjs', `export default {plugins:{'@tailwindcss/postcss':{}}}`);
  write('app/harness.css', `@import '../../../../apps/web/app/globals.css';\n@source '../../../../apps/web';`);
  const layout = fs.readFileSync(path.join(root, 'apps/web/app/layout.tsx'), 'utf8');
  const fonts = layout.slice(layout.indexOf('const alcyone ='), layout.indexOf('export const metadata')).replaceAll('"./fonts/', '"../../../../apps/web/app/fonts/');
  write('app/layout.tsx', `import localFont from 'next/font/local';import './harness.css';import {SiteChrome} from '@/components/site-chrome';${fonts}export default function Layout({children}:{children:React.ReactNode}){return <html lang="sr"><body className={alcyone.className+' '+alcyone.variable}><SiteChrome>{children}</SiteChrome></body></html>}`);
  write('app/page.tsx', `import {redirect} from 'next/navigation';export default function Page(){redirect('/portfolio-builder/new')}`);
  write('app/portfolio-builder/new/page.tsx', `'use client';import {useState} from 'react';import {PortfolioGuestCheckout} from '@/components/portfolio-guest-checkout';import {createGuestPortfolioMemoryAdapter} from '@/lib/guest-portfolio-memory';export default function Page(){const [adapter]=useState(()=>createGuestPortfolioMemoryAdapter({artistName:'Fixture Guest',email:'fixture@example.invalid'}));const [preview,setPreview]=useState('');return <main style={{maxWidth:540,padding:24,margin:'40px auto'}}><PortfolioGuestCheckout project={adapter.getSnapshot()} adapter={adapter} onPreview={setPreview}/>{preview&&<output data-testid="preview-ready">PDF pregled je spreman</output>}</main>}`);
  write('app/portfolio-builder/owner/page.tsx', `import {PortfolioAccountPurchase} from '@/components/portfolio-account-purchase';export default function Page(){return <PortfolioAccountPurchase id="${projectId}" disabled={false}/>}`);
  for (const [file, source, exports] of [
    ['pretplata/placanje/page.tsx', 'pretplata/placanje/page', '{default}'],
    ['portfolio-purchase/[id]/page.tsx', 'portfolio-purchase/[id]/page', '{default}'],
    ['portfolio-delivery/[id]/page.tsx', 'portfolio-delivery/[id]/page', '{default,metadata}'],
    ['api/portfolio-commerce/purchases/[id]/email-access/route.ts', 'api/portfolio-commerce/purchases/[id]/email-access/route', '{POST}'],
    ['api/payment-catalog/route.ts', 'api/payment-catalog/route', '{GET}'],
    ['api/portfolio-commerce/[...operation]/route.ts', 'api/portfolio-commerce/[...operation]/route', '{GET,POST}'],
  ]) write('app/' + file, `export ${exports} from '@/app/${source}';`);
  fs.mkdirSync(path.join(dir, 'public'), { recursive: true });
  fs.cpSync(path.join(root, 'apps/web/public/artboard-logo'), path.join(dir, 'public/artboard-logo'), { recursive: true });
  next = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '-p', '3136'], {
    cwd: dir, env: { ...process.env, NODE_ENV: 'development', INTERNAL_API_BASE_URL: `http://127.0.0.1:${api.address().port}`, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', fs.openSync(path.join(out, 'next.log'), 'w'), fs.openSync(path.join(out, 'next.err.log'), 'w')],
  });
  for (let n = 0; n < 120; n++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (next.exitCode !== null) throw Error('Next harness exited');
    if (n === 119) throw Error('Next harness did not start');
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  // Compile proxy routes before UI assertions; a cold Next dev compilation can
  // take longer than Playwright's five-second assertion timeout on this machine.
  assert.equal((await fetch(base + '/api/payment-catalog')).status, 200);
  // A newly compiled proxy module can trigger a dev-only full Fast Refresh.
  // Warm the mail entry routes before consuming a one-time URL fragment.
  assert.equal((await fetch(base + '/portfolio-delivery/' + projectId)).status, 200);
  assert.equal((await fetch(base + `/api/portfolio-commerce/purchases/${projectId}/email-access`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  })).status, 404);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(base);
  const pay = page.getByRole('button', { name: 'Plati · 4,90 EUR', exact: true });
  await expect(pay).toBeEnabled({ timeout: 30_000 });
  await page.screenshot({ path: path.join(out, 'guest-pay-button.png') });
  assert.equal(purchases.size, 0); check('Opening Guest checkout creates no order or draft');
  await page.getByRole('button', { name: 'PDF preview', exact: true }).click();
  await expect(page.getByTestId('preview-ready')).toBeVisible();
  assert.equal(purchases.size, 0); check('Watermark preview remains independent of checkout');
  rejectNext = true; await pay.click();
  await expect(page.locator('p[role="alert"]')).toHaveText('Provjeri podatke prije plaćanja.');
  await expect(page.getByRole('dialog', { name: 'Pripremamo plaćanje' })).toHaveCount(0);
  await expect(pay).toBeEnabled();
  assert(page.url().endsWith('/portfolio-builder/new')); assert.equal(purchases.size, 0);
  check('Validation failure stays in the editor without an order');
  loseNextResponse = true; await pay.click();
  await expect(page.locator('p[role="alert"]')).toHaveText('Privremena greška.');
  assert.equal(purchases.size, 1);
  await navigateWithLoader(() => pay.evaluate(el => { el.click(); el.click(); }), page.getByRole('button', { name: 'Obrada…', exact: true }), 'guest-navigation-loader.png');
  check('Guest loader stays modal and payment stays disabled after preparation until delayed checkout navigation commits');
  await expect(page).toHaveURL(/\/pretplata\/placanje\?proizvod=portfolio&narudzbina=/);
  await expect(page.getByRole('form', { name: 'Detalji plaćanja' })).toBeVisible();
  assert.equal(purchases.size, 1); check('Retry and double click reuse one order and open checkout automatically');
  const p = [...purchases.values()][0];
  const cookie = (await context.cookies(base + `/api/portfolio-commerce/purchases/${p.id}`)).find(c => c.name === 'portfolio_delivery_' + p.id);
  assert(cookie?.httpOnly); assert.equal(cookie.path, `/api/portfolio-commerce/purchases/${p.id}`);
  assert(!(await page.evaluate(() => document.cookie)).includes(p.secret));
  check('Scoped HttpOnly cookie is installed before checkout loads');
  await expect(page.getByRole('link', { name: 'ArtBoard početna stranica', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Status narudžbine i isporuka', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toHaveCount(0);
  assert(!calls.some(c => c.url.startsWith('/payments/')));
  check('Current ArtBoard header; no intermediate status page, charge or premature download');
  assert.equal((await context.request.get(base + `/api/portfolio-commerce/purchases/${p.id}/pdf`)).status(), 403);
  await page.goto(base + `/portfolio-purchase/${p.id}`);
  await expect(page).toHaveURL(base + `/pretplata/placanje?proizvod=portfolio&narudzbina=${p.id}`);
  check('Old delivery URL redirects to the same checkout without a new order');
  p.status = 'PAID'; await page.reload();
  await expect(page.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toBeVisible();
  check('Server-confirmed paid order still exposes the direct PDF delivery link');
  await page.screenshot({ path: path.join(out, 'paid-desktop.png'), fullPage: true });
  p.status = 'FAILED'; await page.reload();
  await expect(page.getByRole('form', { name: 'Detalji plaćanja' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toHaveCount(0);
  check('Failed order cannot expose a final PDF');
  p.status = 'PENDING'; await page.reload();
  await expect(page.getByRole('form', { name: 'Detalji plaćanja' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(out, 'checkout-mobile.png'), fullPage: true });
  check('Mobile checkout has no horizontal overflow');
  const anonymous = await browser.newContext(), other = await anonymous.newPage();
  await other.goto(base + `/portfolio-purchase/${p.id}`);
  await expect(other.locator('p[role="alert"]')).toContainText('Detalji trenutno nijesu dostupni');
  await expect(other.getByRole('form', { name: 'Detalji plaćanja' })).toHaveCount(0);
  check('UUID alone does not reveal checkout or delivery data');
  const pdfCalls = () => calls.filter(c => c.url.endsWith('/pdf')).length;
  const downloadsBefore = pdfCalls(), navigationUrls = [];
  other.on('request', r => navigationUrls.push(r.url()));
  p.status = 'PAID';
  await other.goto(base + `/portfolio-delivery/${p.id}#access=${p.secret}`);
  await expect(other).toHaveURL(base + `/pretplata/placanje?proizvod=portfolio&narudzbina=${p.id}`);
  await expect(other.getByRole('link', { name: 'Preuzmi PDF', exact: true })).toBeVisible();
  const mailCookie = (await anonymous.cookies(base + `/api/portfolio-commerce/purchases/${p.id}`)).find(c => c.name === 'portfolio_delivery_' + p.id);
  assert(mailCookie?.httpOnly); assert.equal(mailCookie.path, `/api/portfolio-commerce/purchases/${p.id}`);
  assert(!navigationUrls.some(u => u.includes(p.secret)));
  assert(!(await other.content()).includes(p.secret));
  assert(!(await other.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes(p.secret));
  assert.equal(pdfCalls(), downloadsBefore);
  check('Mail opens paid checkout in a fresh browser with a scoped HttpOnly cookie; secret never enters HTTP URLs or storage');
  const accessPath = base + `/api/portfolio-commerce/purchases/${p.id}/email-access`;
  assert.equal((await anonymous.request.post(accessPath, { headers: { Origin: 'https://forged.invalid' }, data: { token: p.secret } })).status(), 403);
  assert.equal((await anonymous.request.post(accessPath, { data: { token: 'f'.repeat(64) } })).status(), 404);
  assert.equal((await anonymous.request.post(accessPath, { data: { token: 'f'.repeat(1000) } })).status(), 413);
  p.status = 'PENDING';
  assert.equal((await anonymous.request.post(accessPath, { data: { token: p.secret } })).status(), 403);
  check('Mail exchange rejects cross-site requests, forged tokens, oversized bodies and unpaid orders');
  await anonymous.close();
  await context.addCookies([{ name: 'artboard_artist_session', value: 'fixture-session', domain: 'localhost', path: '/', httpOnly: true }]);
  await page.goto(base + '/portfolio-builder/owner');
  await navigateWithLoader(() => page.getByRole('button', { name: 'Plati dodatni izvoz', exact: true }).click(), page.getByRole('button', { name: 'Priprema…', exact: true }), 'owner-navigation-loader.png');
  check('Owner additional-export loader also spans preparation and delayed navigation');
  await expect(page).toHaveURL(/\/pretplata\/placanje\?proizvod=portfolio&narudzbina=/);
  await expect(page.getByRole('form', { name: 'Detalji plaćanja' })).toBeVisible();
  assert.equal(purchases.size, 2); check('Authenticated additional export also opens checkout in one click');
  assert.deepEqual(errors, []); check('No browser runtime errors');
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ checks, errors }, null, 2));
  console.log(JSON.stringify({ checks, errors }, null, 2));
})().catch(async e => {
  console.error(e);
  if (page) await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }).catch(() => {});
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close(); next?.kill();
  if (api) { api.closeAllConnections(); await new Promise(resolve => api.close(resolve)); }
});
