// Real confirmation component with a synthetic server action. No API/mail/payment calls.
const assert=require('node:assert/strict'),path=require('node:path'),http=require('node:http');
const{build}=require('esbuild'),{chromium,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..');let server,browser;
(async()=>{try{
 const bundle=await build({stdin:{loader:'tsx',resolveDir:root,contents:`import{createRoot}from'react-dom/client';import{AdminDeliveryRevoke}from'./apps/web/components/admin-delivery-revoke';window.__calls=0;createRoot(document.getElementById('root')).render(<AdminDeliveryRevoke action={async()=>{window.__calls++;await new Promise(resolve=>{window.__finish=resolve})}}/>);`},bundle:true,write:false,outdir:path.join(root,'.tmp/admin-revoke-browser'),format:'esm',jsx:'automatic',tsconfig:path.join(root,'apps/web/tsconfig.json'),logLevel:'error'});
 server=http.createServer((req,res)=>{if(req.url==='/app.js'){res.setHeader('Content-Type','application/javascript');res.end(bundle.outputFiles.find(f=>f.path.endsWith('.js')).text)}else if(req.url==='/app.css'){res.setHeader('Content-Type','text/css');res.end(bundle.outputFiles.find(f=>f.path.endsWith('.css')).text)}else{res.setHeader('Content-Type','text/html');res.end('<html><head><link rel="stylesheet" href="/app.css"><style>body{font-family:Arial;margin:20px}*{box-sizing:border-box}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>')}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));browser=await chromium.launch({channel:'chrome',headless:true});
 for(const width of [1440,390]){const page=await browser.newPage({viewport:{width,height:900}});await page.goto('http://127.0.0.1:'+server.address().port);
  await page.getByRole('button',{name:'Opozovi linkove za isporuku',exact:true}).click();assert.equal(await page.evaluate(()=>window.__calls),0);
  await page.getByRole('button',{name:'Odustani',exact:true}).click();await expect(page.getByRole('button',{name:'Potvrdi opoziv linkova'})).toHaveCount(0);
  await page.getByRole('button',{name:'Opozovi linkove za isporuku',exact:true}).click();await page.getByRole('button',{name:'Potvrdi opoziv linkova',exact:true}).click();
  await expect(page.getByRole('button',{name:'Opozivam…',exact:true})).toBeDisabled();assert.equal(await page.evaluate(()=>window.__calls),1);await page.evaluate(()=>window.__finish());
  await expect(page.getByRole('button',{name:'Potvrdi opoziv linkova',exact:true})).toBeEnabled();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.close();
 }
 console.log(JSON.stringify({passed:2,checks:['Confirmation and cancel never revoke prematurely','Pending confirmation disables repeat submissions on desktop/mobile'],noRealActions:true}));
 }finally{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve))}})().catch(error=>{console.error(error);process.exitCode=1});
