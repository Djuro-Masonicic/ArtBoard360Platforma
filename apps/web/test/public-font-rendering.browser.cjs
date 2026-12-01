const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');

(async () => {
  const compiled = buildSync({ entryPoints: ['apps/web/lib/artboard-public-typography.ts'], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text;
  const module = { exports: {} };
  new Function('module', 'exports', compiled)(module, module.exports);
  for (const route of ['/', '/usluge', '/kontakt', '/artboard', '/paketi']) assert.equal(module.exports.usesPublicFontRendering(route), true);
  for (const route of ['/admin', '/artist/dashboard', '/generator', '/qr-vizit-karta', '/portfolio-builder/new', '/portfolio-builder/from-profile', '/portfolio-builder/example', '/portfolio-builder/example/preview']) assert.equal(module.exports.usesPublicFontRendering(route), false, route);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const base = process.env.ARTBOARD_WEB_URL || 'http://localhost:3000';
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => sessionStorage.setItem('artboard-intro-seen-v1', '1'));
    for (const route of ['/', '/artboard', '/paketi', '/usluge', '/kontakt', '/portfolio-builder', '/oglasi']) {
      await page.goto(base + route);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('[data-public-font-rendering]').count(), 1, route + ': public rendering scope');
      const policies = await page.locator('[data-public-font-rendering] h1,[data-public-font-rendering] p').evaluateAll(elements => elements.map(el => {
        const s = getComputedStyle(el);
        return [s.getPropertyValue('-webkit-font-smoothing'), s.getPropertyValue('font-synthesis-weight')];
      }));
      assert(policies.length > 0 && policies.every(([smooth, synthesis]) => smooth === 'auto' && synthesis === 'none'), route + ': consistent native smoothing, no synthetic weight');
    }
    await page.goto(base);
    const faces = await page.evaluate(() => [...document.fonts].filter(face => face.family.replace(/['"]/g, '').toLowerCase() === 'alcyone').map(face => [face.weight, face.style]));
    assert.equal(faces.length, 16, 'All eight normal and eight italic faces remain available');
    const preloads = await page.locator('link[rel="preload"][as="font"]').evaluateAll(elements => elements.map(el => el.href));
    // Next emits preload links in production; dev webpack can omit them.
    if (process.env.ARTBOARD_EXPECT_FONT_PRELOAD === '1') assert.equal(new Set(preloads).size, 2, 'Only Medium and Bold fonts are preloaded');
    const critical = await page.evaluate(() => {
      const urls = [];
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const rule of rules) if (rule.type === CSSRule.FONT_FACE_RULE && rule.style.getPropertyValue('font-family').replace(/['"]/g, '').toLowerCase() === 'alcyone' && rule.style.getPropertyValue('font-style') === 'normal' && ['500', '700'].includes(rule.style.getPropertyValue('font-weight'))) {
          urls.push(new URL(rule.style.getPropertyValue('src').match(/url\(["']?([^"')]+)/)[1], sheet.href).href);
        }
      }
      return urls;
    });
    assert.equal(critical.length, 2, 'Exactly two critical normal faces, no duplicate definitions');
    if (preloads.length) assert.deepEqual([...critical].sort(), [...preloads].sort(), 'Preload URLs are the actual rendered fonts, with no duplicate asset URLs');
    assert(critical.every(url => /\.p\./.test(url)), 'Both critical faces are emitted as priority assets');

    const weights = { 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 900: 'Black' };
    await page.evaluate(async weights => {
      const probes = document.createElement('div');
      probes.id = 'font-verification';
      probes.style.cssText = 'position:fixed;left:0;top:0;background:white;color:black;z-index:999999';
      for (const weight of Object.keys(weights)) for (const style of ['normal', 'italic']) {
        await document.fonts.load(`${style} ${weight} 16px alcyone`);
        const span = document.createElement('span');
        span.id = `font-${weight}-${style}`;
        span.textContent = 'ArtBoard 360';
        span.style.cssText = `font-family:alcyone;font-size:16px;font-weight:${weight};font-style:${style};display:block`;
        probes.append(span);
      }
      document.body.append(probes);
    }, weights);
    const client = await page.context().newCDPSession(page);
    await client.send('DOM.enable'); await client.send('CSS.enable');
    const { root } = await client.send('DOM.getDocument');
    for (const [weight, name] of Object.entries(weights)) for (const style of ['normal', 'italic']) {
      const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: `#font-${weight}-${style}` });
      const { fonts } = await client.send('CSS.getPlatformFontsForNode', { nodeId });
      assert(fonts.length > 0 && fonts.every(font => font.isCustomFont && font.postScriptName === `Alcyone-${name}${style === 'italic' ? 'Italic' : ''}`), `Actual face ${weight} ${style}: ${JSON.stringify(fonts)}`);
    }
    assert.deepEqual(errors, []);
    console.log(`Passed: public-only rendering policy, native smoothing, synthetic weight disabled, ${preloads.length} preload links (${process.env.ARTBOARD_EXPECT_FONT_PRELOAD === '1' ? 'production' : 'dev'}), two priority assets, all 16 real font faces, no runtime errors.`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
