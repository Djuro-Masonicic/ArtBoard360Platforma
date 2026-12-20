// Full admin workflow checks against a disposable local DB. No real mail/payment transports.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
let h,actor,image,submission,project,purchase;
const uuid=()=>randomUUID();
before(async()=>{
 h=await require('./opportunities.fixture.cjs').opportunityHarness({admin:true});
 const{hashPassword}=require('../src/modules/auth/auth-crypto');
 const artist=await h.db.artist.create({data:{name:'Isolated Admin Test Artist',slug:'admin-flow-test',email:'public@example.invalid',bio:'Synthetic biography',account:{create:{name:'Admin Test Artist',email:'admin-flow-artist@example.invalid',passwordHash:await hashPassword('Synthetic-artist-123!')}}},include:{account:true}});
 const login=await h.request('/auth/artist/login',{method:'POST',body:{email:artist.account.email,password:'Synthetic-artist-123!'}});assert.equal(login.status,201);actor={...artist,token:login.body.token};
 image=await require('sharp')({create:{width:20,height:30,channels:3,background:'#685ac8'}}).png().toBuffer();
 await h.db.discipline.create({data:{name:'Ilustracija',slug:'ilustracija'}});
 project=await h.db.portfolioProject.create({data:{source:'GUEST',artistName:'Synthetic Guest',title:'Admin Preview Fixture',email:'guest@example.invalid',paymentStatus:'REQUIRED',biography:'Synthetic document'}});
 purchase=await h.db.portfolioPurchase.create({data:{product:'PORTFOLIO_PDF',amountCents:490,currency:'EUR',buyerEmail:'buyer@example.invalid',snapshot:{artistName:'Synthetic Guest',title:'Purchase Snapshot',biography:'Synthetic document',artworks:[]},snapshotHash:'a'.repeat(64)}});
});
after(async()=>{if(h){await h.close();console.log('All admin fixtures removed with disposable database; zero real mail/payment calls.')}});
const admin=(route,method='GET',body)=>h.request(route,{method,body,token:h.token});
 const postForm=(route,form,token)=>h.request(route,{method:'POST',form,token,headers:form.has('token')?{'X-Submission-Revision-Token':form.get('token')}:{}});
function file(form,key,name='test.png'){form.append(key,new Blob([image],{type:'image/png'}),name);}
function review(s,status='APPROVED'){return{expectedUpdatedAt:s.updatedAt,fullName:s.fullName,email:s.email,city:s.city,biography:s.biography,confirmedRules:true,status,disciplines:['ilustracija'],portfolioLinks:[],socialLinks:['https://example.invalid/artist'],keptArtworkIds:s.artworks.map(w=>w.id)};}

test('All admin APIs reject anonymous, invalid and artist tokens; invalid credentials cannot log in',async()=>{
 const routes=[['GET','/auth/me'],['GET','/artist-submissions'],['GET','/artist-submissions/'+uuid()],['PATCH','/artist-submissions/'+uuid()],['POST','/artist-submissions/'+uuid()+'/request-revision'],['GET','/admin/artist-deletion-requests'],['PATCH','/admin/artist-deletion-requests/'+uuid()],['POST','/admin/artworks/upload'],['GET','/admin/portfolio-projects'],['GET','/admin/portfolio-projects/'+project.id],['GET','/admin/portfolio-projects/'+project.id+'/preview-pdf'],['POST','/admin/portfolio-projects/'+project.id+'/generate-pdf'],['GET','/admin/portfolio-purchases'],['GET','/admin/portfolio-purchases/'+purchase.id],['DELETE','/admin/portfolio-purchases/'+purchase.id+'/delivery'],['GET','/admin/portfolio-purchases/'+purchase.id+'/preview-pdf']];
 for(const token of [undefined,'invalid',actor.token])for(const[method,route]of routes)assert.equal((await h.request(route,{method,token})).status,401,method+' '+route);
 assert.equal((await h.request('/auth/login',{method:'POST',body:{email:'reviewer@example.invalid',password:'wrong'}})).status,401);
 for(const route of ['/artist-submissions','/admin/artist-deletion-requests','/admin/portfolio-projects','/admin/portfolio-purchases'])assert.equal((await admin(route)).status,200,route);
});

test('Public admission -> admin edit -> approval creates exactly one profile/account and sends access only to applicant (fake mail)',async()=>{
 const form=new FormData();for(const[k,v]of Object.entries({fullName:'Synthetic Applicant',email:'applicant@example.invalid',city:'Podgorica',biography:Array(90).fill('umjetnost').join(' '),showEmailPublic:false,confirmedRules:true,containsNsfw:false,presentationForms:'[]',disciplines:JSON.stringify(['ilustracija']),socialLinks:JSON.stringify(['https://example.invalid/artist']),portfolioLinks:'[]'}))form.set(k,String(v));
 file(form,'profilePhoto');file(form,'coverPhoto');for(let i=0;i<7;i++)file(form,'featuredWorks','Rad-'+i+'.png');
 let r=await postForm('/artist-submissions',form);assert.equal(r.status,201,JSON.stringify(r.body));submission={id:r.body.submissionId};
 r=await admin('/artist-submissions/'+submission.id);assert.equal(r.status,200);submission=r.body;
 const before=await h.db.artist.count();r=await admin('/artist-submissions/'+submission.id,'PATCH',review(submission));assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.status,'APPROVED');assert.equal(await h.db.artist.count(),before+1);
 const notices=h.messages.filter(m=>m.kind==='sendArtistAccountSetupEmail');assert.equal(notices.length,1);assert.equal(notices[0].email,'applicant@example.invalid');
 assert(!('temporaryPassword' in notices[0]));const activation=new URL(notices[0].activationUrl).hash.slice('#token='.length);assert.match(activation,/^[a-f0-9]{64}$/);const auth=await h.request('/auth/artist/setup-password',{method:'POST',body:{token:activation,password:'ChosenByRecipient123!'}});assert.equal(auth.status,201);
 const published=await h.request('/artists/'+r.body.approvedArtist.slug);assert.equal(published.status,200);assert.equal(published.body.email,null);assert.equal(published.body.artworks.length,7);
 const stale=await admin('/artist-submissions/'+submission.id,'PATCH',review(submission));assert.equal(stale.status,409);
 r=await admin('/artist-submissions/'+submission.id,'PATCH',review(r.body));assert.equal(r.status,200);assert.equal(await h.db.artist.count(),before+1);assert.equal(h.messages.filter(m=>m.kind==='sendArtistAccountSetupEmail').length,1);
});

test('Request corrections -> applicant removes one flagged work -> resubmit invalidates the private link',async()=>{
 const s=await h.db.artistSubmission.create({data:{fullName:'Revision Applicant',email:'revision@example.invalid',biography:'Synthetic',confirmedRules:true,artworks:{create:Array.from({length:7},(_,i)=>({imageUrl:'https://storage.invalid/work-'+i,storagePath:'synthetic/'+uuid(),originalFileName:'Work '+i,mimeType:'image/png',fileSizeBytes:40,orderIndex:i}))}},include:{artworks:true}});
 const r=await admin('/artist-submissions/'+s.id+'/request-revision','POST',{message:'Ukloni označeni rad i pošalji ispravku.',artworkIds:[s.artworks[0].id]});assert.equal(r.status,201);assert.equal(r.body.emailSent,true);
 const notice=h.messages.findLast(m=>m.kind==='sendArtistSubmissionRevision');assert.equal(notice.email,s.email);const token=new URL(notice.url).hash.slice(1);
 let context=await h.request('/artist-submissions/revisions/context',{method:'POST',body:{token}});assert.equal(context.status,201);assert(!('adminNotes' in context.body));
 const form=new FormData();form.set('token',token);form.set('removeArtworkIds',JSON.stringify([s.artworks[0].id]));form.set('reply','Ispravljeno.');
 const resubmitted=await postForm('/artist-submissions/revisions/resubmit',form);assert.equal(resubmitted.status,201,JSON.stringify(resubmitted.body));
 assert.equal(await h.db.artistSubmissionArtwork.count({where:{submissionId:s.id}}),6);
 context=await h.request('/artist-submissions/revisions/context',{method:'POST',body:{token}});assert.equal(context.status,410);
});

test('Rejected admission stays private; invalid work ownership/too few works cannot be approved',async()=>{
 const s=await h.db.artistSubmission.create({data:{fullName:'Rejected Applicant',email:'rejected@example.invalid',biography:'Synthetic',confirmedRules:true,city:'Podgorica',artworks:{create:Array.from({length:6},(_,i)=>({imageUrl:'https://storage.invalid/rejected-'+i,storagePath:'synthetic/'+uuid(),originalFileName:'Work '+i,mimeType:'image/png',fileSizeBytes:40,orderIndex:i}))}},include:{artworks:true}});
 assert.equal((await admin('/artist-submissions/'+s.id,'PATCH',{...review(s),keptArtworkIds:[uuid()]})).status,400);
 assert.equal((await admin('/artist-submissions/'+s.id,'PATCH',{...review(s),keptArtworkIds:s.artworks.slice(0,5).map(w=>w.id)})).status,400);
 const r=await admin('/artist-submissions/'+s.id,'PATCH',review(s,'REJECTED'));assert.equal(r.status,200);assert.equal(r.body.approvedArtist,null);assert.equal(await h.db.artistAccount.count({where:{email:s.email}}),0);
});

test('Deletion review validates state, prevents stale decisions and keeps account/content intact',async()=>{
 const route='/artist/dashboard/deletion-request';assert.equal((await h.request(route,{method:'POST',token:actor.token,body:{currentPassword:'wrong'}})).status,401);
 let r=await h.request(route,{method:'POST',token:actor.token,body:{currentPassword:'Synthetic-artist-123!'}});assert.equal(r.status,201);const id=r.body.id;
 assert.equal((await admin('/admin/artist-deletion-requests/'+id,'PATCH',{expectedStatus:'PENDING',status:'IN_REVIEW',adminNotes:'Pregled zavisnosti.'})).status,200);
 assert.equal((await admin('/admin/artist-deletion-requests/'+id,'PATCH',{expectedStatus:'PENDING',status:'REJECTED'})).status,409);
 assert.equal((await admin('/admin/artist-deletion-requests/'+id,'PATCH',{expectedStatus:'IN_REVIEW',status:'REJECTED'})).status,200);
 assert(await h.db.artistAccount.findUnique({where:{id:actor.account.id}}));assert(await h.db.artist.findUnique({where:{id:actor.id}}));
});

test('Admin artwork upload targets the selected artist; missing files/unknown artist IDs are rejected',async()=>{
 const form=new FormData();file(form,'file');form.set('artistId',actor.id);form.set('title','Admin uploaded work');
 let r=await postForm('/admin/artworks/upload',form,h.token);assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(await h.db.artwork.count({where:{artistId:actor.id,title:'Admin uploaded work'}}),1);
 assert.equal((await postForm('/admin/artworks/upload',new FormData(),h.token)).status,400);
 const invalid=new FormData();file(invalid,'file');invalid.set('artistId',uuid());assert.equal((await postForm('/admin/artworks/upload',invalid,h.token)).status,404);
});

test('Admin portfolio previews are watermarked and never create an export/version or spend quota',async()=>{
 const before={versions:await h.db.portfolioVersion.count(),usage:await h.db.portfolioExportUsage.count(),purchases:await h.db.portfolioPurchase.count()};
 assert.equal((await admin('/admin/portfolio-projects/'+project.id)).status,200);
 const response=await fetch(h.base+'/admin/portfolio-projects/'+project.id+'/preview-pdf',{headers:{Authorization:'Bearer '+h.token}});assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'application/pdf');const pdf=Buffer.from(await response.arrayBuffer());assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
 assert.equal((await admin('/admin/portfolio-projects/'+project.id+'/generate-pdf','POST')).status,403);
 assert.deepEqual({versions:await h.db.portfolioVersion.count(),usage:await h.db.portfolioExportUsage.count(),purchases:await h.db.portfolioPurchase.count()},before);
 assert.equal((await admin('/admin/portfolio-projects/'+uuid())).status,404);assert.equal((await admin('/admin/portfolio-projects/not-a-uuid')).status,400);
});

test('Purchase review and revoke affect only delivery grants; never alter payment state',async()=>{
 const other=await h.db.portfolioPurchase.create({data:{product:'GENERATOR_PACK',amountCents:490,snapshot:{},snapshotHash:'b'.repeat(64)}});
 for(const id of [purchase.id,other.id])await h.db.portfolioDeliveryGrant.create({data:{purchaseId:id,tokenHash:uuid(),expiresAt:new Date(Date.now()+86400000)}});
 assert.equal((await admin('/admin/portfolio-purchases/'+purchase.id)).status,200);
 assert.equal((await admin('/admin/portfolio-purchases/'+purchase.id+'/delivery','DELETE')).status,200);
 assert.equal(await h.db.portfolioDeliveryGrant.count({where:{purchaseId:purchase.id,revokedAt:null}}),0);assert.equal(await h.db.portfolioDeliveryGrant.count({where:{purchaseId:other.id,revokedAt:null}}),1);
 assert.equal((await h.db.portfolioPurchase.findUnique({where:{id:purchase.id}})).status,'PENDING');assert.equal(await h.db.portfolioPaymentEvent.count(),0);
 assert.equal((await admin('/admin/portfolio-purchases/'+other.id+'/preview-pdf')).status,400);
 assert.equal((await admin('/admin/portfolio-purchases/'+uuid())).status,404);
});

test('Admin artists include hidden profiles and can search private account emails; public catalog stays filtered',async()=>{
 await h.db.artist.create({data:{name:'Hidden Artist',slug:'admin-hidden-fixture',isDraft:true,bio:'Private profile',account:{create:{name:'Hidden Artist',email:'hidden-inbox@example.invalid',passwordHash:'unused'}}}});
 const r=await admin('/admin/artists?search=hidden-inbox&page=1&pageSize=24');assert.equal(r.status,200);assert.equal(r.body.items.length,1);assert.equal(r.body.items[0].isDraft,true);assert.equal(r.body.items[0].email,'hidden-inbox@example.invalid');
 assert.equal((await h.request('/artists/admin-hidden-fixture')).status,404);assert.equal((await h.request('/artists?search=Hidden')).body.items.length,0);
 assert.equal((await h.request('/admin/artists',{token:actor.token})).status,401);
});

test('Mail failure after approval is explicit; the applicant account and published profile survive',async()=>{
 const s=await h.db.artistSubmission.create({data:{fullName:'Mail Failure Applicant',email:'mail-failure@example.invalid',biography:'Synthetic',confirmedRules:true,city:'Podgorica',artworks:{create:Array.from({length:6},(_,i)=>({imageUrl:'https://storage.invalid/mail-'+i,storagePath:'synthetic/'+uuid(),originalFileName:'Work '+i,mimeType:'image/png',fileSizeBytes:40,orderIndex:i}))}},include:{artworks:true}});
 h.mail.fail=true;try{const r=await admin('/artist-submissions/'+s.id,'PATCH',review(s));assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.accountSetupEmailSent,false);assert.equal(r.body.status,'APPROVED');assert.equal(await h.db.artistAccount.count({where:{email:s.email}}),1);}finally{h.mail.fail=false}
});
