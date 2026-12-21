// Real review component, loopback server, synthetic private files. No provider access.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { build } = require('esbuild'), { chromium, expect } = require('@playwright/test'), sharp = require('sharp');
const root = path.resolve(__dirname, '../../..'), out = path.join(root, '.tmp/admin-private-images');
const sid = '10000000-0000-4000-8000-000000000000';
const file = n => `/api/admin/submissions/${sid}/files/20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let server, browser, page, active = 0, peak = 0;
const calls = new Map(), checks = [], errors = [];
(async () => { try {
  fs.mkdirSync(out, { recursive: true });
  const png = await sharp({ create: { width: 600, height: 750, channels: 3, background: '#939ab8' } }).png().toBuffer();
  const fixture = { id: sid, fullName: 'Synthetic Artist', email: 'fixture@example.invalid', city: 'Podgorica', biography: 'Synthetic biography', adminNotes: '', confirmedRules: true, containsNsfw: false, showEmailPublic: false, presentationForms: [], status: 'PENDING', createdAt: '2026-12-21T10:00:00Z', updatedAt: '2026-12-21T10:00:00Z', disciplines: [], portfolioLinks: [], socialLinks: [], profilePhotoUrl: file(26), coverPhotoUrl: file(27), portfolioPdfUrl: `/api/admin/submissions/${sid}/files/portfolio-pdf`, artworks: Array.from({ length: 25 }, (_, i) => ({ id: `work-${i}`, imageUrl: file(i + 1), originalFileName: `Work ${i + 1}.png`, mimeType: 'image/png', fileSizeBytes: png.length, orderIndex: i })), counts: { artworks: 25, disciplines: 0, portfolioLinks: 0, socialLinks: 0 } };
  const bundle = await build({ stdin: { loader: 'tsx', resolveDir: root, contents: `import{createRoot}from'react-dom/client';import{AdminAdmissionEditor}from'./apps/web/components/admin-admission-editor';import{privateFiles}from'./apps/web/lib/private-file-loader';window.__clear=()=>privateFiles.clear();createRoot(document.getElementById('root')).render(<AdminAdmissionEditor submission={${JSON.stringify(fixture)}} disciplines={[]}/>);` }, bundle: true, write: false, outdir: out, format: 'esm', jsx: 'automatic', tsconfig: path.join(root, 'apps/web/tsconfig.json'), logLevel: 'error', plugins: [{ name: 'mock-boundaries', setup(b) {
    b.onResolve({ filter: /ui-feedback-provider$/ }, () => ({ path: 'feedback', namespace: 'mock' }));
    b.onResolve({ filter: /services\/artist-submissions$/ }, () => ({ path: 'services', namespace: 'mock' }));
    b.onLoad({ filter: /.*/, namespace: 'mock' }, a => ({ loader: 'tsx', contents: a.path === 'feedback' ? `export const useUiFeedback=()=>({showAlert:()=>{}});` : `export const updateArtistSubmission=async()=>{throw Error('Unexpected write')};export const requestArtistSubmissionRevision=async()=>{throw Error('Unexpected notification')};` }));
  } }] });
  server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/app.js' || url === '/app.css') { res.setHeader('Content-Type', url.endsWith('.js') ? 'application/javascript' : 'text/css'); return res.end(bundle.outputFiles.find(f => f.path.endsWith(url.slice(4))).text); }
    if (url.startsWith('/api/admin/submissions/')) {
      const count = (calls.get(url) || 0) + 1; calls.set(url, count); active++; peak = Math.max(peak, active);
      let finished = false;
      const finish = () => { if (!finished) { finished = true; active--; clearTimeout(timer); } };
      const timer = setTimeout(() => {
        finish();
        if (url === file(2) && count === 1) { res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '0' }); return res.end(JSON.stringify({ code: 'PRIVATE_FILE_BUSY' })); }
        if (url === file(3) && count === 1) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{}'); }
        if (url === file(4) && count === 1) { res.setHeader('Content-Type', 'image/png'); return res.end('synthetic damaged image'); }
        res.setHeader('Content-Type', url.endsWith('portfolio-pdf') ? 'application/pdf' : 'image/png'); res.end(url.endsWith('portfolio-pdf') ? '%PDF-1.4\n%%EOF' : png);
      }, 600);
      res.on('close', finish);
      return;
    }
    res.setHeader('Content-Type', 'text/html'); res.end('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>*{box-sizing:border-box}body{padding:25px;margin:0;background:#f7f7f9;font-family:Arial}button{font:inherit}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await expect(page.getByRole('img', { name: 'Naslovna fotografija', exact: true })).toHaveCSS('opacity', '1');
  const tab = text => page.getByRole('tab', { name: text, exact: false });
  await tab('Radovi i fotografije').click();
  const first = page.getByRole('button', { name: 'Uvećaj rad 1', exact: true });
  await expect(first.getByRole('status')).toBeVisible();
  const box = await first.boundingBox(); assert(box.width > 100 && box.height > 100);
  assert.equal(await page.getByRole('dialog').count(), 0);
  await page.screenshot({ path: path.join(out, 'in-card-loading.png'), fullPage: false });
  await expect(first.locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready');
  const third = page.getByRole('button', { name: 'Uvećaj rad 3', exact: true });
  await expect(third.getByText('Slika trenutno nije dostupna.')).toBeVisible();
  assert.equal(calls.get(file(3)), 1);
  await third.getByRole('button', { name: 'Pokušaj ponovo' }).click();
  await expect(third.locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready');
  await expect(page.getByRole('button', { name: 'Uvećaj rad 2', exact: true }).locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready');
  const fourth = page.getByRole('button', { name: 'Uvećaj rad 4', exact: true }); await fourth.scrollIntoViewIfNeeded();
  await expect(fourth.getByText('Slika trenutno nije dostupna.')).toBeVisible(); await fourth.getByRole('button', { name: 'Pokušaj ponovo' }).click();
  await expect(fourth.locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready'); assert.equal(calls.get(file(4)), 2);
  checks.push('In-card skeleton, bounded transient retry, explicit retry after a permanent rejection');
  for (let i = 1; i <= 25; i++) {
    const card = page.getByRole('button', { name: `Uvećaj rad ${i}`, exact: true }); await card.scrollIntoViewIfNeeded();
    await expect(card.locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready', { timeout: 12000 });
  }
  const before = calls.get(file(1));
  await tab('Biografija i tekstovi').click(); await tab('Radovi i fotografije').click();
  await first.scrollIntoViewIfNeeded(); await expect(first.locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready');
  assert.equal(calls.get(file(1)), before);
  await first.click(); const dialog = page.getByRole('dialog'); await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready');
  assert.equal(calls.get(file(1)), before); await page.screenshot({ path: path.join(out, 'cached-lightbox.png') });
  await dialog.getByRole('button', { name: 'Sljedeća fotografija' }).click();
  await expect(dialog.locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready');
  await dialog.getByRole('button', { name: 'Zatvori fotografiju' }).click();
  checks.push('All 25 artworks load; tab revisits and lightbox reuse authenticated image bytes');
  await tab('Linkovi i dokumenti').click(); const download = page.waitForEvent('download'); await page.getByRole('link', { name: 'Otvori PDF' }).click(); await download;
  assert(calls.has(`/api/admin/submissions/${sid}/files/portfolio-pdf`)); assert(peak <= 2); checks.push('28-file application including PDF; shared concurrency never exceeds two');
  await page.evaluate(() => window.__clear()); await tab('Radovi i fotografije').click();
  await first.scrollIntoViewIfNeeded(); await expect(first.locator('[data-private-file-state]')).toHaveAttribute('data-private-file-state', 'ready'); assert.equal(calls.get(file(1)), before + 1);
  await page.setViewportSize({ width: 390, height: 844 }); await first.scrollIntoViewIfNeeded();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(out, 'mobile-artworks.png') });
  await page.evaluate(() => window.__clear()); checks.push('Cache invalidation forces authorized reads; mobile card layout remains bounded');
  assert.deepEqual(errors, []); console.log(JSON.stringify({ passed: checks.length, peak, checks }, null, 2));
} catch (error) { console.error(error); if (page) await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }); process.exitCode = 1; }
finally { await browser?.close(); server?.closeAllConnections(); if (server) await new Promise(r => server.close(r)); }
})();
