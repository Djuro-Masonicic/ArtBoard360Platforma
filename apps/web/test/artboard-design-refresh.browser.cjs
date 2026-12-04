// Public pages only: reads existing content, never creates purchases or modifies data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, expect } = require('@playwright/test');

(async () => {
  const out = '.tmp/artboard-refresh/after';
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [], measurements = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && /hydration|Invalid DOM|Updating a style|React/i.test(message.text())) errors.push(message.text());
    });
    await page.addInitScript(() => sessionStorage.setItem('artboard-intro-seen-v1', '1'));
    const base = process.env.ARTBOARD_WEB_URL || 'http://localhost:3000';
    await page.goto(base + '/artboard');
    await page.waitForFunction(() => document.querySelector('.artboard-platform-page')?.dataset.abPageVisible === 'true');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.artboard-redesign-hero__description')).toHaveCSS('font-weight', '400');
    await expect(page.locator('.artboard-redesign-hero__eyebrow')).toHaveCSS('font-weight', '500');
    await expect(page.locator('h1')).toHaveCSS('font-weight', '700');
    assert.equal(await page.locator('#kako .artboard-journey__number').count(), 0);
    assert.equal(await page.locator('.artboard-verification .ab-vfly').count(), 0);
    assert.equal(await page.locator('#discipline .ab-vfly img').count(), 12);
    assert.equal(await page.locator('#discipline li').count(), 25, 'Existing discipline taxonomy preserved');
    assert.notEqual(await page.locator('#kako').evaluate(el => getComputedStyle(el).backgroundImage), 'none', 'Visible star layers override the legacy section background');
    for (const width of [800, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      const lines = await page.locator('.artboard-why__description').evaluate(el => {
        const range = document.createRange(); range.selectNodeContents(el);
        return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size;
      });
      assert.equal(lines, 3, `Why ArtBoard body has three lines at ${width}px`);
    }
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: `${out}/artboard-${width}.png` });
      for (const id of ['artboard-statistika', 'zasto', 'kako', 'discipline']) {
        const section = page.locator('#' + id);
        await section.scrollIntoViewIfNeeded();
        await page.waitForTimeout(1400);
        await section.screenshot({ path: `${out}/${id}-${width}.png` });
      }
      const sample = await page.evaluate(() => {
        const stats = document.querySelector('.artboard-proof-strip__stats');
        const strip = stats.parentElement;
        const icon = document.querySelector('#kako .artboard-journey__icon');
        return { width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth + 1,
          margin: getComputedStyle(strip).margin, background: getComputedStyle(stats).backgroundColor,
          border: getComputedStyle(stats).borderTopColor, minHeight: getComputedStyle(stats).minHeight,
          icon: [icon.getBoundingClientRect().width, icon.getBoundingClientRect().height] };
      });
      assert.equal(sample.overflow, false);
      assert.equal(sample.background, 'rgb(255, 255, 255)');
      assert.equal(sample.border, 'rgb(205, 208, 217)');
      assert.equal(sample.minHeight, '300px');
      assert.deepEqual(sample.icon, [52, 52]);
      if (width === 1440) assert.equal(sample.margin, '2px 114px');
      measurements.push(sample);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(base + '/umjetnici');
    const initialCards = page.locator('#artists-showcase-catalog [data-ab-artist]');
    await expect(initialCards.first()).toHaveCSS('opacity', '1');
    assert.equal(await initialCards.locator('[data-community-reveal]').count(), 0);
    assert.equal(await page.locator('#artists-showcase-catalog [data-reveal]').count(), 0, 'Initial rail never waits for scroll reveal');
    await page.waitForFunction(() => document.querySelector('#stats strong')?.textContent !== '0+');
    const rail = page.locator('.artboard-artist-rail');
    const search = page.locator('#hform');
    assert(await rail.evaluate((el, search) => Boolean(el.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING), await search.elementHandle()), 'Search follows the artwork rail');
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(1800);
    const firstCard = rail.locator('[data-ab-artist]').first();
    assert((await firstCard.boundingBox()).y < 1000, 'Artwork rail is visible in the desktop hero viewport');
    for (const size of [{ width: 1366, height: 650 }, { width: 390, height: 700 }]) {
      await page.setViewportSize(size);
      await page.evaluate(() => scrollTo(0, 0));
      await expect(firstCard).toHaveCSS('opacity', '1');
      assert((await firstCard.boundingBox()).y < size.height - 40, 'Artwork is visible on entry in a short viewport');
      assert.equal(await page.evaluate(() => scrollY), 0);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: `${out}/umjetnici-1440.png` });
    const card = page.locator('.artboard-artist-catalog [data-ab-artist]').first();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await card.screenshot({ path: `${out}/artist-card.png` });
    assert.equal(await card.locator('.artboard-community__card-info').count(), 1);
    await expect(card.locator('h2')).toHaveCSS('font-weight', '700');
    assert.equal(await page.locator('[class*="eyebrow"] > span:empty:visible').count(), 0);
    await page.setViewportSize({ width: 390, height: 1000 });
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: `${out}/umjetnici-390.png` });
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/artist-catalog-390.png` });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    assert.deepEqual(errors, []);
    fs.writeFileSync(`${out}/measurements.json`, JSON.stringify({ measurements, errors }, null, 2));
    console.log('Passed: weights, stats dimensions and border, 52px icons, moved animation, 12 artworks, shared cards, search below rail, desktop/mobile layout and no runtime errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
