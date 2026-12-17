// Exercise React's development-only style diff on the same mounted quota bars.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { chromium } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/promotion-style-browser');
fs.mkdirSync(out, { recursive: true });
const bundle = buildSync({
  stdin: { resolveDir: root, contents: `
    const React=require('react'),{createRoot}=require('react-dom/client'),{flushSync}=require('react-dom');
    const {view,initialState,renderUi}=require('./packages/promotion-renderer');
    const {promotionUiElement}=require('./apps/web/components/promotion-ui-element');
    const source={name:'Test Artist',avatar:null,form:'n',profileUrl:'https://example.test/artist',shortUrl:'example.test/artist',works:[{id:'a',title:'Artwork',imageUrl:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E'}]};
    const config={artworkIds:['a'],template:0,version:0,color:'light',language:'ME',name:'Test Artist',instagram:'@test',title:null,description:'',signature:'instagram'};
    const mounted=createRoot(document.getElementById('root'));
    window.renderQuota=(theme,used,extra={})=>{
      const usage={plan:'PREMIUM',used,reserved:0,limit:10,remaining:10-used,purchased:0,periodStart:'2026-10-01',periodEnd:'2026-11-01',...extra};
      const v=view(theme,{...initialState(config,source,usage),tab:3},source,()=>{},{history:[],savedText:'',changeTheme:()=>{}},usage);
      flushSync(()=>mounted.render(React.createElement('div',{className:'promotion-root','data-theme':theme},renderUi(theme,v,window.__plainUi?React.createElement:promotionUiElement,React.Fragment,React.createElement))));
    };
  ` },
  bundle: true, write: false, platform: 'browser', logLevel: 'error', define: { 'process.env.NODE_ENV': '"development"' },
});
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(e.message));
    await page.setContent('<div id="root"></div>');
    const typography = fs.readFileSync(path.join(root, 'apps/web/app/artboard/typography.css'), 'utf8');
    const editorCss = fs.readFileSync(path.join(root, 'apps/web/components/promotion-editor.css'), 'utf8').replace(/^@font-face[^\n]+\n/gm, '');
    await page.addStyleTag({content:typography});
    await page.addStyleTag({content:editorCss.split('/* Shared ArtBoard interface typography.')[0]});
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate(()=>{window.__plainUi=true;window.renderQuota('light',0)});
    const artworkFonts=await page.locator('[data-ab-stage]').first().evaluate(el=>[el,...el.querySelectorAll('*')].map(n=>{const s=getComputedStyle(n);return[s.fontFamily,s.fontWeight,s.fontSize,s.letterSpacing,s.lineHeight]}));
    await page.addStyleTag({content:editorCss});
    await page.evaluate(()=>{window.__plainUi=false;window.renderQuota('light',0)});
    assert.deepEqual(await page.locator('[data-ab-stage]').first().evaluate(el=>[el,...el.querySelectorAll('*')].map(n=>{const s=getComputedStyle(n);return[s.fontFamily,s.fontWeight,s.fontSize,s.letterSpacing,s.lineHeight]})),artworkFonts,'Interface typography must not alter artwork stage styles');
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => window.renderQuota(theme, 0), theme);
      const bars = page.locator('[data-ab="grad-bar"]>span');
      assert.equal(await bars.count(), 10);
      await bars.first().evaluate(el => { window.originalQuotaBar = el; });
      for (const used of [1, 5, 10, 0]) {
        await page.evaluate(({ theme, used }) => window.renderQuota(theme, used), { theme, used });
        const styles = await bars.evaluateAll(elements => elements.map(el => {
          const s = getComputedStyle(el);
          return { image: s.backgroundImage, color: s.backgroundColor, size: s.backgroundSize, position: s.backgroundPosition };
        }));
        assert.equal(await bars.first().evaluate(el => el === window.originalQuotaBar), true, 'Rerender must reuse the quota bar');
        for (let i = 0; i < 10; i++) {
          assert.equal(styles[i].image.includes('linear-gradient'), i < used);
          assert.equal(styles[i].size, '1000% 100%');
          assert.equal(styles[i].position, `${(i / 9 * 100).toFixed(3).replace(/\.?0+$/, '')}% 0px`);
          if (i >= used) assert.equal(styles[i].color, 'rgb(227, 230, 238)');
        }
      }
      for (const [purchased,purchasedUsed,filled] of [[30,0,0],[29,1,1],[21,9,9],[20,10,0],[19,11,1],[10,20,0],[0,30,10],[10,30,0]]) {
        await page.evaluate(({theme,purchased,purchasedUsed})=>window.renderQuota(theme,10,{purchased,purchasedUsed,purchasedTotal:purchased+purchasedUsed,remaining:purchased}),{theme,purchased,purchasedUsed});
        assert.equal(await bars.evaluateAll(els=>els.filter(el=>getComputedStyle(el).backgroundImage.includes('linear-gradient')).length),filled);
        assert(await page.getByText(`Kupljeni set: ${filled} od 10 iskorišćeno`,{exact:true}).isVisible());
      }
      const heading=await page.locator('.promotion-root h1').first().evaluate(el=>{const s=getComputedStyle(el);return{weight:s.fontWeight,spacing:parseFloat(s.letterSpacing)/parseFloat(s.fontSize),leading:parseFloat(s.lineHeight)/parseFloat(s.fontSize)}});
      assert.equal(heading.weight,'700');assert(Math.abs(heading.spacing+.035)<.001);assert(Math.abs(heading.leading-1.08)<.01);
      const body=await page.locator('.promotion-root p').first().evaluate(el=>{const s=getComputedStyle(el);return{weight:s.fontWeight,spacing:s.letterSpacing}});assert.equal(body.weight,'400');assert.equal(parseFloat(body.spacing)||0,0);
      assert.equal(await page.locator('.promotion-root *').evaluateAll(els=>els.filter(el=>!el.closest('[data-ab-stage]')&&Number(getComputedStyle(el).fontWeight)>700).length),0,'Interface text never uses the artwork Black weight');
    }
    assert.deepEqual(errors, [], 'Development rerenders must have no console/runtime errors');
    const result = { themes: 2, quotaTransitions: 24, artworkTypographyPreserved:true, sharedInterfaceTypography:true, errors };
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
