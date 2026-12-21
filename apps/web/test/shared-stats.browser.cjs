// Real shared component, scoped Studio styles and ArtBoard styles; synthetic counters only.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { build } = require('esbuild');
const { chromium, webkit, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..'), out = path.join(root, '.tmp/shared-stats-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const result = await build({ stdin: { resolveDir: root, loader: 'tsx', contents: `
    import {createRoot} from 'react-dom/client';
    import {ArtBoardStatsGrid} from './apps/web/components/artboard-stats-grid';
    import studio from './apps/web/components/art-studio-home.module.css';
    import './apps/web/app/artboard/artboard-home.css';
    const stats={artists:73,artworks:1087,disciplines:29};
    createRoot(document.getElementById('root')).render(<>
      <main className={studio.page}><div className={studio.lightFrame}><section className={studio.stats}><ArtBoardStatsGrid stats={stats}/></section></div></main>
      <main className="artboard-platform-page"><section id="artboard-statistika"><div className="artboard-proof-strip__stats"><ArtBoardStatsGrid stats={stats} tone="dark"/></div></section></main>
    </>);` }, bundle: true, write: false, outdir: out, logLevel: 'error', jsx: 'automatic',
    tsconfig: path.join(root, 'apps/web/tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' } });
  const js = result.outputFiles.find(x => x.path.endsWith('.js')).text;
  const css = fs.readFileSync(path.join(root, 'apps/web/app/globals.css'), 'utf8').replace('@import "tailwindcss";', '') + '\n' + result.outputFiles.find(x => x.path.endsWith('.css')).text;
  const fonts = '@font-face{font-family:Alcyone;src:url(/fixture-font/Alcyone-Regular.woff2);font-weight:400}@font-face{font-family:Alcyone;src:url(/fixture-font/Alcyone-SemiBold.woff2);font-weight:600}@font-face{font-family:Alcyone;src:url(/fixture-font/Alcyone-Bold.woff2);font-weight:700}:root{--font-alcyone:Alcyone;--ab-type-heading-weight:700;--ab-color-ink:#282a2f}';
  const html = '<meta name="viewport" content="width=device-width, initial-scale=1"><style>' + css + '\n' + fonts + '\nbody{margin:0;font-family:Alcyone,Arial,sans-serif}</style><div id="root"></div><script>' + js + '</script>';
  const checks = [], errors = [];
  for (const [name, engine] of [['chrome', chromium], ['webkit', webkit]]) {
    const browser = await engine.launch({ headless: true, ...(name === 'chrome' ? { channel: 'chrome' } : {}) });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== 'http://stats.invalid') return route.abort();
        if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
        if (/^\/fixture-font\/Alcyone-(Regular|SemiBold|Bold)\.woff2$/.test(url.pathname)) return route.fulfill({ path: path.join(root, 'apps/web/app/fonts', path.basename(url.pathname)) });
        const file = path.join(root, 'apps/web/public', decodeURIComponent(url.pathname));
        if (!file.startsWith(path.join(root, 'apps/web/public') + path.sep) || !fs.existsSync(file)) return route.abort();
        return route.fulfill({ path: file });
      });
      await page.goto('http://stats.invalid/');
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 375, 390, 430, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const tone of ['light', 'dark']) {
          const grid = page.locator(`[data-artboard-stats="${tone}"]`);
          await grid.scrollIntoViewIfNeeded();
          await expect(grid.locator('strong')).toHaveText(['73', '1.087', '29']);
          const layout = await grid.evaluate(el => {
            const nodes = [...el.children].map(child => { const r = child.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width }; });
            const text = getComputedStyle(el.querySelector('strong'));
            return { nodes, columns: getComputedStyle(el).gridTemplateColumns.split(' ').length, color: text.color, background: text.backgroundImage };
          });
          assert.equal(layout.columns, width <= 850 ? 2 : 4);
          assert(layout.nodes.every(n => n.x >= 0 && n.x + n.width <= width + 1));
          if (width <= 850) {
            assert(layout.nodes[2].y > layout.nodes[0].y);
            assert(Math.abs(layout.nodes[2].x - layout.nodes[0].x) < 1);
            assert(Math.abs(layout.nodes[3].x - layout.nodes[1].x) < 1);
          }
          assert.equal(layout.background, 'none');
          assert.equal(layout.color, tone === 'light' ? 'rgb(40, 42, 47)' : 'rgb(244, 244, 247)');
          await expect.poll(() => grid.locator('img').evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
        }
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        if ([390, 1440].includes(width)) await page.screenshot({ path: path.join(out, `${name}-${width}.png`), fullPage: true });
      }
      checks.push(name + ': identical counters, two-by-two mobile/tablet layout, four desktop columns, neutral text, correct ministry logos, no overflow');
    } finally { await browser.close(); }
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ checks, errors }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
