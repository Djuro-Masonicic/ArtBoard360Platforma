// Full native engine regression. Synthetic normalized images, no DB/providers.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{createHash}=require('node:crypto');
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const sharp=require('sharp'),QRCode=require('qrcode'),jsqr=require('jsqr'),{createElement,Fragment}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://test:test@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',ADMIN_AUTH_SECRET:'isolated-native-all',SITE_BASE_URL:'https://example.invalid',RESEND_API_KEY:''});
const {PromotionGenerator}=require('../src/modules/promotions/promotion.generator'),{generateSvgPromotion}=require('../src/modules/promotions/promotion-svg.generator'),r=require('@artboard/promotion-renderer');
const usage={plan:'PREMIUM',limit:10,remaining:10,purchased:0,used:0,reserved:0},uri=b=>'data:image/png;base64,'+b.toString('base64');
async function fixture(){const data=await Promise.all(['#ed9640','#4978c2','#278b7d'].map(color=>sharp({create:{width:240,height:320,channels:4,background:color}}).png().toBuffer()));const url='https://example.invalid/artist/ivona',qr=QRCode.create(url,{errorCorrectionLevel:'Q'}),n=qr.modules.size;let qrPath='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.modules.get(y,x))qrPath+=`M${x+4} ${y+4}h1v1h-1z`;
 const source={name:'Ivona Medenica',form:'f',avatar:uri(data[2]),shortUrl:'example.invalid/artist/ivona',profileUrl:url,qrPath,qrView:`0 0 ${n+8} ${n+8}`,year:2026,works:Array.from({length:9},(_,i)=>({id:'w'+i,title:'Rad '+i,description:'Opis rada '+i,imageUrl:uri(data[i%3])}))};return{source,sizes:Object.fromEntries([...source.works.map(w=>[w.id,{src:w.imageUrl,width:240,height:320}]),['$avatar',{src:source.avatar,width:240,height:320}]])};}
const base=source=>({template:0,version:0,color:'light',language:'ME',name:source.name,instagram:'@artboard',artworkIds:source.works.map(w=>w.id),title:'Naziv rada',description:'Opis stvaralaštva',publicationTitle:'Serija radova',collectionTitle:'Moja kolekcija',signature:'instagram'});

test('all 31 variants generate PNGs without Chrome, retaining min/max counts, dimensions, ordering and immutable source',async()=>{
 const{source}=await fixture(),generator=new PromotionGenerator({readQrSourceImage:async src=>src});generator.executable=()=>{throw Error('Unexpected Chromium dependency');};let variants=0;
 for(let template=0;template<r.catalog.templates.length;template++)for(let version=0;version<r.catalog.templates[template].vers.length;version++){
  const rules=r.selectionRules({template,version});for(const count of new Set([rules.min,rules.max]))for(const color of ['light','dark']){
   const config={...base(source),template,version,color,artworkIds:source.works.slice(0,count).map(w=>w.id)},snapshot={config,source:{...source,works:source.works.slice(0,count)},rendererVersion:r.rendererVersionFor(config,source)},before=JSON.stringify(snapshot);let slides=0;
   await generator.generate(snapshot,async(buffer,index)=>{assert.equal(index,slides++);const meta=await sharp(buffer).metadata();assert.deepEqual([meta.width,meta.height,meta.format],[1080,1440,'png']);assert(buffer.length<12*1024*1024);});assert.equal(slides,r.selected(config).slides);assert.equal(JSON.stringify(snapshot),before);
  }variants++;
 }assert.equal(variants,31);
});

test('all current preview scenes equal their exported SVG, and all historical scene identities remain unchanged',async()=>{
 const{source,sizes}=await fixture();for(let template=0;template<r.catalog.templates.length;template++)for(let version=0;version<r.catalog.templates[template].vers.length;version++)for(const color of ['light','dark']){
  const config={...base(source),template,version,color,artworkIds:source.works.slice(0,r.selectionRules({template,version}).max).map(w=>w.id)},snapshot={config,source,rendererVersion:r.rendererVersionFor(config,source)};
  for(const slide of new Set([0,r.selected(config).slides-1])){
   const v=r.view(color,{...r.initialState(config,source,usage),slide,nativeImageSizes:sizes},source,()=>{},{history:[]},usage),svg=r.graphicSvg(snapshot,slide,sizes),markup=renderToStaticMarkup(r.renderGraphic(color,v,createElement,Fragment));assert(markup.includes(svg));assert(!svg.includes('<foreignObject'));assert(!svg.includes('NaN'));assert(!svg.includes('Infinity'));
  }
  for(const old of [1,2,3,6,7,8,9]){assert.equal(r.graphicSvg({...snapshot,rendererVersion:old}),null);assert(!r.graphicHTML({...snapshot,rendererVersion:old}).includes('data-promotion-svg='));}
  if(template!==0||version!==0)assert.notEqual(r.contentKey(config,source),r.contentKey(config,source,9));
 }
});

test('real profile QR codes remain scannable in exported native PNGs',async()=>{
 const{source}=await fixture();for(const[template,version]of[[2,0],[2,1],[2,2],[3,0]]){
  const config={...base(source),template,version,artworkIds:source.works.slice(0,3).map(w=>w.id)},files=[];await generateSvgPromotion({config,source,rendererVersion:11},async body=>files.push(body));
  const{data,info}=await sharp(files[0]).ensureAlpha().raw().toBuffer({resolveWithObject:true}),qr=jsqr(new Uint8ClampedArray(data),info.width,info.height);assert(qr,`QR missing in ${template}/${version}`);assert.equal(qr.data,source.profileUrl);
 }
});

test('all five font metric tables match the exact bundled fonts',()=>{
 const tables={Bold:require('@artboard/promotion-renderer/svg-font-metrics.json'),...require('@artboard/promotion-renderer/svg-type-metrics.json')};assert.equal(Object.keys(tables).length,5);for(const[cut,m]of Object.entries(tables)){const bytes=fs.readFileSync(path.join(__dirname,'../../web/app/fonts',`Alcyone-${cut}.woff2`));assert.equal(m.sha256,createHash('sha256').update(bytes).digest('hex'));}
});

test('inline gradient branding remains painted and source whitespace collapses like CSS',async()=>{
 const{source,sizes}=await fixture(),config={...base(source),template:2,version:0,artworkIds:['w0']};
 const svg=r.graphicSvg({config,source,rendererVersion:11},0,sizes);
 assert.match(svg,/<text[^>]*fill="url\(#[^"]+\)"[^>]*>\.<\/text>/);
 const multiline={...base(source),template:5,version:0,artworkIds:['w0']},textSource={...source,works:[{...source.works[0],description:'Opis\n\nnovog rada'}]};
 const html=r.graphicSvg({config:multiline,source:textSource,rendererVersion:11},0,sizes);assert(html.includes('Opis novog rada'));
});

test('empty selections and template thumbnails remain safe before artworks are selected',async()=>{
 const{source}=await fixture(),empty={...source,works:[],avatar:null};for(let template=0;template<r.catalog.templates.length;template++)for(let version=0;version<r.catalog.templates[template].vers.length;version++){
  const config={...base(source),template,version,artworkIds:[]},v=r.view('light',r.initialState(config,empty,usage),empty,()=>{},{history:[]},usage);assert.equal(v.slidesN,0);const svg=r.graphicSvg({config,source:empty});assert(svg);assert(!svg.includes('NaN'));assert(!svg.includes('Infinity'));assert.doesNotThrow(()=>renderToStaticMarkup(r.renderUi('light',v,createElement,Fragment)));
 }
});

test('all layouts retain crop extremes, long escaped text and both signatures without URL fetching',async()=>{
 const{source,sizes}=await fixture();for(const template of [0,1,2,3,4,5,6,7,8,9])for(const fit of ['cover','contain']){
  const version=template===9?1:0,config={...base(source),template,version,color:'dark',language:'EN',name:'Nadežda Bojana Babović',title:'Naslov <novog> rada & skice',publicationTitle:'Naslov <nove> serije & radova',collectionTitle:'Moja <kolekcija>',signature:'logo',artworkEdits:source.works.map(w=>({artworkId:w.id,title:'Naslov <rada> & skice',description:'Opis '.repeat(24),crop:{fit,zoom:6,x:-100,y:200}}))};
  if(template===9)config.artworkIds=config.artworkIds.slice(0,6);config.artworkEdits=config.artworkEdits.filter(e=>config.artworkIds.includes(e.artworkId));const snap={config,source,rendererVersion:r.rendererVersionFor(config,source)},svg=r.graphicSvg(snap,0,sizes);assert(svg);assert(!svg.includes('<novog>'));assert(!svg.includes('<rada>'));assert(!svg.includes('NaN'));assert(!svg.includes('Infinity'));let count=0;await generateSvgPromotion(snap,async()=>count++);assert.equal(count,r.selected(config).slides);
 }
 const config={...base(source),template:1,artworkIds:['w0']},snap={config,source:{...source,works:[{...source.works[0],imageUrl:'https://not-authorized.invalid/image'}]},rendererVersion:11};await assert.rejects(()=>generateSvgPromotion(snap,async()=>{}),/normalized PNG/);
});
