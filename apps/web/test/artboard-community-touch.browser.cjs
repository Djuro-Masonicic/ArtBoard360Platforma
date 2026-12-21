const assert = require('node:assert/strict');
const { build } = require('esbuild');
const { chromium } = require('@playwright/test');
const railPosition = el => el.scrollLeft - new DOMMatrixReadOnly(getComputedStyle(el.querySelector('.artboard-community__gallery-track')).transform).m41;

async function buildFixture() {
  const result = await build({
    stdin: {
      contents: `import { createRoot } from 'react-dom/client';
        import { ArtBoardCommunitySection } from './apps/web/components/artboard-community-section';
        const images = ['c7216350-1998-4931-a38a-79e9d2e167eb', '681d4322-a3df-4d97-a0e1-47da49063f11', '0c1234c0-54c1-42d9-b3a0-853d518018d3'];
        const artists = Array.from({length:12}, (_, i) => ({ id: String(i), name: 'Test Umjetnik ' + i, slug: 'test-' + i,
          disciplines: ['Ilustracija'], avatarUrl: null, artworks: images.map((_, j) => ({ url: '/artstudio-home/' + images[(i+j)%3] + '.jpg', alt: 'Izolovani test rad' })) }));
        createRoot(document.getElementById('root')).render(<main className="artboard-platform-page"><div style={{height:120}}/><ArtBoardCommunitySection artists={artists}/><div style={{height:600}}/></main>);`,
      resolveDir: process.cwd(), loader: 'tsx',
    }, bundle: true, write: false, outdir: '.tmp/artboard-touch-test', jsx: 'automatic', logLevel: 'silent',
    plugins: [{ name: 'plain-links-for-isolated-test', setup(build) {
      build.onResolve({ filter: /^next\/link$/ }, () => ({ path: 'link', namespace: 'test' }));
      build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: "import {createElement,forwardRef} from 'react'; export const useLinkStatus=()=>({pending:false}); export default forwardRef(({href,children,...props},ref)=>createElement('a',{...props,ref,href},children));", resolveDir: process.cwd() }));
    } }],
  });
  return result.outputFiles.find(file => file.path.endsWith('.js')).text;
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const base = process.env.ARTBOARD_WEB_URL || 'http://localhost:3000';
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => sessionStorage.setItem('artboard-intro-seen-v2', '1'));
    await page.goto(`${base}/artboard`);
    await page.locator('.artboard-entry-guard').waitFor({ state: 'hidden' });
    const styles = await page.locator('link[rel="stylesheet"]').evaluateAll(links => links.map(link => `<link rel="stylesheet" href="${link.href}">`).join(''));
    for (const width of [320, 390, 600, 760, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.locator('#faq').evaluate(el => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + 300, behavior: 'instant' }));
      await page.waitForTimeout(width === 320 ? 1800 : 150);
      if (width <= 760) {
        assert.equal(await page.evaluate(() => Boolean(document.elementFromPoint(innerWidth / 2, 70)?.closest('.artboard-faq__item'))), false, 'FAQ questions must not show through the header/intro gap');
        assert.equal(await page.locator('.artboard-faq__aside').evaluate(el => getComputedStyle(el, '::before').top), '-78px');
      } else assert.equal(await page.locator('.artboard-faq__aside').evaluate(el => getComputedStyle(el, '::before').content), 'none');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#faq details').nth(3).locator('summary').click();
    assert.equal(await page.locator('#faq details').nth(3).getAttribute('open'), '');

    const js = await buildFixture();
    const serveFixture = route => route.request().url().endsWith('.js')
      ? route.fulfill({ contentType: 'text/javascript', body: js })
      : route.fulfill({ contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1">${styles}<div id="root"></div><script src="/__artboard-touch-fixture.js"></script>` });
    await context.route('**/__artboard-touch-fixture*', serveFixture);
    await page.goto(`${base}/__artboard-touch-fixture`);
    const catalog = page.locator('#ab-catalog');
    await catalog.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1300);
    await catalog.evaluate(el => { el.scrollLeft = 200; });
    const scroll = () => catalog.evaluate(railPosition);
    const start = await scroll();
    await page.waitForTimeout(250);
    assert(await scroll() > start + 3, 'Visible strip auto-scrolls');
    const cardAtPoint = () => page.locator('[data-ab-artist]').evaluateAll(cards => cards.map(card => {
      const box = card.getBoundingClientRect();
      const left = Math.max(0, box.left), right = Math.min(innerWidth, box.right);
      const top = Math.max(90, box.top), bottom = Math.min(innerHeight, box.bottom);
      return { key: card.dataset.touchKey, area: Math.max(0, right-left) * Math.max(0,bottom-top), point: { x: (left+right)/2, y: top+Math.min(70,(bottom-top)/2) } };
    }).sort((a,b) => b.area-a.area)[0]);
    const cdp = await context.newCDPSession(page);
    const hold = await cardAtPoint();
    assert(hold.area > 1000);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [hold.point] });
    await page.waitForTimeout(80);
    const paused = await scroll();
    await page.waitForTimeout(1000);
    assert.equal(await scroll(), paused);
    const heldCard = page.locator(`[data-touch-key="${hold.key}"]`);
    assert.equal(await heldCard.locator('.ab-cv.on').getAttribute('src'), await heldCard.locator('.ab-cv').nth(1).getAttribute('src'));
    assert.equal(await heldCard.evaluate(el => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))), false);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(230);
    assert.match(page.url(), /__artboard-touch-fixture$/);
    assert(await scroll() > paused + 3, 'Touch release immediately resumes the strip');
    assert.equal(await heldCard.locator('.ab-cv.on').count(), 0);

    for (const direction of [-1, 1]) {
      const hit = await cardAtPoint();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [hit.point] });
      await page.waitForTimeout(50);
      const before = await scroll();
      for (let step = 1; step <= 4; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: hit.point.x + direction * step * 25, y: hit.point.y }] });
        await page.waitForTimeout(20);
      }
      const delta = await scroll() - before;
      assert(delta * direction < -70 && delta * direction > -130, `Swipe follows finger: ${delta}`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const released = await scroll();
      await page.waitForTimeout(230);
      assert(await scroll() > released + 3);
      assert.match(page.url(), /__artboard-touch-fixture$/);
    }
    const cancelled = await cardAtPoint();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [cancelled.point] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    const cancelScroll = await scroll();
    await page.waitForTimeout(200);
    assert(await scroll() > cancelScroll + 3);

    await page.route('**/umjetnik/test-*', route => route.fulfill({ contentType: 'text/html', body: 'Profile' }));
    await page.waitForTimeout(700);
    const tap = await cardAtPoint();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tap.point] });
    await page.waitForTimeout(80);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForURL('**/umjetnik/test-*');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${base}/__artboard-touch-fixture`);
    await catalog.scrollIntoViewIfNeeded();
    await catalog.evaluate(el => { el.scrollLeft = 200; });
    const reduced = await scroll();
    await page.waitForTimeout(200);
    assert.equal(await scroll(), reduced);
    const drag = await cardAtPoint();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [drag.point] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: drag.point.x-80, y: drag.point.y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert(await scroll() > reduced + 50, 'Manual swiping remains available with reduced motion');

    const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    desktop.on('pageerror', error => errors.push(error.message));
    await desktop.route('**/__artboard-touch-fixture*', serveFixture);
    await desktop.goto(`${base}/__artboard-touch-fixture`);
    const desktopCatalog = desktop.locator('#ab-catalog');
    // Enter the gallery with only its top 80px visible, as in normal page scrolling.
    await desktop.locator('#root main > div').first().evaluate(el => { el.style.height = '1200px'; });
    await desktop.mouse.move(1, 1);
    await desktopCatalog.evaluate(el => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top - innerHeight + 80, behavior: 'instant' }));
    await desktop.waitForTimeout(150);
    const enteringScroll = await desktopCatalog.evaluate(railPosition);
    await desktop.waitForTimeout(350);
    assert(await desktopCatalog.evaluate(railPosition) > enteringScroll + 3, 'The strip starts with only its top 80px visible, without another scroll');
    await desktop.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await desktop.waitForTimeout(100);
    const offscreenScroll = await desktopCatalog.evaluate(railPosition);
    await desktop.waitForTimeout(250);
    assert.equal(await desktopCatalog.evaluate(railPosition), offscreenScroll, 'Offscreen strip stays paused');
    await desktopCatalog.evaluate(el => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top - innerHeight + 80, behavior: 'instant' }));
    await desktop.waitForTimeout(350);
    assert(await desktopCatalog.evaluate(railPosition) > offscreenScroll + 3, 'Re-entering with 80px visible resumes without further scrolling');
    await desktopCatalog.scrollIntoViewIfNeeded();
    await desktop.waitForTimeout(1300);
    const box = await desktopCatalog.boundingBox();
    await desktop.mouse.move(box.x + 200, box.y + 100);
    const hovered = desktop.locator('[data-ab-artist]:hover');
    await desktop.waitForTimeout(1050);
    assert.equal(await hovered.locator('.ab-cv.on').count(), 1, 'Desktop hover still changes artworks');
    const hoverScroll = await desktopCatalog.evaluate(railPosition);
    await desktop.waitForTimeout(200);
    assert.equal(await desktopCatalog.evaluate(railPosition), hoverScroll);
    await desktop.mouse.move(1, 1);
    await desktop.waitForTimeout(250);
    assert(await desktopCatalog.evaluate(railPosition) > hoverScroll + 3, 'Mouse exit immediately resumes the strip');
    for (let repeat = 0; repeat < 3; repeat++) {
      await desktop.mouse.move(box.x + 200, box.y + 100);
      await desktop.waitForTimeout(100);
      const stopped = await desktopCatalog.evaluate(railPosition);
      await desktop.waitForTimeout(150);
      assert.equal(await desktopCatalog.evaluate(railPosition), stopped);
      await desktop.mouse.move(1, 1);
      await desktop.waitForTimeout(250);
      assert(await desktopCatalog.evaluate(railPosition) > stopped + 3, 'Repeated mouse exits must resume playback');
    }
    await desktop.mouse.move(box.x + 200, box.y + 100);
    await desktopCatalog.dispatchEvent('wheel', { deltaX: 32 });
    const wheelPaused = await desktopCatalog.evaluate(railPosition);
    await desktop.mouse.move(1, 1);
    await desktop.waitForTimeout(250);
    assert(await desktopCatalog.evaluate(railPosition) > wheelPaused + 3, 'Leaving after wheel input clears the interaction delay');
    await desktop.locator('#umjetnici input').fill('Test Umjetnik 0');
    assert.equal(await desktop.locator('[data-ab-artist]').count(), 1);
    await desktop.keyboard.press('Tab');
    await desktop.waitForTimeout(1050);
    assert.equal(await desktop.locator('#umjetnici .ab-cv.on').count(), 1, 'Keyboard focus still changes artworks');
    await desktop.locator('#umjetnici input').fill('missing-artist');
    await desktop.locator('.artboard-community__empty').waitFor();
    assert.deepEqual(errors, []);
    console.log('Passed: FAQ gap at 320–760px, desktop sticky intro, accordion, touch gallery, menu suppression, swipe both ways, immediate resume, cancel, reduced motion, normal profile tap, desktop hover, keyboard focus, search and no runtime errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
