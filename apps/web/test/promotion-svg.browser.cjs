// Offline, synthetic visual comparison. Does not start the app or contact providers.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {chromium}=require('playwright-core');
const {createElement,Fragment}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const sharp=require('../../api/node_modules/sharp');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/promotion-svg');fs.mkdirSync(out,{recursive:true});
require('ts-node').register({project:path.join(root,'apps/api/tsconfig.json'),transpileOnly:true});
const {generateSvgPromotion}=require('../../api/src/modules/promotions/promotion-svg.generator');
const {graphicHTML,graphicSvg,view,initialState,renderGraphic,renderUi}=require('@artboard/promotion-renderer');
const fonts=[[400,'Regular'],[500,'Medium'],[600,'SemiBold'],[700,'Bold'],[800,'Black']].map(([weight,cut])=>`@font-face{font-family:Alcyone;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root,'apps/web/app/fonts/Alcyone-'+cut+'.woff2')).toString('base64')});font-weight:${weight}}`).join('');
const document=body=>`<!doctype html><html><head><meta charset="utf-8"><style>${fonts}*{box-sizing:border-box}html,body{margin:0;width:1080px;height:1440px;overflow:hidden;font-family:Alcyone,sans-serif}body>[data-ab-stage]{width:1080px!important;height:1440px!important;--s:1;border-radius:0!important;box-shadow:none!important}</style></head><body>${body}</body></html>`;
const uri=body=>'data:image/png;base64,'+body.toString('base64');
async function difference(a,b){
  const left=await sharp(a).ensureAlpha().raw().toBuffer(),right=await sharp(b).ensureAlpha().raw().toBuffer();
  let pixels=0,total=0,max=0;
  for(let i=0;i<left.length;i+=4){let diff=0;for(let k=0;k<3;k++){const d=Math.abs(left[i+k]-right[i+k]);total+=d;diff=Math.max(diff,d);}if(diff>0)pixels++;max=Math.max(max,diff);}
  return {changedPixels:pixels,changedPercent:100*pixels/(1080*1440),meanChannelError:total/(1080*1440*3),maxChannelError:max};
}
(async()=>{
  const art=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><defs><linearGradient id="g"><stop stop-color="#fa9945"/><stop offset="1" stop-color="#614ad6"/></linearGradient></defs><rect width="600" height="400" fill="url(#g)"/><circle cx="150" cy="170" r="80" fill="#2078a8"/><rect x="400" y="240" width="100" height="80" fill="#f1d642"/></svg>')).png().toBuffer();
  const portrait=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320"><rect width="240" height="320" fill="#c9d6e4"/><circle cx="120" cy="100" r="58" fill="#846757"/><ellipse cx="120" cy="300" rx="98" ry="122" fill="#25394e"/></svg>')).png().toBuffer();
  const source={name:'Ivona Medenica',avatar:uri(portrait),form:'f',profileUrl:'https://example.invalid/artist',shortUrl:'example.invalid/artist',year:2026,works:[{id:'art',title:'Rad',description:'Opis',imageUrl:uri(art)}]};
  const sizes={art:{src:source.works[0].imageUrl,width:600,height:400},$avatar:{src:source.avatar,width:240,height:320}};
  const base={artworkIds:['art'],template:0,version:0,color:'light',language:'ME',name:source.name,instagram:'@artboard',title:null,description:'',signature:'instagram'};
  const usage={plan:'PREMIUM',used:0,reserved:0,limit:10,remaining:10,purchased:0};
  const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true});
  const results=[],errors=[];
  try{
    const context=await browser.newContext({viewport:{width:1080,height:1440},deviceScaleFactor:1,javaScriptEnabled:false});await context.route('**/*',route=>route.abort());
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    async function capture(html){await page.setContent(document(html),{waitUntil:'load'});await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(image=>image.decode()));});return page.screenshot({type:'png',animations:'disabled'});}
    for(const [name,config] of [
      ['light',{...base}],['dark',{...base,color:'dark'}],['logo',{...base,signature:'logo'}],['english',{...base,language:'EN'}],
      ['long-name',{...base,name:'Nadežda Bojana Babović'}],['hyphen-name',{...base,name:'Ana-Marija Jovanović Petrović'}],
      ['contain',{...base,artworkEdits:[{artworkId:'art',crop:{fit:'contain',zoom:.6,x:27,y:43}}]}],
      ['extreme',{...base,artworkEdits:[{artworkId:'art',crop:{fit:'cover',zoom:6,x:-100,y:200}}]}],
    ]){
      const old={config,source,rendererVersion:config.artworkEdits?7:2},snapshot={config,source,rendererVersion:10};
      const oldStart=performance.now(),legacy=await capture(graphicHTML(old)),oldMs=performance.now()-oldStart;
      const legacyLines=await page.locator('div').evaluateAll(nodes=>{
        const name=nodes.find(node=>node.style.fontSize==='56px');
        const range=document.createRange();range.selectNodeContents(name);return range.getClientRects().length;
      });
      const v=view(config.color,{...initialState(config,source,usage),nativeImageSizes:sizes},source,()=>{},{history:[]},usage);
      const markup=renderToStaticMarkup(renderGraphic(config.color,v,createElement,Fragment));
      const svg=graphicSvg(snapshot,0,sizes);assert(markup.includes(svg));
      assert.equal([...svg.matchAll(/font-size="56"/g)].length,legacyLines,`Name wrapping changed: ${name}`);
      const live=await capture(markup);
      const start=performance.now(),files=[];await generateSvgPromotion(snapshot,async(body)=>files.push(body));const nativeMs=performance.now()-start;
      const native=files[0];assert.equal((await sharp(native).metadata()).width,1080);
      const parity=await difference(live,native),reference=await difference(legacy,native);
      // Geometry, text breaks and reference pixels are assessed separately from AA.
      assert(parity.meanChannelError<2,`Native preview/output mismatch: ${name} ${JSON.stringify(parity)}`);
      for(const [suffix,bytes]of [['legacy',legacy],['preview',live],['native',native]])fs.writeFileSync(path.join(out,`${name}-${suffix}.png`),bytes);
      results.push({name,oldMs,nativeMs,previewVsNative:parity,legacyVsNative:reference});
    }
    // Each picker and main preview must mount the shared SVG, including dark mode.
    for(const color of ['light','dark']){
      const v=view(color,{...initialState({...base,color},source,usage),nativeImageSizes:sizes,tab:0},source,()=>{},{history:[]},usage);
      const html=renderToStaticMarkup(renderUi(color,v,createElement,Fragment));assert(html.includes('data-promotion-svg="classic"'));
    }
    for(const width of [340,720]){
      await page.setContent(`<!doctype html><style>${fonts}*{box-sizing:border-box}body{margin:0}[data-ab-stage]{width:${width}px!important}</style>${renderToStaticMarkup(renderGraphic('light',view('light',{...initialState(base,source,usage),nativeImageSizes:sizes},source,()=>{},{history:[]},usage),createElement,Fragment))}`);
      const box=await page.locator('[data-promotion-svg]').boundingBox();assert(Math.abs(box.width-width)<1);assert(Math.abs(box.height-width*4/3)<1);
    }
    assert.deepEqual(errors,[]);
    const panels=await Promise.all(['legacy','preview','native'].map(suffix=>sharp(path.join(out,`long-name-${suffix}.png`)).resize(360,480).toBuffer()));
    await sharp({create:{width:1080,height:480,channels:3,background:'#eee'}}).composite(panels.map((input,i)=>({input,left:i*360,top:0}))).png().toFile(path.join(out,'comparison.png'));
  }finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({browser:'installed Chrome; sandbox requested; no provider network',results,errors},null,2));}
  console.log(JSON.stringify({cases:results.length,results,errors}));
})().catch(error=>{console.error(error);process.exitCode=1;});
