// Synthetic browser qualification; no database, provider or real account access.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {build}=require('esbuild'),{chromium}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/artist-tutorials');
const checks=[],mediaRequests=[],errors=[];let browser;
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 await build({stdin:{resolveDir:root,loader:'tsx',contents:`
 import React from 'react';import{createRoot}from'react-dom/client';
 import{ArtistDashboardTutorials,ArtistTutorialPrompt}from'./apps/web/components/artist-dashboard-tutorials';
 import{useTutorialProgress}from'./apps/web/lib/use-tutorial-progress';
 import dashboard from './apps/web/components/artist-dashboard.module.css';
 function App({artistId}){const p=useTutorialProgress(artistId);const[open,setOpen]=React.useState(false);return <div className={dashboard.root} data-theme="light" style={{padding:24}}><button onClick={()=>setOpen(v=>!v)}>Toggle tutorials</button><div data-progress>{p.ready?p.watched.length:'loading'}</div>{p.ready&&p.remaining>0&&<ArtistTutorialPrompt remaining={p.remaining} onOpen={()=>setOpen(true)}/>}<button onClick={()=>document.querySelector('[data-theme]').dataset.theme='dark'}>Dark</button>{open&&<ArtistDashboardTutorials watched={p.watched} markWatched={p.markWatched} storageAvailable={p.storageAvailable}/>}</div>}
 const r=createRoot(document.getElementById('root'));window.renderArtist=id=>r.render(<React.StrictMode><App artistId={id}/></React.StrictMode>);window.renderArtist('demo-a');
 `},outfile:path.join(out,'app.js'),bundle:true,platform:'browser',format:'iife',jsx:'automatic',tsconfig:path.join(root,'apps/web/tsconfig.json'),loader:{'.woff2':'file'},define:{'process.env.NODE_ENV':'"development"'},logLevel:'silent'});
 browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.hostname!=='tutorials.local')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>body{margin:0}button{font:inherit}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>'});
  const file=u.pathname.startsWith('/tutorials/')?path.join(root,'apps/web/public',u.pathname):path.join(out,path.basename(u.pathname));
  if(!fs.existsSync(file))return route.fulfill({status:404});
  const ext=path.extname(file),contentType={'.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.woff2':'font/woff2','.mp4':'video/mp4'}[ext];
  if(ext==='.mp4'){
   mediaRequests.push(u.pathname);const body=fs.readFileSync(file),range=route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
   if(range){const start=Number(range[1]),end=Math.min(range[2]?Number(range[2]):body.length-1,body.length-1);return route.fulfill({status:206,contentType,headers:{'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${body.length}`},body:body.subarray(start,end+1)});}
  }
  return route.fulfill({contentType,body:fs.readFileSync(file)});
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://tutorials.local/');await page.waitForFunction(()=>document.querySelector('[data-progress]')?.textContent==='0');
 await page.getByRole('button',{name:/Pogledaj tutorijale/}).click();await page.getByRole('heading',{name:'Profil, radovi i kolekcije',exact:true,level:2}).waitFor();
 assert.equal(await page.locator('video').count(),1);assert.equal(await page.locator('video').getAttribute('preload'),'none');assert.equal(await page.locator('video').getAttribute('playsinline'),'');assert.equal(mediaRequests.length,0);checks.push('Opening tab does not download MP4s; inline native player survives StrictMode');
 await page.getByRole('button',{name:'Označi kao pogledano',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='1');
 await page.reload();await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='1');checks.push('Per-account watched state survives reload');
 await page.evaluate(()=>window.renderArtist('demo-b'));await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='0');
 await page.evaluate(()=>window.renderArtist('demo-a'));await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='1');checks.push('Different artist IDs do not share watched state');
 await page.getByRole('button',{name:/Pogledaj tutorijale/}).click();
 const generator=page.getByRole('button',{name:'Pogledaj tutorijal: Generator promotivnih materijala',exact:true});await generator.click();
 await page.waitForFunction(()=>{const v=document.querySelector('video');return v.duration>0&&!v.paused},{timeout:30000});
 assert(mediaRequests.every(url=>url==='/tutorials/v1/generator.mp4'));checks.push('User click plays only the selected actual MP4');
 await page.evaluate(()=>{const v=document.querySelector('video');v.currentTime=v.duration-0.3;});
 await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='2');checks.push('Actual ended event marks a tutorial watched');
 await page.getByRole('button',{name:'Označi kao nepogledano',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='1');checks.push('Manual unmark is reversible');
 await page.getByRole('button',{name:'Dark',exact:true}).click();await page.screenshot({path:path.join(out,'dark-desktop.png'),fullPage:true});
 for(const width of [390,320]){await page.setViewportSize({width,height:844});await page.screenshot({path:path.join(out,`mobile-${width}.png`),fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}checks.push('Dark, 390px and 320px layouts fit without horizontal overflow');
 await page.getByRole('button',{name:'Toggle tutorials',exact:true}).click();assert.equal(await page.locator('video').count(),0);checks.push('Leaving tab unmounts the media player');
 await page.evaluate(()=>localStorage.setItem('artboard:tutorials:v1:demo-a','{invalid'));await page.reload();await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='0');checks.push('Corrupt storage safely resets progress');
 await page.evaluate(()=>{localStorage.setItem('artboard:tutorials:v1:demo-a',JSON.stringify(['profile-v1','portfolio-start-v1','portfolio-export-v1','generator-v1','unknown']));});await page.reload();await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='4');assert.equal(await page.getByRole('button',{name:/Pogledaj tutorijale/}).count(),0);checks.push('Unknown IDs ignored; reminder disappears after all four videos');
 await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('Blocked','SecurityError')}}));await page.reload();await page.waitForFunction(()=>document.querySelector('[data-progress]').textContent==='0');await page.getByRole('button',{name:/Pogledaj tutorijale/}).click();await page.getByText(/Pregledač trenutno ne dozvoljava/).waitFor();checks.push('Blocked storage does not prevent viewing tutorials');
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors,mediaRequests},null,2));console.log(JSON.stringify({passed:checks.length,checks,errors},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});
