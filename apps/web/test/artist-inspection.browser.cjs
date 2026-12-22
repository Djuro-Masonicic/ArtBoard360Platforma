// Real Next SSR + BFF + Nest/Prisma against a disposable, loopback-only database.
// All images are synthetic; browser traffic outside loopback is blocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/super-admin-browser');
fs.mkdirSync(out, { recursive: true });
let h, browser, next, log, current;
const errors = [], requests = [], blocked = [], checks = [];
async function snapshot() {
  const tables = await h.db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'AuditLog' ORDER BY tablename`;
  const rows = {};
  for (const { tablename } of tables) rows[tablename] = await h.db.$queryRawUnsafe(`SELECT to_jsonb(t) AS row FROM "${tablename.replaceAll('"', '""')}" t ORDER BY to_jsonb(t)::text`);
  return JSON.stringify(rows);
}
async function unusedPort() {
  const s = net.createServer();
  await new Promise((resolve, reject) => s.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = s.address().port;
  await new Promise(r => s.close(r));
  return port;
}
(async () => {
  try {
    h = await require('../../api/test/opportunities.fixture.cjs').opportunityHarness({ admin: true, inspection: true, container: 'artboard-super-admin-fixture' });
    const { hashPassword, signSessionToken } = require('../../api/src/modules/auth/auth-crypto');
    const passwordHash = await hashPassword('Synthetic-inspection-only123!');
    const superAdmin = await h.db.adminUser.create({ data: { email: 'browser@example.invalid', name: 'Synthetic Super Admin', role: 'SUPER_ADMIN', passwordHash } });
    const token = signSessionToken({ sub: superAdmin.id, email: superAdmin.email, kind: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 }, process.env.ADMIN_AUTH_SECRET);
    const artist = await h.db.artist.create({ data: {
      name: 'Synthetic Draft Artist', slug: 'support-browser-draft', isDraft: true, bio: 'Synthetic biography',
      profileImageUrl: 'https://storage.invalid/profile.png', coverImageUrl: 'https://storage.invalid/cover.png',
      account: { create: { email: 'artist@example.invalid', name: 'Synthetic Artist', passwordHash, isActive: true } }
    }, include: { account: true } });
    const collection = await h.db.artistCollection.create({ data: { artistId: artist.id, title: 'Synthetic collection', description: 'Collection description' } });
    for (let i = 0; i < 7; i++) await h.db.artwork.create({ data: { artistId: artist.id, title: 'Work ' + (i + 1), imageUrl: `https://storage.invalid/${i}.png`, storagePath: 'PRIVATE_STORAGE_SENTINEL', orderIndex: i, artistCollectionId: i < 3 ? collection.id : null } });
    const pending = await h.db.artistSubmission.create({ data: { fullName: artist.name, email: artist.account.email, biography: artist.bio, confirmedRules: true } });
    for (let i = 0; i < 7; i++) await h.db.artistSubmissionArtwork.create({ data: { submissionId: pending.id, imageUrl: `https://storage.invalid/${i}.png`, storagePath: 'PRIVATE_STORAGE_SENTINEL', originalFileName: `work-${i}.png`, mimeType: 'image/png', fileSizeBytes: 100, orderIndex: i } });
    const portfolio = await h.db.portfolioProject.create({ data: { artistAccountId: artist.account.id, artistName: artist.name, source: 'ARTBOARD_PROFILE', title: 'Synthetic portfolio', publicShareToken: 'PRIVATE_SHARE_SENTINEL', artworks: { create: { title: 'Portfolio work', imageUrl: 'https://storage.invalid/0.png' } } } });
    await h.db.promotionDraft.create({ data: { artistAccountId: artist.account.id, config: { template: 1, title: 'Generator saved draft', token: 'PRIVATE_CONFIG_SENTINEL' } } });
    await h.db.qrCardDraft.create({ data: { artistAccountId: artist.account.id, config: { template: 'no-cover', name: 'QR saved draft' } } });
    const noAccount = await h.db.artist.create({ data: { name: 'Synthetic No Account', slug: 'support-no-account' } });
    const port = await unusedPort(), base = `http://127.0.0.1:${port}`;
    log = fs.openSync(path.join(out, 'next.log'), 'w');
    const env = { ...process.env, NODE_ENV: 'development', APP_ENV: 'test', INTERNAL_API_BASE_URL: h.base, API_BASE_URL: h.base, NEXT_PUBLIC_API_BASE_URL: h.base, NEXT_TELEMETRY_DISABLED: '1' };
    // Worktree node_modules is a junction; Webpack resolves the shared local
    // dependencies without changing production's build configuration.
    next = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)], { cwd: path.join(root, 'apps/web'), env, stdio: ['ignore', log, log], windowsHide: true });
    const until = Date.now() + 120000;
    for (;;) {
      if (next.exitCode !== null) throw Error('Isolated Next server exited; inspect local next.log');
      const ready = await new Promise(r => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); r(true); }); s.once('error', () => r(false)); });
      if (ready) break;
      assert(Date.now() < until, 'Next startup bounded to 120 seconds');
      await new Promise(r => setTimeout(r, 300));
    }
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await context.addCookies([{ name: 'artboard_admin_session', value: token, url: base, httpOnly: true, sameSite: 'Lax' }]);
    await context.route('**/*', async route => {
      const u = new URL(route.request().url());
      if (u.hostname === 'storage.invalid') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800"><rect width="640" height="800" fill="#9baec3"/><circle cx="320" cy="300" r="180" fill="#d3c6e8"/></svg>' });
      if (u.hostname !== '127.0.0.1' && u.protocol !== 'data:' && u.protocol !== 'blob:') { blocked.push(u.origin); return route.abort(); }
      requests.push({ method: route.request().method(), path: u.pathname });
      await route.continue();
    });
    const before = await snapshot();
    const page = current = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/admin/artists', { timeout: 120000 });
    await expect(page.getByRole('link', { name: 'Pogledaj kao umjetnik', exact: true })).toHaveCount(2);
    const link = page.getByRole('link', { name: 'Pogledaj kao umjetnik', exact: true }).first();
    assert.equal(await link.getAttribute('target'), '_blank');
    checks.push('SUPER_ADMIN list actions; isolated new tab links');
    await page.goto(base + `/admin/artists/${artist.id}/view`, { timeout: 120000 });
    await expect(page.getByRole('note')).toContainText('Samo čitanje');
    await expect(page.getByRole('heading', { name: 'Ovako te vide posjetioci ArtBoard-a', exact: true })).toBeVisible();
    const nav = page.getByRole('navigation', { name: 'Pregled naloga umjetnika' });
    await nav.getByRole('button', { name: 'Radovi', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Otvori rad Work/ })).toHaveCount(7);
    await page.evaluate(() => { window.__artworkViews = 0; addEventListener('artboard:artwork-view', () => window.__artworkViews++); });
    await page.getByRole('button', { name: 'Otvori rad Work 1', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Pregled radova' })).toBeVisible();
    await page.getByRole('button', { name: 'Zatvori galeriju', exact: true }).click();
    assert.equal(await page.evaluate(() => window.__artworkViews), 0);
    checks.push('Draft active account + PENDING seven-work submission: seven visible works, gallery does not emit artist-view analytics');
    await nav.getByRole('button', { name: 'Kolekcije', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Otvori rad Work/ })).toHaveCount(3);
    await nav.getByRole('button', { name: 'Portfolio', exact: true }).click();
    await page.getByRole('button', { name: 'Pregledaj sadržaj', exact: true }).click();
    await expect(page.getByText('Portfolio work', { exact: false }).first()).toBeVisible();
    await nav.getByRole('button', { name: 'Generator', exact: true }).click();
    await expect(page.getByText('Generator saved draft', { exact: true })).toBeVisible();
    await nav.getByRole('button', { name: 'QR vizit karte', exact: true }).click();
    await expect(page.getByText('QR saved draft', { exact: true })).toBeVisible();
    await nav.getByRole('button', { name: 'Pretplata', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Istorija kupovina/ })).toBeVisible();
    checks.push('Collections, portfolio BFF content, Generator/QR drafts and quota history');
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 950 });
      for (const tab of ['Pregled', 'Radovi', 'Portfolio', 'Pretplata']) {
        await nav.getByRole('button', { name: tab, exact: true }).click();
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `No overflow: ${width}, ${tab}`);
      }
      await page.screenshot({ path: path.join(out, `dashboard-${width}.png`), fullPage: true });
      const box = await page.getByRole('note').boundingBox(); assert(box.y >= 0 && box.y < 2, 'Sticky inspection banner');
      await nav.getByRole('button', { name: 'Radovi', exact: true }).click();
      await page.getByRole('button', { name: 'Otvori rad Work 1', exact: true }).click();
      const dialogBox = await page.getByRole('dialog', { name: 'Pregled radova' }).boundingBox();
      const bannerBox = await page.getByRole('note').boundingBox();
      assert(dialogBox.y >= bannerBox.y + bannerBox.height - 1, 'Gallery remains below the visible support banner');
      await page.getByRole('button', { name: 'Zatvori galeriju', exact: true }).click();
    }
    await page.goto(base + `/admin/artists/${artist.id}/profile`, { timeout: 120000 });
    await expect(page.getByRole('note')).toContainText('SUPER ADMIN');
    await expect(page.getByRole('button', { name: /^Otvori rad Work/ })).toHaveCount(7);
    await page.screenshot({ path: path.join(out, 'private-profile.png'), fullPage: true });
    await page.goto(base + `/admin/artists/${noAccount.id}/view`, { timeout: 120000 });
    await expect(page.getByText(/Ovaj profil nema korisnički nalog/)).toBeVisible();
    const body = await page.locator('body').innerText(); assert(!body.includes('PRIVATE_'));
    assert.equal(await snapshot(), before);
    assert.equal(h.messages.length, 0); assert.equal(h.objects.size, 0);
    assert.equal(requests.filter(r => r.method !== 'GET').length, 0, 'No browser mutations');
    assert.equal(requests.filter(r => r.path.startsWith('/api/artist/')).length, 0, 'No artist editor endpoints');
    assert.equal((await context.cookies()).filter(c => c.name.includes('artist')).length, 0, 'No impersonation cookie');
    assert.equal((await context.cookies()).find(c => c.name === 'artboard_admin_session').value, token);
    checks.push('Desktop/mobile 1440/390/320; complete private profile; no-account profile; all business tables byte-identical, no mail/storage/session/credit/analytics writes');
    await context.clearCookies();
    await context.addCookies([{ name: 'artboard_admin_session', value: h.token, url: base, httpOnly: true, sameSite: 'Lax' }]);
    await page.goto(base + '/admin/artists', { timeout: 120000 });
    await expect(page.getByRole('link', { name: 'Pogledaj kao umjetnik', exact: true })).toHaveCount(0);
    const denied = await page.request.get(base + `/api/admin/artists/${artist.id}/inspection/dashboard`);
    assert.equal(denied.status(), 403); assert.match(denied.headers()['cache-control'], /no-store/);
    await context.clearCookies();
    const anonymous = await page.request.get(base + `/api/admin/artists/${artist.id}/inspection/dashboard`);
    assert.equal(anonymous.status(), 401);
    checks.push('ADMIN retains list without support links, BFF rejects ADMIN/anonymous with no-store');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: checks.length, checks, unexpectedExternalBrowserRequests: blocked.length, evidence: '.tmp/super-admin-browser' }, null, 2));
  } catch (error) {
    console.error(error);
    if (current) { await current.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }).catch(() => {}); console.error(await current.locator('body').innerText().catch(() => 'Unavailable')); }
    process.exitCode = 1;
  } finally {
    await browser?.close();
    if (next?.pid && next.exitCode === null) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(next.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      else next.kill('SIGTERM');
    }
    if (log !== undefined) fs.closeSync(log);
    await h?.close();
  }
})();
