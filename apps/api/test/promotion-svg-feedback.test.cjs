// User-reported layout/crop regressions. Synthetic images only; no providers.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
const sharp=require('sharp'),r=require('@artboard/promotion-renderer');
const {vnode,sceneSvg}=require('@artboard/promotion-renderer/svg-layout.cjs'),{currentScene}=require('@artboard/promotion-renderer/svg-current.cjs');
const {generateSvgPromotion,promotionTextOutlines}=require('../src/modules/promotions/promotion-svg.generator');
const usage={plan:'PREMIUM',limit:10,remaining:10,purchased:0,used:0,reserved:0};
async function fixture(width=600,height=400){
 const body=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#3278b4"/><rect width="25%" height="100%" fill="#ed7844"/><rect x="25%" width="50%" height="25%" fill="#f9d857"/><circle cx="70%" cy="60%" r="50" fill="#20384f"/></svg>`)).png().toBuffer();
 const src='data:image/png;base64,'+body.toString('base64'),works=Array.from({length:9},(_,i)=>({id:'w'+i,title:'Rad '+i,imageUrl:src}));
 const source={name:'Djuro Masonicic',avatar:null,form:'m',year:2026,qrPath:'M0 0h1v1z',qrView:'0 0 20 20',works};
 const config={artworkIds:works.map(w=>w.id),template:3,version:1,color:'light',name:source.name,instagram:'@artist',title:'Naslov',description:'',language:'ME',signature:'instagram',collectionTitle:'Kolekcija'};
 return{source,config,sizes:Object.fromEntries(works.map(w=>[w.id,{src,width,height}]))};
}
function trace(config,source,sizes,slide=0){
 const v=r.view('light',{...r.initialState(config,source,usage),nativeImageSizes:sizes,slide},source,()=>{},{history:[]},usage);v.nativeTrace=[];
 const tree=require('@artboard/promotion-renderer/stages-light.cjs').stage(2,v,{},vnode,null,r.css);
 return{v,svg:sceneSvg(currentScene(tree,v),v),trace:v.nativeTrace};
}
test('Photo Dump shows all nine works in one 3x3 frame, leaving only unselected cells empty',async()=>{
 const{config,source,sizes}=await fixture();assert.equal(r.selected(config).slides,1);assert.equal(r.selected(config,11).slides,3);
 const current=trace(config,source,sizes),grid=current.trace.find(b=>b.style.gridTemplateRows?.startsWith('repeat(3'));assert(grid);
 const images=current.trace.filter(b=>b.tag==='img');assert.equal(images.length,9);
 assert.equal(new Set(images.map(b=>b.x)).size,3);assert.equal(new Set(images.map(b=>b.y)).size,3);
 assert(images.every(b=>Math.abs(b.w-309.3333)<.01&&Math.abs(b.h-345.3333)<.01));
 assert.deepEqual([...current.svg.matchAll(/data-promotion-work="(w\d)"/g)].map(m=>m[1]),config.artworkIds);
 const partial=r.graphicSvg({config:{...config,artworkIds:['w0','w1','w2']},source},0,sizes);
 assert.deepEqual([...partial.matchAll(/data-promotion-work="(w\d)"/g)].map(m=>m[1]),['w0','w1','w2']);
});
test('Full Bleed has five hero slides, and exactly the four other works in every strip',async()=>{
 const{config,source,sizes}=await fixture();Object.assign(config,{version:2,artworkIds:source.works.slice(0,5).map(w=>w.id)});
 assert.equal(r.selectionRules(config).max,5);assert.equal(r.selected(config).slides,5);assert(r.generationIssues({...config,artworkIds:source.works.map(w=>w.id)}).length);
 for(let slide=0;slide<5;slide++){
  const{svg,trace:boxes}=trace(config,source,sizes,slide),ids=[...svg.matchAll(/data-promotion-work="(w\d)"/g)].map(m=>m[1]);
  assert.equal(ids[0],config.artworkIds[slide]);assert.equal(ids.length,5);assert.equal(new Set(ids).size,5);
  assert.deepEqual(new Set(ids.slice(1)),new Set(config.artworkIds.filter(id=>id!==ids[0])));
  const strip=boxes.find(b=>b.style.display==='grid');assert.equal(strip.style.gridTemplateColumns,'repeat(4,minmax(0,1fr))');
 }
});
test('default Featured Work fills its frame; pan uses available overflow and zoom enables both axes',async()=>{
 const{source,sizes,config}=await fixture();Object.assign(config,{template:1,version:0,artworkIds:['w0']});
 assert(trace(config,source,sizes).trace.filter(b=>b.tag==='img').every(b=>b.style.objectFit==='cover'));
 const crop={fit:'cover',zoom:1,x:50,y:50},svg=(x,y,zoom=1)=>r.graphicSvg({config:{...config,artworkEdits:[{artworkId:'w0',crop:{...crop,x,y,zoom}}]},source},0,sizes);
 const placement=s=>[...s.matchAll(/<use[^>]*transform="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(placement(svg(50,25)),placement(svg(50,75)),'An exactly fitted axis must not create gaps to invent pan');
 assert.notDeepEqual(placement(svg(50,25,1.5)),placement(svg(50,75,1.5)));assert.notDeepEqual(placement(svg(25,50)),placement(svg(75,50)));
 const classic={...config,template:0,artworkEdits:[{artworkId:'w0',crop}]};assert.equal(r.rendererVersionFor(classic),13);
 const classicSvg=y=>r.graphicSvg({config:{...classic,artworkEdits:[{artworkId:'w0',crop:{...crop,y,zoom:1.5}}]},source},0,sizes);
 assert.notDeepEqual(placement(classicSvg(25)),placement(classicSvg(75)));
 assert.match(r.graphicSvg({config:classic,source,rendererVersion:10},0,sizes),/data-promotion-svg="classic"/);
 const profile=r.graphicSvg({config:{...config,template:2},source},0,sizes);assert.match(profile,/xml:space="preserve"/);assert.match(profile,/> profil/);
});
test('180-character unbroken collection/name text stays within its assigned columns',async()=>{
 const{source,sizes,config}=await fixture();Object.assign(config,{template:8,version:0,name:'D'.repeat(85)+' '+'M'.repeat(85),collectionTitle:'K'.repeat(180),artworkIds:['w0','w1','w2']});
 const current=trace(config,source,sizes);
 for(const b of current.trace.filter(b=>b.text))for(const width of b.lineWidths)assert(width<=b.w+.05,JSON.stringify(b));
 assert(!current.svg.includes('NaN'));assert(!current.svg.includes('Infinity'));
});
test('Panorama exports are slices of the same panned/zoomed canvas for portrait and landscape images',async()=>{
 for(const[width,height]of[[1122,1402],[1800,600]]){
  const{source,sizes,config}=await fixture(width,height);Object.assign(config,{template:9,version:0,artworkIds:['w0'],panoramaCrop:{fit:'cover',zoom:2.14,x:52,y:30}});
  const snapshot={config,source:{...source,works:source.works.slice(0,1)},rendererVersion:13},files=[];
  await generateSvgPromotion(snapshot,async body=>files.push(body));assert.equal(files.length,3);
  const joined=await sharp({create:{width:3240,height:1440,channels:4,background:'#101219'}}).composite(files.map((input,i)=>({input,left:1080*i,top:0}))).raw().toBuffer();
  const svg=r.graphicSvg(snapshot,0,sizes).replace('width="1080" height="1440" viewBox="0 0 1080 1440"','width="3240" height="1440" viewBox="0 0 3240 1440"');
  const full=await sharp(Buffer.from(promotionTextOutlines(svg))).ensureAlpha().raw().toBuffer();assert.equal(full.length,joined.length);
  let error=0;for(let i=0;i<full.length;i++)error+=Math.abs(full[i]-joined[i]);assert(error/full.length<.2,`Panorama discontinuity ${error/full.length}`);
 }
});
