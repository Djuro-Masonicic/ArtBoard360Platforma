// Real Next BFF/UI + local synthetic API and Payment.js. Never contacts AllSecure.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { spawn } = require('node:child_process'), { randomUUID } = require('node:crypto');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..'), out = path.join(root, '.tmp/live-verification-browser'), dir = path.join(out, 'harness');
const origin = 'http://localhost:3198', checks = [], errors = [], writes = [];
const state = { mode: 'live-verification', amountCents: 200, account: { name: 'Live Reviewer', email: 'reviewer@example.invalid' }, operations: [], canStartPremium: true, canRenew: false,
  card: { paymentMethod: null, canDeleteCard: false, cardRemoval: null } };
const write = (file, contents) => { const p = path.join(dir, file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, contents); };
let api, next, browser, page;
(async () => {
  fs.mkdirSync(out, { recursive: true });
  api = http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.headers.authorization !== 'Bearer synthetic-session') { res.writeHead(401); res.end('{}'); return; }
    if (req.method === 'GET') { res.end(JSON.stringify(state)); return; }
    let raw = ''; for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw); writes.push({ path: req.url, body });
    if (req.url.endsWith('/live-verification/premium') || req.url.endsWith('/live-verification/generator')) {
      assert.equal(body.acknowledgement, 'PAY_2_EUR'); assert.equal(body.consent, true); assert.equal(body.amountCents, undefined);
      const kind = req.url.endsWith('/premium') ? 'PREMIUM' : 'GENERATOR_PACK', id = randomUUID();
      state.operations.unshift({ id, kind, status: 'PENDING', started: false, receipt: null }); res.end(JSON.stringify({ id })); return;
    }
    if (req.url.endsWith('/debit')) {
      const op = state.operations.find(x => req.url.includes(x.id)); assert(op); assert.equal(body.returnOrigin, origin); assert.equal(body.customer.billingCountry, 'ME');
      assert.equal(body.transactionToken, 'synthetic-token'); op.status = 'PAID'; op.started = true;
      if (op.kind === 'PREMIUM') { state.canStartPremium = false; state.canRenew = true; state.card = { paymentMethod: { id: 'a'.repeat(64), brand: 'visa', first6: '411111', last4: '1111' }, canDeleteCard: true, cardRemoval: null }; }
      res.end(JSON.stringify({ success: true, returnType: 'FINISHED' })); return;
    }
    if (req.url.endsWith('/live-verification/renewal')) {
      state.canRenew = false;
      const op = { id: randomUUID(), kind: 'RECURRING', status: 'PENDING', started: true, receipt: null };
      state.operations.unshift(op); res.end(JSON.stringify({ ...op, returnType: 'REDIRECT', redirectUrl: 'https://3ds.example.invalid/confirmation' })); return;
    }
    if (/\/live-verification\/renewal\/[a-f0-9-]+\/continue$/.test(req.url)) {
      assert.equal(body.consent, true); assert.equal(body.acknowledgement, 'CONTINUE_EXISTING'); assert.equal(body.returnOrigin, undefined);
      const op = state.operations.find(x => x.kind === 'RECURRING'); assert(req.url.includes(op.id));
      res.end(JSON.stringify({ ...op, returnType: 'REDIRECT', redirectUrl: 'https://3ds.example.invalid/confirmation' })); return;
    }
    if (req.url.endsWith('/billing/card-removals')) { assert.equal(body.consent, true); state.card = { paymentMethod: null, canDeleteCard: false, cardRemoval: { status: 'SUCCEEDED' } }; res.end('{}'); return; }
    res.writeHead(404); res.end('{}');
  });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  write('package.json', JSON.stringify({ private: true }));
  write('next.config.js', `module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(path.join(root, 'apps/web'))};return c}}`);
  write('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['DOM', 'ES2022'], jsx: 'preserve', module: 'ESNext', moduleResolution: 'Bundler', esModuleInterop: true, resolveJsonModule: true, skipLibCheck: true, baseUrl: path.join(root, 'apps/web'), paths: { '@/*': ['*'] } } }));
  write('app/layout.tsx', `export default function Layout({children}:{children:React.ReactNode}){return <html lang="sr"><body style={{margin:0,fontFamily:'Arial',background:'#f7f7f9'}}>{children}</body></html>}`);
  write('app/placanje/provjera/page.tsx', `export {default,metadata} from '@/app/placanje/provjera/page';`);
  write('app/api/artist/live-verification/[[...path]]/route.ts', `export {GET,POST} from '@/app/api/artist/live-verification/[[...path]]/route';`);
  fs.cpSync(path.join(root, 'apps/web/public/payments'), path.join(dir, 'public/payments'), { recursive: true });
  fs.cpSync(path.join(root, 'apps/web/public/artboard-logo'), path.join(dir, 'public/artboard-logo'), { recursive: true });
  next = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', '--webpack', '-p', '3198'], { cwd: dir,
    env: { ...process.env, NODE_ENV: 'development', INTERNAL_API_BASE_URL: `http://127.0.0.1:${api.address().port}`, SITE_BASE_URL: origin, NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY: 'synthetic-public-key', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', fs.openSync(path.join(out, 'next.log'), 'w'), fs.openSync(path.join(out, 'next.err.log'), 'w')] });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(origin + '/placanje/provjera')).ok) break; } catch {} if (i === 119 || next.exitCode !== null) throw Error('Harness failed; see logs'); await new Promise(r => setTimeout(r, 500)); }
  browser = await chromium.launch({ channel: 'chrome', headless: true }); const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addCookies([{ name: 'artboard_artist_session', value: 'synthetic-session', domain: 'localhost', path: '/', httpOnly: true }]);
  page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  let scripts = 0;
  await page.route('https://asxgw.com/**', route => { scripts++; return route.fulfill({ contentType: 'application/javascript', body: `window.PaymentJs=class{init(key,num,cvv,ready){setTimeout(ready,0)}tokenize(data,ok){ok('synthetic-token')}}` }); });
  await page.route('https://asxgw.paymentsandbox.cloud/**', () => { throw Error('LIVE page requested sandbox'); });
  await page.route('https://3ds.example.invalid/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Synthetic bank confirmation</h1>' }));
  await page.goto(origin + '/placanje/provjera'); await expect(page.getByText('reviewer@example.invalid', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Premium · 2,00 EUR', exact: true })).toBeDisabled();
  await page.getByRole('checkbox').nth(0).check(); await page.getByRole('checkbox').nth(1).check();
  const bad = await context.request.post(origin + '/api/artist/live-verification/premium', { headers: { Origin: 'https://evil.invalid', 'Content-Type': 'application/json' }, data: { consent: true } }); assert.equal(bad.status(), 403); assert.equal(writes.length, 0); checks.push('Cross-origin blocked before upstream; consent required');
  await page.getByRole('button', { name: 'Premium · 2,00 EUR', exact: true }).click();
  const pay = page.getByRole('button', { name: 'Plati karticom · 2,00 EUR', exact: true }); await expect(pay).toBeEnabled();
  await page.getByPlaceholder('Ime i prezime', { exact: true }).fill('Live Reviewer');
  await page.getByPlaceholder('MM', { exact: true }).fill('12'); await page.getByPlaceholder('GGGG', { exact: true }).fill(String(new Date().getFullYear() + 2));
  await page.getByLabel('Adresa', { exact: true }).fill('Ulica 1'); await page.getByLabel('Grad', { exact: true }).fill('Podgorica'); await page.getByLabel('Poštanski broj', { exact: true }).fill('81000'); await page.getByLabel('Država', { exact: true }).selectOption('ME');
  assert.equal(scripts, 1); assert.equal(await page.getByText('bez stvarne naplate').count(), 0);
  await pay.click(); await expect(page.getByRole('button', { name: 'Obnova Premiuma · 2,00 EUR', exact: true })).toBeEnabled(); checks.push('LIVE script, public key, customer fields and debit through actual BFF');
  await page.reload(); await expect(page.getByText('reviewer@example.invalid', { exact: true })).toBeVisible(); assert.equal(writes.filter(x => x.path.endsWith('/debit')).length, 1); checks.push('Reload restores result without another payment');
  await page.getByRole('checkbox').nth(0).check();
  await page.getByRole('button', { name: 'Obnova Premiuma · 2,00 EUR', exact: true }).click(); assert.equal(writes.filter(x => x.path.endsWith('/renewal')).length, 0);
  await page.getByRole('button', { name: 'Potvrdi', exact: true }).click();
  await page.waitForURL('https://3ds.example.invalid/confirmation');
  assert.equal(writes.filter(x => x.path.endsWith('/renewal')).length, 1); checks.push('New LIVE renewal opens provider redirect');
  // Reopening a previously pending renewal must resume it, never create another debit.
  await page.goto(origin + '/placanje/provjera');
  const resume = page.getByRole('button', { name: 'Nastavi potvrdu postojeće obnove', exact: true });
  await expect(resume).toBeDisabled(); await page.getByRole('checkbox').nth(0).check(); await expect(resume).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Obnova Premiuma · 2,00 EUR', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Obriši karticu · Deregister', exact: true })).toBeDisabled();
  const renewalId = state.operations.find(x => x.kind === 'RECURRING').id;
  const resumePath = '/api/artist/live-verification/renewal/' + renewalId + '/continue';
  const before = writes.length;
  const forbidden = await context.request.post(origin + resumePath, { headers: { Origin: 'https://evil.invalid' }, data: { consent: true, acknowledgement: 'CONTINUE_EXISTING' } });
  assert.equal(forbidden.status(), 403);
  assert.equal((await context.request.get(origin + resumePath)).status(), 404);
  assert.equal((await context.request.post(origin + '/api/artist/live-verification/renewal/not-a-uuid/continue', { headers: { Origin: origin }, data: {} })).status(), 404);
  assert.equal(writes.length, before);
  await resume.click(); await page.waitForURL('https://3ds.example.invalid/confirmation');
  assert.equal(writes.filter(x => x.path.endsWith('/renewal')).length, 1);
  assert.equal(writes.filter(x => x.path.endsWith('/continue')).length, 1);
  assert.equal(writes.filter(x => x.path.endsWith('/debit')).length, 1); checks.push('Pending renewal resumes through authenticated CSRF-protected BFF without a new debit');
  state.operations.find(x => x.kind === 'RECURRING').status = 'PAID';
  await page.goto(origin + '/placanje/provjera'); await expect(resume).toHaveCount(0); await page.getByRole('checkbox').nth(0).check();
  await page.getByRole('button', { name: 'Obriši karticu · Deregister', exact: true }).click();
  await page.getByRole('button', { name: 'Potvrdi', exact: true }).click(); await expect(page.getByText('Deregister: SUCCEEDED')).toBeVisible(); checks.push('Renewal and Deregister require separate confirmation');
  for (const width of [390, 768, 1440]) { await page.setViewportSize({ width, height: 900 }); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow at ' + width); await page.screenshot({ path: path.join(out, `live-${width}.png`), fullPage: true }); }
  checks.push('Phone, tablet and desktop fit without overflow'); assert.deepEqual(errors, []); console.log(JSON.stringify({ checks, errors }, null, 2));
})().catch(async e => { console.error(e); await page?.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }).catch(() => {}); process.exitCode = 1; })
  .finally(async () => { await browser?.close(); next?.kill(); if (api) await new Promise(resolve => api.close(resolve)); });
