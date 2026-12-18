// Audit the real renderers and embedded assets. No account/storage writes or emails.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../..'),{createRequire}=require('node:module'),sharp=createRequire(path.join(root,'apps/api/package.json'))('sharp');
const {catalog,selected,graphicHTML,view,initialState,renderGraphic}=require('@artboard/promotion-renderer');
const {createElement,Fragment}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const source={name:'Test Artist',avatar:'https://example.invalid/avatar.png',form:'n',profileUrl:'https://example.invalid/artist',shortUrl:'example.invalid/artist',qrPath:'M4 4h1v1h-1z',qrView:'0 0 29 29',works:Array.from({length:6},(_,i)=>({id:'work-'+i,title:'Rad '+i,imageUrl:'https://example.invalid/work-'+i+'.png'}))};
const usage={plan:'FREE',used:0,reserved:0,limit:1,remaining:1,purchased:0};
function svgData(uri){const comma=uri.indexOf(',');return uri.slice(0,comma).includes(';base64')?Buffer.from(uri.slice(comma+1),'base64').toString('utf8'):decodeURIComponent(uri.slice(comma+1));}
function assertSolidWordmark(svg,label){
 const groups=[...svg.matchAll(/<g\b[^>]*id=["']ArtBoard-Wordmark["'][^>]*>/g)];
 for(const group of groups){const fill=/\bfill=["']([^"']+)/.exec(group[0])?.[1];assert(/^#(?:000000|000|ffffff|fff)$/i.test(fill||''),label+': non-solid wordmark '+fill);}
 return groups.length;
}
function inspectMarkup(html,label){let count=assertSolidWordmark(html,label);for(const m of html.matchAll(/(?:src|href)=["'](data:image\/svg\+xml[^"']+)["']/g))count+=assertSolidWordmark(svgData(m[1]),label);return count;}
test('All embedded promotion logos use solid wordmarks; mark-only SVGs remain in color',()=>{
 const logos=require('../../../packages/promotion-renderer/logos.json');let lockups=0,marks=0;
 for(const[id,uri]of Object.entries(logos)){const svg=svgData(uri),count=assertSolidWordmark(svg,id);if(count)lockups+=count;else{marks++;assert(svg.includes('linearGradient'));}}
 assert.equal(lockups,4);assert.equal(marks,1);
});
test('Every Generator template, variant, theme and slide has solid logo text in preview and export',()=>{
 let slides=0,lockups=0;
 for(let template=0;template<catalog.templates.length;template++)for(let version=0;version<catalog.templates[template].vers.length;version++)for(const color of ['light','dark']){
 const config={artworkIds:source.works.slice(0,template===9&&version===0?1:6).map(w=>w.id),template,version,color,language:'ME',name:source.name,instagram:'@test',title:null,publicationTitle:'Objava',collectionTitle:'Kolekcija',description:'',signature:'logo'};
 for(let slide=0;slide<selected(config).slides;slide++){
 const label=`${template}/${version}/${color}/${slide}`,state={...initialState(config,source,usage),slide};
 lockups+=inspectMarkup(graphicHTML({config,source},slide),label+' export');
 const v=view(color,state,source,()=>{},{history:[]},usage);
 lockups+=inspectMarkup(renderToStaticMarkup(renderGraphic(color,v,createElement,Fragment)),label+' preview');slides++;
 }}
 assert(slides>100);assert(lockups>0);console.log(JSON.stringify({promotionSlidesChecked:slides,solidWordmarksChecked:lockups}));
});
test('All 42 portfolio miniatures and PDF branding use solid black text and the separate color mark',()=>{
 const markup=require('../components/portfolio-design-preview-markup.json');assert.equal(Object.keys(markup).length,42);
 for(const[name,html]of Object.entries(markup)){assert(!/wordmark-gradient|ArtBoard-Horizontal-Gradient\.svg/.test(html),name);inspectMarkup(html,name);}
 for(const file of ['apps/web/components/portfolio-design-workspace.tsx','apps/api/src/modules/portfolio-projects/portfolio-minimal.pages.ts']){
 const source=fs.readFileSync(path.join(root,file),'utf8');assert(source.includes('ArtBoard-Horizontal-Gradient-Mark-Black-Text.svg'),file);assert(!source.includes('ArtBoard-Horizontal-Gradient.svg'),file);
 }
 const asset=fs.readFileSync(path.join(root,'apps/web/public/artboard-logo/ArtBoard-Horizontal-Gradient-Mark-Black-Text.svg'),'utf8');assert.equal(assertSolidWordmark(asset,'portfolio logo'),1);
});
test('The actual email PNG matches the canonical black-wordmark logo pixels',async()=>{
 const expected=await sharp(path.join(root,'apps/web/public/artboard-logo/ArtBoard-Horizontal-Gradient-Mark-Black-Text.svg'),{density:144}).resize({width:600}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const actual=await sharp(path.join(root,'apps/web/public/email/artboard-logo.png')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert.equal(actual.info.width,expected.info.width);assert.equal(actual.info.height,expected.info.height);assert.deepEqual(actual.data,expected.data);
});
test('QR asset regeneration cannot restore the old gradient-wordmark asset',()=>{
 const source=fs.readFileSync(path.join(root,'apps/api/scripts/prepare-qr-basic-assets.cjs'),'utf8');assert(source.includes('ArtBoard-Horizontal-Gradient-Mark-Black-Text.svg'));assert(!source.includes('"ArtBoard-Horizontal-Gradient.svg"'));
});
