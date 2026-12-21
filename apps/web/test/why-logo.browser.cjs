// Local WebKit/Chrome rendering only; no live website or provider requests.
// WebKit on Windows is a regression check, not physical iPhone acceptance.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {build}=require('esbuild'),{webkit,chromium}=require('@playwright/test'),sharp=require('sharp');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/why-logo');
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const bundle=await build({stdin:{loader:'tsx',resolveDir:root,contents:`import{createRoot}from'react-dom/client';import{ArtBoardWhySection}from'./apps/web/components/artboard-why-section';createRoot(document.getElementById('root')).render(<main className="artboard-platform-page"><ArtBoardWhySection/></main>);`},bundle:true,write:false,jsx:'automatic',tsconfig:path.join(root,'apps/web/tsconfig.json'),define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'local-link',setup(b){b.onResolve({filter:/components\/ui-link$/},()=>({path:'link',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'tsx',resolveDir:root,contents:'export default function Link(props){return <a {...props}/>;}'}));}}]});
 const css=fs.readFileSync(path.join(root,'apps/web/app/globals.css'),'utf8')+'\n'+fs.readFileSync(path.join(root,'apps/web/app/artboard/artboard-home.css'),'utf8');
 let checks=0;
 for(const [name,engine] of [['webkit',webkit],['chrome',chromium]]){
  const browser=await engine.launch({headless:true,...(name==='chrome'?{channel:'chrome'}:{})});
  try{
   const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
   await page.route('**/*',r=>r.abort());
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'\nbody{margin:0;background:#f7f7f9}</style><div id="root"></div>');
   await page.addScriptTag({content:bundle.outputFiles[0].text});
   const logo=page.locator('.artboard-why__logo');await logo.waitFor();
   for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:844});await logo.scrollIntoViewIfNeeded();
    assert.equal(await logo.locator('svg').evaluate(el=>getComputedStyle(el).filter),'none','Animated SVG must not establish a filter clipping surface');
    assert.match(await logo.evaluate(el=>getComputedStyle(el).filter),/^drop-shadow/,'Static frame retains the existing shadow');
    for(const [tone,time,color] of [['blue',240,[22,115,242]],['red',2240,[236,42,48]],['yellow',4240,[255,209,46]]]){
     await page.evaluate(t=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=t}),time);
     const points=await logo.locator('.artboard-why__logo-dot[data-tone="'+tone+'"]').evaluate(c=>{
      const m=c.getScreenCTM(),cx=c.cx.baseVal.value,cy=c.cy.baseVal.value,r=c.r.baseVal.value*.85;
      return Array.from({length:12},(_,i)=>{const a=i*Math.PI/6,p=new DOMPoint(cx+r*Math.cos(a),cy+r*Math.sin(a)).matrixTransform(m);return{x:p.x,y:p.y}});
     });
     const png=await page.screenshot();const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
     for(const p of points){
      const x=Math.round(p.x*2),y=Math.round(p.y*2);assert(x>=0&&x<info.width&&y>=0&&y<info.height,'Pulse remains in visible frame');
      const offset=(y*info.width+x)*info.channels;
      assert(color.every((v,i)=>Math.abs(data[offset+i]-v)<8),name+' '+width+' '+tone+': full circular pulse must be painted, including its outer edge');
     }
     if(width===390)fs.writeFileSync(path.join(out,name+'-'+tone+'.png'),png);
     checks++;
    }
   }
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.equal(await logo.locator('.artboard-why__logo-dot').first().evaluate(el=>getComputedStyle(el).animationName),'none');
   assert.equal(await logo.locator('svg').evaluate(el=>getComputedStyle(el).animationName),'none');
  }finally{await browser.close()}
 }
 console.log(JSON.stringify({passed:checks,engines:['WebKit','Chrome'],widths:[320,390,768,1440],reducedMotion:'PASS',physicalIphone:'not tested'}));
})().catch(e=>{console.error(e);process.exitCode=1});
