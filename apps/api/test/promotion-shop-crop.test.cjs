// Regression for the reported Shop crop: a saved 7% vertical position must not
// shift the artwork out of its actual 952x860 viewport. No DB or provider access.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
const sharp=require('sharp'),r=require('@artboard/promotion-renderer');
const {vnode,sceneSvg}=require('@artboard/promotion-renderer/svg-layout.cjs'),{currentScene}=require('@artboard/promotion-renderer/svg-current.cjs');
const {promotionTextOutlines}=require('../src/modules/promotions/promotion-svg.generator');
const usage={plan:'PREMIUM',used:0,purchased:0,remaining:10,limit:10};
async function scene({width=1600,height=1000,fit='cover',zoom=1,x=45,y=7,version=0}={}){
 const src='data:image/png;base64,'+(await sharp({create:{width,height,channels:3,background:'#ed7844'}}).png().toBuffer()).toString('base64');
 const config={template:7,version,color:'light',language:'ME',name:'Artist Name',instagram:'@artist',title:null,description:'',signature:'instagram',artworkIds:['w'],artworkEdits:[{artworkId:'w',crop:{fit,zoom,x,y}}]};
 const source={name:config.name,avatar:null,form:'m',year:2026,works:[{id:'w',title:'Rad',imageUrl:src}]};
 const v=r.view('light',{...r.initialState(config,source,usage),nativeImageSizes:{w:{src,width,height}}},source,()=>{},{history:[]},usage);v.nativeTrace=[];
 const tree=require('@artboard/promotion-renderer/stages-light.cjs').stage(2,v,{},vnode,null,r.css);
 return{svg:sceneSvg(currentScene(tree,v),v),boxes:v.nativeTrace};
}
test('Shop fits the artwork to the visible viewport, not the old 1190px staging image',async()=>{
 for(const version of[0,1]){
  const{boxes}=await scene({version});const img=boxes.find(b=>b.tag==='img');assert.equal(img.x,64);assert.equal(img.y,64);assert.equal(img.w,952);assert.equal(img.h,version===0?860:1000);
 }
});
test('cover at 1x never leaves gaps inside the Shop frame at positions from 0 to 100%',async()=>{
 for(const[width,height]of[[1600,1000],[600,1800]])for(const[x,y]of[[45,7],[0,0],[50,50],[100,100]]){
  const{svg}=await scene({width,height,x,y}),{data,info}=await sharp(Buffer.from(promotionTextOutlines(svg))).removeAlpha().raw().toBuffer({resolveWithObject:true});
  for(const[px,py]of[[110,110],[950,110],[110,870],[950,870],[540,494]]){
   const i=(py*info.width+px)*info.channels;assert.deepEqual([...data.subarray(i,i+3)],[237,120,68],JSON.stringify({width,height,x,y,px,py}));
  }
 }
});
test('contain at 1x keeps the complete image within the visible Shop frame at the saved position',async()=>{
 const{svg}=await scene({fit:'contain'});
 const m=/<use[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)"/.exec(svg);assert(m);
 const[x,y,scale]=m.slice(1).map(Number);assert(x>=64&&y>=64);assert(x+1600*scale<=1016+.01);assert(y+1000*scale<=924+.01);
});
test('explicit template fit preserves original staging while the default uses the visible frame',async()=>{
 const layout=await scene({fit:'layout'}),cover=await scene(),contain=await scene({fit:'contain'});
 assert.equal(layout.boxes.find(b=>b.tag==='img').h,1190);
 assert.equal(cover.boxes.find(b=>b.tag==='img').h,860);
 assert(!layout.svg.includes('data-promotion-crop-settings'));
 assert.notEqual(layout.svg,cover.svg);assert.notEqual(layout.svg,contain.svg);
});
