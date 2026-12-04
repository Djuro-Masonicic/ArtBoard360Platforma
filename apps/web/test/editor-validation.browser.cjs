// Real editor components, isolated HTTP fixtures: no database, R2, bank or mail.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {build}=require('esbuild'),{chromium,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/editor-validation');
fs.mkdirSync(out,{recursive:true});
let server,browser,page;const checks=[],errors=[],requests=[];
(async()=>{
  const mocks={
    'next/link':`export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
    'next/image':`export default function Image({fill,priority,quality,unoptimized,placeholder,...props}){return <img {...props}/>}`,
    'next/navigation':`export const useRouter=()=>({push:path=>window.__routes.push(path),replace(){},refresh(){}});export const usePathname=()=>'/generator';export const useSearchParams=()=>new URLSearchParams();`,
    '@/components/portfolio-live-pdf-preview':`export function PortfolioLivePdfPreview(){return <div>Isolated preview</div>}`,
    '@/lib/use-account-theme':`export function useAccountTheme(initial){return{theme:initial,changeTheme(){},error:''}}`,
  };
  const bundle=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
    import{createRoot}from'react-dom/client';import{useState}from'react';
    import{PortfolioBuilderEditorShell}from'./apps/web/components/portfolio-builder-editor-shell';
    import{createGuestPortfolioMemoryAdapter}from'./apps/web/lib/guest-portfolio-memory';
    import{PromotionEditor}from'./apps/web/components/promotion-editor';import{QrCardEditor}from'./apps/web/components/qr-card-editor';
    const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#506da6"/></svg>');
    const config={artworkIds:new URLSearchParams(location.search).has('two')?['a','b']:['a'],template:6,version:0,color:'light',language:'ME',name:'Test Artist',instagram:'@test',title:null,publicationTitle:'',description:'',signature:'logo'};
    const source={name:'Test Artist',avatar:null,form:'NEUTRAL',profileUrl:'https://example.invalid/test',shortUrl:'example.invalid/test',qrPath:'M0 0h10v10H0z',qrView:'0 0 10 10',works:[{id:'a',title:'Rad A',imageUrl:image},{id:'b',title:'Rad B',imageUrl:image}],collections:[]};
    const usage={plan:'PREMIUM',used:0,reserved:0,limit:10,remaining:10,purchased:0,periodStart:null,periodEnd:null};
    const promo={source,theme:'light',draft:{config,revision:0,savedAt:null},usage,available:true,history:{items:[],total:0,page:1,totalPages:0}};
    const qr={artist:{name:'Test Artist',avatar:null},profileUrl:'https://example.invalid/test',publicAvailable:true,storageAvailable:true,choices:[],theme:'light',qrSvg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10H0z"/></svg>',draft:{config:{name:'',contacts:{email:'',phone:'',instagram:'',behance:''},selectedContacts:['email'],imageId:'',templateId:'no-cover',variant:'standard',cardColor:'light',language:'ME',backTitle:'profile'},revision:0,savedAt:null},entitlement:{state:'PREMIUM',premium:true,available:true,processing:false},history:{items:[],total:0,page:1,totalPages:0}};
    window.__routes=[];window.__qr=qr;
    function App(){const[memory]=useState(()=>createGuestPortfolioMemoryAdapter());const kind=new URLSearchParams(location.search).get('editor');return kind==='qr'?<QrCardEditor initial={qr}/>:kind==='promotion'?<PromotionEditor initial={promo}/>:<PortfolioBuilderEditorShell project={memory.getSnapshot()} adapter={memory} initialStep="export"/>}
    createRoot(document.getElementById('root')).render(<App/>);
  `},bundle:true,write:false,outdir:out,jsx:'automatic',format:'esm',loader:{'.woff2':'dataurl'},logLevel:'error',tsconfig:path.join(root,'apps/web/tsconfig.json'),define:{'process.env':'{}'},plugins:[{name:'isolated',setup(b){
    b.onResolve({filter:/^\/generator-fonts\//},a=>({path:path.join(root,'apps/web/public',a.path)}));
    b.onResolve({filter:/^(next\/(link|image|navigation)|@\/lib\/use-account-theme|@\/components\/portfolio-live-pdf-preview)$/},a=>({path:a.path,namespace:'fixture'}));
    b.onResolve({filter:/^\.\/portfolio-live-pdf-preview$/},()=>({path:'@/components/portfolio-live-pdf-preview',namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:mocks[a.path],loader:'tsx',resolveDir:root}));
  }}]});
  server=http.createServer(async(req,res)=>{
    if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles.find(f=>f.path.endsWith('.js')).contents)}
    if(req.url==='/app.css'){res.setHeader('Content-Type','text/css');return res.end(bundle.outputFiles.find(f=>f.path.endsWith('.css')).contents)}
    if(req.url==='/globals.css'){res.setHeader('Content-Type','text/css');return res.end(fs.readFileSync(path.join(root,'apps/web/app/globals.css')))}
    if(req.url.startsWith('/api/')){requests.push({method:req.method,url:req.url});res.setHeader('Content-Type','application/json');
      if(req.url==='/api/payment-catalog')return res.end(JSON.stringify({guestExportCents:490}));
      if(req.method==='GET'){res.statusCode=503;return res.end(JSON.stringify({message:'Isolated optional API unavailable.'}));}
      res.statusCode=503;return res.end(JSON.stringify({message:'Isolated fixture: no real generation or purchase.'}));}
    if(req.url.startsWith('/artboard-logo/')){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg"/>')}
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<html lang="sr"><head><link rel="stylesheet" href="/globals.css"><link rel="stylesheet" href="/app.css"><style>body{margin:0;font-family:system-ui}*{box-sizing:border-box}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({channel:'chrome',headless:true});page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
  const base=`http://127.0.0.1:${server.address().port}`,alert=()=>page.getByRole('alert',{name:'Provjeri podatke'}),posts=()=>requests.filter(r=>r.method==='POST').length;
  await page.goto(base);await page.getByRole('button',{name:'Plati · 4,90 €',exact:true}).click();
  await expect(alert()).toContainText('Unesi ime i prezime');await expect(alert()).toContainText('Unesi e-mail');
  await expect(page.getByRole('textbox',{name:'Ime i prezime',exact:true})).toBeFocused();assert.equal(posts(),0);
  checks.push('Portfolio payment opens Podaci, lists each missing field and focuses name before any purchase request');
  await page.getByRole('textbox',{name:'Ime i prezime',exact:true}).fill('Test Guest');await page.getByRole('textbox',{name:'E-mail',exact:true}).fill('bad');
  await page.locator('nav[aria-label="Koraci izrade portfolija"] button[data-step="export"]').click();
  await page.getByRole('button',{name:'Plati · 4,90 €',exact:true}).click();await expect(alert()).toContainText('E-mail adresa nije ispravna');await expect(page.getByRole('textbox',{name:'E-mail',exact:true})).toBeFocused();assert.equal(posts(),0);
  await page.getByRole('textbox',{name:'E-mail',exact:true}).fill('test@example.invalid');
  await page.locator('nav[aria-label="Koraci izrade portfolija"] button[data-step="export"]').click();
  await page.getByRole('button',{name:'Plati · 4,90 €',exact:true}).click();await expect.poll(posts).toBe(1);
  checks.push('Corrected Guest fields allow the existing purchase request; invalid email makes none');
  await page.goto(base+'/?editor=promotion');
  await page.getByRole('navigation',{name:'Koraci',exact:true}).getByRole('button',{name:/Preuzmi/}).click();
  const generate=()=>page.getByRole('button',{name:'Generiši objavu',exact:true});
  await generate().click();await expect(alert()).toContainText('Izaberi najmanje 2 rada');await expect(alert()).toContainText('Unesi stvarni naslov');
  await expect(page.getByRole('heading',{name:/Izaberi radove/})).toBeVisible();assert.equal(posts(),1);
  checks.push('Slider Carousel invalid selection opens the work panel and reports the missing title without generating');
  await page.screenshot({path:path.join(out,'promotion-validation.png')});
  await page.goto(base+'/?editor=promotion&two=1');await page.getByRole('navigation',{name:'Koraci',exact:true}).getByRole('button',{name:/Preuzmi/}).click();await generate().click();
  await expect(page.getByRole('textbox',{name:'Naslov objave',exact:true})).toBeFocused();await page.getByRole('textbox',{name:'Naslov objave',exact:true}).fill('Test kolekcija');
  await page.getByRole('navigation',{name:'Koraci',exact:true}).getByRole('button',{name:/Preuzmi/}).click();await generate().click();await expect.poll(posts).toBe(2);await expect(alert()).toHaveCount(0);
  checks.push('Missing Slider title opens its template field; corrected title and two works permit generation');
  await page.goto(base+'/?editor=qr');await page.getByRole('navigation',{name:'Koraci vizit karte'}).getByRole('button',{name:/Preuzmi/}).click();await page.getByRole('button',{name:'Preuzmi PDF i PNG',exact:true}).first().click();
  await expect(alert()).toContainText('Unesi ime i prezime na kartici');await expect(alert()).toContainText('Popuni kontakt');
  await expect(page.locator('input[data-editor-field="Ime i prezime na kartici"]')).toBeFocused();assert.equal(posts(),2);
  await page.locator('input[data-editor-field="Ime i prezime na kartici"]').fill('Test Artist');await page.locator('input[data-editor-field="Email"]').fill('invalid');
  await page.getByRole('navigation',{name:'Koraci vizit karte'}).getByRole('button',{name:/Preuzmi/}).click();
  await page.getByRole('button',{name:'Preuzmi PDF i PNG',exact:true}).first().click();
  await expect(alert()).toContainText('Ispravi e-mail');await expect(page.locator('input[data-editor-field="Email"]')).toBeFocused();assert.equal(posts(),2);
  checks.push('QR opens Podaci and focuses the selected invalid contact before export');
  const line=alert().locator('span[aria-hidden="true"]').last();assert((await line.evaluate(el=>getComputedStyle(el).backgroundImage)).includes('linear-gradient'));assert.equal(await line.evaluate(el=>getComputedStyle(el).animationDuration),'8s');
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(out,'qr-validation-mobile.png')});const bounds=await alert().boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=390);
  await alert().getByRole('button',{name:'Zatvori poruku'}).click();await expect(alert()).toHaveCount(0);
  checks.push('Toast has a gradient countdown, fits mobile and can be dismissed');
  await page.clock.install();await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByRole('navigation',{name:'Koraci vizit karte'}).getByRole('button',{name:/Preuzmi/}).click();await page.getByRole('button',{name:'Preuzmi PDF i PNG',exact:true}).first().click();await expect(alert()).toBeVisible();
  assert.equal(await alert().locator('span[aria-hidden="true"]').last().evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.clock.fastForward(8001);await expect(alert()).toHaveCount(0);
  checks.push('Toast dismisses automatically after eight seconds and respects reduced motion');
  await page.locator('input[data-editor-field="Email"]').fill('test@example.invalid');
  await page.getByRole('navigation',{name:'Koraci vizit karte'}).getByRole('button',{name:/Preuzmi/}).click();await page.getByRole('button',{name:'Preuzmi PDF i PNG',exact:true}).first().click();await expect.poll(posts).toBe(3);
  checks.push('Corrected QR fields permit the existing export request');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Isolated fixture: no real generation or purchase.',{exact:true})).toBeVisible();
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,checks,errors},null,2));
})().catch(async e=>{if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});console.error(e);console.error(errors);process.exitCode=1}).finally(async()=>{await browser?.close();await new Promise(r=>server?server.close(r):r())});
