// Real Next server actions, session cookies, login form and public account menu.
// The API is local and synthetic: no real accounts, databases, mail or payments.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/account-session-browser');
const dir = path.join(out, 'harness');
const base = 'http://localhost:3137';
const artistToken = 'isolated-artist-session', adminToken = 'isolated-admin-session';
const artist = { id: 'isolated-account', name: 'Test Artist', email: 'artist@example.invalid', artistId: 'isolated-artist', artistSlug: 'isolated-artist', profileImageUrl: null };
let api, next, browser, unavailable = false;
const calls = [], checks = [], errors = [];
const write = (file, body) => { const target = path.join(dir, file); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, body); };
const check = label => checks.push(label);
(async () => {
  try {
    fs.mkdirSync(out, { recursive: true });
    api = http.createServer(async (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      calls.push({ method: req.method, path: req.url });
      if (unavailable) { res.writeHead(503); res.end(JSON.stringify({ message: 'Synthetic API unavailable' })); return; }
      if (req.method === 'POST' && ['/auth/login', '/auth/artist/login'].includes(req.url)) {
        let body = ''; for await (const chunk of req) body += chunk;
        const input = JSON.parse(body);
        const isAdmin = req.url === '/auth/login' && input.email === 'admin@example.invalid';
        const isArtist = req.url === '/auth/artist/login' && input.email === artist.email;
        if ((isAdmin || isArtist) && input.password === 'Isolated-password-123!') {
          res.end(JSON.stringify({ token: isAdmin ? adminToken : artistToken, user: isAdmin ? { id: 'isolated-admin', name: 'Test Admin', email: input.email } : artist })); return;
        }
      }
      if (req.url === '/auth/artist/me' && req.headers.authorization === `Bearer ${artistToken}`) { res.end(JSON.stringify({ user: artist })); return; }
      if (req.url === '/auth/me' && req.headers.authorization === `Bearer ${adminToken}`) { res.end(JSON.stringify({ user: { id: 'isolated-admin', name: 'Test Admin', email: 'admin@example.invalid' } })); return; }
      res.writeHead(401); res.end(JSON.stringify({ message: 'Unauthorized' }));
    });
    await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
    write('package.json', JSON.stringify({ private: true }));
    write('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['DOM', 'ES2022'], jsx: 'preserve', module: 'ESNext', moduleResolution: 'Bundler', esModuleInterop: true, baseUrl: path.join(root, 'apps/web'), paths: { '@/*': ['*'] } } }));
    write('next.config.js', `const path=require('path');module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(path.join(root, 'apps/web'))};return c}}`);
    write('app/layout.tsx', `import{UiFeedbackProvider}from'@/components/ui-feedback-provider';import{ArtBoardSiteHeader}from'@/components/artboard-site-header';import{getArtistSessionUser}from'@/lib/artist-session';import{getAdminSessionUser}from'@/lib/admin-session';export default async function Layout({children}:{children:React.ReactNode}){const a=await getArtistSessionUser(),d=await getAdminSessionUser();const session=d?{kind:'admin' as const,name:d.user.name,primaryHref:'/admin'}:a?{kind:'artist' as const,name:a.user.name,primaryHref:'/artist/dashboard',publicProfileHref:'/umjetnik/isolated-artist'}:null;return <html lang="sr"><body style={{margin:0,background:'#f7f7f9',fontFamily:'Arial,sans-serif'}}><UiFeedbackProvider><ArtBoardSiteHeader session={session}/><main style={{padding:'120px 24px 32px',maxWidth:1100,margin:'auto'}}>{children}</main></UiFeedbackProvider></body></html>}`);
    write('app/artist/login/page.tsx', `export{default}from'@/app/artist/login/page';`);
    write('app/page.tsx', `export default function Page(){return <h1>Isolated ArtBoard</h1>}`);
    for (const [route, title] of [['artist/dashboard', 'Dashboard'], ['generator', 'Generator'], ['portfolio-builder', 'Portfolio Builder'], ['qr-vizit-karta', 'QR vizit karta']]) {
      write(`app/${route}/page.tsx`, `import{requireArtistSession}from'@/lib/artist-session';export default async function Page(){await requireArtistSession();return <h1>${title}</h1>}`);
    }
    write('app/admin/page.tsx', `import{requireAdminSession}from'@/lib/admin-session';export default async function Page(){await requireAdminSession();return <h1>Admin panel</h1>}`);
    const env = { ...process.env, NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1', INTERNAL_API_BASE_URL: `http://127.0.0.1:${api.address().port}` };
    next = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '-p', '3137'], { cwd: dir, env, stdio: ['ignore', fs.openSync(path.join(out, 'next.log'), 'w'), fs.openSync(path.join(out, 'next.err.log'), 'w')] });
    for (let i = 0; i < 120; i++) {
      try { if ((await fetch(base)).ok) break; } catch {}
      if (next.exitCode !== null) throw Error('Next exited: see .tmp/account-session-browser/next.err.log');
      if (i === 119) throw Error('Next did not start');
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
    async function fillLogin(email = artist.email, password = 'Isolated-password-123!') {
      await page.getByLabel('E-mail', { exact: true }).fill(email);
      await page.locator('#artist-login-password').fill(password);
      await page.getByRole('button', { name: 'Uloguj se', exact: true }).click();
    }
    async function openMenu() { const trigger = page.getByRole('button', { name: 'Otvori korisnički meni', exact: true }); await trigger.focus(); await page.keyboard.press('ArrowDown'); return page.getByRole('navigation', { name: 'Korisnički meni', exact: true }); }
    await page.goto(base + '/artist/dashboard'); await expect(page).toHaveURL(base + '/artist/login'); check('Anonymous dashboard access redirects to login');
    await fillLogin(artist.email, 'Wrong-password');
    await expect(page.getByRole('alert').first()).toBeVisible();
    assert(!(await context.cookies()).some(c => c.name === 'artboard_artist_session')); check('Wrong password stays on login without creating a session');
    await page.reload(); await fillLogin();
    await expect(page).toHaveURL(base + '/artist/dashboard', { timeout: 20000 });
    const cookie = (await context.cookies()).find(c => c.name === 'artboard_artist_session');
    assert(cookie && cookie.httpOnly && cookie.sameSite === 'Lax' && cookie.path === '/');
    assert(!(await page.evaluate(() => document.cookie)).includes(artistToken)); check('Successful real server action redirects and sets a private session cookie');
    for (const [label, route] of [['Generator promotivnih materijala', '/generator'], ['Portfolio Builder', '/portfolio-builder'], ['QR vizit karta', '/qr-vizit-karta'], ['Dashboard', '/artist/dashboard']]) {
      const menu = await openMenu(); await menu.getByRole('link', { name: label, exact: true }).click();
      await expect(page).toHaveURL(base + route); await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
    check('Authenticated account menu navigates between dashboard and all three tools');
    await page.reload(); await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible(); check('Reload retains the authenticated session');
    await page.setViewportSize({ width: 390, height: 844 });
    const menu = await openMenu(); assert(await menu.isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await menu.getByRole('link', { name: 'Generator promotivnih materijala', exact: true }).click(); await expect(page).toHaveURL(base + '/generator');
    await page.screenshot({ path: path.join(out, 'authenticated-mobile.png'), fullPage: true });
    await (await openMenu()).getByRole('button', { name: 'Odjavi se', exact: true }).click();
    await expect(page).toHaveURL(base + '/artist/login'); assert(!(await context.cookies()).some(c => c.name === 'artboard_artist_session'));
    await page.goto(base + '/generator'); await expect(page).toHaveURL(base + '/artist/login'); check('Mobile menu, navigation and real logout work; protected tools close after logout');
    await page.goto(base + '/artist/login?returnTo=' + encodeURIComponent('/portfolio-builder?from=login'));
    await fillLogin(); await expect(page).toHaveURL(base + '/portfolio-builder?from=login'); check('Safe internal returnTo survives login');
    await context.clearCookies();
    for (const returnTo of ['https://example.invalid', '//example.invalid', '/\\example.invalid', '/\n/example.invalid']) {
      await page.goto(base + '/artist/login?returnTo=' + encodeURIComponent(returnTo)); await fillLogin();
      await expect(page).toHaveURL(base + '/artist/dashboard'); await context.clearCookies();
    }
    check('External, backslash and control-character return destinations are rejected');
    await page.goto(base + '/artist/login'); await fillLogin('admin@example.invalid');
    await expect(page).toHaveURL(base + '/admin'); assert((await context.cookies()).some(c => c.name === 'artboard_admin_session')); assert(!(await context.cookies()).some(c => c.name === 'artboard_artist_session'));
    await (await openMenu()).getByRole('button', { name: 'Odjavi se', exact: true }).click(); await expect(page).toHaveURL(base + '/login');
    assert(!(await context.cookies()).some(c => c.name === 'artboard_admin_session')); check('Shared login recognizes admin and uses the admin logout action');
    await page.goto(base + '/artist/login'); unavailable = true; await fillLogin();
    await expect(page.getByRole('alert').first()).toBeVisible(); assert(!(await context.cookies()).some(c => c.name.includes('_session'))); unavailable = false;
    check('Unavailable auth API reports failure without granting a session');
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ passed: checks.length, checks, errors }, null, 2));
    console.log(JSON.stringify({ passed: checks.length, checks, errors }));
  } finally {
    await browser?.close();
    if (next && next.exitCode === null) { const ended = new Promise(resolve => next.once('exit', resolve)); next.kill(); await Promise.race([ended, new Promise(resolve => setTimeout(resolve, 5000))]); }
    if (api) { api.closeAllConnections(); await new Promise(resolve => api.close(resolve)); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
