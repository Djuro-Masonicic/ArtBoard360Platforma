const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && /hydration|Invalid DOM|Updating a style/i.test(message.text())) errors.push(message.text());
    });
    await page.addInitScript(() => sessionStorage.setItem('artboard-intro-seen-v1', '1'));
    const response = await page.goto(`${process.env.ARTBOARD_WEB_URL || 'http://localhost:3000'}/artboard`);
    assert(!/<img[^>]+class="ab-cv/.test(await response.text()), 'SSR must defer invisible hover images');
    await page.locator('.artboard-entry-guard').waitFor({ state: 'hidden' });
    await page.locator('#hero.artboard-redesign-hero--ready').waitFor();
    assert.equal(await page.locator('#hero .artboard-redesign-hero__card').count(), 18);
    assert.equal(await page.locator('#prijava .ab-vfly img').count(), 8);
    assert.equal(await page.locator('#prijava .ab-vfly img[loading="lazy"]').count(), 8);
    assert.equal(await page.locator('#utisci figure').count(), 8);
    assert.equal(await page.locator('#discipline li svg').count(), 25);

    const catalog = page.locator('#ab-catalog');
    await catalog.scrollIntoViewIfNeeded();
    await page.mouse.move(1, 1);
    await page.waitForTimeout(1200);
    await catalog.evaluate((el) => { el.scrollLeft = 150; });
    const start = await catalog.evaluate((el) => el.scrollLeft);
    await page.waitForTimeout(700);
    assert((await catalog.evaluate((el) => el.scrollLeft)) > start + 5, 'Visible gallery must auto-scroll');

    const catalogBox = await catalog.boundingBox();
    await page.mouse.move(catalogBox.x + 200, catalogBox.y + 160);
    const visibleCardIndex = await page.locator('#umjetnici [data-ab-artist]').evaluateAll((cards) => cards.findIndex((card) => card.matches(':hover')));
    assert(visibleCardIndex >= 0);
    const card = page.locator('#umjetnici [data-ab-artist]').nth(visibleCardIndex);
    await card.locator('.ab-cv').nth(1).waitFor({ state: 'attached' });
    await page.waitForTimeout(1000);
    assert.equal(await card.locator('.ab-cv.on').count(), 1);
    assert.equal(await card.locator('.ab-cv.on').getAttribute('src'), await card.locator('.ab-cv').nth(1).getAttribute('src'));
    const hoverScroll = await catalog.evaluate((el) => el.scrollLeft);
    await page.waitForTimeout(350);
    assert.equal(await catalog.evaluate((el) => el.scrollLeft), hoverScroll, 'Hover must pause auto-scroll');
    await page.mouse.move(1, 1);
    await page.waitForTimeout(1500);

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const hiddenScroll = await catalog.evaluate((el) => el.scrollLeft);
    await page.waitForTimeout(500);
    assert.equal(await catalog.evaluate((el) => el.scrollLeft), hiddenScroll);
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(500);
    assert((await catalog.evaluate((el) => el.scrollLeft)) > hiddenScroll + 5, 'Returning to tab must resume gallery');

    await page.locator('#hero').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const offscreenScroll = await catalog.evaluate((el) => el.scrollLeft);
    await page.waitForTimeout(500);
    assert.equal(await catalog.evaluate((el) => el.scrollLeft), offscreenScroll);
    await catalog.scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    assert((await catalog.evaluate((el) => el.scrollLeft)) > offscreenScroll + 5, 'Re-entering viewport must resume gallery');

    await page.locator('#umjetnici input').fill('Aleksandar');
    await page.waitForFunction(() => document.querySelectorAll('#umjetnici [data-ab-artist]').length === 1);
    const link = page.locator('#umjetnici .artboard-community__card-link');
    assert.match(await link.getAttribute('href'), /^\/umjetnik\//);
    await link.focus();
    await page.waitForTimeout(1050);
    assert.equal(await page.locator('#umjetnici .ab-cv.on').count(), 1);
    await page.locator('#umjetnici input').fill('no-matching-artist-12345');
    await page.locator('#umjetnici .artboard-community__empty').waitFor();
    await page.locator('#umjetnici input').fill('Aleksandar');

    await page.locator('#artboard-toolkit-tab-1').click();
    assert.equal(await page.locator('#artboard-toolkit-panel article').count(), 3);
    await page.locator('#faq details').nth(1).locator('summary').click();
    assert.equal(await page.locator('#faq details').nth(1).getAttribute('open'), '');
    await page.setViewportSize({ width: 390, height: 1000 });
    await page.locator('#utisci').scrollIntoViewIfNeeded();
    await page.locator('#utisci .artboard-testimonials__next').click();
    await page.waitForTimeout(500);
    assert((await page.locator('#utisci .artboard-testimonials__rail').evaluate((el) => el.scrollLeft)) > 0);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 1000 });
    await catalog.scrollIntoViewIfNeeded();
    const reducedScroll = await catalog.evaluate((el) => el.scrollLeft);
    await page.waitForTimeout(450);
    assert.equal(await catalog.evaluate((el) => el.scrollLeft), reducedScroll);
    for (let index = 0; index < 3; index++) {
      const base = page.locator('#umjetnici .artboard-community__base-image');
      const previous = await base.getAttribute('src');
      await base.dispatchEvent('error');
      await page.waitForFunction((url) => document.querySelector('#umjetnici .artboard-community__base-image')?.getAttribute('src') !== url, previous);
      assert.equal(await base.count(), 1, 'Keep reserve artwork after image failures');
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    assert.deepEqual(errors, []);
    console.log('Passed: deferred hover images, unchanged image/card counts, gallery playback/hover/focus/visibility, search, tool tabs, FAQ, testimonials, mobile and no runtime errors.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
