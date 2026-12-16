// Actual preview components + real server-generated isolated JPEGs. No database or bank.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {build}=require('esbuild'),{chromium,expect}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/portfolio-preview');
(async()=>{let browser,server;try{
 const premium=JSON.parse(fs.readFileSync(path.join(out,'watermarked.json'))),watermarked=JSON.parse(fs.readFileSync(path.join(out,'watermarked.json')));
 const bundle=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import {useState,useCallback} from 'react';import{createRoot}from'react-dom/client';import{PortfolioLivePdfPreview}from'./apps/web/components/portfolio-live-pdf-preview';import{PortfolioExportPdfPages}from'./apps/web/components/portfolio-export-pdf-pages';
 function App(){const[mode,setMode]=useState('premium'),[view,setView]=useState('live');window.__mode=mode;window.__setMode=setMode;const count=useCallback(n=>{window.__pages=n},[]);const p={id:'00000000-0000-4000-8000-000000000001',revision:1,template:'INSTITUTIONAL_MINIMAL',pageFormat:'A4',artworks:[{id:'00000000-0000-4000-8000-000000000002',title:mode,isSelected:true,orderIndex:0}],collections:[],collectionSchemaVersion:2};const draft={biography:mode,includeCv:true,cvSections:{version:1,education:[],experience:[],exhibitions:[],awards:[],certificates:[],publications:[],skills:'First line\\nSecond line',programs:''},documentSelection:{version:1,scope:'CV',sections:{cover:false,profile:false,featured:false,collections:false,artworks:false,cv:true,contact:false}}};return <><nav>{['premium','free','exhausted','expired'].map(m=><button key={m} onClick={()=>setMode(m)}>{m}</button>)}<button onClick={()=>setView(view==='live'?'export':'live')}>Change view</button></nav>{view==='live'?<PortfolioLivePdfPreview project={p} draft={draft} valid onPageCount={count}/>:<PortfolioExportPdfPages src='/screen-preview' revision={mode} onPageCount={count} labels={['Naslovna strana']}/>}</>};createRoot(document.getElementById('root')).render(<App/>);`},bundle:true,write:false,outdir:path.join(out,'bundle'),jsx:'automatic',format:'esm',tsconfig:path.join(root,'apps/web/tsconfig.json'),external:['pdfjs-dist'],logLevel:'error'});
 const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).contents,css=bundle.outputFiles.find(f=>f.path.endsWith('.css')).contents;
 server=http.createServer((req,res)=>{if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');res.end(js)}else if(req.url==='/app.css'){res.setHeader('Content-Type','text/css');res.end(css)}else{res.setHeader('Content-Type','text/html');res.end('<!DOCTYPE html><html><head><link rel="stylesheet" href="/app.css"><style>body{margin:24px;background:#f7f7f9;font:15px Arial}#root{max-width:480px;margin:auto}nav{margin-bottom:20px}img{max-width:100%}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>')}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1440,height:950}}),errors=[],requests=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('Browser error:',e.message)});
 let active=0,maxActive=0;const bodies=[];
 await page.route(/\/api\/portfolio-projects\/.*\/actions\/live-preview(?:\?.*)?$|\/screen-preview$/,async route=>{
  requests.push(route.request().url());const body=route.request().method()==='POST'?route.request().postDataJSON():null;
  if(body)bodies.push(body);const mode=body?.biography||await page.evaluate(()=>window.__mode);active++;maxActive=Math.max(maxActive,active);
  if(mode==='slow')await new Promise(r=>setTimeout(r,1800));
  if(mode==='error'){active--;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Test unavailable'})});}
  const data=mode==='many'?{...watermarked,pageCount:12,pages:Array(12).fill(watermarked.pages[0])}:['premium','slow'].includes(mode)?premium:watermarked;
  active--;await route.fulfill({status:200,contentType:'application/json',headers:{'X-Portfolio-Page-Count':String(data.pageCount),'X-Portfolio-Watermarked':String(data.watermarked),'Cache-Control':'no-store'},body:JSON.stringify(data)})});
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 for(const mode of ['premium','free','exhausted','expired','premium']){await page.getByRole('button',{name:mode,exact:true}).click();const image=page.getByRole('img',{name:'PDF strana 1 sa vodenim žigom',exact:true});await expect(image).toBeVisible();assert.equal(await image.getAttribute('src'),watermarked.pages[0].src);assert.equal(await page.locator('iframe').count(),0);assert.equal(await page.getByRole('link',{name:'Otvori cijeli PDF pregled'}).count(),0);await page.screenshot({path:path.join(out,`live-${mode}.png`)});}
 await page.getByRole('button',{name:'Change view'}).click();await expect(page.getByRole('img')).toBeVisible();assert.equal(await page.evaluate(()=>window.__pages),1);await page.screenshot({path:path.join(out,'export-premium.png')});
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Change view'}).click();await expect(page.getByRole('img')).toBeVisible();await page.screenshot({path:path.join(out,'live-mobile.png')});
 await page.evaluate(()=>window.__setMode('slow'));await expect.poll(()=>bodies.some(b=>b.biography==='slow')).toBe(true);
 await page.evaluate(()=>window.__setMode('free'));await page.waitForTimeout(2000);
 await expect(page.getByRole('img',{name:'PDF strana 1 sa vodenim žigom',exact:true})).toBeVisible();assert.equal(maxActive,1,'PDF renders are serialized');
 await page.evaluate(()=>window.__setMode('many'));await expect(page.getByRole('img')).toHaveCount(12);
 await expect(page.getByRole('img',{name:'PDF strana 12 sa vodenim žigom',exact:true})).toHaveAttribute('src',watermarked.pages[0].src);
 assert.equal(await page.locator('[class*="label"] span').filter({hasText:/CV/}).count(),12);
 await page.evaluate(()=>window.__setMode('error'));await expect(page.getByRole('alert')).toContainText('prethodni uspješan pregled');
 await expect(page.getByRole('img')).toHaveCount(12);
 assert(bodies.every(b=>b.cvSections.skills==='First line\nSecond line'&&b.artworks[0].title===b.biography));
 assert(!requests.some(url=>url.includes('preview-pdf')));assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:12,errors,requests:requests.length}));
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
