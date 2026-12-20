'use strict';
// Development-only browser comparator; never copied into a runtime image.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),sharp=require('sharp'),{chromium}=require('playwright-core');
(async()=>{
  const dir=path.resolve(process.argv[2]||'');assert(fs.existsSync(path.join(dir,'manifest.json')),'Explicit synthetic evidence directory required');
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')),results=[];
  const fonts=[[400,'Regular'],[500,'Medium'],[600,'SemiBold'],[700,'Bold'],[800,'Black'],[900,'Black']].map(([weight,cut])=>`@font-face{font-family:Alcyone;font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(dir,'fonts',`Alcyone-${cut}.woff2`)).toString('base64')})}`).join('')+[[400,'DejaVuSans.ttf'],[700,'DejaVuSans-Bold.ttf']].map(([weight,file])=>`@font-face{font-family:'ArtBoard Cyrillic';font-weight:${weight};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(dir,'fonts',file)).toString('base64')})}`).join('');
  const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true});
  try{
    const page=await browser.newPage({viewport:{width:1080,height:1440},deviceScaleFactor:1});await page.route('**/*',route=>route.abort());
    for(const row of manifest.rows){
      const svg=fs.readFileSync(path.join(dir,row.name+'.svg'),'utf8');
      await page.setContent(`<style>${fonts}*{box-sizing:border-box}body{margin:0;width:1080px;height:1440px;overflow:hidden}</style>${svg}`);
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('image')].map(i=>new Promise(resolve=>{const im=new Image();im.onload=resolve;im.onerror=resolve;im.src=i.getAttribute('href')||i.getAttribute('xlink:href');})));});
      const preview=await page.screenshot();fs.writeFileSync(path.join(dir,row.name+'-preview.png'),preview);
      const [a,b]=await Promise.all([sharp(preview).removeAlpha().raw().toBuffer(),sharp(path.join(dir,row.name+'.png')).removeAlpha().raw().toBuffer()]);assert.equal(a.length,b.length);
      let sum=0,bad=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);sum+=d;if(d>64)bad++;}
      const mae=sum/a.length/255,badFraction=bad/a.length;results.push({...row,mae,badFraction,pass:mae<.02&&badFraction<.04});
    }
  }finally{await browser.close();}
  fs.writeFileSync(path.join(dir,'visual-results.json'),JSON.stringify({palettes:manifest.palettes,comparisons:results.length,threshold:{normalizedMae:.02,badChannelFraction:.04},results},null,2));
  assert(results.every(r=>r.pass),JSON.stringify(results.filter(r=>!r.pass).map(r=>({name:r.name,mae:r.mae,badFraction:r.badFraction}))));
  console.log(JSON.stringify({visualParity:'PASS',comparisons:results.length,palettes:manifest.palettes,maxMae:Math.max(...results.map(r=>r.mae)),maxBadFraction:Math.max(...results.map(r=>r.badFraction))}));
})().catch(e=>{console.error(e);process.exitCode=1});
