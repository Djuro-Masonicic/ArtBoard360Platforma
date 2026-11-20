const assert = require('node:assert/strict');
const { build } = require('esbuild');
const { chromium } = require('@playwright/test');

// Isolated artist fixtures keep gesture coverage independent of database availability.
async function fixtureAssets() {
  const result = await build({
    stdin: {
      contents: `import { createRoot } from 'react-dom/client';
        import { ArtStudioHome } from './apps/web/components/art-studio-home';
        const images = ['c7216350-1998-4931-a38a-79e9d2e167eb', '681d4322-a3df-4d97-a0e1-47da49063f11', '0c1234c0-54c1-42d9-b3a0-853d518018d3'];
        const artists = images.map((image, i) => ({ id: String(i), name: 'Test Umjetnik ' + i, slug: 'test-' + i,
          disciplines: [{ name: 'Ilustracija' }], artworks: images.map((_, j) => ({ id: 'work-' + i + '-' + j, imageUrl: '/artstudio-home/' + images[(i + j) % images.length] + '.jpg', isFeatured: j === 0 })) }));
        createRoot(document.getElementById('root')).render(<ArtStudioHome artists={artists} stats={{ artists: 70, artworks: 1013, disciplines: 26 }} />);`,
      resolveDir: process.cwd(), loader: 'tsx',
    },
    bundle: true, write: false, outdir: '.tmp/artstudio-mobile-test',
    loader: { '.module.css': 'local-css' }, jsx: 'automatic', logLevel: 'silent',
  });
  return { js: result.outputFiles.find(file => file.path.endsWith('.js')).text, css: result.outputFiles.find(file => file.path.endsWith('.css')).text };
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const base = process.env.ARTBOARD_WEB_URL || 'http://localhost:3000';
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    const stats = page.locator('section[class*="stats"]');
    const frame = page.locator('div[class*="lightFrame"]');
    for (const width of [320, 390, 488, 600, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await stats.scrollIntoViewIfNeeded();
      const layout = await stats.evaluate(el => {
        const rect = element => element.getBoundingClientRect().toJSON();
        return {
          stats: rect(el), numbers: [...el.querySelectorAll('strong')].map(rect),
          labels: [...el.querySelectorAll('strong + span')].map(rect),
          supporter: rect(el.querySelector('[class*="supporter"]')),
        };
      });
      const inset = await frame.evaluate(el => ({ x: el.getBoundingClientRect().x, radius: getComputedStyle(el).borderRadius }));
      assert(inset.x >= 8 && inset.radius !== '0px', `${width}px: keep the light frame inset and rounded`);
      if (width <= 600) {
        assert(Math.abs(layout.numbers[0].y - layout.numbers[1].y) < 1);
        assert(layout.numbers[2].y > layout.labels[0].bottom);
        assert(Math.abs((layout.numbers[2].left + layout.numbers[2].right) / 2 - width / 2) < 1);
        assert(layout.supporter.top > layout.labels[2].bottom);
        layout.numbers.forEach(rect => assert(rect.left >= inset.x && rect.right <= width - inset.x));
      } else assert(layout.numbers.every(rect => Math.abs(rect.y - layout.numbers[0].y) < 1));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    }

    const assets = await fixtureAssets();
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const mobile = await context.newPage();
    mobile.on('pageerror', error => errors.push(error.message));
    await mobile.route('**/__studio-mobile-fixture*', route => {
      const url = route.request().url();
      if (url.endsWith('.js')) return route.fulfill({ contentType: 'text/javascript', body: assets.js });
      if (url.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: assets.css });
      return route.fulfill({ contentType: 'text/html', body: '<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style><link rel="stylesheet" href="/__studio-mobile-fixture.css"><div id="root"></div><script src="/__studio-mobile-fixture.js"></script>' });
    });
    await mobile.goto(`${base}/__studio-mobile-fixture`);
    const rail = mobile.locator('[data-zq]');
    await rail.scrollIntoViewIfNeeded();
    const animation = () => mobile.locator('[data-zq-track]').evaluate(el => {
      const anim = el.getAnimations()[0];
      return { state: anim?.playState, time: Number(anim?.currentTime) };
    });
    const cdp = await context.newCDPSession(mobile);
    for (let attempt = 0; attempt < 2; attempt++) {
      const box = await rail.boundingBox();
      const point = { x: 16, y: box.y + 10 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await mobile.waitForTimeout(100);
      assert.equal((await animation()).state, 'paused');
      const pausedAt = (await animation()).time;
      await mobile.waitForTimeout(180);
      assert(Math.abs((await animation()).time - pausedAt) < 2);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await mobile.waitForTimeout(220);
      const resumed = await animation();
      assert.equal(resumed.state, 'running');
      assert(resumed.time > pausedAt + 100, 'Release must immediately resume the strip, including repeated touches');
    }
    const cardAtPoint = async () => {
      const hit = await mobile.locator('[data-zq-card]').evaluateAll(cards => cards.map(card => {
        const box = card.getBoundingClientRect();
        const left = Math.max(0, box.left), right = Math.min(innerWidth, box.right);
        const top = Math.max(100, box.top), bottom = Math.min(innerHeight, box.bottom);
        return { index: card.dataset.zqIndex, area: Math.max(0, right - left) * Math.max(0, bottom - top), point: { x: (left + right) / 2, y: top + Math.min(80, (bottom - top) / 2) } };
      }).sort((a, b) => b.area - a.area)[0]);
      assert(hit.area > 1000);
      return { point: hit.point, card: mobile.locator(`[data-zq-index="${hit.index}"]`) };
    };
    let popups = 0;
    mobile.on('popup', async popup => { popups++; await popup.close(); });
    const { point: holdPoint, card: heldCard } = await cardAtPoint();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [holdPoint] });
    await mobile.waitForTimeout(1050);
    assert.equal(await heldCard.locator('[data-active="true"]').count(), 1, 'Holding a card shows its artwork gallery');
    assert.equal(await heldCard.locator('[data-active="true"]').getAttribute('src'), await heldCard.locator('[class*="artistCarouselSlide"]').nth(1).getAttribute('src'));
    assert.equal(await heldCard.evaluate(el => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))), false, 'Touch hold must suppress the link/image context menu');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await mobile.waitForTimeout(200);
    assert.equal(popups, 0, 'Releasing a long press must not open a profile');
    assert.equal(await rail.locator('[class*="artistCarouselSlide"]').count(), 0, 'Releasing stops the held preview');

    const trackX = () => mobile.locator('[data-zq-track]').evaluate(el => el.getBoundingClientRect().x);
    for (const direction of [-1, 1]) {
      const { point } = await cardAtPoint();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await mobile.waitForTimeout(50);
      const before = await trackX();
      for (let step = 1; step <= 4; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x + direction * step * 30, y: point.y }] });
        await mobile.waitForTimeout(20);
      }
      const delta = (await trackX()) - before;
      assert(delta * direction > 80 && delta * direction < 150, `Swipe must follow the finger in direction ${direction}: ${delta}`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await mobile.waitForTimeout(120);
      assert.equal((await animation()).state, 'running');
      assert.equal(popups, 0, 'Swiping must not open a profile');
    }
    const { point: cancelPoint } = await cardAtPoint();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [cancelPoint] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await mobile.waitForTimeout(50);
    assert.equal((await animation()).state, 'running');

    const verticalStart = await mobile.evaluate(() => scrollY);
    const { point: verticalPoint } = await cardAtPoint();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [verticalPoint] });
    for (let step = 1; step <= 5; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: verticalPoint.x, y: verticalPoint.y - step * 22 }] });
      await mobile.waitForTimeout(30);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await mobile.waitForTimeout(150);
    assert(await mobile.evaluate(() => scrollY) > verticalStart + 30, 'Vertical page scrolling must remain available');

    await context.route('**/artists/test-*', route => route.fulfill({ contentType: 'text/html', body: 'Profile' }));
    await rail.scrollIntoViewIfNeeded();
    await mobile.waitForTimeout(700);
    await rail.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const { point: tapPoint } = await cardAtPoint();
    const profileOpened = mobile.waitForEvent('popup');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tapPoint] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await profileOpened;
    assert.equal(popups, 1, 'A normal tap still opens the artist profile');
    await mobile.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await mobile.locator('[data-zq-track]').evaluate(el => getComputedStyle(el).animationName), 'none');
    await context.close();
    assert.deepEqual(errors, []);
    console.log('Passed: mobile layout, desktop row, inset frame, hold gallery, blocked touch menu, bidirectional swipes, no accidental links, normal tap, vertical scrolling, release/cancel resume, reduced motion and no runtime errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
