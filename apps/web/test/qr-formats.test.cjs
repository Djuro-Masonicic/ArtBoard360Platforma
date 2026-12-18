// Pure rendering against in-memory images. No accounts, storage writes or batch export.
const {test,before}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {cardTemplates,cardDimensions,renderCard}=require('@artboard/qr-card-renderer');
const sharp=require('node:module').createRequire(path.resolve(__dirname,'../../api/package.json'))('sharp');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/qr-formats');fs.mkdirSync(out,{recursive:true});
const profileUrl='https://artboard.example/umjetnik/test',config={name:'Ivona Medenica',contacts:{email:'ivona@example.invalid',phone:'+382 67 123456',instagram:'https://instagram.com/ivona',behance:''},selectedContacts:['email','phone','instagram'],imageId:'cover',templateId:'basic',variant:'standard',cardColor:'light',language:'ME',backTitle:'profile'};
let model,generator;
before(async()=>{
 Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'postgresql://unused:unused@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',RESEND_API_KEY:''});
 require('ts-node').register({project:path.join(root,'apps/api/tsconfig.json'),transpileOnly:true});require('reflect-metadata');
 const image=await sharp({create:{width:800,height:500,channels:3,background:'#7398cc'}}).png().toBuffer(),url='data:image/png;base64,'+image.toString('base64');
 model={config,profileUrl,avatar:url,cover:url,qrSvg:await require('qrcode').toString(profileUrl,{type:'svg',margin:4,errorCorrectionLevel:'M'})};
 generator=new(require('../../api/src/modules/qr-cards/qr-card.generator').QrCardGenerator)({readQrSourceImage:async value=>value});
});
test('Old drafts keep standard dimensions; both formats have exact physical and 300dpi sizes',()=>{
 assert.deepEqual(cardDimensions(),cardDimensions('standard'));assert.equal(cardDimensions().pngWidth,1004);assert.equal(cardDimensions().pngHeight,650);
 const wide=cardDimensions('wide');assert.equal(wide.printWidthMm,96);assert.equal(wide.printHeightMm,56);assert.equal(wide.pngWidth,1063);assert.equal(wide.pngHeight,591);
 assert.throws(()=>cardDimensions('invalid'));
 for(const format of ['standard','wide']){const c={...model,config:{...config,format}},d=cardDimensions(format);assert.match(renderCard(c,'front'),new RegExp(`viewBox="30 30 ${d.widthMm*10} ${d.heightMm*10}"`));assert.match(renderCard(c,'back',{mode:'bleed'}),new RegExp(`viewBox="0 0 ${d.printWidthMm*10} ${d.printHeightMm*10}"`));}
});
test('Every light logo has black lettering and retains the color mark; dark lettering remains legible',()=>{
 const brands=require('../../../packages/qr-card-renderer/basic-brand.cjs');
 assert.match(brands.light,/<g id="ArtBoard-Wordmark" fill="#(?:000000|000|0[bB]0[cC]12)"/);
 assert(!brands.light.includes('fill="url(#wordmark-gradient)"'));assert.match(brands.light,/fill="url\(#blue-red\)"/);assert.match(brands.dark,/id="ArtBoard-Wordmark" fill="#FFFFFF"/);
});
test('Format is validated through the real draft/export DTO',async()=>{
 const{plainToInstance}=require('class-transformer'),{validate}=require('class-validator'),{CardConfigDto}=require('../../api/src/modules/qr-cards/qr-cards.dto');
 for(const format of [undefined,'standard','wide'])assert.deepEqual(await validate(plainToInstance(CardConfigDto,{...config,format})),[]);
 assert((await validate(plainToInstance(CardConfigDto,{...config,format:'wrong'}))).length);
});
for(const{ id:templateId }of cardTemplates)for(const cardColor of ['light','dark'])for(const variant of ['standard','branded'])test(`Wide ${templateId} ${cardColor}/${variant}: PNG, PDF, QR and artwork proportions`,async()=>{
 const input={...model,config:{...config,templateId,cardColor,variant,format:'wide'}},d=cardDimensions('wide');
 const svg=renderCard(input,'front');assert(!svg.includes('preserveAspectRatio="none"'));assert(!svg.includes('scale('));
 const files=await generator.generate(input);
 for(const side of ['front','back']){const meta=await sharp(files[side]).metadata();assert.equal(meta.width,d.pngWidth);assert.equal(meta.height,d.pngHeight);assert.equal(meta.density,300);}
 const raw=await sharp(files.back).ensureAlpha().raw().toBuffer({resolveWithObject:true});assert.equal(require('jsqr')(new Uint8ClampedArray(raw.data),raw.info.width,raw.info.height)?.data,profileUrl);
 const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs'),task=pdfjs.getDocument({data:new Uint8Array(files.pdf)});
 try{const pdf=await task.promise;assert.equal(pdf.numPages,2);const page=await pdf.getPage(2);assert(Math.abs(page.view[2]-96*72/25.4)<.001);assert(Math.abs(page.view[3]-56*72/25.4)<.001);
 const viewport=page.getViewport({scale:300/72}),canvas=require('@napi-rs/canvas').createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height)),context=canvas.getContext('2d');
 await page.render({canvasContext:context,viewport}).promise;const pixels=context.getImageData(0,0,canvas.width,canvas.height);assert.equal(require('jsqr')(pixels.data,canvas.width,canvas.height)?.data,profileUrl);
 }finally{await task.destroy()}
 const name=`${templateId}-${cardColor}-${variant}`;fs.writeFileSync(path.join(out,name+'-front.png'),files.front);fs.writeFileSync(path.join(out,name+'-back.png'),files.back);
});
