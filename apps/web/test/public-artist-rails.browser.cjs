// Local browser checks only: no database writes, checkout or storage changes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const out = path.resolve('.tmp/artist-rails');
fs.mkdirSync(out, { recursive: true });
const checks = [], errors = [];
const check = (name, condition) => { assert(condition, name); checks.push(name); };
const railPosition = el => el.scrollLeft - new DOMMatrixReadOnly(getComputedStyle(el.querySelector('.artboard-community__gallery-track')).transform).m41;
const sleep = (page, ms) => page.waitForTimeout(ms);
async function open(page, url, selector) {
  await page.goto('http://localhost:3000' + url);
  const rail = page.locator(selector);
  await page.evaluate(() => document.fonts.ready);
  await rail.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await sleep(page, 1100);
  return rail;
}
async function cardStyle(rail, kind) {
  return rail.locator(`.artboard-community__card--${kind}`).first().evaluate(el => {
    const s = getComputedStyle(el), title = getComputedStyle(el.querySelector('strong'));
    const line = getComputedStyle(el.querySelector('.artboard-community__disciplines'));
    return { width: Math.round(el.getBoundingClientRect().width * 100) / 100, height: Math.round(el.getBoundingClientRect().height * 100) / 100, radius: s.borderRadius, background: s.backgroundColor, shadow: s.boxShadow,
      titleSize: title.fontSize, titleWeight: title.fontWeight, disciplineSize: line.fontSize, disciplineWeight: line.fontWeight, disciplineSpacing: line.letterSpacing };
  });
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.route('https://**',r=>r.fulfill({status:204}));
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', e => { if (e.type() === 'error' && /Maximum update depth|Hydration failed|Cannot update a component/.test(e.text())) errors.push(e.text()); });
    await page.addInitScript(() => sessionStorage.setItem('artboard-intro-seen-v2', '1'));
    let rail = await open(page, '/umjetnici', '#artists-showcase-catalog');
    check('Artists showcase sits between the hero and artist filters', await rail.evaluate(el => {
      const section = el.closest('section');
      return section.previousElementSibling?.className.includes('hero') && section.nextElementSibling?.id === 'pretrazivac';
    }));
    check('Artists showcase is one row of current artist cards', await rail.locator('.artboard-community__gallery-column--small').count() === 0);
    await rail.evaluate(el => { el.scrollLeft = 400; });
    const start = await rail.evaluate(railPosition);
    await sleep(page, 450);
    check('Artist cards visibly move right', await rail.evaluate(railPosition) < start - 5);
    check('Artist image has positive height', await rail.locator('.artboard-community__image-wrap').first().evaluate(el => el.getBoundingClientRect().height > 200));
    await rail.screenshot({ path: path.join(out, 'after-artists-rail-desktop.png') });
    const measurements = {};
    for (const [name, url, selector] of [['artboard', '/artboard', '#ab-catalog'], ['studio', '/', '#studio-community-catalog']]) {
      rail = await open(page, url, selector);
      measurements[name] = { large: await cardStyle(rail, 'large'), small: await cardStyle(rail, 'small') };
      await rail.evaluate(el => { el.scrollLeft = 200; });
      const before = await rail.evaluate(railPosition);
      await sleep(page, 400);
      check(`${name}: visible rail moves automatically`, await rail.evaluate(railPosition) > before + 5);
      // Use the currently visible card; locator.hover scrolls a moving clone
      // into view and waits for stability, which is unsuitable for a marquee.
      const visible = await rail.locator('[data-ab-artist]').evaluateAll(cards => cards.map(el => {
        const b = el.getBoundingClientRect();
        const left = Math.max(0, b.left), right = Math.min(innerWidth, b.right);
        const top = Math.max(140, b.top), bottom = Math.min(innerHeight, b.bottom);
        return { key: el.dataset.touchKey, area: Math.max(0, right-left) * Math.max(0, bottom-top), x: (left+right)/2, y: top + Math.min(60, (bottom-top)/2) };
      }).sort((a,b) => b.area-a.area)[0]);
      const card = rail.locator(`[data-touch-key="${visible.key}"]`);
      await page.mouse.move(visible.x, visible.y);
      await sleep(page, 850);
      const paused = await rail.evaluate(railPosition);
      await sleep(page, 450);
      check(`${name}: hover pauses the rail`, Math.abs(await rail.evaluate(railPosition) - paused) <= 1);
      check(`${name}: hover starts artwork playback`, await card.locator('.ab-cv.on').count() === 1);
      await page.mouse.move(0, 0);
      const released = await rail.evaluate(railPosition);
      await sleep(page, 400);
      check(`${name}: leaving hover immediately resumes playback`, await rail.evaluate(railPosition) > released + 5);
      await rail.screenshot({ path: path.join(out, `after-${name}-rail-desktop.png`) });
    }
    assert.deepEqual(measurements.studio, measurements.artboard, 'Studio and ArtBoard use identical card dimensions and typography');
    checks.push('Studio and ArtBoard have identical card dimensions, colours and typography');
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      for (const url of ['/umjetnici', '/', '/artboard']) {
        await page.goto('http://localhost:3000' + url);
        check(`${url} at ${width}px has no page overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      }
    }
    const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await touch.addInitScript(() => sessionStorage.setItem('artboard-intro-seen-v2', '1'));
    const mobile = await touch.newPage();
    mobile.on('pageerror', e => errors.push(e.message));
    mobile.on('console', e => { if (e.type() === 'error' && /Maximum update depth|Hydration failed|Cannot update a component/.test(e.text())) errors.push(e.text()); });
    for (const [name, url, selector, sign] of [['artists', '/umjetnici', '#artists-showcase-catalog', -1], ['studio', '/', '#studio-community-catalog', 1], ['artboard', '/artboard', '#ab-catalog', 1]]) {
      rail = await open(mobile, url, selector);
      await rail.evaluate(el => { el.scrollLeft = 400; });
      const box = await rail.boundingBox();
      const x = 160, y = Math.max(140, Math.min(500, box.y + 90));
      const cdp = await touch.newCDPSession(mobile);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await sleep(mobile, 100);
      const held = await rail.evaluate(railPosition);
      await sleep(mobile, 400);
      check(`${name}: touch hold pauses the rail`, Math.abs(await rail.evaluate(railPosition) - held) <= 1);
      check(`${name}: long press context menu is suppressed`, await rail.evaluate(el => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 90, y }] });
      await sleep(mobile, 100);
      check(`${name}: swiping moves the cards`, Math.abs(await rail.evaluate(railPosition) - held) > 30);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const released = await rail.evaluate(railPosition);
      await sleep(mobile, 450);
      check(`${name}: releasing touch resumes the rail`, (await rail.evaluate(railPosition) - released) * sign > 5);
      await rail.screenshot({ path: path.join(out, `after-${name}-rail-mobile.png`) });
      await cdp.detach();
    }
    await mobile.goto('http://localhost:3000/artboard');
    const discipline = mobile.locator('#discipline');
    await discipline.scrollIntoViewIfNeeded();
    await sleep(mobile, 700);
    check('Current decorative artwork orbits are retained', await discipline.locator('.ab-vfly img').count() === 12);
    check('Decorative images do not capture pointer events', await discipline.locator('.artboard-disciplines__decorations').evaluate(el => getComputedStyle(el).pointerEvents === 'none'));
    await discipline.screenshot({ path: path.join(out, 'after-disciplines-mobile.png') });
    await mobile.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await sleep(mobile,200);
    check('Offscreen decorative animations are paused', await discipline.locator('.ab-vfly img').evaluateAll(els=>els.every(el=>getComputedStyle(el).animationPlayState==='paused')));
    await mobile.emulateMedia({ reducedMotion: 'reduce' });
    rail = await open(mobile, '/umjetnici', '#artists-showcase-catalog');
    await rail.evaluate(el => { el.scrollLeft = 400; });
    const stationary = await rail.evaluate(railPosition);
    await sleep(mobile, 450);
    check('Reduced motion disables automatic scrolling', Math.abs(await rail.evaluate(railPosition) - stationary) <= 1);
    check('No browser runtime errors', errors.length === 0);
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ checks, measurements, errors }, null, 2));
    console.log(JSON.stringify({ passed: checks.length, checks, measurements, errors }, null, 2));
    await touch.close();
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
