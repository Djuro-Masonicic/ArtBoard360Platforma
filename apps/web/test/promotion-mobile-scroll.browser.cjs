// Real Generator UI with synthetic data; no database/provider requests.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {build}=require('esbuild'),{chromium,webkit}=require('@playwright/test');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/promotion-mobile-scroll');
const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#6b819b"/></svg>');
const initial={theme:'light',available:true,renderers:{svg:true,svgClassic:true,chromium:false},source:{name:'Synthetic Artist',avatar:image,form:'NEUTRAL',profileUrl:'https://example.invalid/umjetnik/synthetic',shortUrl:'example.invalid/synthetic',qrPath:'M0 0h10v10H0z',qrView:'0 0 10 10',works:Array.from({length:4},(_,i)=>({id:'work-'+i,title:'Work '+i,imageUrl:image})),collections:[]},draft:{config:{artworkIds:['work-0','work-1','work-2'],template:6,version:0,color:'light',language:'ME',name:'Synthetic Artist',instagram:'@synthetic',title:'Synthetic title',description:'Synthetic description',signature:'logo'},revision:0,savedAt:null},usage:{plan:'PREMIUM',used:0,reserved:0,limit:10,remaining:10,purchased:0,periodStart:null,periodEnd:null},history:{items:[],total:0,page:1,totalPages:1}};
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const bundle=await build({stdin:{loader:'tsx',resolveDir:root,contents:`import{createRoot}from'react-dom/client';import{PromotionEditor}from'./apps/web/components/promotion-editor';let app;window.mountEditor=theme=>{app?.unmount();app=createRoot(document.getElementById('root'));app.render(<PromotionEditor initial={{...${JSON.stringify(initial)},theme}}/>)};window.mountEditor('light');`},bundle:true,write:false,outdir:out,external:['/generator-fonts/*'],logLevel:'error',jsx:'automatic',tsconfig:path.join(root,'apps/web/tsconfig.json'),define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated-services',setup(b){
  b.onResolve({filter:/^@artboard\/promotion-renderer$/},()=>({path:path.join(root,'packages/promotion-renderer/index.cjs')}));
  b.onResolve({filter:/services\/(promotions|artist-dashboard)$/},()=>({path:'services',namespace:'fixture'}));
  b.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'js',contents:`const fail=()=>{throw Error('Unexpected provider operation')};export const promotionRequest=fail,getAccountTheme=fail,saveAccountTheme=fail;`}));
 }}]});
 const styles=fs.readFileSync(path.join(root,'apps/web/app/globals.css'),'utf8')+'\n'+bundle.outputFiles.find(f=>f.path.endsWith('.css')).text;
 const script=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text,checks=[],errors=[];
 for(const [engineName,engine] of [['chrome',chromium],['webkit',webkit]]){
  const browser=await engine.launch({headless:true,...(engineName==='chrome'?{channel:'chrome'}:{})});
  try{
   const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>r.abort());
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+styles+'\nbody{margin:0}</style><div id="root"></div><div id="page-end" style="padding:16px">End of editor</div>');
   await page.addScriptTag({content:script});
   const preview=page.locator('[data-ab="promo-preview"]');await preview.waitFor();
   const cdp=engineName==='chrome'?await page.context().newCDPSession(page):null;
   const swipe=async(x,y,dx,dy)=>{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/10,y:y+dy*i/10}]});await page.waitForTimeout(20)}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(350);
   };
   for(const theme of ['light','dark']){
    await page.evaluate(t=>window.mountEditor(t),theme);await preview.waitFor();
    for(const width of [320,390,768]){
     await page.setViewportSize({width,height:844});
     for(let tab=0;tab<4;tab++){
      await page.locator('[data-ab-step]').nth(tab).click();await page.waitForTimeout(120);
      const geometry=await preview.evaluate(el=>({overflow:getComputedStyle(el).overflowY,height:el.clientHeight,content:el.scrollHeight}));
      if(cdp){
       await preview.evaluate(el=>{el.scrollTop=el.scrollHeight;scrollTo({top:el.getBoundingClientRect().top+scrollY+40,behavior:'instant'})});await page.waitForTimeout(100);
       const before=await page.evaluate(()=>scrollY);
       await swipe(Math.round(width/2),500,0,-260);
       const after=await page.evaluate(()=>scrollY);
       assert(after>before+80,`${theme} ${width} tab ${tab}: vertical finger gesture at preview boundary must advance page (${before} -> ${after}); ${JSON.stringify(geometry)}`);
      }
      assert.equal(geometry.overflow,'visible',`${engineName} ${theme} ${width} tab ${tab}: preview must be part of document scrolling`);
      assert(geometry.content<=geometry.height+2,'Preview content is not hidden in a separate scroll area');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal page overflow');
      await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      assert(await page.locator('#page-end').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1),'Document bottom remains reachable');
      checks.push({engine:engineName,theme,width,tab});
     }
    }
   }
   await page.setViewportSize({width:390,height:844});await page.locator('[data-ab-step]').nth(2).click();
   await page.locator('[data-ab="promo-swipe"]').evaluate(el=>{
    // Desktop WebKit exposes touch events but not a constructible Touch class.
    const dispatch=(type,touches,changedTouches)=>{const event=new Event(type,{bubbles:true});Object.defineProperties(event,{touches:{value:touches},changedTouches:{value:changedTouches}});el.dispatchEvent(event)};
    const start={clientX:250,clientY:250},end={clientX:100,clientY:252};
    dispatch('touchstart',[start],[start]);dispatch('touchend',[],[end]);
   });
   await page.waitForTimeout(100);assert.match(await page.locator('.promotion-slide-navigation [role="status"]').textContent(),/Slajd 2 /,'Horizontal slide swipe preserved');
   if(cdp){
    await page.locator('[data-ab="promo-swipe"]').evaluate(el=>scrollTo({top:el.getBoundingClientRect().top+scrollY+40,behavior:'instant'}));await page.waitForTimeout(100);
    const box=await page.locator('[data-ab="promo-swipe"]').boundingBox();
    await swipe(Math.min(270,box.x+box.width-20),Math.max(100,box.y+200),-130,0);
    assert.match(await page.locator('.promotion-slide-navigation [role="status"]').textContent(),/Slajd 3 /,'Native horizontal swipe preserved');
   }
   await page.setViewportSize({width:1440,height:1000});await page.waitForTimeout(100);
   assert.equal(await preview.evaluate(el=>getComputedStyle(el).overflowY),'auto','Desktop preview retains independent scrolling');
   if(await page.evaluate(()=>CSS.supports('overscroll-behavior-y','contain')))
    assert.equal(await preview.evaluate(el=>getComputedStyle(el).getPropertyValue('overscroll-behavior-y')),'contain','Desktop containment unchanged where supported');
   console.log(engineName+': mobile steps, both themes, slide navigation and desktop PASS');
  }finally{await browser.close()}
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({passed:checks.length,checks,errors},null,2));
 console.log(JSON.stringify({passed:checks.length,engines:['Chrome','WebKit'],nativeVerticalGestures:'Chrome CDP',horizontalSwipes:'PASS',desktop:'PASS',physicalIphone:'not tested'}));
})().catch(e=>{console.error(e);process.exitCode=1});
