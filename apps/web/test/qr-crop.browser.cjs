// Actual QR editor against in-memory HTTP fixtures; no account or payment writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const{build}=require('esbuild'),{chromium,expect}=require('@playwright/test');
const sharp=require('node:module').createRequire(path.resolve(__dirname,'../../api/package.json'))('sharp');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/qr-crop-browser');fs.mkdirSync(out,{recursive:true});
let browser,server;const checks=[],errors=[];
(async()=>{try{
 const portrait=await sharp({create:{width:300,height:600,channels:3,background:'#df725a'}}).png().toBuffer();
 const landscape=await sharp({create:{width:600,height:300,channels:3,background:'#7398cc'}}).png().toBuffer();
 const data=b=>`data:image/png;base64,${b.toString('base64')}`;
 const initial={artist:{name:'Test umjetnik',avatar:data(portrait)},profileUrl:'https://art-board360-platforma-web.vercel.app/umjetnik/ivona-medenica',publicAvailable:true,storageAvailable:true,theme:'light',qrSvg:await require('qrcode').toString('https://art-board360-platforma-web.vercel.app/umjetnik/ivona-medenica',{type:'svg',margin:4,errorCorrectionLevel:'M'}),choices:[{id:'portrait',title:'Vertikalni rad',url:data(portrait)},{id:'landscape',title:'Horizontalni rad',url:data(landscape)}],draft:{config:{name:'Test umjetnik',contacts:{email:'buyer@example.invalid',phone:'+38267123456',instagram:'@test',behance:'@test'},selectedContacts:['email','phone','instagram'],imageId:'portrait',templateId:'basic',variant:'standard',cardColor:'light',language:'ME',backTitle:'profile'},revision:0,savedAt:null},entitlement:{state:'PREMIUM',premium:true,available:true,processing:false},history:{items:[],page:1,total:0,totalPages:1}};
 const mocks={
  'next/link':`export const useLinkStatus=()=>({pending:false});export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
  'next/navigation':`export const useRouter=()=>({push(){},replace(){},refresh(){}});export const usePathname=()=>'/qr-vizit-karta';export const useSearchParams=()=>new URLSearchParams();`,
  'theme':`import{useState}from'react';export function useAccountTheme(initial){const[theme,setTheme]=useState(initial);return{theme,changeTheme:setTheme,error:''}}`,
  'requests':`export async function qrRequest(path,method,body){window.__calls.push({path,method,body});if(path==='/draft'){const draft={config:body.config,revision:body.revision+1,savedAt:'2026-12-17T10:00:00Z'};sessionStorage.setItem('qr-draft',JSON.stringify(draft));return draft}return window.__initial}`,
 };
 const bundle=await build({stdin:{loader:'tsx',resolveDir:root,contents:`import{createRoot}from'react-dom/client';import{QrCardEditor}from'./apps/web/components/qr-card-editor';import'./apps/web/app/artboard/typography.css';import'./apps/web/app/artboard/ui.css';const initial=${JSON.stringify(initial)};const saved=sessionStorage.getItem('qr-draft');if(saved)initial.draft=JSON.parse(saved);window.__initial=initial;window.__calls=[];createRoot(document.getElementById('root')).render(<QrCardEditor initial={initial}/>);`},bundle:true,write:false,outdir:out,jsx:'automatic',format:'esm',loader:{'.woff2':'dataurl'},tsconfig:path.join(root,'apps/web/tsconfig.json'),logLevel:'error',define:{'process.env':'{}'},plugins:[{name:'fixtures',setup(b){b.onResolve({filter:/^next\/(link|navigation)$/},a=>({path:a.path,namespace:'mock'}));b.onResolve({filter:/use-account-theme$/},()=>({path:'theme',namespace:'mock'}));b.onResolve({filter:/services\/qr-cards$/},()=>({path:'requests',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:mocks[a.path],loader:'tsx',resolveDir:root}));}}]});
 server=http.createServer((req,res)=>{if(req.url==='/app.js'){res.setHeader('Content-Type','application/javascript');res.end(bundle.outputFiles.find(f=>f.path.endsWith('.js')).text)}else if(req.url==='/app.css'){res.setHeader('Content-Type','text/css');res.end(bundle.outputFiles.find(f=>f.path.endsWith('.css')).text)}else{res.setHeader('Content-Type','text/html');res.end('<html data-artboard-ui><head><link rel="stylesheet" href="/app.css"><style>body{margin:0}button{font:inherit}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>')}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1050}});page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await page.evaluate(()=>document.fonts.ready);
 const toggle=page.getByRole('switch',{name:'Email na kartici',exact:true});await expect(toggle).toHaveAttribute('aria-checked','true');await toggle.hover();
 const toggleStyle=await toggle.evaluate(el=>{const s=getComputedStyle(el),knob=getComputedStyle(el.querySelector('span'),'::after');return{border:s.borderWidth,shadow:s.boxShadow,background:s.backgroundImage,content:knob.content,track:getComputedStyle(el.querySelector('span')).backgroundColor}});assert.equal(toggleStyle.border,'0px');assert.equal(toggleStyle.shadow,'none');assert.equal(toggleStyle.background,'none');assert.equal(toggleStyle.content,'""');assert.equal(toggleStyle.track,'rgb(17, 19, 24)');
 await expect(page.getByRole('switch',{name:'Behance na kartici'})).toBeDisabled();await toggle.click();await expect(toggle).toHaveAttribute('aria-checked','false');await expect(page.getByRole('switch',{name:'Behance na kartici'})).toBeEnabled();await toggle.click();await page.screenshot({path:path.join(out,'switches.png')});checks.push('Switches remain accessible, enforce three contacts and have no outer outline on hover');
 const frame=page.getByRole('complementary',{name:'Pregled uživo'}).getByRole('img',{name:'Prednja strana vizit karte',exact:true});
 await expect(page.getByText('Vertikalni rad · 300 × 600 px',{exact:true})).toBeVisible();await page.getByRole('combobox',{name:'Kadar ovog rada'}).selectOption('contain');await expect(frame.locator('[data-qr-cover-crop]')).toHaveCount(1);
 const getImage=()=>frame.locator('[data-qr-cover-crop] image').evaluate(el=>({x:Number(el.getAttribute('x')),y:Number(el.getAttribute('y')),width:Number(el.getAttribute('width')),height:Number(el.getAttribute('height'))}));
 let image=await getImage();assert(image.width<=910&&image.height<=365);assert(Math.abs(image.height-365)<.001);
 async function range(label,value){await page.getByRole('slider',{name:label,exact:true}).evaluate((el,value)=>{const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))},String(value))}
 await page.getByRole('combobox',{name:'Kadar ovog rada'}).selectOption('cover');await range('Uvećanje rada',5.5);await range('Horizontalni položaj rada',-25);await range('Vertikalni položaj rada',150);image=await getImage();assert(image.width>910*3);assert(image.x>0);assert(image.y<0);checks.push('Portrait framing supports contain, cover, zoom and both axes in the actual preview');
 await page.getByRole('button',{name:'Sačuvaj draft',exact:true}).last().click();await expect.poll(()=>page.evaluate(()=>window.__calls.filter(c=>c.path==='/draft').length)).toBe(1);let crop=await page.evaluate(()=>window.__calls.find(c=>c.path==='/draft').body.config.imageCrop);assert.deepEqual(crop,{fit:'cover',zoom:5.5,x:-25,y:150});await page.reload();await expect(page.getByRole('slider',{name:'Uvećanje rada',exact:true})).toHaveValue('5.5');await expect(frame.locator('[data-qr-cover-crop]')).toHaveCount(1);checks.push('All framing values are saved and restored on reload');
 await page.getByRole('button',{name:'Vrati podešavanja ovog rada'}).click();await expect(frame.locator('[data-qr-cover-crop]')).toHaveCount(0);checks.push('Reset restores the original approved card rendering');
 await page.getByRole('group',{name:'Naslovna slika kartice'}).getByRole('button',{name:'Horizontalni rad'}).click();await expect(page.getByText('Horizontalni rad · 600 × 300 px',{exact:true})).toBeVisible();await page.getByRole('combobox',{name:'Kadar ovog rada'}).selectOption('contain');image=await getImage();assert(Math.abs(image.height-365)<.001);assert(Math.abs(image.width-730)<.001);checks.push('Landscape artwork uses its actual aspect ratio without stretching');
 await page.screenshot({path:path.join(out,'desktop.png')});
 await page.getByRole('button',{name:'Tamna tema'}).click();await expect(page.locator('[data-theme="dark"]')).toBeVisible();await toggle.hover();assert.equal(await toggle.evaluate(el=>getComputedStyle(el).boxShadow),'none');checks.push('Dark theme also keeps plain switches');
 await page.setViewportSize({width:390,height:844});await page.getByRole('group',{name:'Podešavanja kadra rada'}).scrollIntoViewIfNeeded();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(out,'mobile.png')});checks.push('Mobile framing controls fit the viewport');
 for(const width of [1440,390])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height:950});await page.getByRole('button',{name:theme==='dark'?'Tamna tema':'Svijetla tema',exact:true}).click();
   const open=page.getByRole('button',{name:'Uvećaj QR kod',exact:true}).last();await open.click();const dialog=page.getByRole('dialog',{name:'Skeniraj QR kod'});await expect(dialog).toBeVisible();
   const qr=dialog.getByRole('img',{name:'QR kod za profil umjetnika'});const raw=await sharp(await qr.screenshot()).ensureAlpha().raw().toBuffer({resolveWithObject:true});
   const decoded=require('jsqr')(new Uint8ClampedArray(raw.data),raw.info.width,raw.info.height,{inversionAttempts:'dontInvert'});assert.equal(decoded?.data,'https://art-board360-platforma-web.vercel.app/umjetnik/ivona-medenica');
   const bounds=await dialog.boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width);await page.screenshot({path:path.join(out,`qr-scan-${width}-${theme}.png`)});
   await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(open).toBeFocused();
 }
 checks.push('Real enlarged QR screenshots decode to the exact profile URL on desktop/mobile in both themes; Escape restores focus');
 await page.setViewportSize({width:1440,height:1050});
 await page.getByRole('navigation',{name:'Koraci vizit karte'}).getByRole('button',{name:/Šablon/}).click();
 const formats=page.getByRole('group',{name:'Format vizit karte'});
 await formats.getByRole('button',{name:'Izduženi · 90 × 50 mm',exact:true}).click();
 await expect(formats.getByRole('button',{name:/Izduženi/})).toHaveAttribute('aria-pressed','true');
 assert.equal(await frame.locator('svg').first().getAttribute('viewBox'),'30 30 900 500');
 for(const template of ['Basic','ArtBoard','Classic','No Cover','Portret']){
   await page.getByRole('group',{name:'Šablon vizit karte'}).getByRole('button',{name:template,exact:true}).click();
   assert.equal(await frame.locator('svg').first().getAttribute('viewBox'),'30 30 900 500');
 }
 await page.getByRole('group',{name:'Šablon vizit karte'}).getByRole('button',{name:'No Cover',exact:true}).click();
 await page.getByRole('button',{name:'Profilna',exact:true}).click();
 assert.equal(await frame.locator('svg').first().getAttribute('viewBox'),'30 30 900 500');
 await page.getByRole('button',{name:'Sačuvaj draft',exact:true}).last().click();
 await expect.poll(()=>page.evaluate(()=>window.__calls.filter(c=>c.path==='/draft').length)).toBe(1);
 assert.equal(await page.evaluate(()=>window.__calls.find(c=>c.path==='/draft').body.config.format),'wide');
 await page.reload();
 assert.equal(await frame.locator('svg').first().getAttribute('viewBox'),'30 30 900 500');
 await page.getByRole('navigation',{name:'Koraci vizit karte'}).getByRole('button',{name:/Pregled/}).click();
 await page.getByRole('button',{name:'Bleed i linija reza',exact:true}).click();
 const proof=page.getByRole('main').getByRole('img',{name:'Prednja strana vizit karte',exact:true});
 assert.equal(await proof.locator('svg').first().getAttribute('viewBox'),'0 0 960 560');
 assert.equal(await proof.evaluate(el=>getComputedStyle(el.parentElement.parentElement).aspectRatio),'96 / 56');
 await page.screenshot({path:path.join(out,'wide-desktop.png')});
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:path.join(out,'wide-mobile.png')});
 checks.push('All templates support wide format; selection survives save/reload and changes proof dimensions without mobile overflow');
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:checks.length,checks,errors},null,2));
}catch(error){console.error(error);process.exitCode=1}finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}})();
