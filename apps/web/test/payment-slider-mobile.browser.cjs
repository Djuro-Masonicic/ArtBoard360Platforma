// Real payment workspace and typography, synthetic context, no payment/provider calls.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { build } = require('esbuild'), { chromium, webkit, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..'), out = path.join(root, '.tmp/payment-slider-mobile');
const amounts = [890, ...Array.from({ length: 21 }, (_, i) => (i + 10) * 100)];
const context = {
  product: 'premium', variant: 'PREMIUM', amountCents: 890, checkoutAvailable: false, status: 'UNAVAILABLE',
  catalog: { currency: 'EUR', guestExportCents: 490, extraExportCents: 490, premiumAmountsCents: amounts,
    generatorPackCents: 490, generatorPackSize: 10, generatorAvailable: true, checkoutAvailable: false,
    mockPaymentsEnabled: false, allsecureSandboxEnabled: false, premiumRecurringEnabled: false },
  account: { name: 'Synthetic Artist', email: 'synthetic@example.invalid' },
  quota: null, portfolio: null, purchase: null, paymentMethod: null,
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const bundle = await build({ stdin: { resolveDir: root, loader: 'tsx', contents: `
    import {createRoot} from 'react-dom/client';
    import {PaymentWorkspace} from './apps/web/components/payment-workspace';
    createRoot(document.getElementById('root')).render(<main data-ab-public-type=""><PaymentWorkspace context={${JSON.stringify(context)}}/></main>);
  ` }, bundle: true, write: false, outdir: out, logLevel: 'error', jsx: 'automatic',
    tsconfig: path.join(root, 'apps/web/tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [{ name: 'local-router', setup(b) {
      b.onResolve({ filter: /^next\/navigation$|components\/ui-link$/ }, a => ({ path: a.path, namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ loader: 'tsx', resolveDir: root,
        contents: a.path === 'next/navigation' ? 'export function useRouter(){return {push(){},refresh(){}}}' : 'export default function Link(props){return <a {...props}/>;}' }));
    } }] });
  const css = fs.readFileSync(path.join(root, 'apps/web/app/globals.css'), 'utf8').replace('@import "tailwindcss";', '') + '\n' +
    bundle.outputFiles.find(f => f.path.endsWith('.css')).text + '\n' + fs.readFileSync(path.join(root, 'apps/web/app/artboard/typography.css'), 'utf8');
  const fonts = [400, 500, 600, 700].map((weight, i) => `@font-face{font-family:Alcyone;src:url(/fonts/Alcyone-${['Regular', 'Medium', 'SemiBold', 'Bold'][i]}.woff2);font-weight:${weight}}`).join('');
  const html = '<meta name="viewport" content="width=device-width,initial-scale=1"><style>' + css + fonts +
    ':root{--font-alcyone:Alcyone}body{margin:0;font-family:Alcyone}main{padding:32px 20px}@media(min-width:640px){main{padding:40px 32px}}@media(min-width:1024px){main{padding:48px 40px}}</style><div id="root"></div><script>' + bundle.outputFiles.find(f => f.path.endsWith('.js')).text + '</script>';
  const checks = [], errors = [], unexpectedRequests = [];
  for (const [name, engine] of [['chrome', chromium], ['webkit', webkit]]) {
    const browser = await engine.launch({ headless: true, ...(name === 'chrome' ? { channel: 'chrome' } : {}) });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true });
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() !== 'GET' || url.origin !== 'http://payment.invalid') { unexpectedRequests.push(request.method() + ' ' + url.pathname); return route.abort(); }
        if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
        if (/^\/fonts\/Alcyone-(Regular|Medium|SemiBold|Bold)\.woff2$/.test(url.pathname)) return route.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(path.join(root, 'apps/web/public/generator-fonts', path.basename(url.pathname))) });
        if (/^\/payments\/[a-z0-9.-]+$/.test(url.pathname)) return route.fulfill({ body: fs.readFileSync(path.join(root, 'apps/web/public', url.pathname)) });
        unexpectedRequests.push(request.method() + ' ' + url.pathname); return route.abort();
      });
      await page.goto('http://payment.invalid/'); await page.evaluate(() => document.fonts.ready);
      const slider = page.getByRole('slider'), labels = slider.locator('..').locator('[aria-hidden="true"] > span');
      await expect(labels).toHaveCount(6);
      for (const width of [320, 360, 390, 430, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const scale of [1, 1.2]) {
          await labels.locator('..').evaluate((el, factor) => el.style.fontSize = factor === 1 ? '' : `${parseFloat(getComputedStyle(el).fontSize) * factor}px`, scale);
          const boxes = await labels.evaluateAll(nodes => nodes.map(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }));
          for (let i = 1; i < boxes.length; i++) assert(boxes[i].left >= boxes[i - 1].right + 1, `${name} ${width}px ${scale}x: amount labels overlap`);
          assert(boxes[0].left >= 0 && boxes.at(-1).right <= width, `${name} ${width}px: labels stay inside viewport`);
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} ${width}px: page overflow`);
          checks.push(`${name} ${width}px ${scale}x: six readable amount/currency labels`);
        }
        await labels.locator('..').evaluate(el => el.style.fontSize = '');
      }
      await slider.focus(); await slider.press('Home');
      for (const amount of amounts) {
        await expect(slider).toHaveAttribute('aria-valuenow', String(amount / 100));
        await expect(page.locator('[data-price="large"]')).toContainText(new Intl.NumberFormat('sr-Latn-ME', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount / 100));
        if (amount !== 3000) await slider.press('ArrowRight');
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await slider.scrollIntoViewIfNeeded();
      const box = await slider.boundingBox();
      await page.mouse.click(box.x + 13 + (box.width - 26) * .72, box.y + box.height / 2);
      await expect(slider).toHaveAttribute('aria-valuenow', '23');
      await page.getByRole('region', { name: 'Mjesečni iznos članstva' }).screenshot({ path: path.join(out, `${name}-390.png`) });
      checks.push(`${name}: every allowed price and pointer control preserved; checkout stays disabled`);
    } finally { await browser.close(); }
  }
  assert.deepEqual(errors, []); assert.deepEqual(unexpectedRequests, []);
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ checks, errors, unexpectedRequests }, null, 2));
  console.log(JSON.stringify({ passed: checks.length, errors, providerCalls: 0 }));
})().catch(error => { console.error(error); process.exitCode = 1; });
