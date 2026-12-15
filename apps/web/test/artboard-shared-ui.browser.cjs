// Real editor components, isolated HTTP fixtures: no database, R2, bank or mail.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {build}=require('esbuild'),{chromium,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/shared-artboard-ui');
fs.mkdirSync(out,{recursive:true});
let server,browser,page;const checks=[],errors=[],requests=[];
(async()=>{
  const mocks={'@/components/account-logout-form':`export function AccountLogoutForm({children,className}){return <button className={className}>{children||'Logout'}</button>}`,
    'next/link':`export const useLinkStatus=()=>({pending:false});export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
    'next/image':`export default function Image({fill,priority,quality,unoptimized,placeholder,...props}){return <img {...props}/>}`,
    'next/navigation':`export const useRouter=()=>({push:path=>window.__routes.push(path),replace(){},refresh(){}});export const usePathname=()=>'/generator';export const useSearchParams=()=>new URLSearchParams();`,
    '@/components/portfolio-live-pdf-preview':`export function PortfolioLivePdfPreview(){return <div>Isolated preview</div>}`,
    '@/lib/use-account-theme':`export function useAccountTheme(initial){return{theme:initial,changeTheme(){},error:''}}`,
  };
  const bundle=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
    import './apps/web/app/artboard/typography.css';import './apps/web/app/artboard/ui.css';import{createRoot}from'react-dom/client';import{useState}from'react';
    import{PortfolioBuilderEditorShell}from'./apps/web/components/portfolio-builder-editor-shell';
    import{createGuestPortfolioMemoryAdapter}from'./apps/web/lib/guest-portfolio-memory';
    import{UsageMeter}from'./apps/web/components/usage-meter';import{artboardDisciplines}from'./apps/web/components/artboard-discipline-icons';import{ArtistDashboardEditor}from'./apps/web/components/artist-dashboard-editor';import{PromotionEditor}from'./apps/web/components/promotion-editor';import{QrCardEditor}from'./apps/web/components/qr-card-editor';
    const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#506da6"/></svg>');
    const config={artworkIds:new URLSearchParams(location.search).has('two')?['a','b']:['a'],template:6,version:0,color:'light',language:'ME',name:'Test Artist',instagram:'@test',title:null,publicationTitle:'',description:'',signature:'logo'};
    const source={name:'Test Artist',avatar:null,form:'NEUTRAL',profileUrl:'https://example.invalid/test',shortUrl:'example.invalid/test',qrPath:'M0 0h10v10H0z',qrView:'0 0 10 10',works:[{id:'a',title:'Rad A',imageUrl:image},{id:'b',title:'Rad B',imageUrl:image}],collections:[]};
    const usage={plan:'PREMIUM',used:0,reserved:0,limit:10,remaining:10,purchased:0,periodStart:null,periodEnd:null};
    const promo={source,theme:new URLSearchParams(location.search).get('theme')||'light',draft:{config,revision:0,savedAt:null},usage,available:true,history:{items:[],total:0,page:1,totalPages:0}};
    const qr={artist:{name:'Test Artist',avatar:null},profileUrl:'https://example.invalid/test',publicAvailable:true,storageAvailable:true,choices:[],theme:new URLSearchParams(location.search).get('theme')||'light',qrSvg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10H0z"/></svg>',draft:{config:{name:'',contacts:{email:'',phone:'',instagram:'',behance:''},selectedContacts:['email'],imageId:'',templateId:'no-cover',variant:'standard',cardColor:'light',language:'ME',backTitle:'profile'},revision:0,savedAt:null},entitlement:{state:'PREMIUM',premium:true,available:true,processing:false},history:{items:[],total:0,page:1,totalPages:0}};
    const dashboard={artist:{id:'fixture',name:'Test Artist',slug:'test-artist',bio:'Biografija',email:'test@example.invalid',quote:'',artistStatement:'',presentationForm:'NEUTRAL',disciplines:[],socialLinks:[],artworks:[],collections:[],isDraft:false,isArchived:false,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'},preferences:{theme:new URLSearchParams(location.search).get('theme')||'light'},subscription:{"state":"FREE","effectivePlan":"FREE","revision":null,"account":{"createdAt":"2026-12-08T22:22:35.320Z","email":"test@example.invalid"},"billing":{"subscriptionId":null,"provider":null,"cancelAtPeriodEnd":false,"activatedAt":null,"periodStart":null,"periodEnd":null,"accessUntil":null,"lastPremiumStart":null,"lastPremiumEnd":null,"monthlyAmountCents":null,"pendingAmountCents":null,"pendingAmountEffectiveAt":null,"paymentMethod":null,"lastFailedAt":null,"failedAmountCents":null,"nextRetryAt":null,"attempts":0,"maxAttempts":3,"suspendedAt":null,"graceUntil":null,"nextBillingDate":null,"unresolvedAttemptId":null,"invoices":[]},"usage":{"portfolio":{"known":true,"limit":1,"used":0,"reserved":0,"remaining":1,"periodEnd":null},"instagram":{"known":true,"plan":"FREE","limit":1,"used":0,"reserved":0,"purchased":0,"remaining":1,"periodStart":null,"periodEnd":null},"qr":{"known":true,"available":true}},"capabilities":{"canCancel":false,"canReactivate":false,"canChangeAmount":false,"canUpdatePaymentMethod":false,"providerConnected":false,"generatorConnected":true},"prices":{"premiumMinimumCents":890,"extraExportCents":490,"instagramPackCents":490,"currency":"EUR"},"limitations":["Promjena iznosa i kartice dostupna je za AllSecure pretplate."]},payments:{"items":[],"meta":{"page":1,"pageSize":20,"total":0,"totalPages":1}},deletionRequest:null,disciplines:[]};dashboard.disciplines=artboardDisciplines.map((d,i)=>({id:'discipline-'+i,name:d.label,slug:d.slug}));dashboard.artist.disciplines=dashboard.disciplines.slice(0,2);window.__routes=[];window.__qr=qr;
    function App(){const[memory]=useState(()=>createGuestPortfolioMemoryAdapter());const kind=new URLSearchParams(location.search).get('editor');return kind==='meter'?<UsageMeter used={new URLSearchParams(location.search).has('unknown')?null:Number(new URLSearchParams(location.search).get('used')||0)} limit={new URLSearchParams(location.search).has('unlimited')?undefined:Number(new URLSearchParams(location.search).get('limit')||10)}/>:kind==='dashboard'?<ArtistDashboardEditor dashboard={dashboard} portfolioProjects={[]} portfolioTotal={0} sessionEmail="test@example.invalid" mustChangePassword={false}/>:kind==='qr'?<QrCardEditor initial={qr}/>:kind==='promotion'?<PromotionEditor initial={promo}/>:<PortfolioBuilderEditorShell project={memory.getSnapshot()} adapter={memory} initialStep="export"/>}
    createRoot(document.getElementById('root')).render(<App/>);
  `},bundle:true,write:false,outdir:out,jsx:'automatic',format:'esm',loader:{'.woff2':'dataurl'},logLevel:'error',tsconfig:path.join(root,'apps/web/tsconfig.json'),define:{'process.env':'{}'},plugins:[{name:'isolated',setup(b){
    b.onResolve({filter:/^\/generator-fonts\//},a=>({path:path.join(root,'apps/web/public',a.path)}));
    b.onResolve({filter:/^(next\/(link|image|navigation)|@\/lib\/use-account-theme|@\/components\/(portfolio-live-pdf-preview|account-logout-form))$/},a=>({path:a.path,namespace:'fixture'}));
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
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<html lang="sr" data-artboard-ui><head><link rel="stylesheet" href="/globals.css"><link rel="stylesheet" href="/app.css"><style>body{margin:0;font-family:system-ui}*{box-sizing:border-box}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({channel:'chrome',headless:true});page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
  const base=`http://127.0.0.1:${server.address().port}`;
  async function verifyControl(button,expected,label){await button.scrollIntoViewIfNeeded();await button.hover();await page.waitForTimeout(250);const value=await button.evaluate(el=>{const s=getComputedStyle(el);return{bg:s.backgroundImage,animation:s.animationName,clip:s.backgroundClip,color:s.color,border:s.borderTopWidth}});assert(value.bg.includes('linear-gradient'),label+': missing gradient '+JSON.stringify(value));assert.equal(value.animation,expected==='fill'?'abUiCtaFill':'abUiCtaOutline',label+': animation');checks.push(label);return value}
  for(const editor of ['promotion','qr','portfolio','dashboard'])for(const theme of ['light','dark']){
    await page.goto(base+'/?editor='+editor+'&theme='+theme);await page.locator('.ab-cta-adaptive,.ab-cta-secondary').filter({visible:true}).first().waitFor();
    const primary=page.locator('.ab-cta-primary:not(:disabled):not([aria-disabled="true"]),.ab-cta-adaptive:not(:disabled):not([aria-disabled="true"])').filter({visible:true}).first();
    if(await primary.count()){const actualDark=await primary.evaluate(e=>e.classList.contains('ab-cta-adaptive')&&Boolean(e.closest('[data-theme="dark"]')));await verifyControl(primary,actualDark?'outline':'fill',editor+' '+theme+' primary');}
    const secondary=page.locator('.ab-cta-secondary:not(:disabled):not([aria-disabled="true"])').filter({visible:true}).first();
    await verifyControl(secondary,'outline',editor+' '+theme+' secondary');
    const icons=page.locator('.ab-ui-icon,[data-ab-step] > span:first-child');
    const icon=icons.filter({visible:true}).first();assert(await icon.count());const colors=await icon.evaluate(e=>{const s=getComputedStyle(e);return[s.backgroundColor,s.color,s.backgroundImage]});assert.equal(colors[2],'none',editor+' neutral icon');checks.push(editor+' '+theme+' neutral icon');
    if(editor==='promotion'){
      for(let step=0;step<4;step++){
        await page.locator('[data-ab-step]').nth(step).click();
        const layout=await page.evaluate(()=>{const panel=document.querySelector('[data-ab="promo-panel"]'),preview=document.querySelector('[data-ab="promo-preview"]'),heading=document.querySelector('.promotion-root main h1');return{panelTop:panel.getBoundingClientRect().top,previewTop:preview.getBoundingClientRect().top,headingInPanel:panel.contains(heading)}});
        assert(layout.headingInPanel,'Generator heading belongs to its settings column');assert(Math.abs(layout.panelTop-layout.previewTop)<2,'Generator preview starts at top of workspace '+JSON.stringify(layout));
        const dots=await page.locator('.promotion-ui-dot:not([data-ab-stage] *)').evaluateAll(es=>es.map(e=>getComputedStyle(e).backgroundImage));assert(dots.length>0&&dots.every(bg=>bg.includes('linear-gradient')),'All visible interface dots use shared gradients');
      }
      checks.push('Generator '+theme+' preview starts beside the heading in all four steps; interface dots use gradients');
      const artworkDots=await page.locator('[data-ab-stage] .promotion-ui-dot').evaluateAll(es=>es.map(e=>getComputedStyle(e).backgroundImage));assert(artworkDots.every(bg=>bg==='none'),'Interface gradients never change artwork pixels');
      await page.locator('[data-ab-step]').last().click();const gen=page.locator('[data-ab="promo-gen"]');await verifyControl(gen,await gen.evaluate(e=>e.classList.contains('ab-cta-primary'))?'fill':'outline','Generator generate action');await verifyControl(page.locator('[data-ab="promo-save"]'),'outline','Generator save action');
      await page.emulateMedia({reducedMotion:'reduce'});await gen.hover();assert.equal(await gen.evaluate(e=>getComputedStyle(e).animationName),'none');checks.push('Reduced motion stops CTA animation');await page.emulateMedia({reducedMotion:'no-preference'});
    }
    for(const width of [390,768,1440]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(70);const bad=await page.locator('.ab-cta-primary,.ab-cta-secondary,.ab-cta-adaptive').evaluateAll(es=>es.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'&&(r.x< -1||r.right>innerWidth+1)}).map(e=>({text:e.textContent,x:e.getBoundingClientRect().x,width:e.getBoundingClientRect().width})));assert.equal(bad.length,0,editor+' '+theme+' '+width+' '+JSON.stringify(bad));checks.push(editor+' '+theme+' fits '+width)}
    await page.setViewportSize({width:1440,height:1000});
  }

  for(const theme of ['light','dark']){
    await page.goto(base+'/?editor=dashboard&theme='+theme);await page.getByRole('navigation',{name:'Dashboard navigacija'}).getByRole('button',{name:'Profil',exact:true}).click();const pills=page.locator('[class*="disciplinePills"] button');await expect(pills).toHaveCount(25);const painting=pills.getByText('Slikarstvo',{exact:true});await painting.click();await page.mouse.move(0,0);const style=await painting.evaluate(e=>{const s=getComputedStyle(e);return{font:s.fontSize,padding:s.padding,radius:s.borderRadius,icon:getComputedStyle(e.querySelector('svg')).width}});assert.deepEqual(style,{font:'13px',padding:'8px 14px',radius:'999px',icon:'17px'});await painting.click();await pills.getByText('Grafika',{exact:true}).click();await expect(page.locator('[class*="disciplinePills"] button[aria-pressed="true"]')).toHaveCount(3);await pills.getByText('Skulptura',{exact:true}).click();await expect(page.locator('[class*="disciplinePills"] button[aria-pressed="true"]')).toHaveCount(3);checks.push(theme+' discipline pills share public sizing and retain the three-discipline limit');
  }
  for(const [used,limit] of [[0,10],[3,10],[10,10],[2,5],[5,5]]){
    await page.goto(base+'/?editor=meter&used='+used+'&limit='+limit);const meter=page.getByRole('progressbar');
    await expect(meter).toHaveAttribute('aria-valuenow',String(used));await expect(meter).toHaveAttribute('aria-valuemax',String(limit));
    await expect(meter.locator('span')).toHaveCount(limit);await expect(meter.locator('[data-filled="true"]')).toHaveCount(used);
    const segments=await meter.locator('span').evaluateAll(items=>items.map(e=>({filled:e.dataset.filled==='true',width:e.getBoundingClientRect().width,bg:getComputedStyle(e).backgroundImage,size:getComputedStyle(e).backgroundSize,position:getComputedStyle(e).backgroundPositionX})));
    assert(segments.every(s=>Math.abs(s.width-segments[0].width)<.1));
    assert(segments.filter(s=>!s.filled).every(s=>s.bg==='none'));
    const filled=segments.filter(s=>s.filled);assert(filled.every(s=>s.bg.includes('linear-gradient')));
    if(used>1){assert(filled.every(s=>s.size.includes(String(used*100)+'%')),'Gradient spans all filled segments');assert.equal(filled[0].position,'0%');assert.equal(filled.at(-1).position,'100%');}
    checks.push('Segmented quota meter shows '+used+'/'+limit+' with one continuous gradient');
  }
  await page.goto(base+'/?editor=meter&unknown');assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),null);checks.push('Unknown quota stays indeterminate');
  await page.goto(base+'/?editor=meter&unlimited');const unlimited=page.getByRole('img',{name:'Neograničeno',exact:true});assert(Math.abs(await unlimited.locator('span').evaluate(e=>e.getBoundingClientRect().width/e.parentElement.getBoundingClientRect().width)-1)<.002);checks.push('Unlimited quota has a full continuous bar');
  assert.equal(requests.filter(r=>r.method==='POST'||r.method==='PATCH').length,0,'Visual checks never write/generate/pay');assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,errors}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});
