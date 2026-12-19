// SVG preview vs actual outlined PNG after the reported typography/crop fixes.
// Offline synthetic assets only. A real sandboxed browser is used for display.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),sharp=require('../../api/node_modules/sharp'),r=require('@artboard/promotion-renderer');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/promotion-svg-feedback');fs.mkdirSync(out,{recursive:true});
require('ts-node').register({project:path.join(root,'apps/api/tsconfig.json'),transpileOnly:true});
const {promotionTextOutlines}=require('../../api/src/modules/promotions/promotion-svg.generator');
const fonts=[[400,'Regular'],[500,'Medium'],[600,'SemiBold'],[700,'Bold'],[800,'Black']].map(([weight,cut])=>`@font-face{font-family:Alcyone;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root,'apps/web/app/fonts/Alcyone-'+cut+'.woff2')).toString('base64')});font-weight:${weight}}`).join('');
(async()=>{
 const uri=buffer=>'data:image/png;base64,'+buffer.toString('base64'),works=[];
 for(let i=0;i<9;i++){const width=i%2?600:1122,height=i%2?400:1402;works.push({id:'w'+i,title:'Dugacki tekst radaaaaaaaaaaaaaaaaaaaaaaaaaa',imageUrl:uri(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="hsl(${i*40},60%,50%)"/><rect width="25%" height="50%" fill="#113856"/><circle cx="65%" cy="70%" r="90" fill="#fadd70"/></svg>`)).png().toBuffer()),width,height});}
 const source={name:'Nadežda Bojana Babović',avatar:works[0].imageUrl,form:'f',qrPath:'M4 4h10v10z',qrView:'0 0 29 29',year:2026,shortUrl:'example.invalid/artist',profileUrl:'https://example.invalid/artist',works};
 const sizes=Object.fromEntries(works.map(w=>[w.id,{src:w.imageUrl,width:w.width,height:w.height}]));sizes.$avatar={src:source.avatar,width:1122,height:1402};
 const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true}),results=[];
 try{const page=await browser.newPage({viewport:{width:1080,height:1440},javaScriptEnabled:false});await page.route('**/*',route=>route.abort());
  for(let template=0;template<10;template++)for(let version=0;version<r.catalog.templates[template].vers.length;version++)for(const color of ['light','dark']){
   const config={template,version,color,language:'ME',name:source.name,instagram:'@artboard',title:'Dugacki tekst radaaaaaaaaaaaaaaaaaaaaaaaaaa',description:'Opis rada',publicationTitle:'Veliki neki rad sto ispituje prelamanje naslova',collectionTitle:'Kolekcija dsfsdfsdfsdfsdfsdfsdfsdfsdfsdf',signature:'instagram',artworkIds:works.slice(0,r.selectionRules({template,version}).max).map(w=>w.id)};
   if(template===8)config.name='Djuroooooooooooooooooooooo Masoniciccccccccccccc';
   if(template===9&&version===0)config.panoramaCrop={fit:'cover',zoom:2.14,x:52,y:30};
   const slide=template===9?2:0,svg=r.graphicSvg({config,source},slide,sizes),id=`${template}-${version}-${color}`;
   await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${fonts}html,body{margin:0;width:1080px;height:1440px;overflow:hidden}</style></head><body>${svg}</body></html>`,{waitUntil:'load'});await page.evaluate(()=>document.fonts.ready);
   const preview=await page.screenshot({type:'png'}),png=await sharp(Buffer.from(promotionTextOutlines(svg))).png().toBuffer();
   const a=await sharp(preview).ensureAlpha().raw().toBuffer(),b=await sharp(png).ensureAlpha().raw().toBuffer();let error=0;for(let i=0;i<a.length;i+=4)for(let j=0;j<3;j++)error+=Math.abs(a[i+j]-b[i+j]);
   const mean=error/(1080*1440*3);results.push({id,mean});
   await sharp(png).resize(270,360).toFile(path.join(out,id+'.png'));
   assert(mean<3,`Preview/PNG drift ${id}: ${mean}`);
  }
 }finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}
 console.log(JSON.stringify({cases:results.length,maxMean:Math.max(...results.map(r=>r.mean))}));
})().catch(e=>{console.error(e);process.exitCode=1;});
