// Synthetic local preview only. Emulation measures regressions, not physical-device FPS.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const{chromium}=require('@playwright/test');
const out=path.resolve('.tmp/mobile-scroll'),checks=[],errors=[],measurements=[];
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await context.route('https://**',r=>r.fulfill({status:204}));
 await context.addInitScript(()=>sessionStorage.setItem('artboard-intro-seen-v2','1'));
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:3000/artboard');
 await page.locator('#artboard-proof-catalog .artboard-community__card').first().waitFor();
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForTimeout(500);
 const cdp=await context.newCDPSession(page);
 // CDP models the small/large viewport difference caused by mobile browser chrome.
 await cdp.send('Emulation.setSmallViewportHeightDifferenceOverride',{difference:80});
 const hero=await page.locator('#hero').evaluate(el=>({height:el.getBoundingClientRect().height,min:parseFloat(getComputedStyle(el).minHeight),viewport:innerHeight}));
 assert(hero.min<=hero.viewport-79,'Hero uses the small, stable viewport, not the dynamic/large viewport');
 checks.push('Hero uses stable svh while mobile browser chrome differs by 80px');
 await cdp.send('Emulation.setSmallViewportHeightDifferenceOverride',{difference:0});
 const swipe=async(x,y,distance)=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await page.waitForTimeout(40);const steps=Math.ceil(distance/30);for(let i=1;i<=steps;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-distance*i/steps}]});await page.waitForTimeout(20)}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})};
 const proof=page.locator('#artboard-statistika');
 for(const width of [320,390,768]){
  await page.setViewportSize({width,height:844});
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await page.waitForTimeout(150);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No page overflow at '+width);
  const boundary=await proof.evaluate(el=>el.getBoundingClientRect().top+scrollY);
  await page.evaluate(top=>scrollTo({top,behavior:'instant'}),Math.max(0,boundary-500));
  await page.waitForTimeout(100);
  await page.evaluate(()=>{window.__scrollSamples=[];window.__sampling=true;const sample=()=>{if(!window.__sampling)return;window.__scrollSamples.push(scrollY);requestAnimationFrame(sample)};sample()});
  const before=await page.evaluate(()=>scrollY);
  await swipe(Math.round(width/2),650,610);
  await page.waitForTimeout(350);
  const samples=await page.evaluate(()=>{window.__sampling=false;return window.__scrollSamples});
  measurements.push({width,before,samples,debug:await page.evaluate(()=>({body:getComputedStyle(document.body).overflow,html:getComputedStyle(document.documentElement).overflow,hit:document.elementFromPoint(innerWidth/2,650)?.outerHTML.slice(0,500),cls:document.documentElement.className,height:document.documentElement.scrollHeight}))});
  assert(samples.at(-1)>before+200,'Vertical gesture crosses hero/proof boundary at '+width);
  assert(samples.every((y,i)=>!i||y>=samples[i-1]-2),'No backward jump/snap during downward gesture at '+width);
  const rail=page.locator('#artboard-proof-catalog');
  await rail.scrollIntoViewIfNeeded();await page.waitForTimeout(150);
  const frames=await rail.evaluate(el=>new Promise(resolve=>{
   let count=0,events=0;const samples=[];const track=el.querySelector('.artboard-community__gallery-track');
   const onScroll=()=>events++;el.addEventListener('scroll',onScroll);
   const sample=t=>{samples.push({time:t,x:track.getBoundingClientRect().x});if(++count<40)requestAnimationFrame(sample);else{el.removeEventListener('scroll',onScroll);resolve({samples,events})}};requestAnimationFrame(sample);
  }));
  const deltas=frames.samples.slice(1).map((s,i)=>s.x-frames.samples[i].x);
  assert(deltas.filter(d=>Math.abs(d)>0.01).length>=deltas.length-2,'Rail moves on every frame at '+width);
  assert.equal(frames.events,0,'Autoplay never writes native scrollLeft at '+width);
  assert(deltas.some(d=>Math.abs(d-Math.round(d))>0.05),'Rail retains fractional movement at '+width);
  measurements.push({width,hero,scrollStart:before,scrollEnd:samples.at(-1),rail:frames});
  checks.push(width+'px: native vertical gesture crosses hero/rail, no page overflow, fractional autoplay on each frame without scroll events');
 }
 for(const selector of ['#zasto','#artboard-alati','#umjetnici','#kako','#prijava','#utisci','#artboard-oglasi','#paketi','#faq']){
  const target=page.locator(selector).first();if(!await target.count())continue;
  await target.evaluate(el=>scrollTo({top:scrollY+el.getBoundingClientRect().top-200,behavior:'instant'}));
  await page.waitForTimeout(100);const before=await page.evaluate(()=>scrollY);
  await swipe(220,650,220);
  assert(await page.evaluate(()=>scrollY)>before+30,'Vertical scroll is not trapped at '+selector);
 }
 checks.push('Vertical native scrolling remains available through all ArtBoard sections, including gallery and FAQ');
 await page.setViewportSize({width:390,height:844});
 for(const route of ['/umjetnici','/oglasi','/paketi','/kontakt','/uslovi-koriscenja','/portfolio-builder']){
  await page.goto('http://localhost:3000'+route);await page.evaluate(()=>document.fonts.ready);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal page overflow on '+route);
  const scrollPositions=()=>[scrollY,...[...document.querySelectorAll('*')].filter(el=>el.scrollHeight>el.clientHeight+2).map(el=>el.scrollTop)].reduce((a,b)=>a+b,0);
  const initial=await page.evaluate(scrollPositions);
  await swipe(195,650,350);
  assert(await page.evaluate(scrollPositions)>initial+30,'Page or nested contents accepts native touch scroll on '+route);
  checks.push(route+': mobile layout and touch scrolling');
 }
 await page.screenshot({path:path.join(out,'mobile.png')});
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,measurements,errors},null,2));
 console.log(JSON.stringify({passed:checks.length,errors,evidence:out}));
 }finally{await browser.close()}
})().catch(e=>{fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.stack,checks,errors,measurements},null,2));console.error(e);process.exitCode=1});
