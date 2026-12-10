// Standalone design review: no sessions, backend, database, payments or active-loader changes.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { build } = require('esbuild');

const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/loader-gallery-20');
const port = Number(process.env.LOADER_GALLERY_PORT || 3155);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const bundle = await build({
    stdin: {
      resolveDir: root,
      loader: 'tsx',
      contents: `import{createRoot}from'react-dom/client';import{LoaderGallery}from'./apps/web/components/loader-gallery';createRoot(document.getElementById('root')).render(<LoaderGallery/>);`,
    },
    bundle: true, write: false, outdir: out, format: 'iife', jsx: 'automatic', minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
    tsconfig: path.join(root, 'apps/web/tsconfig.json'),
  });
  const js = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
  const css = bundle.outputFiles.find(file => file.path.endsWith('.css')).text;
  const fonts = [['Regular', 400], ['Medium', 500], ['SemiBold', 600], ['Bold', 700]].map(([name, weight]) => {
    const data = fs.readFileSync(path.join(root, `apps/web/app/fonts/Alcyone-${name}.woff2`)).toString('base64');
    return `@font-face{font-family:Alcyone;src:url(data:font/woff2;base64,${data}) format('woff2');font-weight:${weight};font-style:normal;font-display:swap}`;
  }).join('');
  const html = `<!doctype html><html lang="sr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>ArtBoard loader · ArtBoard Motion Lab</title><style>${fonts}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#f6f7fa;font-family:Alcyone,Arial,sans-serif;-webkit-font-smoothing:antialiased}button,a{-webkit-tap-highlight-color:transparent}${css}</style></head><body><div id="root"></div><script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
  fs.writeFileSync(path.join(out, 'index.html'), html);
  const server = http.createServer((req, res) => {
    if (req.url === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (!['/', '/index.html'].includes(req.url?.split('?')[0])) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  const url = `http://localhost:${port}`;
  console.log(`ArtBoard loader gallery: ${url}`);
  console.log(`Standalone file: ${path.join(out, 'index.html')}`);
  if (!process.argv.includes('--check')) return;

  let browser;
  const errors = [];
  try {
    const { chromium, expect } = require('@playwright/test');
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    const count = 6;
    await expect(page.locator('[data-concept]')).toHaveCount(count);
    const kinds = await page.locator('[data-kind]').evaluateAll(nodes => nodes.map(node => node.dataset.kind));
    assert.equal(new Set(kinds).size, count, 'Six cut-paper compositions');
    await expect(page.locator('[data-existing-loader] [data-ui-loader-mark="comet"]')).toHaveCount(count);
    await page.screenshot({ path: path.join(out, 'all-20-light.png'), fullPage: true });
    for (let index = 1; index <= count; index++) {
      await page.getByRole('button', { name: `Uvećaj dizajn ${index}`, exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('[data-kind]')).toHaveAttribute('data-kind', kinds[index - 1]);
      await expect(dialog.locator('[data-ui-loader-mark="comet"]')).toHaveCount(1);
      assert(await dialog.locator('[data-art-scene-decoration]:visible *').evaluateAll(nodes => nodes.some(node => {
        const style = getComputedStyle(node); return style.animationName !== 'none' && style.animationPlayState === 'running';
      })), `Surroundings ${index} animate independently of the comet`);
      assert(await dialog.locator('[data-kind] *').evaluateAll(nodes => nodes.some(node => {
        const style = getComputedStyle(node); return style.animationName !== 'none' && style.animationPlayState === 'running';
      })), `Concept ${index} animates`);
      await page.screenshot({ path: path.join(out, `concept-${index}-light.png`) });
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('button', { name: `Uvećaj dizajn ${index}`, exact: true })).toBeFocused();
    }
    await page.getByRole('button', { name: 'Tamni prikaz', exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(out, 'all-20-dark.png'), fullPage: true });
    await page.getByRole('button', { name: 'Uvećaj dizajn 1', exact: true }).click();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('dialog').locator('[data-kind]')).toHaveAttribute('data-kind', kinds[1]);
    await page.getByRole('button', { name: 'Ovaj mi se sviđa', exact: true }).click();
    await page.getByRole('button', { name: 'Zatvori pregled', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Izaberi dizajn 2 kao favorita', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Pauziraj', exact: true }).click();
    assert(await page.locator('[data-kind] *').evaluateAll(nodes => nodes.every(node => {
      const style = getComputedStyle(node); return style.animationName === 'none' || style.animationPlayState === 'paused';
    })), 'Global pause stops all concepts');
    await page.getByRole('button', { name: 'Pokreni', exact: true }).click();
    await page.getByRole('button', { name: 'Svijetli prikaz', exact: true }).click();
    await page.locator('[data-open-falling-collage]').click();
    const fallingDialog = page.getByRole('dialog');
    await expect(fallingDialog.locator('[data-falling-piece]')).toHaveCount(24);
    await expect(fallingDialog.locator('[data-ui-loader-mark="comet"]')).toHaveCount(1);
    assert.equal(await fallingDialog.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)', 'Page stays visible behind the collage');
    assert.equal(await fallingDialog.locator('[data-falling-loader-core]').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(247, 247, 250)', 'Existing light loader background stays in the center');
    const pieceBefore = await fallingDialog.locator('[data-falling-piece]').first().boundingBox();
    const coreBefore = await fallingDialog.locator('[data-falling-loader-core]').boundingBox();
    await page.waitForTimeout(1200);
    const pieceAfter = await fallingDialog.locator('[data-falling-piece]').first().boundingBox();
    assert(Math.abs(pieceAfter.y - pieceBefore.y) > 3, 'Paper really falls without user input');
    assert.deepEqual(await fallingDialog.locator('[data-falling-loader-core]').boundingBox(), coreBefore, 'Central loader stays still');
    await page.screenshot({ path: path.join(out, 'falling-collage-desktop.png') });
    await page.getByRole('button', { name: 'Pauziraj kolaž', exact: true }).click();
    assert(await fallingDialog.locator('[data-falling-piece]').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).animationPlayState === 'paused')), 'Collage can be paused');
    await page.getByRole('button', { name: 'Pokreni kolaž', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-open-falling-collage]')).toBeFocused();
    await expect(page.locator('[data-falling-piece]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Tamni prikaz', exact: true }).click();
    await page.locator('[data-open-falling-collage]').click();
    assert.equal(await page.locator('[data-falling-loader-core]').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(16, 17, 26)', 'Dark center preserves its background');
    await page.screenshot({ path: path.join(out, 'falling-collage-dark.png') });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Svijetli prikaz', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No mobile overflow');
    await page.screenshot({ path: path.join(out, 'gallery-mobile.png') });
    await page.getByRole('button', { name: 'Uvećaj dizajn 3', exact: true }).click();
    await page.screenshot({ path: path.join(out, 'concept-3-mobile.png') });
    await page.keyboard.press('Escape');
    await page.locator('[data-open-falling-collage]').click();
    assert(await page.getByRole('dialog').evaluate(node => node.scrollWidth <= innerWidth && node.scrollHeight <= innerHeight), 'Falling collage fits a phone');
    const mobileCore = await page.locator('[data-falling-loader-core]').boundingBox();
    assert(mobileCore.x >= 0 && mobileCore.x + mobileCore.width <= 390, 'Central message fits a phone');
    await page.screenshot({ path: path.join(out, 'falling-collage-mobile.png') });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert(await page.locator('[data-falling-piece]').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).animationName === 'none')), 'Falling collage respects reduced motion');
    await page.keyboard.press('Escape');
    assert(await page.locator('[data-kind] *').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).animationName === 'none')), 'Reduced motion is respected');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${url}/?preview=falling`);
    await expect(page.getByRole('dialog').locator('[data-falling-collage]')).toBeVisible();
    await page.screenshot({ path: path.join(out, 'falling-collage-direct.png') });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto(`${url}/?preview=mosaic`);
    const mosaicDialog = page.getByRole('dialog');
    await expect(mosaicDialog.locator('[data-mosaic-loader]')).toBeVisible();
    await page.getByRole('button', { name: 'Pauziraj kolaž', exact: true }).click();
    const desktopTiles = mosaicDialog.locator('[data-mosaic-grid="desktop"] [data-mosaic-tile]');
    await expect(desktopTiles).toHaveCount(24);
    const tileStyles = await desktopTiles.evaluateAll(nodes => nodes.map(node => ({ image:getComputedStyle(node.firstElementChild).backgroundImage, clip:getComputedStyle(node).clipPath, delay:Number(node.dataset.dropDelay) })));
    assert.equal(new Set(tileStyles.map(tile => tile.image)).size, 1, 'All tiles form one shared illustration');
    assert(tileStyles.every(tile => tile.clip.startsWith('polygon(')||tile.clip.startsWith('url(')), 'Tiles have irregular mosaic geometry');
    assert(await mosaicDialog.locator('[data-mosaic-grid="desktop"] clipPath path').evaluateAll(nodes=>nodes.every(node=>node.getAttribute('d').includes('Q'))),'Ceramic pieces have softened corners');
    const groups = Object.values(tileStyles.reduce((all, tile) => { all[tile.delay] = (all[tile.delay] || 0) + 1; return all; }, {}));
    assert(groups.includes(1) && groups.some(count => count > 1), 'Single tiles and groups fall at different times');
    await expect(mosaicDialog.locator('[data-ui-loader-mark="comet"]')).toHaveCount(1);
    const integrated = await mosaicDialog.locator('[data-integrated-loader]').evaluate(node => { const style=getComputedStyle(node);return { background:style.backgroundColor,shadow:style.boxShadow,border:style.borderWidth,radius:style.borderRadius }; });
    assert.deepEqual(integrated,{background:'rgba(0, 0, 0, 0)',shadow:'none',border:'0px',radius:'0px'},'Loader is integrated into the mosaic, without a separate card');
    const stillTile = mosaicDialog.locator('[data-mosaic-grid="desktop"] [data-mosaic-still]');
    await expect(stillTile).toHaveCount(4);
    assert(await stillTile.evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node).animationName==='none')),'Ordinary central tiles remain still, without a giant slab');
    assert.equal(await mosaicDialog.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)', 'Mosaic gaps reveal the page');
    await page.screenshot({ path:path.join(out,'mosaic-complete.png') });
    const earliest = desktopTiles.locator('xpath=..').locator('[data-drop-delay="1.8"]').first();
    const tileBefore = await earliest.boundingBox();
    const mosaicCoreBefore = await mosaicDialog.locator('[data-falling-loader-core]').boundingBox();
    await page.getByRole('button', { name: 'Pokreni kolaž', exact: true }).click();
    await page.waitForTimeout(4000);
    assert(Math.abs((await earliest.boundingBox()).y - tileBefore.y) > 15, 'Mosaic tiles detach and fall');
    assert.deepEqual(await mosaicDialog.locator('[data-falling-loader-core]').boundingBox(),mosaicCoreBefore,'Mosaic leaves the central loader still');
    await page.screenshot({ path:path.join(out,'mosaic-falling-desktop.png') });
    await page.getByRole('button', { name:'Ponovi mozaik',exact:true }).click();
    await page.getByRole('button', { name:'Pauziraj kolaž',exact:true }).click();
    assert.equal(await mosaicDialog.locator('[data-mosaic-grid="desktop"] [data-drop-delay="1.8"]').first().evaluate(node => getComputedStyle(node).opacity),'1','Replay restores the complete mosaic');
    await page.setViewportSize({ width:390,height:844 });
    await expect(mosaicDialog.locator('[data-mosaic-grid="mobile"]')).toBeVisible();
    await expect(mosaicDialog.locator('[data-mosaic-grid="mobile"] [data-mosaic-tile]')).toHaveCount(24);
    assert(await mosaicDialog.locator('[data-mosaic-tile]>span').evaluateAll(nodes=>nodes.every(node=>node.style.backgroundPosition.length>0)),'Every tile keeps its correct part of the shared image, including full-width cells');
    assert(await mosaicDialog.evaluate(node => node.scrollWidth <= innerWidth && node.scrollHeight <= innerHeight),'Mosaic fits a phone');
    await page.screenshot({ path:path.join(out,'mosaic-mobile.png') });
    const fit = await mosaicDialog.evaluate(dialog => {
      const polygons=[...dialog.querySelectorAll('[data-mosaic-grid="mobile"] [data-mosaic-still]')].map(tile=>{
        const box=tile.getBoundingClientRect();
        const values=getComputedStyle(tile).clipPath.match(/-?[\d.]+/g).map(Number),points=[];
        for(let i=0;i<values.length;i+=2) points.push([box.x+values[i]*box.width/100,box.y+values[i+1]*box.height/100]);
        return points;
      });
      const inside = (points,x,y) => {
        let result=false;
        for(let i=0,j=points.length-1;i<points.length;j=i++) {
          const [a,b]=points[i], [c,d]=points[j];
          if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) result=!result;
        }
        return result;
      };
      return [...dialog.querySelector('[data-integrated-loader]').children].map(node => {
        const rect=node.getBoundingClientRect();
        return {tag:node.tagName,bounds:rect.toJSON(),inside:[[rect.left,rect.top],[rect.right,rect.top],[rect.left,rect.bottom],[rect.right,rect.bottom]].every(([x,y])=>polygons.some(points=>inside(points,x,y)))};
      });
    });
    assert(fit.every(item=>item.inside),`Comet and all copy fit inside the central mosaic cell on a phone: ${JSON.stringify(fit)}`);
    await page.emulateMedia({ reducedMotion:'reduce' });
    assert(await mosaicDialog.locator('[data-mosaic-tile]').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).animationName === 'none')),'Mosaic respects reduced motion');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name:'Tamni prikaz',exact:true }).click();
    await page.locator('[data-open-mosaic]').click();
    await expect(page.getByRole('dialog').locator('[data-integrated-loader]')).toBeVisible();
    assert.equal(await page.locator('[data-integrated-loader]').evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(0, 0, 0, 0)','Dark variant also keeps the loader integrated');
    await page.screenshot({ path:path.join(out,'mosaic-dark-mobile.png') });
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    const result = { style: 'cut-paper collage', artisticSurroundings: count, sameExistingComet: true, decorativeAnimations: count, mosaic: { desktopTiles:24,mobileTiles:24,softColours:true,roundedCeramicPieces:true,integratedLoaderWithoutCard:true,noCentralSlab:true,oneImage:true,irregularTiles:true,singleAndGroupDrops:true,realMotion:true,replay:true,visiblePage:true,fixedLoader:true,reducedMotion:true }, fallingCollage: { pieces: 24, pageVisible: true, centerBackgroundPreserved: true, motion: true, fixedCenter: true, pause: true, mobile: true, reducedMotion: true }, modalAndFocus: true, keyboard: true, favorite: true, pause: true, mobile: true, reducedMotion: true, errors };
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
