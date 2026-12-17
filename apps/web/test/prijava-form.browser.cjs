// Exercise the real form and local draft storage without sending applications or emails.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('esbuild');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/prijava-form-browser');
fs.mkdirSync(out, { recursive: true });
let browser, server;
const errors = [], checks = [];

(async () => {
  try {
    const bundle = await build({
      stdin: { loader: 'tsx', resolveDir: root, contents: `
        import {createRoot} from 'react-dom/client';
        import {PrijavaForm} from './apps/web/components/prijava-form';
        import {artboardDisciplines} from './apps/web/components/artboard-discipline-icons';
        import './apps/web/app/artboard/typography.css';
        import './apps/web/app/artboard/ui.css';
        window.__calls=[]; window.__alerts=[];
        createRoot(document.getElementById('root')).render(<PrijavaForm disciplines={artboardDisciplines.map(d=>({id:d.slug,name:d.label,slug:d.slug}))}/>);
      ` },
      bundle: true, write: false, outdir: out, jsx: 'automatic', format: 'esm',
      tsconfig: path.join(root, 'apps/web/tsconfig.json'), logLevel: 'error',
      plugins: [{ name: 'isolated-services', setup(b) {
        b.onResolve({filter: /ui-feedback-provider$/}, () => ({path:'feedback',namespace:'fixture'}));
        b.onResolve({filter: /services\/artist-submissions$/}, () => ({path:'submit',namespace:'fixture'}));
        b.onResolve({filter: /services\/api$/}, () => ({path:'api',namespace:'fixture'}));
        b.onLoad({filter: /.*/, namespace:'fixture'}, ({path: key}) => ({loader:'js',contents: {
          feedback: `const showAlert=a=>window.__alerts.push(a);export const useUiFeedback=()=>({showAlert});export const useUiLoadingState=()=>{};`,
          submit: `export async function submitArtistSubmission(data){window.__calls.push({name:data.fullName,works:data.featuredWorks.length,profile:data.profilePhoto.name,cover:data.coverPhoto.name});if(window.__fail)throw new Error('Test failure');return {message:'Prijava je uspješno poslata.'}}`,
          api: `export class ApiError extends Error {}`,
        }[key]}));
      }}],
    });
    server = http.createServer((req,res) => {
      const ext = req.url === '/app.js' ? '.js' : req.url === '/app.css' ? '.css' : null;
      res.setHeader('Content-Type', ext === '.js' ? 'application/javascript' : ext === '.css' ? 'text/css' : 'text/html');
      res.end(ext ? bundle.outputFiles.find(f=>f.path.endsWith(ext)).text : '<html data-artboard-ui><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app.css"><style>body{margin:0;font-family:Arial}input,textarea{display:block;min-height:40px;max-width:90%}#intro{height:900px}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}</style></head><body><div id="intro"></div><main id="root"></main><script type="module" src="/app.js"></script></body></html>');
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({channel:'chrome',headless:true});
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAVsAAAAASUVORK5CYII=', 'base64');
    for (const width of [1440,390]) {
      const context = await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
      const page = await context.newPage();
      page.on('pageerror', e=>errors.push(e.message));
      await page.goto(base);
      // Match the real page's content/footer below the form, so short steps can align at the top.
      await page.addStyleTag({content:'body{padding-bottom:900px}'});
      const next = page.getByRole('button',{name:/^Nastavi/});
      const heading = page.locator('h2');
      async function advance(title) {
        await next.click();
        await expect(heading).toHaveText(title);
        await expect(heading).toBeFocused();
        const box = await heading.boundingBox();
        assert(box.y >= 110 && box.y < 150, `New step starts below header: ${box.y}`);
      }
      await page.locator('#fullName').fill('Marko Test');
      await page.locator('#email').fill('test@example.invalid');
      await page.locator('#city').fill('Podgorica');
      await advance('Biografija i disciplina');
      await page.locator('#biography').fill(Array(90).fill('umjetnost').join(' '));
      const painting = page.getByRole('button',{name:'Slikarstvo',exact:true});
      await painting.click();
      await expect(painting).toHaveCSS('background-color','rgb(40, 42, 47)');
      await painting.hover();
      await expect(painting).toHaveCSS('background-color','rgb(40, 42, 47)');
      const drawing = page.getByRole('button',{name:'Crtež',exact:true});
      await drawing.hover();
      await expect(drawing).toHaveCSS('background-image',/linear-gradient/);
      await page.getByRole('button',{name:'Grafika',exact:true}).click();
      await drawing.click();
      await expect(page.getByRole('button',{name:'Skulptura',exact:true})).toBeDisabled();
      await advance('Portfolio i mreže');
      await page.locator('#socialLink-0').fill('https://instagram.com/test');
      await advance('Materijali za prijavu');
      for (const id of ['profilePhoto','coverPhoto']) {
        const label = page.locator(`label[for="${id}"]`);
        await expect(label).toHaveCSS('border-top-width','0px');
        await expect(label).toHaveCSS('box-shadow','none');
        await page.locator(`#${id}`).setInputFiles({name:`${id}.png`,mimeType:'image/png',buffer:png});
      }
      await page.locator('input[type=file][multiple]').setInputFiles(Array.from({length:6},(_,i)=>({name:`rad-${i}.png`,mimeType:'image/png',buffer:png})));
      await advance('Potvrda i slanje');
      await page.locator('#confirmedRules').check();
      const submit = page.getByRole('button',{name:'Pošalji prijavu',exact:true});
      await page.evaluate(()=>window.__fail=true);
      await submit.click();
      await expect.poll(()=>page.evaluate(()=>window.__alerts.at(-1)?.kind)).toBe('error');
      await expect(heading).toHaveText('Potvrda i slanje');
      assert(await page.evaluate(()=>!!localStorage.getItem('artboard:artist-application-draft')));
      await page.reload();
      await expect(heading).toHaveText('Potvrda i slanje');
      await expect(page.locator('#confirmedRules')).toBeChecked();
      await submit.click();
      await expect(heading).toHaveText('Osnovni podaci');
      await expect(page.locator('#fullName')).toHaveValue('');
      await expect(page.locator('#email')).toHaveValue('');
      await expect(page.locator('#city')).toHaveValue('');
      assert.equal(await page.evaluate(()=>localStorage.getItem('artboard:artist-application-draft')),null);
      const files = await page.evaluate(()=>new Promise((resolve,reject)=>{
        const open=indexedDB.open('artboard-artist-application',1);
        open.onsuccess=()=>{const db=open.result;const t=db.transaction('draft-files');const r=t.objectStore('draft-files').get('current');r.onsuccess=()=>resolve(r.result??null);t.oncomplete=()=>db.close()};open.onerror=reject;
      }));
      assert.equal(files,null);
      assert.deepEqual(await page.evaluate(()=>window.__calls),[{name:'Marko Test',works:6,profile:'profilePhoto.png',cover:'coverPhoto.png'}]);
      await page.reload();
      await expect(page.locator('#fullName')).toHaveValue('');
      await page.locator('#fullName').fill('Novi draft');
      await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('artboard:artist-application-draft')||'{}').formValues?.fullName)).toBe('Novi draft');
      await page.reload();
      await expect(page.locator('#fullName')).toHaveValue('Novi draft');
      await page.screenshot({path:path.join(out,`reset-${width}.png`)});
      checks.push(`${width}px: shared discipline styling, step scroll/focus, photo controls, failed submit retains restored files, successful submit clears all draft storage, new draft persists`);
      await context.close();
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({passed:checks.length,checks},null,2));
  } catch(e) {console.error(e);process.exitCode=1;}
  finally {await browser?.close();if(server)await new Promise(r=>server.close(r));}
})();
