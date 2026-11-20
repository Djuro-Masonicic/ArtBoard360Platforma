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
          disciplines: [{ name: 'Ilustracija' }], artworks: [{ id: 'work-' + i, imageUrl: '/artstudio-home/' + image + '.jpg', isFeatured: true }] }));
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
    await rail.dispatchEvent('touchstart');
    await rail.dispatchEvent('touchcancel');
    await mobile.waitForTimeout(50);
    assert.equal((await animation()).state, 'running');
    await mobile.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await mobile.locator('[data-zq-track]').evaluate(el => getComputedStyle(el).animationName), 'none');
    await context.close();
    assert.deepEqual(errors, []);
    console.log('Passed: 320/390/488/600px mobile layout, desktop row, inset light frame, repeated real touch release, touch cancel, reduced motion and no runtime errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
