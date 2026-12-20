// Mount the real React editor with intercepted APIs and synthetic artwork only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),esbuild=require('esbuild');
const sharp=require('sharp');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/promotion-svg-editor'+(process.env.SVG_EDITOR_TEMPLATE?'-'+process.env.SVG_EDITOR_TEMPLATE:''));fs.mkdirSync(out,{recursive:true});
const uri=body=>'data:image/png;base64,'+body.toString('base64');
(async()=>{
  const image=await sharp({create:{width:600,height:400,channels:3,background:'#2478ae'}}).png().toBuffer();
  const second=await sharp({create:{width:400,height:600,channels:3,background:'#db7743'}}).png().toBuffer();
  const config={artworkIds:['art','second'],template:0,version:0,color:'light',language:'ME',name:'Ivona Medenica',instagram:'@artboard',title:null,description:'',signature:'instagram'};
  if(process.env.SVG_EDITOR_TEMPLATE)Object.assign(config,{template:Number(process.env.SVG_EDITOR_TEMPLATE),publicationTitle:'Serija radova',collectionTitle:'Kolekcija',...(Number(process.env.SVG_EDITOR_TEMPLATE)===9?{artworkIds:['art']}:{})});
  if(process.env.SVG_EDITOR_VERSION)config.version=Number(process.env.SVG_EDITOR_VERSION);
  if(config.template===7){config.artworkIds=['art'];config.artworkEdits=[{artworkId:'art',crop:{fit:'contain',zoom:1,x:45,y:7}}];}
  if(config.template===7&&process.env.SVG_EDITOR_FIT)config.artworkEdits[0].crop={...config.artworkEdits[0].crop,fit:process.env.SVG_EDITOR_FIT,fitVersion:1};
  const initial={source:{name:config.name,avatar:uri(second),form:'f',profileUrl:'https://example.invalid/test',shortUrl:'example.invalid/test',year:2026,works:[{id:'art',title:'Plavi rad',imageUrl:uri(image)},{id:'second',title:'Narandžasti rad',imageUrl:uri(second)}]},theme:'light',draft:{config,revision:0,savedAt:null},usage:{plan:'PREMIUM',limit:10,used:0,reserved:0,purchased:0,remaining:10,periodStart:null,periodEnd:null},available:true,renderers:{svgClassic:true,svg:true,chromium:false},history:{items:[],total:0,page:1,totalPages:0}};
  if(config.template===3){for(let i=2;i<9;i++)initial.source.works.push({id:'art-'+i,title:'Rad '+i,imageUrl:uri(i%2?image:second)});config.artworkIds=initial.source.works.slice(0,config.version===2?5:9).map(w=>w.id);}
  require('ts-node').register({project:path.join(root,'apps/api/tsconfig.json'),transpileOnly:true});
  const {generateSvgPromotion}=require('../../api/src/modules/promotions/promotion-svg.generator');
  const {qrBundle}=require('../../api/src/modules/qr-cards/qr-card.zip');
  const {selected,contentKey,rendererVersionFor,graphicSvg,catalog}=require('@artboard/promotion-renderer');
  let latest=null,bundle=null,thumbnail=null;
  await esbuild.build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{PromotionEditor}from'./apps/web/components/promotion-editor';createRoot(document.getElementById('root')).render(<PromotionEditor initial={${JSON.stringify(initial)}}/>);`,resolveDir:root,loader:'tsx'},outfile:path.join(out,'editor.js'),bundle:true,alias:{'@artboard/promotion-renderer':path.join(root,'packages/promotion-renderer')},platform:'browser',format:'iife',jsx:'automatic',external:['/generator-fonts/*'],tsconfig:path.join(root,'apps/web/tsconfig.json'),define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},logLevel:'silent'});
  const fonts=[[400,'Regular'],[500,'Medium'],[600,'SemiBold'],[700,'Bold'],[800,'Black']].map(([weight,cut])=>`@font-face{font-family:Alcyone;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root,'apps/web/app/fonts/Alcyone-'+cut+'.woff2')).toString('base64')});font-weight:${weight}}`).join('');
  const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${fonts}*{box-sizing:border-box}body{margin:0;font-family:Alcyone,sans-serif}button,input,select{font-family:inherit}</style><link rel="stylesheet" href="/editor.css"></head><body><div id="root"></div><script src="/editor.js"></script></body></html>`;
  const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true}),requests=[],errors=[];
  try{
    const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.hostname!=='native-promotion.test')return route.abort();
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
      if(url.pathname==='/editor.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(out,'editor.js'))});
      if(url.pathname==='/editor.css')return route.fulfill({contentType:'text/css',body:fs.readFileSync(path.join(out,'editor.css'))});
      if(url.pathname.startsWith('/generator-fonts/'))return route.fulfill({contentType:url.pathname.endsWith('.ttf')?'font/ttf':'font/woff2',body:fs.readFileSync(path.join(root,'apps/web/public/generator-fonts',path.basename(url.pathname)))});
      if(url.pathname.startsWith('/api/')){
        requests.push({path:url.pathname,method:request.method(),body:request.postDataJSON()});
        if(request.method()==='POST'&&url.pathname==='/api/artist/promotions/generations'){
          const {config}=request.postDataJSON(),files=[];
          await generateSvgPromotion({config,source:initial.source,rendererVersion:rendererVersionFor(config,initial.source)},async(body,i)=>files.push({name:`slide-${i+1}.png`,body}));
          bundle=files.length===1?files[0].body:qrBundle(files);thumbnail=files[0].body;latest={id:'native-fixture',status:'READY',versionNumber:1,config,contentKey:contentKey(config,initial.source),design:selected(config),createdAt:new Date().toISOString(),completedAt:new Date().toISOString(),errorCode:null,downloadCount:0};
          return route.fulfill({contentType:'application/json',body:JSON.stringify(latest)});
        }
        if(url.pathname==='/api/artist/promotions/generations/native-fixture/download/bundle')return route.fulfill({contentType:'application/zip',body:bundle});
        if(url.pathname==='/api/artist/promotions/generations/native-fixture/download/thumbnail')return route.fulfill({contentType:'image/png',body:thumbnail});
        if(latest)return route.fulfill({contentType:'application/json',body:JSON.stringify({...initial,usage:{...initial.usage,used:1,remaining:9},history:{items:[latest],total:1,page:1,totalPages:1}})});
        return route.fulfill({contentType:'application/json',body:JSON.stringify(initial)});
      }
      if(url.pathname.startsWith('/artboard-logo/')){
        const file=path.join(root,'apps/web/public/artboard-logo',path.basename(url.pathname));
        if(fs.existsSync(file))return route.fulfill({contentType:'image/svg+xml',body:fs.readFileSync(file)});
      }
      return route.fulfill({status:404,body:'Fixture asset not found'});
    });
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    await page.goto('https://native-promotion.test/',{waitUntil:'domcontentloaded',timeout:90000});
    const stage=page.locator('[data-ab="promo-swipe"] [data-promotion-svg]');await stage.waitFor();
    if(config.template===7){
      const expected=process.env.SVG_EDITOR_FIT||'cover';
      await page.waitForFunction(fit=>document.querySelector('[data-ab="promo-swipe"] [data-promotion-crop-space="frame"]')?.getAttribute('data-promotion-crop-settings')?.includes(`"fit":"${fit}"`),expected);
      assert.equal(requests.length,0,'Initial default must be applied without a dropdown interaction or a server write');
      await page.screenshot({path:path.join(out,'initial-fit.png')});
    }
    if(config.template===0)await page.waitForFunction(()=>document.querySelector('[data-ab="promo-swipe"] image[data-promotion-work]')?.getAttribute('preserveAspectRatio')==='none');
    await page.locator('[data-ab-step]').nth(2).click();
    const name=page.locator('input').filter({visible:true});
    const names=await name.evaluateAll(nodes=>nodes.map(node=>({value:node.value,type:node.type,placeholder:node.placeholder})));
    const inputIndex=names.findIndex(input=>input.value===config.name);assert(inputIndex>=0,'Name field not found');
    await name.nth(inputIndex).fill('Nadežda Bojana Babović');if(![7,9].includes(config.template))await page.waitForFunction(()=>document.querySelector('[data-ab="promo-swipe"] [data-promotion-svg]')?.textContent.toLocaleLowerCase().includes('babović'));
    if(config.template===7){
      const fit=page.getByRole('combobox',{name:'Kadar ovog rada'});assert.equal(await fit.inputValue(),process.env.SVG_EDITOR_FIT||'cover');
      assert.deepEqual(await fit.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),['layout','contain','cover']);
      await page.getByRole('button',{name:'Vrati podešavanja ovog rada'}).click();
      assert.equal(await fit.inputValue(),'cover','New/reset artwork defaults to cover');
      await fit.selectOption('layout');
      await page.waitForFunction(()=>!document.querySelector('[data-ab="promo-swipe"] [data-promotion-crop-space="frame"]'));
      assert(await page.getByRole('slider',{name:'Uvećanje rada',exact:true}).isDisabled());
      await fit.selectOption('contain');
      await page.waitForFunction(()=>document.querySelector('[data-ab="promo-swipe"] [data-promotion-crop-space="frame"]')?.getAttribute('data-promotion-crop-settings')?.includes('contain'));
      await fit.selectOption('cover');
      await page.waitForFunction(()=>document.querySelector('[data-ab="promo-swipe"] [data-promotion-crop-space="frame"]')?.getAttribute('data-promotion-crop-settings')?.includes('cover'));
    }
    // Crop changes update the same SVG synchronously, without asking any API.
    const range=page.locator('input[type="range"]').first();await range.fill('1.7');
    await range.dispatchEvent('input');await range.dispatchEvent('change');
    assert.equal(requests.length,0,'Editing must not request a server preview');
    if(catalog.templates[config.template].vers[config.version].slice(1).every(Boolean)){
    await page.getByRole('button',{name:/^Tamna Tamna/}).click();
    await page.waitForFunction(code=>document.querySelector('[data-ab="promo-swipe"] [data-promotion-svg]')?.getAttribute('data-promotion-svg')===code,selected({...config,color:'dark'}).code);
    await page.getByRole('button',{name:/^Svijetla Svijetla/}).click();
    await page.waitForFunction(code=>document.querySelector('[data-ab="promo-swipe"] [data-promotion-svg]')?.getAttribute('data-promotion-svg')===code,selected({...config,color:'light'}).code);
    }
    if(config.template===9&&config.version===0){
      await page.getByRole('button',{name:'Sljedeći slajd'}).click();await page.getByRole('button',{name:'Sljedeći slajd'}).click();
      const index=await page.locator('input').evaluateAll(nodes=>nodes.findIndex(node=>node.value==='Plavi rad'));
      assert(index>=0);const title=page.locator('input').nth(index),started=Date.now();
      await title.fill('');await title.pressSequentially('Veliki neki rad sto ispituje brzo kucanje i prelamanje',{delay:8});
      await page.waitForFunction(()=>document.querySelector('[data-ab="promo-swipe"] [data-promotion-svg]')?.textContent.includes('Veliki neki'));
      await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,25)));
      fs.writeFileSync(path.join(out,'typing.json'),JSON.stringify({elapsedMs:Date.now()-started,responsive:true}));
    }
    if(config.template===1&&config.version===0){
      const index=await page.locator('input').evaluateAll(nodes=>nodes.findIndex(node=>node.value==='Plavi rad'));assert(index>=0);
      await page.locator('input').nth(index).fill('Dugacki tekst radaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
      await page.waitForFunction(()=>document.querySelector('[data-ab="promo-swipe"] svg')?.textContent.includes('Dugacki tekst'));
    }
    const conflicting=await page.evaluate(()=>{const seen=new Map(),conflicts=[];for(const node of document.querySelectorAll('defs [id]')){const prior=seen.get(node.id);if(prior&&prior!==node.outerHTML)conflicts.push(node.id);seen.set(node.id,node.outerHTML);}return conflicts;});assert.deepEqual(conflicting,[],'Different SVG scenes must never share conflicting fragment IDs');
    await page.screenshot({path:path.join(out,'desktop.png'),fullPage:true});
    await page.locator('[data-ab-step]').nth(3).click();
    let expectedName='Nade\u017eda Bojana Babovi\u0107';
    if(process.env.SVG_EDITOR_NATIVE_TEXT==='true'){
      await page.locator('[data-ab-step]').nth(2).click();
      const nameInput=page.locator('input').filter({visible:true}).nth(inputIndex);
      await nameInput.fill('Artist \u{1f642}');
      await page.locator('[data-ab-step]').nth(3).click();
      await page.getByRole('button',{name:/^Generi\u0161i objavu$/i}).click();
      await page.getByText(/Ime na objavi: ukloni emoji/).first().waitFor();
      assert.equal(requests.filter(r=>r.method==='POST'&&r.path==='/api/artist/promotions/generations').length,0,'Invalid text must never enqueue');
      await page.locator('[data-ab-step]').nth(2).click();
      expectedName='\u0402\u0443\u0440\u043e \u0409\u0438\u0459\u0430\u043d\u0430';
      await page.locator('input').filter({visible:true}).nth(inputIndex).fill(expectedName);
      await page.waitForFunction(value=>document.querySelector('[data-ab="promo-swipe"] svg')?.textContent.includes(value),expectedName);
      await page.evaluate(()=>document.fonts.ready);
      assert(await page.evaluate(()=>document.fonts.check('700 24px "ArtBoard Cyrillic"','\u0409\u0459')));
      await page.screenshot({path:path.join(out,'cyrillic-preview.png'),fullPage:true});
      await page.locator('[data-ab-step]').nth(3).click();
    }
    const downloadPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:/^Generiši objavu$/i}).click();
    const download=await downloadPromise;await download.saveAs(path.join(out,'generated-classic.zip'));
    const generation=requests.filter(r=>r.method==='POST'&&r.path==='/api/artist/promotions/generations');assert.equal(generation.length,1);assert.equal(generation[0].body.config.name,expectedName);
    const sizes=Object.fromEntries([...initial.source.works.map(w=>[w.id,{src:w.imageUrl,width:w.imageUrl===uri(image)?600:400,height:w.imageUrl===uri(image)?400:600}]),['$avatar',{src:initial.source.avatar,width:400,height:600}]]);
    const currentSlide=Number((await page.locator('[data-ab="promo-swipe"]').getAttribute('aria-label')).match(/slajda (\d+)/)[1])-1;
    const expected=graphicSvg({config:generation[0].body.config,source:initial.source},currentSlide,sizes);
    const textRows=await page.evaluate(expected=>{const rows=node=>[...node.querySelectorAll('text')].map(t=>[t.textContent,...['x','y','font-size','font-weight','letter-spacing'].map(k=>t.getAttribute(k))]);return{actual:rows(document.querySelector('[data-ab="promo-swipe"] svg')),expected:rows(new DOMParser().parseFromString(expected,'image/svg+xml'))};},expected);
    assert.deepEqual(textRows.actual,textRows.expected,'The mounted preview must use exactly the export text lines/positions');
    const imageRows=await page.evaluate(expected=>{const rows=node=>[...node.querySelectorAll('g[data-promotion-image]')].map(g=>[g.getAttribute('data-promotion-image'),...['x','y','width','height','transform'].map(k=>g.querySelector('use,image')?.getAttribute(k))]);return{actual:rows(document.querySelector('[data-ab="promo-swipe"] svg')),expected:rows(new DOMParser().parseFromString(expected,'image/svg+xml'))};},expected);
    assert.deepEqual(imageRows.actual,imageRows.expected,'The mounted preview must use exactly the export image geometry');
    assert.equal((config.template===9?generation[0].body.config.panoramaCrop:generation[0].body.config.artworkEdits[0].crop).zoom,1.7);
    assert(fs.statSync(path.join(out,'generated-classic.zip')).size>1000);
    if(latest.design.slides===1){const info=await sharp(bundle).metadata();assert.deepEqual([info.format,info.width,info.height],['png',1080,1440]);}
    const repeatPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:/^Preuzmi ponovo · besplatno$/i}).first().click();await repeatPromise;
    assert.equal(requests.filter(r=>r.method==='POST'&&r.path==='/api/artist/promotions/generations').length,1,'Repeat download must reuse the saved output');
    await page.setViewportSize({width:390,height:844});
    await stage.waitFor();const bounds=await stage.boundingBox();assert(bounds.width>100&&bounds.width<=390);
    await page.screenshot({path:path.join(out,'mobile.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({passed:true,apiRequests:requests,errors,desktopAndMobile:true,nativeDownload:true},null,2));
    console.log(JSON.stringify({passed:true,apiRequests:requests.length,errors}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
