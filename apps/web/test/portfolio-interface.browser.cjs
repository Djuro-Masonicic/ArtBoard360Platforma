const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('esbuild');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/portfolio-interface');
fs.mkdirSync(out, { recursive: true });
const checks = [], errors = [], requests = [];
let server, browser;
(async () => {
  const mocks = {
    'next/link': `export const useLinkStatus=()=>({pending:false});export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
    'next/image': `export default function Image({fill,priority,quality,unoptimized,placeholder,...props}){return <img {...props}/>}`,
    'next/navigation': `export const useRouter=()=>({push(){},replace(){},refresh(){}});export const usePathname=()=>'/portfolio-builder/from-profile';export const useSearchParams=()=>new URLSearchParams();`,
    '@/components/portfolio-live-pdf-preview': `export function PortfolioLivePdfPreview(){return <div>Isolated PDF preview</div>}`,
  };
  const bundle = await build({ stdin: { resolveDir: root, loader: 'tsx', contents: `
    import './apps/web/app/artboard/typography.css';import './apps/web/app/artboard/ui.css';
    import {createRoot} from 'react-dom/client';import {useState} from 'react';
    import {PortfolioBuilderEditorShell} from './apps/web/components/portfolio-builder-editor-shell';
    import {createGuestPortfolioMemoryAdapter} from './apps/web/lib/guest-portfolio-memory';
    import {createProfileMemoryAdapter} from './apps/web/lib/portfolio-profile-memory';
    const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#506da6"/></svg>');
    function App(){const params=new URLSearchParams(location.search);const [adapter]=useState(()=>{
      const guest=createGuestPortfolioMemoryAdapter({artistName:'Test Artist',email:'test@example.invalid',discipline:'Graficki dizajn'});
      if(params.has('guest'))return guest;
      const project={...guest.getSnapshot(),id:'profile-memory:interface-test',artistAccountId:'fixture',source:'ARTBOARD_PROFILE',
        collectionsAvailable:true,collectionSchemaVersion:2,revision:0,includeUncollectedArtworks:true,
        collections:[{id:'collection-a',portfolioId:'profile-memory:interface-test',title:'Test kolekcija',description:'Opis kolekcije',year:'2026',orderIndex:0,isIncluded:true}],
        artworks:[{id:'work-a',portfolioId:'profile-memory:interface-test',imageUrl:image,title:'Rad A',isSelected:true,availability:'UNKNOWN',orderIndex:0,portfolioCollectionId:'collection-a',collectionOrderIndex:0}],
        counts:{artworks:1,selectedArtworks:1,versions:0,payments:0}};
      return createProfileMemoryAdapter({project,sourceVersion:'fixture',catalog:{version:'fixture',collections:[],artworks:[]}});
    });window.__adapter=adapter;return <PortfolioBuilderEditorShell adapter={adapter} project={adapter.getSnapshot()} initialTheme={params.get('theme')||'light'} initialStep={params.get('step')||undefined}/>}
    createRoot(document.getElementById('root')).render(<App/>);
  ` }, bundle: true, write: false, outdir: out, jsx: 'automatic', format: 'esm', loader: { '.woff2': 'dataurl' }, logLevel: 'error', tsconfig: path.join(root, 'apps/web/tsconfig.json'), define: { 'process.env': '{}' }, plugins: [{ name: 'isolated', setup(b) {
    b.onResolve({ filter: /^\/generator-fonts\// }, a => ({ path: path.join(root, 'apps/web/public', a.path) }));
    b.onResolve({ filter: /^(next\/(link|image|navigation)|@\/components\/portfolio-live-pdf-preview)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
    b.onResolve({ filter: /^\.\/portfolio-live-pdf-preview$/ }, () => ({ path: '@/components/portfolio-live-pdf-preview', namespace: 'fixture' }));
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: mocks[a.path], loader: 'tsx', resolveDir: root }));
  } }] });
  server = http.createServer((req, res) => {
    if (req.url === '/app.js' || req.url === '/app.css') {
      res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript' : 'text/css');
      return res.end(bundle.outputFiles.find(f => f.path.endsWith(req.url.slice(4))).contents);
    }
    if (req.url === '/globals.css') { res.setHeader('Content-Type', 'text/css'); return res.end(fs.readFileSync(path.join(root, 'apps/web/app/globals.css'))); }
    if (req.url.startsWith('/api/')) {
      requests.push({ method: req.method, url: req.url });res.setHeader('Content-Type', 'application/json');
      if (req.url === '/api/artist/dashboard/preferences' && req.method === 'PATCH') {let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>res.end(body));return;}
      if (req.url === '/api/payment-catalog') return res.end('{"guestExportCents":490}');
      res.statusCode = 503;return res.end('{"message":"Isolated fixture; no external actions"}');
    }
    if (req.url.startsWith('/artboard-logo/')) { res.setHeader('Content-Type', 'image/svg+xml'); return res.end('<svg xmlns="http://www.w3.org/2000/svg"/>'); }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');res.end('<html data-artboard-ui><head><link rel="stylesheet" href="/globals.css"><link rel="stylesheet" href="/app.css"><style>body{margin:0;font-family:system-ui}*{box-sizing:border-box}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });page.on('pageerror', e => errors.push(e.message));
  for (const theme of ['light', 'dark']) {
    await page.goto(base + '/?theme=' + theme);
    const editor = page.locator('[data-portfolio-editor-ui]');await expect(editor).toHaveAttribute('data-theme', theme);
    await expect(page.locator('[data-portfolio-editor-header]')).toContainText('Portfolio Builder');
    await expect(page.getByRole('link', { name: 'Nazad na nalog', exact: true })).toHaveAttribute('href', '/artist/dashboard');
    const nav = page.locator('nav').filter({ has: page.locator('button[aria-current="step"]') }).first();
    await expect(nav.getByRole('button')).toHaveCount(5);
    await expect(nav.getByRole('button', { name: /Radovi i kolekcije/ })).toHaveCount(1);
    const h1 = page.locator('[class*="profileHeader"] h1');
    const titleType = await h1.evaluate(e => {const s=getComputedStyle(e);return {weight:s.fontWeight,spacing:parseFloat(s.letterSpacing)/parseFloat(s.fontSize)}});
    assert.equal(titleType.weight, '700');assert(Math.abs(titleType.spacing + .035) < .0001);
    const intro = page.locator('[class*="profileHeader"] p');assert.equal(await intro.evaluate(e=>getComputedStyle(e).fontWeight), '400');
    await page.getByRole('button', { name: /Pogledaj sve/ }).click();
    const options = page.locator('#profile-discipline-options button');await expect(options).toHaveCount(25);
    const selected = options.getByText('Grafički dizajn', { exact: true });await expect(selected).toHaveAttribute('aria-pressed', 'true');
    const pill = await selected.evaluate(e => {const s=getComputedStyle(e);return {size:s.fontSize,padding:s.padding,icon:getComputedStyle(e.querySelector('svg')).width,bg:s.backgroundColor}});
    assert.deepEqual(pill, { size:'13px',padding:'8px 14px',icon:'17px',bg:theme==='light'?'rgb(40, 42, 47)':'rgb(243, 244, 247)' });
    await selected.hover();assert.equal(await selected.evaluate(e=>getComputedStyle(e).backgroundColor), pill.bg);
    await options.getByText('Slikarstvo', { exact: true }).click();
    await nav.getByRole('button', { name: /Radovi i kolekcije/ }).click();
    await expect(page.getByRole('heading', { name: 'Radovi i kolekcije', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kolekcije', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Radovi u portfoliju', exact: true })).toBeVisible();
    const collection = page.getByRole('region', { name: 'Kolekcije portfolija', exact: true });
    await collection.getByRole('button', { name: 'Isključi rad Rad A', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Radovi u portfoliju', exact: true }).getByRole('button', { name:'Izaberi rad Rad A', exact:true })).toHaveAttribute('aria-pressed','false');
    await collection.getByRole('button', { name: 'Izaberi rad Rad A', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Detalji rada 1', exact: true })).toBeVisible();
    await page.getByRole('group', { name: 'Detalji rada 1', exact:true }).getByLabel('Naziv rada', { exact:true }).fill('Novi naziv');
    await nav.getByRole('button', { name: /Dizajn/ }).click();
    await expect(page.getByText('Aktuelna PDF podešavanja', { exact:true })).toHaveCount(0);
    await expect(page.getByText('Korak 4 od 5', { exact:true })).toBeVisible();
    const designType=await page.getByRole('heading',{name:'Izaberi dizajn PDF-a',exact:true}).evaluate(e=>{const s=getComputedStyle(e);return {weight:s.fontWeight,spacing:parseFloat(s.letterSpacing)/parseFloat(s.fontSize)}});
    assert.equal(designType.weight,'700');assert(Math.abs(designType.spacing+.035)<.0001);
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({width,height:1000});await page.waitForTimeout(80);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1), theme+' '+width+' document overflow');
      const header = await page.locator('[data-portfolio-editor-header]').evaluate(e => {const r=e.getBoundingClientRect();return {left:r.left,right:r.right}});
      assert(header.left>=0 && header.right<=width+1);
      await page.screenshot({path:path.join(out,theme+'-'+width+'.png'),fullPage:false});
    }
    await page.setViewportSize({width:1440,height:1000});await nav.getByRole('button', {name:/Radovi i kolekcije/}).click();
    await expect(page.getByRole('group',{name:'Detalji rada 1',exact:true}).getByLabel('Naziv rada',{exact:true})).toHaveValue('Novi naziv');
    checks.push(theme+': combined tab selection/details retained, 25 canonical disciplines, shared typography, design controls, 5 responsive widths');
  }
  await page.goto(base+'/?theme=light');
  await page.getByRole('button',{name:'Tamna tema',exact:true}).filter({visible:true}).click();
  await expect(page.locator('[data-portfolio-editor-ui]')).toHaveAttribute('data-theme','dark');
  await expect.poll(async()=>(await page.context().cookies()).find(c=>c.name==='artboard_account_theme')?.value).toBe('dark');
  assert.equal(requests.filter(r=>r.method==='PATCH'&&r.url==='/api/artist/dashboard/preferences').length,1);
  checks.push('Account theme uses the preferences endpoint and updates its SSR cookie');
  await page.goto(base+'/?guest');await expect(page.locator('[data-portfolio-editor-ui]')).toHaveAttribute('data-theme','light');
  await page.getByRole('button',{name:'Tamna tema',exact:true}).filter({visible:true}).click();
  await expect(page.locator('[data-portfolio-editor-ui]')).toHaveAttribute('data-theme','dark');
  assert((await page.context().cookies()).some(c=>c.name==='artboard_account_theme'&&c.value==='dark'));
  checks.push('Guest theme persists in a cookie without requiring an account');
  assert.equal(requests.filter(r=>r.method!=='GET'&&r.url!=='/api/artist/dashboard/preferences').length,0,'Local editing never creates projects, purchases, or bank requests');
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,checks,errors}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});
