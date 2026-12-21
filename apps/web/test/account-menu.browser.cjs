// Actual header, dashboard and logout forms; all sessions/actions are isolated mocks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('esbuild');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/account-menu');

(async () => {
  let browser, server;
  try {
    fs.mkdirSync(out, { recursive: true });
    const mocks = {
      'next/link': `import {forwardRef} from 'react';export const useLinkStatus=()=>({pending:false});export default forwardRef(function Link({href,children,prefetch,replace,scroll,...props},ref){return <a ref={ref} href={href} {...props}>{children}</a>})`,
      'next/navigation': `export const usePathname=()=>window.__path||'/artboard';export const useRouter=()=>({push(){},replace(){},refresh(){}});export const useSearchParams=()=>new URLSearchParams();`,
      '@/actions/admin-auth': `export async function logoutAdminAction(){window.__logoutKinds.push('admin');await new Promise(r=>setTimeout(r,100));document.cookie='test_session=; Max-Age=0; path=/';}`,
      '@/app/artist/login/actions': `export async function logoutArtistAction(){window.__logoutKinds.push('artist');await new Promise(r=>setTimeout(r,100));document.cookie='test_session=; Max-Age=0; path=/';}`,
    };
    const fixture = {
      artist: { id: 'isolated-artist', name: 'Ivona Medenica', slug: 'isolated-artist', email: 'artist@example.invalid', bio: '', quote: '', artistStatement: '', presentationForm: 'NEUTRAL', artworks: [], socialLinks: [], disciplines: [], collections: [], profileImageUrl: null, coverImageUrl: null, updatedAt: '2026-12-04T10:00:00Z' },
      preferences: { theme: 'light' }, deletionRequest: null, disciplines: [], payments: { items: [], meta: { page: 1, total: 0, totalPages: 0 } },
      subscription: { effectivePlan: 'FREE', usage: { portfolio: { known: true, used: 0, limit: 1, remaining: 1 }, instagram: { known: true, used: 0, limit: 1 }, qr: { known: true, available: true } }, capabilities: { generatorConnected: true } },
    };
    const bundle = await build({
      stdin: { resolveDir: root, loader: 'tsx', contents: `import {useState}from'react';import{createRoot}from'react-dom/client';import{ArtBoardSiteHeader}from'./apps/web/components/artboard-site-header';import{ArtistDashboardEditor}from'./apps/web/components/artist-dashboard-editor';const defaults={kind:'artist',name:'Ivona Medenica',avatarUrl:'/avatar.svg',primaryHref:'/artist/dashboard',publicProfileHref:'/umjetnik/isolated-artist'};window.__logoutKinds=[];function App(){const[state,S]=useState({view:'header',session:defaults});window.__setTest=p=>{window.__path=p.path||'/artboard';S(s=>({...s,...p}))};return state.view==='dashboard'?<ArtistDashboardEditor dashboard={${JSON.stringify(fixture)}} portfolioProjects={[]} portfolioTotal={0} sessionEmail="artist@example.invalid" mustChangePassword={false}/>:<><ArtBoardSiteHeader session={state.session}/><main id="outside" style={{padding:'140px 30px',minHeight:900}}><h1>ArtBoard</h1><button id="outside-button">Izvan menija</button></main></>}createRoot(document.getElementById('root')).render(<App/>);` },
      bundle: true, write: false, outdir: out, jsx: 'automatic', format: 'esm', loader: { '.woff2': 'dataurl' },
      tsconfig: path.join(root, 'apps/web/tsconfig.json'), define: { 'process.env': '{}' },
      plugins: [{ name: 'isolated-next', setup(b) {
        b.onResolve({ filter: /^(next\/link|next\/navigation|@\/actions\/admin-auth|@\/app\/artist\/login\/actions)$/ }, args => ({ path: args.path, namespace: 'mocks' }));
        b.onLoad({ filter: /.*/, namespace: 'mocks' }, args => ({ contents: mocks[args.path], loader: 'tsx', resolveDir: root }));
      } }],
    });
    const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).contents;
    const css = bundle.outputFiles.find(f => f.path.endsWith('.css')).contents;
    const fonts = [[400, 'Regular'], [500, 'Medium'], [700, 'Bold']].map(([weight, name]) => `@font-face{font-family:Alcyone;font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'apps/web/public/generator-fonts', `Alcyone-${name}.woff2`)).toString('base64')}) format('woff2')}`).join('');
    server = http.createServer((req, res) => {
      if (req.url === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(js); }
      else if (req.url === '/app.css') { res.setHeader('Content-Type', 'text/css'); res.end(css); }
      else if (req.url === '/globals.css') { res.setHeader('Content-Type', 'text/css'); res.end(fs.readFileSync(path.join(root, 'apps/web/app/globals.css'))); }
      else if (req.url.startsWith('/avatar.svg')) { const shape = new URL(req.url, 'http://localhost').searchParams.get('shape');const width = shape === 'landscape' ? 160 : 80, height = shape === 'portrait' ? 160 : 80;res.setHeader('Content-Type', 'image/svg+xml'); res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 80 80"><rect width="80" height="80" fill="#ded6ed"/><circle cx="40" cy="30" r="15" fill="#756491"/><path d="M10 80v-9a30 30 0 0 1 60 0v9" fill="#756491"/></svg>`); }
      else if (req.url.startsWith('/artboard-logo/')) { res.setHeader('Content-Type', 'image/svg+xml'); res.end(fs.readFileSync(path.join(root, 'apps/web/public', path.basename(path.dirname(req.url)), path.basename(req.url)))); }
      else if (req.url === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><html lang="sr"><head><link rel="stylesheet" href="/globals.css"><link rel="stylesheet" href="/app.css"><style>' + fonts + 'body{margin:0;background:#f7f7f9;font-family:Alcyone,sans-serif}a{color:inherit;text-decoration:none}button{font-family:inherit}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>'); }
      else { res.writeHead(404); res.end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [], checks = [];
    page.on('pageerror', e => errors.push(e.message));
    const check = message => checks.push(message);
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.evaluate(() => document.fonts.ready);
    const trigger = page.getByRole('button', { name: 'Otvori korisnički meni', exact: true });
    const menu = page.getByRole('navigation', { name: 'Korisnički meni', exact: true });
    await expect(trigger.getByRole('img')).toBeVisible(); await expect(menu).toHaveCount(0);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const shape of ['square', 'portrait', 'landscape']) {
        await page.evaluate(shape => window.__setTest({session:{kind:'artist',name:'Ivona Medenica',avatarUrl:'/avatar.svg?shape='+shape,primaryHref:'/artist/dashboard',publicProfileHref:'/umjetnik/isolated-artist'}}), shape);
        const image = trigger.getByRole('img');await expect.poll(()=>image.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
        const buttonBox = await trigger.boundingBox(), imageBox = await image.boundingBox();
        assert.equal(buttonBox.width,44);assert.equal(buttonBox.height,44);
        assert(Math.abs(imageBox.width-imageBox.height)<.1,'photo must fill a square circle regardless of its source orientation');
        assert(imageBox.width>=42,'no narrow portrait inside the avatar button');
        assert.equal(await image.evaluate(el=>getComputedStyle(el).objectFit),'cover');
      }
    }
    check('Square, portrait and landscape photos fill a circular 44px avatar on desktop and mobile');
    await page.setViewportSize({width:1440,height:1000});
    await trigger.hover(); await expect(menu).toBeVisible(); await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.setViewportSize({ width: 1920, height: 1000 });
    await trigger.hover();
    await expect.poll(async () => {
      const [avatar, panel] = await Promise.all([trigger.boundingBox(), menu.boundingBox()]);
      return Math.abs(avatar.x + avatar.width / 2 - panel.x - panel.width / 2);
    }).toBeLessThan(1);
    check('Dropdown is centered beneath the avatar when there is room');
    await page.screenshot({ path: path.join(out, 'header-desktop-centered.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await trigger.hover();
    await expect.poll(async () => { const panel = await menu.boundingBox(); return panel.x + panel.width; }).toBeLessThanOrEqual(1428);
    check('Desktop edge positioning keeps the whole dropdown on screen');
    for (const [label, href] of [['Dashboard', '/artist/dashboard'], ['Javni profil', '/umjetnik/isolated-artist'], ['Generator promotivnih materijala', '/generator'], ['Portfolio Builder', '/portfolio-builder'], ['QR vizit karta', '/qr-vizit-karta'], ['Oglasna tabla', '/oglasi']]) await expect(menu.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', href);
    check('Avatar and all destination links use the existing authenticated session');
    await menu.getByRole('link', { name: 'Portfolio Builder', exact: true }).hover(); await expect(menu).toBeVisible();
    await page.screenshot({ path: path.join(out, 'header-desktop.png'), animations: 'disabled' });
    await page.mouse.move(40, 700); await expect(menu).toHaveCount(0); check('Hover opens the menu and crossing into the dropdown keeps it open; leaving closes it');
    await trigger.focus(); await page.keyboard.press('Enter'); await expect(menu).toBeVisible(); await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0); await expect(trigger).toBeFocused();
    await page.keyboard.press('ArrowDown'); await expect(menu.getByRole('link', { name: 'Dashboard', exact: true })).toBeFocused();
    await page.locator('#outside-button').click(); await expect(menu).toHaveCount(0); check('Keyboard, Escape, focus restoration and outside click work');
    await trigger.focus(); await page.keyboard.press('Enter'); await page.evaluate(() => window.__setTest({ path: '/paketi' })); await expect(menu).toHaveCount(0); check('Route changes close the menu');
    await page.evaluate(() => { window.__setTest({ session: { kind: 'artist', name: 'Ivona Medenica', avatarUrl: null, primaryHref: '/artist/dashboard' } }); });
    await expect(trigger).toHaveText('IM'); check('Missing photo falls back to initials');
    await page.evaluate(() => window.__setTest({ session: { kind: 'artist', name: 'Ivona Medenica', avatarUrl: '/missing-avatar', primaryHref: '/artist/dashboard' } })); await expect(trigger).toHaveText('IM'); check('Broken photo also falls back to initials');
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 }); await page.mouse.move(0, 800); await trigger.focus(); await page.keyboard.press('Enter'); await expect(menu).toBeVisible();
      const bounds = await menu.boundingBox(); assert(bounds.x >= 0 && bounds.x + bounds.width <= width);
      assert(bounds.y + bounds.height <= 844);
      assert.equal(await menu.locator('a').evaluateAll(links => links.every(link => link.scrollWidth <= link.clientWidth)), true, 'All tool titles fit their tiles');
      await expect(page.getByRole('button', { name: 'Otvori navigaciju', exact: true })).toBeVisible();
      await page.screenshot({ path: path.join(out, `header-mobile-${width}.png`), animations: 'disabled' });
      await page.keyboard.press('Escape');
    }
    check('Avatar and dropdown fit mobile widths 390px and 320px alongside the hamburger');
    await trigger.click(); await expect(menu).toBeVisible(); await page.getByRole('button', { name: 'Otvori navigaciju', exact: true }).click(); await expect(menu).toHaveCount(0); check('Account dropdown and mobile navigation close each other');
    await page.getByRole('button', { name: 'Zatvori navigaciju', exact: true }).click();
    await page.context().addCookies([{ name: 'test_session', value: 'isolated', url: `http://127.0.0.1:${server.address().port}` }]);
    await trigger.click(); await menu.getByRole('button', { name: 'Odjavi se', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__logoutKinds.join(','))).toBe('artist');
    await expect.poll(() => page.evaluate(() => document.cookie.includes('test_session='))).toBe(false); check('Artist logout submits the existing artist action once');
    await page.evaluate(() => window.__setTest({ session: { kind: 'admin', name: 'Admin Test', avatarUrl: null, primaryHref: '/admin' } }));
    await trigger.focus(); await page.keyboard.press('Enter'); await expect(menu.getByRole('link', { name: 'Admin panel', exact: true })).toHaveAttribute('href', '/admin'); await expect(menu.getByRole('link', { name: 'Portfolio Builder', exact: true })).toHaveCount(0);
    await menu.getByRole('button', { name: 'Odjavi se', exact: true }).click(); await expect.poll(() => page.evaluate(() => window.__logoutKinds.join(','))).toBe('artist,admin'); check('Admin accounts retain their own destination and logout action');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => window.__setTest({ session: null })); await expect(trigger).toHaveCount(0); await expect(page.getByRole('link', { name: 'Uloguj se', exact: true }).first()).toBeVisible(); check('Guest header still shows its login/signup flow');
    await page.setViewportSize({ width: 1440, height: 1000 }); await page.evaluate(() => window.__setTest({ view: 'dashboard' }));
    const dashboardNav = page.getByRole('navigation', { name: 'Dashboard navigacija', exact: true });
    const logout = dashboardNav.getByRole('button', { name: 'Odjavi se', exact: true }); await expect(logout).toBeVisible();
    assert.equal(await dashboardNav.locator('button').last().getAttribute('aria-label'), 'Odjavi se');
    await logout.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(out, 'dashboard-sidebar-logout.png') });
    await logout.click(); await expect.poll(() => page.evaluate(() => window.__logoutKinds.join(','))).toBe('artist,admin,artist'); check('Real dashboard sidebar ends with a working logout form');
    await page.setViewportSize({ width: 320, height: 844 }); await logout.scrollIntoViewIfNeeded(); await expect(logout).toBeVisible(); check('Dashboard logout remains available in the mobile horizontal navigation');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: checks.length, checks, errors, screenshots: out }));
  } finally { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
