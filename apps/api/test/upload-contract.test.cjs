'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{createRequire}=require('node:module'),fs=require('node:fs');
const api=createRequire(path.resolve('apps/api/package.json'));
process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';
const {validateSourceContent}=require(path.resolve('apps/api/dist/src/common/uploads/content.js'));
test('VPS signature checks reject wrong declared type, truncated markers and false size',async()=>{
 for(const [mime,body] of [['image/png',Buffer.from('<html>synthetic</html>')],['image/jpeg',Buffer.from('not a jpeg')],['application/pdf',Buffer.from('%PDF-truncated')]])await assert.rejects(validateSourceContent(body,mime,body.length));
 await assert.rejects(validateSourceContent(Buffer.from('%PDF-1.4\n%%EOF'),'application/pdf',1));
});
test('VPS supported original image bytes and PDF bytes pass without re-encoding',async()=>{
 const sharp=api('sharp');for(const format of ['png','jpeg','webp','avif']){const body=await sharp({create:{width:4,height:7,channels:3,background:'#ab3d67'}})[format]().toBuffer(),copy=Buffer.from(body);await validateSourceContent(body,'image/'+format,body.length);assert.deepEqual(body,copy)}
 const jpeg=await sharp({create:{width:4,height:7,channels:3,background:'#ab3d67'}}).jpeg().toBuffer();for(const alias of ['image/jpg','image/pjpeg'])await validateSourceContent(jpeg,alias,jpeg.length);
 const PDF=api('pdfkit');const pdf=await new Promise(resolve=>{const doc=new PDF(),chunks=[];doc.on('data',b=>chunks.push(b));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.text('Synthetic content validation');doc.end()});await validateSourceContent(pdf,'application/pdf',pdf.length);
 const encrypted=await new Promise(resolve=>{const doc=new PDF({userPassword:'Synthetic-only-password'}),chunks=[];doc.on('data',b=>chunks.push(b));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.text('Private encrypted original');doc.end()});await validateSourceContent(encrypted,'application/pdf',encrypted.length);
 const fake=Buffer.alloc(40);Buffer.from([137,80,78,71,13,10,26,10]).copy(fake);fake.write('IEND',20);await assert.rejects(validateSourceContent(fake,'image/png',fake.length));
 const brokenPdf=Buffer.from('%PDF-1.4\n%%EOF');await assert.rejects(validateSourceContent(brokenPdf,'application/pdf',brokenPdf.length));
});
test('Unset TEST profile retains existing compatibility; invalid explicit profile fails closed',async()=>{
 delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;await validateSourceContent(Buffer.from('synthetic old TEST'),'image/png',18);
 process.env.ARTBOARD_DEPLOYMENT_PROFILE=' vps';await assert.rejects(validateSourceContent(Buffer.from('x'),'image/png',1));process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';
});
test('Security-patched csv parser remains compatible with actual import options and Unicode/newlines',()=>{
 const {parse}=api('csv-parse/sync');const pkg=JSON.parse(fs.readFileSync(path.join(path.dirname(api.resolve('csv-parse/sync')),'../../package.json'),'utf8'));assert.equal(pkg.version,'7.0.2');
 const parsed=parse('name,bio,extra\n"Đuro Masoničić","Prvi red\nDrugi, red",\n\n"Јована","  sadržaj  "\n',{columns:true,skip_empty_lines:true,trim:true,relax_column_count:true});assert.equal(parsed.length,2);assert.equal(parsed[0].name,'Đuro Masoničić');assert.equal(parsed[0].bio,'Prvi red\nDrugi, red');assert.equal(parsed[1].name,'Јована');assert.equal(parsed[1].extra,undefined);
});
test('Patched duplicate proto headers do not replace record prototype or pollute Object.prototype',()=>{
 const {parse}=api('csv-parse/sync');const [row]=parse('__proto__,__proto__,constructor,name\na,b,c,synthetic\n',{columns:true,group_columns_by_name:true});assert.equal(Object.getPrototypeOf(row),Object.prototype);assert.equal(Object.prototype.hasOwnProperty.call(row,'__proto__'),true);assert.deepEqual(row.__proto__,['a','b']);assert.equal({}.synthetic,undefined);assert.equal(row.name,'synthetic');
});
test('Compiled VPS multipart admission is shared, precedes buffering, and recovers after abort',async()=>{
 const {NestFactory}=api('@nestjs/core'),{Controller,Module,Post,Req,UseInterceptors}=api('@nestjs/common');const {FileInterceptor,FilesInterceptor}=require(path.resolve('apps/api/dist/src/common/uploads/multipart.js'));const http=require('node:http');let calls=0;
 class Probe{async first(req){calls++;await new Promise(r=>setTimeout(r,180));return{files:req.file?1:0}} second(req){calls++;return{files:req.files.length}}}
 Controller('upload-test')(Probe);for(const[name,interceptor]of [['first',FileInterceptor('file',{limits:{fileSize:1024*1024}})],['second',FilesInterceptor('images',33,{limits:{fileSize:1024*1024}})]]){const descriptor=Object.getOwnPropertyDescriptor(Probe.prototype,name);Post(name)(Probe.prototype,name,descriptor);Req()(Probe.prototype,name,0);UseInterceptors(interceptor)(Probe.prototype,name,descriptor)}
 class Root{}Module({controllers:[Probe]})(Root);const app=await NestFactory.create(Root,{logger:false});await app.listen(0,'127.0.0.1');const url=await app.getUrl(),target=new URL(url);
 const form=()=>{const f=new FormData();f.set('file',new Blob([Buffer.from('abc')]),'sample.png');return f};
 try{
  const one=fetch(url+'/upload-test/first',{method:'POST',body:form()});await new Promise(r=>setTimeout(r,60));const two=await fetch(url+'/upload-test/second',{method:'POST',body:new FormData()});assert.equal(two.status,503);assert.equal(two.headers.get('retry-after'),'2');assert.equal((await one).status,201);assert.equal(calls,1);
  const f=new FormData();for(let i=0;i<33;i++)f.append('images',new Blob([Buffer.from('x')]),'sample.png');const many=await fetch(url+'/upload-test/second',{method:'POST',body:f});assert.equal(many.status,201);assert.equal((await many.json()).files,33);
  await new Promise(resolve=>{const r=http.request({hostname:target.hostname,port:target.port,path:'/upload-test/first',method:'POST',headers:{'Content-Type':'multipart/form-data; boundary=abort','Content-Length':'1048576'}});r.on('error',()=>resolve());r.write('--abort\r\nContent-Disposition: form-data; name="file"; filename="x.png"\r\nContent-Type: image/png\r\n\r\npartial');setTimeout(()=>r.destroy(),20)});
  await new Promise(r=>setTimeout(r,80));assert.equal((await fetch(url+'/upload-test/first',{method:'POST',body:form()})).status,201);
 }finally{await app.close()}
});

test('Saved portfolio upload ownership runs before multipart; unset TEST guard compatibility retained',async()=>{
 delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;
 Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://synthetic:synthetic@127.0.0.1:1/unused',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'fixture',R2_PUBLIC_URL:'https://fixture.invalid'});
 const {PortfolioUploadGuard}=require(path.resolve('apps/api/dist/src/modules/portfolio-projects/portfolio-access.guard.js'));
 let lookups=0,authenticated=false;const request={params:{id:'10000000-0000-4000-8000-000000000001'}};const context={switchToHttp:()=>({getRequest:()=>request})};
 const auth={canActivate:async()=>{if(!authenticated)throw Error('Unauthenticated');request.artistUser={id:'owner'}}};
 const db={portfolioProject:{findFirst:async query=>{lookups++;assert.equal(query.where.artistAccountId,'owner');return authenticated==='owned'?{id:request.params.id}:null}}};
 const guard=new PortfolioUploadGuard(auth,db);process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';await assert.rejects(guard.canActivate(context));assert.equal(lookups,0);
 authenticated=true;await assert.rejects(guard.canActivate(context));assert.equal(lookups,1);authenticated='owned';assert.equal(await guard.canActivate(context),true);assert.equal(lookups,2);
 delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;authenticated=false;assert.equal(await guard.canActivate(context),true);assert.equal(lookups,2);process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';
});
