// Real Next production streaming/navigation, synthetic local auth API; no DB, bank or mail.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {chromium,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/ui-loading-navigation'),dir=path.join(out,'harness'),base='http://localhost:3148';
const checks=[],errors=[];let api,server,browser,sessionDelay=0;
const write=(file,content)=>{const p=path.join(dir,file);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,content);};
(async()=>{
  api=http.createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/auth/artist/me'){
      if(sessionDelay)await new Promise(r=>setTimeout(r,sessionDelay));
      res.end(JSON.stringify({user:{id:'synthetic-loader-session',artistSlug:'loading-fixture',artistName:'Loader test',email:'loader@example.invalid'}}));
    }else if(req.url==='/artists/loading-fixture')res.end(JSON.stringify({profileImageUrl:null,profileThumbnailUrl:null}));
    else{res.statusCode=404;res.end(JSON.stringify({message:'Not a test endpoint'}));}
  });
  await new Promise(r=>api.listen(0,'127.0.0.1',r));
  write('package.json',JSON.stringify({private:true}));
  write('next.config.js',`const path=require('path');module.exports={reactStrictMode:true,devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=path.resolve(__dirname,'../../../apps/web');return c}}`);
  write('postcss.config.mjs',`export default{plugins:{'@tailwindcss/postcss':{}}}`);
  write('tsconfig.json',JSON.stringify({compilerOptions:{target:'ES2022',lib:['DOM','ES2022'],jsx:'preserve',module:'ESNext',moduleResolution:'Bundler',esModuleInterop:true,resolveJsonModule:true,skipLibCheck:true,strict:true,baseUrl:'../../..',paths:{'@/*':['apps/web/*']}},include:['next-env.d.ts','app/**/*.tsx','.next/types/**/*.ts'],exclude:['node_modules']}));
  const layout=fs.readFileSync(path.join(root,'apps/web/app/layout.tsx'),'utf8')
    .replaceAll('"./fonts/','"../../../../apps/web/app/fonts/')
    .replace('import "./globals.css";','import "@/app/globals.css";')
    .replace('import "./artboard/typography.css";','import "@/app/artboard/typography.css";')
    .replace('import "./artboard/ui.css";','import "@/app/artboard/ui.css";');
  write('app/layout.tsx',layout);
  write('app/loading.tsx',`export{default}from'@/app/loading';`);
  write('app/pretplata/loading.tsx',`export{default}from'@/app/pretplata/loading';`);
  write('app/qr-vizit-karta/loading.tsx',`export{default}from'@/app/qr-vizit-karta/loading';`);
  write('app/loading-test/page.tsx',`import Link from'@/components/ui-link';import{NavigationButton}from'@/components/navigation-button';import{SiteCtaButton}from'@/components/site-cta-button';import{PortfolioBuilderLanding}from'@/components/portfolio-builder-landing';export default function Page(){return <div style={{padding:30}}><h1>Spremna stranica</h1><Link prefetch={false} href="/loading-test/slow">Globalna stranica</Link><br/><Link prefetch={false} href="/qr-vizit-karta">QR editor</Link><br/><Link prefetch={false} href="/pretplata/placanje">Plaćanje</Link><br/><Link prefetch={false} href="/loading-test/redirect">Preusmjeravanje</Link><br/><Link href="#details">Detalji</Link><p id="details">Detalji stranice</p><NavigationButton href="/loading-test/slow">Navigation button</NavigationButton><SiteCtaButton href="/loading-test/slow" label="CTA button"/><SiteCtaButton asLink href="/loading-test/slow" label="CTA link"/><PortfolioBuilderLanding isArtistLoggedIn={true}/><Link download href="/fixture.txt">Preuzmi</Link></div>}`);
  for(const [route,label]of[['loading-test/slow','Sadržaj je spreman'],['qr-vizit-karta','QR sadržaj je spreman'],['pretplata/placanje','Podaci plaćanja su spremni'],['portfolio-builder/new','Novi portfolio je spreman'],['portfolio-builder/from-profile','Portfolio iz profila je spreman']])write('app/'+route+'/page.tsx',`import{connection}from'next/server';export default async function Page(){await connection();await new Promise(r=>setTimeout(r,2000));return <h1>${label}</h1>}`);
  write('app/loading-test/redirect/page.tsx',`import{connection}from'next/server';import{redirect}from'next/navigation';export default async function Page(){await connection();await new Promise(r=>setTimeout(r,1200));redirect('/loading-test?returned=1');}`);
  write('app/failure/error.tsx',`'use client';export default function Error({reset}:{reset:()=>void}){return <section role="alert"><h1>Test error recovery</h1><button onClick={reset}>Retry</button></section>}`);
  write('app/failure/page.tsx',`import{connection}from'next/server';export default async function Page(){await connection();await new Promise(r=>setTimeout(r,1400));throw new Error('Synthetic navigation failure');}`);
  write('app/failure-entry/page.tsx',`import Link from'@/components/ui-link';export default function Page(){return <Link prefetch={false} href="/failure">Test failure</Link>}`);
  write('public/fixture.txt','Isolated download fixture');
  write('app/ignored-links/page.tsx',`'use client';import Link from'@/components/ui-link';export default function Page(){return <><h1>Link checks</h1><Link href="#details">Anchor</Link><p id="details">Details</p><Link download href="/fixture.txt">Download</Link><Link prefetch={false} href="/loading-test/slow" onNavigate={event=>event.preventDefault()}>Canceled</Link><Link prefetch={false} target="_blank" href="/loading-test/slow">New tab</Link></>}`);
  fs.cpSync(path.join(root,'apps/web/public/artboard-logo'),path.join(dir,'public/artboard-logo'),{recursive:true});
  const env={...Object.fromEntries(Object.entries(process.env).filter(([key])=>/^(path|systemroot|temp|tmp|localappdata|appdata|userprofile|comspec|pathext)$/i.test(key))),NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',INTERNAL_API_BASE_URL:`http://127.0.0.1:${api.address().port}`};
  if(!process.argv.includes('--reuse-build'))execFileSync(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'build','--webpack'],{cwd:dir,env,stdio:['ignore',fs.openSync(path.join(out,'build.log'),'w'),fs.openSync(path.join(out,'build.err.log'),'w')]});
  server=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'start','-p','3148'],{cwd:dir,env,stdio:['ignore',fs.openSync(path.join(out,'server.log'),'w'),fs.openSync(path.join(out,'server.err.log'),'w')]});
  let ready=false;for(let n=0;n<90;n++){try{if((await fetch(base+'/loading-test')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}assert(ready,'Isolated Next server starts');
  browser=await chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:900}});
  await context.route('**/favicon.ico',route=>route.fulfill({status:204}));
  await context.route('https://cdn.prod.website-files.com/**',route=>route.fulfill({status:204}));
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  // The real root layout must send loader HTML before the remote session resolves.
  sessionDelay=2400;
  await context.addCookies([{name:'artboard_artist_session',value:'synthetic-loader-session',domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  const started=Date.now();
  const response=await fetch(base+'/loading-test',{headers:{Cookie:'artboard_artist_session=synthetic-loader-session','User-Agent':'Mozilla/5.0 Chrome/130.0.0.0'}});
  const reader=response.body.getReader();let first='',found=false;
  while(!found){const chunk=await reader.read();if(chunk.done)break;first+=Buffer.from(chunk.value).toString();found=first.includes('data-ui-loading-fallback');}
  assert(found,'Root loader is included in streamed server HTML');assert(Date.now()-started<2100,'Loader arrives before the 2.4s session response');
  while(!(await reader.read()).done){}checks.push('Root streams visible loader before slow session/API data');
  await page.goto(base+'/loading-test',{waitUntil:'commit'});
  await expect(page.getByRole('status').filter({hasText:'Pripremamo stranicu'})).toBeVisible();
  await expect(page.locator('[data-ui-loading-artwork]')).toHaveCount(0);
  await page.screenshot({path:path.join(out,'initial-session-loading.png')});
  await expect(page.getByRole('heading',{name:'Spremna stranica',exact:true})).toBeVisible();
  await expect(page.locator('[data-ui-loader="fullscreen"]')).toHaveCount(0);
  sessionDelay=0;checks.push('Initial session loader resolves without a stuck overlay');
  for(const [link,heading]of[['Globalna stranica','Sadržaj je spreman'],['QR editor','QR sadržaj je spreman'],['Plaćanje','Podaci plaćanja su spremni']]){
    await page.goto(base+'/loading-test');await page.getByRole('link',{name:link,exact:true}).click();
    await expect(page.getByRole('status').filter({hasText:/Učitavamo stranicu|Pripremamo/}).first()).toBeVisible();
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(page.locator('dialog[open]')).toHaveCount(0);assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
    await page.goBack();await expect(page.getByRole('heading',{name:'Spremna stranica',exact:true})).toBeVisible();
    checks.push(`${link}: real client navigation, fallback, completion, Back and scroll cleanup`);
  }
  for(const width of [390,768]){
    await page.setViewportSize({width,height:844});
    for(const [role,name,heading]of [['button','Navigation button','Sadr\u017eaj je spreman'],['button','CTA button','Sadr\u017eaj je spreman'],['link','CTA link','Sadr\u017eaj je spreman'],['button',/Bez ArtBoard profila/,'Novi portfolio je spreman'],['button',/Imam ArtBoard profil/,'Portfolio iz profila je spreman']]){
      await page.goto(base+'/loading-test');
      await page.getByRole(role,{name,exact:typeof name==='string'}).click();
      await expect(page.locator('[data-ui-loader="fullscreen"]').first()).toBeVisible();
      await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
    }
    checks.push(width+'px: navigation button, CTA button/link and both Portfolio entry paths show loaders and clean up');
  }
  await page.goto(base+'/loading-test');
  await page.getByRole('link',{name:'Preusmjeravanje',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Učitavamo stranicu'})).toBeVisible();
  await expect(page).toHaveURL(base+'/loading-test?returned=1');
  await expect(page.locator('dialog[open]')).toHaveCount(0);checks.push('Server redirect clears loader without blocking the destination');
  await page.goto(base+'/ignored-links');
  await page.getByRole('link',{name:'Anchor',exact:true}).click();
  await expect(page).toHaveURL(base+'/ignored-links#details');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.getByRole('link',{name:'Canceled',exact:true}).click();
  await expect(page).toHaveURL(base+'/ignored-links#details');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download',exact:true}).click()]);
  assert.equal(download.suggestedFilename(),'fixture.txt');await expect(page.locator('dialog[open]')).toHaveCount(0);
  const [popup]=await Promise.all([page.waitForEvent('popup'),page.getByRole('link',{name:'New tab',exact:true}).click()]);
  await expect(page.locator('dialog[open]')).toHaveCount(0);await popup.close();
  checks.push('Hash anchors, canceled navigation, downloads and new tabs never block the original page');
  await page.goto(base+'/failure-entry');
  // Next intentionally reports this synthetic server error; all other browser errors remain failures.
  const expectedError=e=>{if(e.message.includes('An error occurred in the Server Components render'))errors.splice(errors.lastIndexOf(e.message),1);};
  page.on('pageerror',expectedError);
  await page.getByRole('link',{name:'Test failure',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Učitavamo stranicu'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Test error recovery',exact:true})).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeEnabled();
  page.off('pageerror',expectedError);checks.push('A failed server navigation removes the loader and leaves error recovery accessible');
  const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await noJs.addCookies([{name:'artboard_artist_session',value:'synthetic-loader-session',domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  sessionDelay=2400;const initial=await noJs.newPage();await initial.goto(base+'/loading-test',{waitUntil:'commit'});
  await expect(initial.locator('[data-ui-loading-fallback]').first()).toBeVisible();
  await initial.screenshot({path:path.join(out,'initial-mobile-no-javascript.png')});await noJs.close();checks.push('Real initial mobile response has visible fallback even before JavaScript');
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,errors,screenshots:out}));
})().catch(e=>{fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.stack,checks,errors},null,2));console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();server?.kill();if(api)await new Promise(r=>api.close(r));});
