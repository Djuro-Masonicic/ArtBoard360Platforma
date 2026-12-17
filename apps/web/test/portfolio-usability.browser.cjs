// Actual editor and memory adapter; mocked transport prevents database/bank writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {build}=require('esbuild'),{chromium,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/portfolio-usability');fs.mkdirSync(out,{recursive:true});
let browser,server;
(async()=>{
 const mocks={
  'next/link':`export const useLinkStatus=()=>({pending:false});export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
  'next/image':`export default function Image({fill,priority,quality,unoptimized,placeholder,...props}){return <img {...props}/>}`,
  'next/navigation':`export const useRouter=()=>({push(url){window.__route=url},replace(url){window.__route=url},refresh(){}});export const usePathname=()=>'/portfolio-builder/from-profile';export const useSearchParams=()=>new URLSearchParams();`,
 };
 const bundle=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
 import './apps/web/app/artboard/typography.css';import './apps/web/app/artboard/ui.css';
 import{createRoot}from'react-dom/client';import{useState}from'react';
 import{PortfolioBuilderEditorShell}from'./apps/web/components/portfolio-builder-editor-shell';
 import{PortfolioBuilderLanding}from'./apps/web/components/portfolio-builder-landing';
 import{createGuestPortfolioMemoryAdapter}from'./apps/web/lib/guest-portfolio-memory';
 import{createProfileMemoryAdapter}from'./apps/web/lib/portfolio-profile-memory';
 const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#506da6"/></svg>');
 const base=createGuestPortfolioMemoryAdapter({artistName:'Marko Markovic',email:'test@example.invalid'}).getSnapshot();
 const p={...base,id:'profile-memory:usability',artistAccountId:'fixture',source:'ARTBOARD_PROFILE',collectionsAvailable:true,collectionSchemaVersion:2,revision:0,includeUncollectedArtworks:true,
  access:{...base.access,reason:'PREMIUM',canGeneratePdf:true,canDownloadCleanPdf:true,privatePdfStorageReady:true,quota:{used:0,limit:5,remaining:5,reserved:0}},
  collections:[{id:'c1',title:'Prva kolekcija',description:'Opis kolekcije. '.repeat(80),isIncluded:true,orderIndex:0},{id:'c2',title:'Druga kolekcija',isIncluded:true,orderIndex:1}],
  artworks:['a','b','c','d'].map((id,i)=>({id,portfolioId:'profile-memory:usability',sourceArtworkId:'source-'+id,imageUrl:image,title:'Rad '+id.toUpperCase(),isSelected:i===0||i===2,orderIndex:i,collectionOrderIndex:i,portfolioCollectionId:i<2?'c1':i===2?'c2':null,availability:'UNKNOWN'})),
  counts:{artworks:4,selectedArtworks:2,versions:0,payments:0}};
 const catalog={version:'fixture',collections:[{id:'source-c1',title:'Izvorna kolekcija',members:['source-a','source-b','source-c','source-d'],year:null,description:null}],artworks:p.artworks.map(w=>({...w,id:w.sourceArtworkId,artistCollectionId:'source-c1'}))};
 function App(){const[adapter]=useState(()=>createProfileMemoryAdapter({project:p,sourceVersion:'fixture',catalog}));window.__adapter=adapter;window.__project=p;
  return location.search.includes('landing')?<PortfolioBuilderLanding isArtistLoggedIn recentProjects={[{...p,id:'00000000-0000-4000-8000-000000000001',status:'DRAFT',title:'Test draft'}]}/>:<PortfolioBuilderEditorShell adapter={adapter} project={adapter.getSnapshot()} initialTheme='light'/>}
 createRoot(document.getElementById('root')).render(<App/>);`},bundle:true,write:false,outdir:out,jsx:'automatic',format:'esm',loader:{'.woff2':'dataurl'},logLevel:'error',external:['pdfjs-dist'],tsconfig:path.join(root,'apps/web/tsconfig.json'),define:{'process.env':'{}'},plugins:[{name:'mocks',setup(b){
 b.onResolve({filter:/^\/generator-fonts\//},a=>({path:path.join(root,'apps/web/public',a.path)}));
 b.onResolve({filter:/^next\/(link|image|navigation)$/},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:mocks[a.path],loader:'tsx',resolveDir:root}));}}]});
 const preview=JSON.parse(fs.readFileSync(path.join(root,'.tmp/portfolio-preview/watermarked.json'))),requests=[],errors=[];
 server=http.createServer((req,res)=>{
  if(req.url==='/app.js'||req.url==='/app.css'){res.setHeader('Content-Type',req.url.endsWith('.js')?'text/javascript':'text/css');return res.end(bundle.outputFiles.find(f=>f.path.endsWith(req.url.slice(4))).contents)}
  if(req.url==='/globals.css'){res.setHeader('Content-Type','text/css');return res.end(fs.readFileSync(path.join(root,'apps/web/app/globals.css')))}
  if(req.url.startsWith('/artboard-logo/')){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg"/>')}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<html data-artboard-ui><head><link rel="stylesheet" href="/globals.css"><link rel="stylesheet" href="/app.css"><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});global.debugPage=page;page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>{errors.push('Native browser dialog: '+d.message());void d.dismiss()});
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()).pathname;requests.push({url,method:req.method()});
  const json=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  if(url==='/api/portfolio-editor/live-preview')return route.fulfill({status:200,contentType:'application/json',headers:{'X-Portfolio-Page-Count':String(preview.pageCount),'X-Portfolio-Watermarked':'true'},body:JSON.stringify(preview)});
  if(url==='/api/portfolio-editor/save'){const p=await page.evaluate(()=>window.__adapter.getSnapshot());return json({...p,id:'00000000-0000-4000-8000-000000000001',revision:1});}
  if(url.endsWith('/actions/generate-pdf')){const p=await page.evaluate(()=>window.__adapter.getSnapshot());return json({...p,id:'00000000-0000-4000-8000-000000000001',latestPdfUrl:'/api/fixture.pdf',status:'GENERATED',revision:2});}
  if(url==='/api/fixture.pdf')return route.fulfill({status:200,contentType:'application/pdf',body:Buffer.from('%PDF-1.4\n% isolated download fixture\n%%EOF')});
  if(req.method()==='DELETE'&&url.startsWith('/api/artist/portfolio-projects/'))return json({deleted:true});
  if(url==='/api/payment-catalog')return json({guestExportCents:490});
  return route.fulfill({status:503,contentType:'application/json',body:'{"message":"No external operations in isolated browser test"}'});
 });
 const base=`http://127.0.0.1:${server.address().port}`;await page.goto(base);const nav=page.locator('nav').filter({has:page.locator('button[aria-current="step"]')}).first();
 const date=page.getByLabel('Datum rođenja',{exact:true});await date.pressSequentially('27');await expect(date).toHaveValue('27.');await date.pressSequentially('02');await expect(date).toHaveValue('27.02.');await date.pressSequentially('1991');await expect(date).toHaveValue('27.02.1991.');await date.press('Backspace');await expect(date).toHaveValue('27.02.199');
 await date.fill('27021991');await expect(date).toHaveValue('27.02.1991.');
 await expect(page.getByRole('img',{name:'PDF strana 1 sa vodenim žigom',exact:true})).toBeVisible();
 await nav.getByRole('button',{name:/Radovi i kolekcije/}).click();await expect(page.getByRole('region',{name:'Detalji: Prva kolekcija',exact:true})).toBeVisible();
 const first=page.getByRole('region',{name:'Prva kolekcija',exact:true}),description=first.locator('span[title]');
 await first.getByRole('button',{name:'Istakni rad: Rad A',exact:true}).click();await expect(first.getByRole('button',{name:'Ukloni oznaku istaknutog rada: Rad A',exact:true})).toHaveAttribute('aria-pressed','true');
 let featureState=await page.evaluate(()=>window.__adapter.getSnapshot());assert.deepEqual(featureState.documentSelection.featuredArtworkIds,['a']);assert.equal(featureState.documentSelection.sections.featured,true);assert.equal(featureState.artworks.find(w=>w.id==='a').isSelected,true);
 const overview=page.getByRole('region',{name:'Radovi u portfoliju',exact:true});await overview.getByRole('button',{name:'Istakni rad: Rad B',exact:true}).click();featureState=await page.evaluate(()=>window.__adapter.getSnapshot());assert.equal(featureState.artworks.find(w=>w.id==='b').isSelected,false,'star must not select an excluded work');await overview.getByRole('button',{name:'Ukloni oznaku istaknutog rada: Rad B',exact:true}).click();await expect(first.getByRole('button',{name:'Ukloni oznaku istaknutog rada: Rad A',exact:true})).toBeVisible();
 assert.equal(await description.textContent(),'Opis kolekcije. '.repeat(80),'full description remains stored');
 assert.deepEqual(await description.evaluate(e=>({clamp:getComputedStyle(e).webkitLineClamp,clipped:e.scrollHeight>e.clientHeight,withinThree:e.clientHeight<=Math.ceil(parseFloat(getComputedStyle(e).lineHeight)*3)+1})),{clamp:'3',clipped:true,withinThree:true});
 const expand=first.getByRole('button',{name:'Prikaži puni opis kolekcije',exact:true});await expand.click();await expect(first.getByRole('button',{name:'Skrati opis kolekcije',exact:true})).toHaveAttribute('aria-expanded','true');assert(await description.evaluate(e=>e.clientHeight>=e.scrollHeight));await first.getByRole('button',{name:'Skrati opis kolekcije',exact:true}).click();
 await page.screenshot({path:path.join(out,'collection-description-clamped.png')});
 await first.getByRole('button',{name:'Dodaj radove',exact:true}).click();
 let dialog=page.getByRole('dialog',{name:'Dodaj postojeće radove',exact:true});await expect(dialog).toBeVisible();
 await expect.poll(()=>dialog.evaluate(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]})).toEqual([130,70,1180,860]);
 assert((await dialog.locator('header').evaluate(e=>getComputedStyle(e,'::before').backgroundImage)).includes('linear-gradient'));
 await expect(dialog.getByRole('img',{name:'ArtBoard',exact:true})).toBeVisible();assert((await dialog.locator('footer').evaluate(e=>getComputedStyle(e,'::before').backgroundImage)).includes('linear-gradient'));
 assert.notEqual(await dialog.evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.screenshot({path:path.join(out,'picker-desktop.png')});
 const search=dialog.getByLabel('Pretraži radove',{exact:true});await search.fill('Rad B');await expect(dialog.getByText('Dostupan za dodavanje',{exact:true})).toBeVisible();await dialog.getByRole('checkbox').check();
 await expect(dialog.getByRole('button',{name:'Dodaj izabrane radove',exact:true})).toBeVisible();await dialog.getByRole('button',{name:'Dodaj izabrane radove',exact:true}).click();await expect(dialog).toHaveCount(0);
 assert((await page.evaluate(()=>window.__adapter.getSnapshot())).artworks.find(w=>w.id==='b').isSelected);
 await first.getByRole('button',{name:'Dodaj radove',exact:true}).click();dialog=page.getByRole('dialog',{name:'Dodaj postojeće radove',exact:true});await dialog.getByLabel('Pretraži radove',{exact:true}).fill('Rad C');await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Dodaj i premjesti izabrane radove',exact:true}).click();await expect(dialog).toHaveCount(0);
 const snap=await page.evaluate(()=>window.__adapter.getSnapshot());assert.equal(snap.artworks.length,4);assert.equal(snap.artworks.find(w=>w.id==='c').portfolioCollectionId,'c1');
 await first.getByLabel('Opcije kolekcije Prva kolekcija',{exact:true}).click();const editOption=first.getByRole('button',{name:'Uredi kolekciju i radove',exact:true}),menuBackground=await editOption.evaluate(e=>getComputedStyle(e).backgroundColor);await editOption.hover();await page.waitForTimeout(220);assert.notEqual(await editOption.evaluate(e=>getComputedStyle(e).backgroundColor),menuBackground);await first.getByRole('button',{name:'Pomjeri kolekciju gore',exact:true}).isDisabled();await editOption.click();dialog=page.getByRole('dialog',{name:'Uredi portfolio kolekciju',exact:true});
 await expect(dialog.getByRole('group',{name:'Izbor naslovne slike kolekcije'})).toBeVisible();await dialog.evaluate(e=>Promise.all(e.getAnimations({subtree:true}).map(animation=>animation.finished)));await page.screenshot({path:path.join(out,'edit-collection-desktop.png')});await dialog.getByRole('group',{name:'Izbor naslovne slike kolekcije'}).getByRole('button',{name:'Rad B',exact:true}).click();await expect(dialog.getByRole('button',{name:'Sačuvaj kolekciju',exact:true})).toBeVisible();await dialog.getByRole('button',{name:'Sačuvaj kolekciju',exact:true}).click();await expect(dialog).toHaveCount(0);
 await nav.getByRole('button',{name:/CV/}).click();const add=page.getByRole('button',{name:'Dodaj iskustvo',exact:true});assert.equal(await add.evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');await add.hover();assert((await add.locator('span').first().evaluate(e=>getComputedStyle(e).backgroundImage)).includes('linear-gradient'));
 await page.screenshot({path:path.join(out,'cv-controls.png')});
 await page.getByRole('group',{name:'Publikacije 1',exact:true}).getByLabel('Link',{exact:true}).fill('https://example.invalid/publication');await page.getByRole('checkbox',{name:'Uključi CV u portfolio PDF',exact:true}).check();await page.waitForTimeout(900);
 await nav.getByRole('button',{name:/Dizajn/}).click();const looks=page.getByRole('group',{name:'Stilovi portfolija',exact:true});const originalLook=await looks.locator('button[aria-pressed="true"]').getAttribute('aria-label');
 const beforeDesign=requests.filter(r=>r.url.endsWith('/live-preview')).length;const nextLook=looks.locator('button[aria-pressed="false"]').first();await nextLook.click();await expect.poll(()=>requests.filter(r=>r.url.endsWith('/live-preview')).length).toBe(beforeDesign+1);await page.waitForTimeout(150);
 await looks.getByRole('button',{name:originalLook,exact:true}).click();await page.waitForTimeout(900);assert.equal(requests.filter(r=>r.url.endsWith('/live-preview')).length,beforeDesign+1,'returning to an existing design reuses its PDF pages');
 const coverChoices=page.getByRole('listbox',{name:'Naslovna strana, varijante A–G',exact:true});
 for(const [name,cover] of [['Tačke','B'],['Gradijent','C'],['Editorijal','G'],['Kartice','D'],['Blok','B'],['Minimal','A']]){await looks.getByRole('button',{name,exact:true}).click();await expect(coverChoices.locator('[data-cover="'+cover+'"]')).toHaveAttribute('aria-selected','true');}
 await coverChoices.locator('[data-cover="E"]').click();await looks.getByRole('button',{name:'Minimal',exact:true}).click();await expect(coverChoices.locator('[data-cover="E"]')).toHaveAttribute('aria-selected','true');await coverChoices.locator('[data-cover="A"]').click();await page.waitForTimeout(900);
 await page.evaluate(()=>window.__previewImage=document.querySelector('img[alt^="PDF strana"]'));const before=requests.filter(r=>r.url.endsWith('/live-preview')).length;
 await nav.getByRole('button',{name:/Izvoz/}).click();await page.waitForTimeout(900);assert.equal(requests.filter(r=>r.url.endsWith('/live-preview')).length,before,'tab switch reuses live preview');assert(await page.evaluate(()=>window.__previewImage===document.querySelector('img[alt^="PDF strana"]')),'same preview DOM survives');
 const previewBox=await page.getByRole('complementary',{name:'PDF pregled uživo',exact:true}).boundingBox(),controlsBox=await page.getByRole('region',{name:'Izvoz PDF-a',exact:true}).boundingBox();assert(previewBox.x<controlsBox.x&&previewBox.width>controlsBox.width,'Export has a wide preview on the left and controls on the right');assert(Math.abs(previewBox.y-controlsBox.y)<5,'preview and controls start together');await page.screenshot({path:path.join(out,'export-desktop.png')});
 const section=page.getByRole('group',{name:'PDF sekcije',exact:true});assert.equal(await section.getByRole('button').first().evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
 const previous=page.getByRole('button',{name:'← Dizajn',exact:true});assert.equal(await previous.evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');await previous.hover();assert.equal(await previous.evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
 const presets=page.getByRole('group',{name:'Sastav PDF-a',exact:true});await expect(presets.getByRole('button',{name:'Cijeli portfolio',exact:true})).toHaveAttribute('aria-pressed','true');await expect(section.getByRole('button',{name:'CV',exact:true})).toHaveAttribute('aria-pressed','true');
 const unchanged=requests.filter(r=>r.url.endsWith('/live-preview')).length;await presets.getByRole('button',{name:'Cijeli portfolio',exact:true}).click();await page.waitForTimeout(650);assert.equal(requests.filter(r=>r.url.endsWith('/live-preview')).length,unchanged,'same preset does not request another preview');
 await presets.getByRole('button',{name:'Bez CV-ja',exact:true}).click();await expect.poll(()=>requests.filter(r=>r.url.endsWith('/live-preview')).length).toBe(unchanged+1);await expect(section.getByRole('button',{name:'CV',exact:true})).toHaveAttribute('aria-pressed','false');await page.waitForTimeout(150);
 await presets.getByRole('button',{name:'Cijeli portfolio',exact:true}).click();await page.waitForTimeout(650);assert.equal(requests.filter(r=>r.url.endsWith('/live-preview')).length,unchanged+1,'previous section selection reuses the cached manifest');
 const hoverBefore=await section.getByRole('button',{name:'Profil',exact:true}).evaluate(e=>getComputedStyle(e).backgroundColor);await section.getByRole('button',{name:'Profil',exact:true}).hover();await page.waitForTimeout(220);assert.notEqual(await section.getByRole('button',{name:'Profil',exact:true}).evaluate(e=>getComputedStyle(e).backgroundColor),hoverBefore);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Generiši portfolio PDF',exact:true}).click();const file=await download;assert(file.suggestedFilename().endsWith('.pdf'));
 const actions=requests.filter(r=>r.url==='/api/portfolio-editor/save'||r.url.endsWith('/actions/generate-pdf')||r.url==='/api/fixture.pdf').map(r=>r.url);assert.deepEqual(actions,['/api/portfolio-editor/save','/api/portfolio-projects/00000000-0000-4000-8000-000000000001/actions/generate-pdf','/api/fixture.pdf']);
 await page.goto(base+'/?landing');await expect(page.getByLabel('Filtriraj portfolio draftove')).toHaveCount(0);await page.getByRole('button',{name:'Izbriši draft Test draft',exact:true}).click();await page.getByRole('dialog',{name:'Izbriši portfolio draft?',exact:true}).getByRole('button',{name:'Izbriši draft',exact:true}).click();await expect(page.getByText('Još nemaš sačuvan portfolio draft.',{exact:true})).toBeVisible();
 await page.setViewportSize({width:390,height:844});await page.goto(base);await nav.getByRole('button',{name:/Radovi i kolekcije/}).click();await page.getByRole('region',{name:'Prva kolekcija',exact:true}).getByRole('button',{name:'Dodaj radove',exact:true}).click();dialog=page.getByRole('dialog',{name:'Dodaj postojeće radove',exact:true});await expect(dialog).toBeVisible();await expect.poll(()=>dialog.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(366);await page.screenshot({path:path.join(out,'picker-mobile.png')});
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await dialog.evaluate(e=>getComputedStyle(e).animationName),'none');
 await dialog.getByRole('button',{name:'Zatvori',exact:true}).click();const mobileCollection=page.getByRole('region',{name:'Prva kolekcija',exact:true});await mobileCollection.getByLabel('Opcije kolekcije Prva kolekcija',{exact:true}).click();await mobileCollection.getByRole('button',{name:'Uredi kolekciju i radove',exact:true}).click();dialog=page.getByRole('dialog',{name:'Uredi portfolio kolekciju',exact:true});
 await expect(dialog.getByRole('group',{name:'Izbor naslovne slike kolekcije'})).toBeVisible();await dialog.getByRole('group',{name:'Izbor naslovne slike kolekcije'}).getByRole('button').last().scrollIntoViewIfNeeded();
 const mobileSave=dialog.getByRole('button',{name:'Sačuvaj kolekciju',exact:true});await expect(mobileSave).toBeInViewport();const saveBox=await mobileSave.boundingBox();assert(saveBox.y+saveBox.height<=832);await page.screenshot({path:path.join(out,'edit-collection-mobile.png')});
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:24,errors,previewRequests:requests.filter(r=>r.url.endsWith('/live-preview')).length}));
})().catch(async e=>{console.error(e);if(global.debugPage){await global.debugPage.screenshot({path:path.join(out,'failure.png')});console.log('DIAGNOSTIC',await global.debugPage.evaluate(()=>({regions:[...document.querySelectorAll('section[aria-label]')].map(e=>e.getAttribute('aria-label')),headings:[...document.querySelectorAll('h1,h2')].map(e=>e.textContent),buttons:[...document.querySelectorAll('button')].map(e=>e.textContent).slice(0,40)})))}process.exitCode=1}).finally(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
