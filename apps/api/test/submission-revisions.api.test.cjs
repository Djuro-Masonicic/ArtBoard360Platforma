// Real Nest/Prisma/PostgreSQL; synthetic storage and mail. Never reads .env.
const assert=require('node:assert/strict'),{test,before,after,beforeEach}=require('node:test');
const path=require('node:path'),{randomUUID,createHash}=require('node:crypto');
const url=new URL(process.env.ARTBOARD_BILLING_TEST_DATABASE_URL||'postgresql://invalid/invalid');
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/artboard_recurring_test');
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:url.toString(),DIRECT_URL:url.toString(),R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',ADMIN_AUTH_SECRET:'isolated',SITE_BASE_URL:'https://example.invalid'});
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const{Module,ValidationPipe,UnauthorizedException}=require('@nestjs/common'),{NestFactory}=require('@nestjs/core');
const{PrismaService}=require('../src/prisma/prisma.service'),{ArtistSubmissionsService}=require('../src/modules/artist-submissions/artist-submissions.service');
const{SubmissionRevisionsService}=require('../src/modules/artist-submissions/submission-revisions.service'),{SubmissionRevisionGuard}=require('../src/modules/artist-submissions/submission-revision.guard');
const{ArtistSubmissionsController}=require('../src/modules/artist-submissions/artist-submissions.controller'),{AdminAuthGuard}=require('../src/modules/auth/admin-auth.guard');
const{AuthService}=require('../src/modules/auth/auth.service');
const{ResendMailService}=require('../src/mail/resend-mail.service'),{R2StorageService}=require('../src/storage/r2-storage.service');
let db,app,base,mails,notifications,uploads,deletes,failMail,onUpload;
const originalFetch=global.fetch;
before(async()=>{
 db=new PrismaService();await db.$connect();
 const storage={async uploadFile(data){const file={path:'synthetic/'+randomUUID(),publicUrl:'https://storage.invalid/'+randomUUID()};uploads.push(file);if(onUpload)await onUpload(data);return file},async deleteFile(key){deletes.push(key)}};
 const mail={async sendArtistSubmissionRevision(data){mails.push(data);if(failMail)throw Error('Synthetic mail failure')},async sendArtistSubmissionNotification(data){notifications.push(data)},async sendArtistAccountSetupEmail(){throw Error('Unexpected account creation')}};
 class TestApp{};Module({controllers:[ArtistSubmissionsController],providers:[ArtistSubmissionsService,SubmissionRevisionsService,SubmissionRevisionGuard,AdminAuthGuard,{provide:AuthService,useValue:{getAuthenticatedAdminUser(token){if(token!=='synthetic-admin')throw new UnauthorizedException();return{id:'synthetic-admin'}}}},{provide:PrismaService,useValue:db},{provide:R2StorageService,useValue:storage},{provide:ResendMailService,useValue:mail}]})(TestApp);
 app=await NestFactory.create(TestApp,{logger:["error"],abortOnError:false});app.useGlobalPipes(new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true}));await app.listen(0,'127.0.0.1');base=await app.getUrl();
 global.fetch=(input,init)=>{assert.equal(new URL(String(input)).hostname,'127.0.0.1','External network forbidden');return originalFetch(input,init)};
});
beforeEach(()=>{mails=[];notifications=[];uploads=[];deletes=[];failMail=false;onUpload=null;app.get(SubmissionRevisionGuard).buckets.clear()});
after(async()=>{global.fetch=originalFetch;await app?.close();await db?.$disconnect()});
async function fixture(count=7){return db.artistSubmission.create({data:{fullName:'Test Artist',email:randomUUID()+'@example.invalid',city:'Podgorica',biography:Array(90).fill('umjetnost').join(' '),confirmedRules:true,adminNotes:'PRIVATE ADMIN NOTE',profilePhotoUrl:'https://storage.invalid/profile.png',coverPhotoUrl:'https://storage.invalid/cover.png',artworks:{create:Array.from({length:count},(_,i)=>({originalFileName:`Rad ${i+1}.png`,imageUrl:`https://storage.invalid/${randomUUID()}.png`,storagePath:`existing/${randomUUID()}`,mimeType:'image/png',fileSizeBytes:300,orderIndex:i}))}},include:{artworks:{orderBy:{orderIndex:'asc'}}}})}
async function post(route,body,admin=false){const r=await fetch(base+'/artist-submissions'+route,{method:'POST',headers:{...(body instanceof FormData?{'X-Submission-Revision-Token':String(body.get('token')??'')}:{'Content-Type':'application/json'}),...(admin?{Authorization:'Bearer synthetic-admin'}:{})},body:body instanceof FormData?body:JSON.stringify(body)});return{status:r.status,body:await r.json()}}
async function request(s,message='Zamijeni označeni rad kvalitetnijom fotografijom.'){return post(`/${s.id}/request-revision`,{message,artworkIds:[s.artworks[0].id]},true)}
const token=()=>new URL(mails.at(-1).url).hash.slice(1);
const context=t=>post('/revisions/context',{token:t});
function form(t,ids,file=false){const f=new FormData();f.set('token',t);f.set('removeArtworkIds',JSON.stringify(ids));f.set('reply','Uklonjen problematičan rad.');if(file)f.append('featuredWorks',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAVsAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'Novi rad.png');return f}
test('only an authenticated admin can request corrections; foreign artwork and empty explanation are rejected',async()=>{
 const s=await fixture(),other=await fixture();
 assert.equal((await post(`/${s.id}/request-revision`,{message:'Testna poruka za izmjenu',artworkIds:[s.artworks[0].id]})).status,401);
 assert.equal((await post(`/${s.id}/request-revision`,{message:'Testna poruka za izmjenu',artworkIds:[other.artworks[0].id]},true)).status,400);
 assert.equal((await post(`/${s.id}/request-revision`,{message:' ',artworkIds:[]},true)).status,400);
 assert.equal(mails.length,0);assert.equal(await db.artistSubmissionRevisionRequest.count({where:{submissionId:s.id}}),0);
});
test('private request stores a hash, sends to the applicant, exposes only correction fields and deduplicates send',async()=>{
 const s=await fixture(),r=await request(s);assert.equal(r.status,201);assert.equal(r.body.emailSent,true);assert.equal(mails[0].email,s.email);assert.equal(mails[0].works.length,1);
 const t=token(),stored=await db.artistSubmissionRevisionRequest.findFirstOrThrow({where:{submissionId:s.id}});
 assert.equal(stored.tokenHash,createHash('sha256').update(t).digest('hex'));assert.notEqual(stored.tokenHash,t);assert(!JSON.stringify(r.body).includes(t));
 const ctx=await context(t);assert.equal(ctx.status,201);assert.equal(ctx.body.artworks.filter(w=>w.flagged).length,1);
 for(const secret of ['PRIVATE ADMIN NOTE',s.email,'storagePath','tokenHash'])assert(!JSON.stringify(ctx.body).includes(secret));
 assert.equal((await request(s)).body.emailSent,true);assert.equal(mails.length,1);assert.equal(await db.artistSubmissionRevisionRequest.count({where:{submissionId:s.id}}),1);
});
test('artist corrects the same application, retains six works and original details, notifies admins, cannot reuse the link',async()=>{
 const s=await fixture();await request(s);const t=token();
 const r=await post('/revisions/resubmit',form(t,[s.artworks[0].id]));assert.equal(r.status,201,JSON.stringify(r.body));
 const updated=await db.artistSubmission.findUniqueOrThrow({where:{id:s.id},include:{artworks:true}});
 assert.equal(updated.status,'PENDING');assert.equal(updated.artworks.length,6);assert.equal(updated.biography,s.biography);assert.equal(updated.email,s.email);assert.equal(updated.adminNotes,s.adminNotes);assert.equal(updated.approvedArtistId,null);
 assert.equal(notifications.length,1);assert.equal(notifications[0].submissionId,s.id);assert.deepEqual(deletes,[s.artworks[0].storagePath]);
 assert.equal((await context(t)).status,410);assert.equal((await post('/revisions/resubmit',form(t,[]))).status,410);assert.equal(notifications.length,1);
 const admin=await originalFetch(base+`/artist-submissions/${s.id}`,{headers:{Authorization:'Bearer synthetic-admin'}});const body=await admin.json();assert(body.revisionRequest.completedAt);assert.equal(body.revisionRequest.reply,'Uklonjen problematičan rad.');
});
test('six-work application requires a replacement, rejects unrelated removal and cannot retain flagged works',async()=>{
 const s=await fixture(6);await request(s);const t=token();
 assert.equal((await post('/revisions/resubmit',form(t,[]))).status,400);
 assert.equal((await post('/revisions/resubmit',form(t,[randomUUID()]))).status,400);
 assert.equal((await post('/revisions/resubmit',form(t,[s.artworks[0].id]))).status,400);assert.equal(uploads.length,0);assert.equal((await context(t)).status,201);
 const r=await post('/revisions/resubmit',form(t,[s.artworks[0].id],true));assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(uploads.length,1);
 const artworks=await db.artistSubmissionArtwork.findMany({where:{submissionId:s.id},orderBy:{orderIndex:'asc'}});assert.equal(artworks.length,6);assert.equal(artworks[5].originalFileName,'Novi rad.png');assert.equal(artworks[5].orderIndex,5);
});
test('new request revokes old links; expiry, changed recipient, rejection and approval prevent edits',async()=>{
 const s=await fixture();await request(s);const old=token();await request(s,'Druga poruka: molimo zamijeni označeni rad.');const t=token();
 assert.equal((await context(old)).status,410);assert.equal((await context(t)).status,201);
 await db.artistSubmissionRevisionRequest.updateMany({where:{submissionId:s.id,supersededAt:null},data:{expiresAt:new Date(Date.now()-1000)}});assert.equal((await context(t)).status,410);
 await request(s);const current=token();await db.artistSubmission.update({where:{id:s.id},data:{email:'changed-'+randomUUID()+'@example.invalid'}});assert.equal((await context(current)).status,410);
 for(const status of ['APPROVED','REJECTED']){const a=await fixture();await request(a);const value=token();await db.artistSubmission.update({where:{id:a.id},data:{status}});assert.equal((await context(value)).status,410);assert.equal((await request(a)).status,status==='APPROVED'?409:201)}
});
test('mail failure is explicit and a retry issues a working replacement link',async()=>{
 const s=await fixture();failMail=true;const r=await request(s);const failedToken=token();assert.equal(r.body.emailSent,false);assert.equal(r.body.submission.revisionRequest.notifiedAt,null);
 failMail=false;const retry=await request(s);assert.equal(retry.body.emailSent,true);assert.equal((await context(failedToken)).status,410);assert.equal((await context(token())).status,201);
});
test('concurrent resubmissions commit once and approval during upload revokes the link and cleans temporary uploads',async()=>{
 const s=await fixture();await request(s);const t=token();const results=await Promise.all([post('/revisions/resubmit',form(t,[s.artworks[0].id])),post('/revisions/resubmit',form(t,[s.artworks[0].id]))]);assert.deepEqual(results.map(r=>r.status).sort(),[201,410]);assert.equal(notifications.length,1);
 const a=await fixture(6);await request(a);const next=token();onUpload=async()=>{await db.artistSubmission.update({where:{id:a.id},data:{status:'APPROVED'}})};
 assert.equal((await post('/revisions/resubmit',form(next,[a.artworks[0].id],true))).status,410);assert.equal(uploads.length,1);assert(deletes.includes(uploads[0].path));assert.equal(await db.artistSubmissionArtwork.count({where:{submissionId:a.id}}),6);
});
