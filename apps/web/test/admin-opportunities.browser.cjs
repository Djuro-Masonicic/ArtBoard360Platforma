// Real editor -> real Next proxy -> real Nest guards/service -> disposable database.
// Mail/storage are replaced inside the fixture; no real email or shared data writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('esbuild');
const { chromium, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '../../..');
const out = path.join(root, '.tmp/admin-opportunities-browser');
fs.mkdirSync(out, { recursive: true });
let h, browser, server, token, initial;
const calls = [], checks = [], errors = [];

(async () => {
  try {
    h = await require('../../api/test/opportunities.fixture.cjs').opportunityHarness();
    token = h.token;
    const submit = async title => {
      const form = new FormData();
      for (const [key, value] of Object.entries({ title, type:'OPEN_CALL', description:'Probni opis oglasa za provjeru.', conditions:'Test uslovi', countryCode:'ME', city:'Podgorica', isOpenEnded:true, applicationMethod:'EMAIL', applyValue:'apply@example.invalid', organizerName:'Test organizacija', contactEmail:'organizer@example.invalid', organizerType:'NGO', consent:true })) form.set(key, String(value));
      const response = await h.request('/opportunities/submit', { method:'POST', form });
      assert.equal(response.status, 201);
      return (await h.request('/opportunities/' + response.body.submissionId, { token:h.token })).body;
    };
    initial = await submit('Browser provjera odobravanja');
    const mocks = {
      'next/navigation': `export const useRouter=()=>({refresh(){window.__refreshes++},push(url){window.__navigation=url}});`,
      '@/lib/admin-session': `export async function getAdminSessionToken(){return globalThis.__opportunityTestToken()}`,
      '@/lib/env': `export const serverEnv={apiBaseUrl:${JSON.stringify(h.base)}};export const publicEnv=serverEnv;`,
    };
    const plugins = [{ name:'isolated-context', setup(b) {
      b.onResolve({ filter:/^(next\/navigation|@\/lib\/(admin-session|env))$/ }, a => ({ path:a.path, namespace:'fixture' }));
      b.onLoad({ filter:/.*/, namespace:'fixture' }, a => ({ contents:mocks[a.path], loader:'js' }));
    }}];
    const common = { bundle:true, jsx:'automatic', tsconfig:path.join(root,'apps/web/tsconfig.json'), logLevel:'error', plugins };
    for (const [file, name] of [['apps/web/app/api/admin/opportunities/[id]/route.ts','detail'],['apps/web/app/api/admin/opportunities/route.ts','create']]) {
      await build({ ...common, entryPoints:[path.join(root,file)], outfile:path.join(out,name+'.cjs'), platform:'node', format:'cjs', packages:'external' });
    }
    globalThis.__opportunityTestToken = () => token;
    const detail = require(path.join(out,'detail.cjs')), create = require(path.join(out,'create.cjs'));
    const bundle = await build({ ...common, stdin:{ loader:'tsx', resolveDir:root, contents:`import{createRoot}from'react-dom/client';import{AdminOpportunityEditor}from'./apps/web/components/admin-opportunity-editor';import'./apps/web/app/artboard/ui.css';window.__refreshes=0;createRoot(document.getElementById('root')).render(<AdminOpportunityEditor initialOpportunity={window.__initial}/>);` }, write:false, outdir:out, format:'esm', define:{'process.env':'{}'} });
    const tailwind = await require('postcss')([require('@tailwindcss/postcss')({ base:path.join(root,'apps/web') })]).process(fs.readFileSync(path.join(root,'apps/web/app/globals.css'),'utf8'), { from:path.join(root,'apps/web/app/globals.css') });
    server = http.createServer(async (req,res) => {
      try {
        if (req.url.startsWith('/api/admin/opportunities')) {
          const chunks=[];for await(const chunk of req)chunks.push(chunk);
          const body=Buffer.concat(chunks).toString();calls.push({ method:req.method, body:body ? JSON.parse(body) : null });
          const request=new Request('http://127.0.0.1'+req.url,{ method:req.method, headers:{'content-type':'application/json'}, body:body || undefined });
          const id=req.url.split('/').pop();
          const response=req.url==='/api/admin/opportunities' ? await create.POST(request) : await detail[req.method](request,{params:Promise.resolve({id})});
          res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
        } else if (req.url==='/app.js') { res.setHeader('Content-Type','application/javascript');res.end(bundle.outputFiles.find(f=>f.path.endsWith('.js')).text); }
        else if(req.url==='/app.css') { res.setHeader('Content-Type','text/css');res.end(tailwind.css+'\n'+bundle.outputFiles.find(f=>f.path.endsWith('.css')).text); }
        else { res.setHeader('Content-Type','text/html');res.end(`<html data-artboard-ui><head><link rel="stylesheet" href="/app.css"><style>body{margin:0;padding:24px;background:#f7f7f9;font-family:Arial}#root{max-width:1100px;margin:auto}</style></head><body><div id="root"></div><script>window.__initial=${JSON.stringify(initial)}</script><script type="module" src="/app.js"></script></body></html>`); }
      } catch(error) {res.statusCode=500;res.end(JSON.stringify({message:error.message}));}
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({channel:'chrome',headless:true});
    const page=await browser.newPage({viewport:{width:1440,height:1000}});
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base);
    await expect(page.getByLabel('Rok za prijavu',{exact:true})).toBeDisabled();
    await page.getByRole('button',{name:'Odobri i objavi',exact:true}).click();
    await expect(page.getByRole('status')).toContainText('odobren i objavljen');
    assert.equal(calls.length,1);assert.equal(calls[0].body.deadlineAt,null);
    assert.equal((await h.request('/opportunities/public/'+initial.id)).status,200);
    await expect(page.getByRole('button',{name:'Odobri i objavi',exact:true})).toHaveCount(0);
    checks.push('Open-ended submission publishes via actual editor, Next proxy and Nest API');
    await page.getByRole('button',{name:'Sačuvaj izmjene',exact:true}).click();
    await expect.poll(()=>calls.length).toBe(2);
    await expect(page.locator('form')).toHaveAttribute('aria-busy','false');
    assert.equal(h.messages.filter(m=>m.kind==='review').length,1);
    checks.push('Saving after approval does not duplicate the decision notification');
    await page.screenshot({path:path.join(out,'approved-desktop.png'),fullPage:true});
    initial=await submit('Browser provjera istekle sesije');token=null;await page.reload();
    await page.getByRole('button',{name:'Odobri i objavi',exact:true}).click();
    await expect(page.getByRole('alert')).toContainText('sesija');
    assert.equal((await h.request('/opportunities/public/'+initial.id)).status,404);
    await expect(page.getByRole('button',{name:'Odobri i objavi',exact:true})).toBeEnabled();
    checks.push('Expired admin session produces actionable error and keeps the ad private');
    token=h.token;h.mail.fail=true;
    await page.getByRole('button',{name:'Odobri i objavi',exact:true}).click();
    await expect(page.getByRole('status')).toContainText('Email obavještenje nije poslato');
    assert.equal((await h.request('/opportunities/public/'+initial.id)).status,200);h.mail.fail=false;
    checks.push('Mail transport failure is visible without undoing a saved approval');
    initial=await submit('Browser provjera odbijanja');await page.reload();
    await page.getByLabel('Napomena administratora',{exact:true}).fill('Potrebno je dopuniti uslove.');
    await page.getByRole('button',{name:'Odbij prijavu',exact:true}).click();
    await expect(page.getByRole('status')).toContainText('Prijava je odbijena');
    assert.equal((await h.request('/opportunities/public/'+initial.id)).status,404);
    assert(h.messages.some(m=>m.kind==='review'&&!m.approved&&m.reviewNotes==='Potrebno je dopuniti uslove.'));
    checks.push('Rejection stays private and passes the administrator note to the fake notification');
    await page.setViewportSize({width:390,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByRole('button',{name:'Odobri i objavi',exact:true}).scrollIntoViewIfNeeded();
    await expect(page.getByRole('button',{name:'Odobri i objavi',exact:true})).toBeVisible();
    await page.screenshot({path:path.join(out,'mobile-actions.png')});
    checks.push('Mobile editor fits viewport and moderation actions remain accessible');
    initial=null;await page.reload();
    await page.getByLabel('Naslov *',{exact:true}).fill('Oglas kreiran kroz admin formu');
    await page.getByLabel('Detaljan opis *',{exact:true}).fill('Sadržaj probnog oglasa.');
    await page.getByRole('switch',{name:'Otvoreno do popunjavanja',exact:true}).click();
    await page.getByRole('button',{name:'Odobri i objavi',exact:true}).click();
    await expect.poll(()=>page.evaluate(()=>window.__navigation)).toMatch(/^\/admin\/opportunities\//);
    checks.push('Admin can create and publish an open-ended ad from the same form');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({checks,noRealEmails:true},null,2));
  } finally {
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
    if(h){await h.close();console.log('Disposable database removed; no test ads/accounts retained.');}
    delete globalThis.__opportunityTestToken;
  }
})().catch(error=>{console.error(error);process.exitCode=1});
