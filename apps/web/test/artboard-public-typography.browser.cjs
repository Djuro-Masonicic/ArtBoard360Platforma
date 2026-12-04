const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');

(async () => {
  const output = '.tmp/artboard-public-typography';
  fs.mkdirSync(output, { recursive: true });
  const compiled = buildSync({ entryPoints: ['apps/web/lib/artboard-public-typography.ts'], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text;
  const module = { exports: {} };
  new Function('module', 'exports', compiled)(module, module.exports);
  for (const path of ['/', '/usluge', '/kontakt', '/artist/dashboard', '/admin', '/generator', '/qr-vizit-karta', '/portfolio-builder/new', '/portfolio-builder/from-profile', '/portfolio-builder/a/preview', '/portfolio-builder/a/download', '/portfolio-builder/share/a']) {
    assert.equal(module.exports.usesArtBoardPublicTypography(path), false, `Excluded surface: ${path}`);
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => sessionStorage.setItem('artboard-intro-seen-v1', '1'));
    const base = process.env.ARTBOARD_WEB_URL || 'http://localhost:3000';
    const routes = ['/umjetnici', '/paketi', '/oglasi', '/oglasi/objavi', '/portfolio-builder', '/artboard/kontakt', '/uslovi-koriscenja', '/prijava', '/artist/login', '/artist/forgot-password', '/pretplata/placanje?proizvod=premium'];
    const samples = [];
    let profilePath;
    for (const path of routes) {
      const response = await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200, path);
      await page.evaluate(() => document.fonts.ready);
      if (path === '/umjetnici') profilePath = await page.locator('a[href^="/umjetnik/"]').first().getAttribute('href');
      await page.waitForTimeout(700);
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        const sample = await page.evaluate(() => {
          const scope = document.querySelector('[data-ab-public-type]');
          const visible = el => el.getBoundingClientRect().width > 0;
          const entries = selector => [...scope.querySelectorAll(selector)].filter(visible).map(el => {
            const s = getComputedStyle(el);
            return { text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 70), size: s.fontSize, weight: s.fontWeight, spacing: s.letterSpacing };
          });
          return { width: innerWidth, hero: entries('h1'), headings: entries(':is(h2,h3,h4):not([class*="eyebrow" i]):not([data-ab-type="eyebrow"])'), eyebrows: entries('[class*="eyebrow" i],[data-ab-type="eyebrow"]'), body: entries('p:not([class*="eyebrow" i]):not([data-ab-type="eyebrow"]):not([data-ab-type="price"])'), ctas: entries('button[type="submit"],a[class*="action" i],a[class*="button" i],a[class*="cta" i],[data-ab-type="cta"]'), overflow: document.documentElement.scrollWidth > innerWidth + 1 };
        });
        assert(sample.hero.length > 0, path);
        assert(sample.hero.every(item => item.weight === '700' && item.size === (width === 1440 ? '68px' : '34px')), `${path}: hero ${JSON.stringify(sample.hero)}`);
        assert(sample.headings.every(item => item.weight === '700'), path + ': headings');
        assert(sample.eyebrows.every(item => item.weight === '500' && item.spacing === '0.5px' && item.size === '11px'), path + ': eyebrows ' + JSON.stringify(sample.eyebrows));
        assert(sample.body.every(item => item.weight === '400'), path + ': body ' + JSON.stringify(sample.body));
        assert(sample.ctas.every(item => item.weight === '700' && item.spacing === '0.3px' && item.size === '12.5px'), path + ': CTAs ' + JSON.stringify(sample.ctas));
        assert.equal(sample.overflow, false, path + ': overflow at ' + width);
        samples.push({ path, ...sample });
        if ([1440, 390].includes(width)) await page.screenshot({ path: `${output}/${path.split('?')[0].replaceAll('/', '_')}-${width}.png` });
      }
      console.log('Passed:', path);
    }
    if (profilePath) {
      await page.goto(base + profilePath);
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal(await page.locator('[data-ab-public-type] h1').evaluate(el => getComputedStyle(el).fontWeight), '700');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'Profile overflow');
      }
      console.log('Passed: public artist profile');
    }
    await page.goto(base + '/umjetnici');
    const catalogProfiles = page.locator('.artboard-artist-catalog a[href^="/umjetnik/"]');
    const initialProfiles = await catalogProfiles.count();
    await page.locator('#hq').fill('no-such-artist-typography-check');
    assert.equal(await catalogProfiles.count(), 0, 'Search filters artists');
    await page.locator('#hq').fill('');
    assert.equal(await catalogProfiles.count(), initialProfiles, 'Clearing search restores artists');
    const discipline = page.locator('[role="group"][aria-label="Filtriraj po disciplini"] button').nth(1);
    await discipline.click();
    assert.equal(await discipline.getAttribute('aria-pressed'), 'true', 'Discipline selection works');
    await page.goto(base + '/artboard/kontakt');
    let writes = 0;
    page.on('request', request => { if (request.method() === 'POST') writes++; });
    await page.locator('form[aria-label="Kontakt forma"] button[type="submit"]').click();
    assert.equal(await page.locator('[aria-invalid="true"]').count(), 3, 'Empty contact submission is validated');
    await page.locator('#contact-name').fill('Typography check');
    assert.equal(await page.locator('#contact-name').getAttribute('aria-invalid'), 'false', 'Typing clears field error');
    assert.equal(writes, 0, 'Invalid contact form performs no server writes');
    const footerLabels = await page.locator('[data-artboard-footer] nav').evaluateAll(elements => elements.map(el => {
      const style = getComputedStyle(el.previousElementSibling);
      return [style.fontWeight, style.letterSpacing];
    }));
    assert(footerLabels.every(([weight, spacing]) => weight === '700' && spacing === '0.5px'), 'Footer label consistency');
    console.log('Passed: artist search and discipline filter, contact validation and typing, footer typography');
    await page.goto(base + '/');
    assert.equal(await page.locator('[data-ab-public-type]').count(), 0, 'Studio scope preserved');
    await page.goto(base + '/kontakt');
    assert.equal(await page.locator('[data-ab-public-type]').count(), 0, 'Shared Studio contact excluded');
    await page.goto(base + '/artboard');
    const home = await page.locator('.artboard-platform-page').evaluate(el => ({ weight: getComputedStyle(el.querySelector('p.artboard-redesign-hero__description')).fontWeight, size: getComputedStyle(el.querySelector('h1')).fontSize }));
    assert.equal(home.weight, '400');
    assert.equal(home.size, '34px');
    assert.deepEqual(errors, []);
    fs.writeFileSync(`${output}/measurements.json`, JSON.stringify(samples, null, 2));
    console.log('Passed: public type scale, responsive layout, route exclusions, shared Studio contact, homepage values, no runtime errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
