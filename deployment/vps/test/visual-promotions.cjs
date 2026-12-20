'use strict';
// Produces synthetic visual evidence from the actual API layers, offline.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createRequire}=require('node:module'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),req=createRequire(path.join(root,'apps/api/package.json'));
global.fetch=async()=>{throw Error('Visual fixture network forbidden')};
(async()=>{
  const out='/evidence';assert(fs.statSync(out).isDirectory());
  const sharp=req('sharp'),r=req('@artboard/promotion-renderer'),{promotionTextOutlines}=require(path.join(root,'apps/api/dist/src/modules/promotions/promotion-svg.generator'));
  const image=async(w,h,color)=>'data:image/png;base64,'+(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${color}"/><circle cx="${w*.65}" cy="${h*.35}" r="${w*.2}" fill="#ffb633"/><path d="M0 ${h}L${w} 0" stroke="#f74273" stroke-width="30"/></svg>`)).png().toBuffer()).toString('base64');
  const landscape=await image(600,400,'#2873aa'),portrait=await image(400,600,'#7558ac');
  const source={name:'\u0402uro \u0421\u0301\u0435\u043a\u0438\u0440\u0430 \u0417\u0301\u0435\u043d\u0438\u0446\u0430',avatar:portrait,form:'n',shortUrl:'fixture.invalid/umjetnik',profileUrl:'https://fixture.invalid/artboard/umjetnik/fixture',qrPath:'M4 4h4v4H4z',qrView:'0 0 29 29',year:2026,works:Array.from({length:9},(_,i)=>({id:'w'+i,imageUrl:i%2?portrait:landscape,title:'\u017d\u010c\u0106\u0110 \u0420\u0430\u0434 & < > '+i,description:'\u0423\u043c\u0458\u0435\u0442\u043d\u043e\u0441\u0442 \u20ac \u2014 Cafe\u0301'}))};
  const sizes=Object.fromEntries(source.works.map((w,i)=>[w.id,{src:w.imageUrl,width:i%2?400:600,height:i%2?600:400}]));sizes.$avatar={src:portrait,width:400,height:600};
  const rows=[];
  for(const [template,group]of r.catalog.templates.entries())for(const [version,def]of group.vers.entries())for(const color of ['light','dark']){
    if(!def[color==='light'?1:2])continue;
    const config={template,version,color,language:'ME',name:source.name,instagram:'@artboard',title:source.works[0].title,description:source.works[0].description,collectionTitle:'Kolekcija DugaRijecBezRazmakaDugaRijecBezRazmaka',publicationTitle:'\u0423\u043c\u0458\u0435\u0442\u043d\u043e\u0441\u0442',signature:'logo',artworkIds:source.works.slice(0,r.selectionRules({template,version}).max).map(w=>w.id),artworkEdits:source.works.map((w,i)=>({artworkId:w.id,crop:{fit:['cover','contain','layout'][i%3],fitVersion:1,zoom:1.3,x:30,y:70}}))};
    assert.deepEqual(r.promotionTextIssues(config,source),[]);
    const snapshot={config,source,rendererVersion:14},slides=r.selected(config).slides;
    for(const slide of new Set([0,slides-1])){
      const svg=r.graphicSvg(snapshot,slide,sizes);assert(svg);const name=`${template}-${version}-${color}-${slide}`;
      const png=await sharp(Buffer.from(promotionTextOutlines(svg)),{density:72}).png().toBuffer();
      fs.writeFileSync(path.join(out,name+'.svg'),svg);fs.writeFileSync(path.join(out,name+'.png'),png);
      rows.push({name,template,version,color,slide,sha256:createHash('sha256').update(png).digest('hex')});
    }
  }
  fs.mkdirSync(path.join(out,'fonts'),{recursive:true});
  for(const cut of ['Regular','Medium','SemiBold','Bold','Black'])fs.copyFileSync(path.join(root,'apps/web/app/fonts',`Alcyone-${cut}.woff2`),path.join(out,'fonts',`Alcyone-${cut}.woff2`));
  for(const file of ['DejaVuSans.ttf','DejaVuSans-Bold.ttf'])fs.copyFileSync(path.join(root,'apps/web/public/generator-fonts',file),path.join(out,'fonts',file));
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({rows,palettes:51,rendererVersion:14,sharp:sharp.versions,network:false},null,2));console.log(JSON.stringify({visualFixtures:rows.length,palettes:51}));
})().catch(e=>{console.error(e);process.exitCode=1});
