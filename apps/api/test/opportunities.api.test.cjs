const{test,before,after}=require('node:test'),assert=require('node:assert/strict');let h;
before(async()=>{h=await require('./opportunities.fixture.cjs').opportunityHarness()});after(async()=>{if(h){await h.close();console.log('Disposable opportunity database removed; no real emails sent.')}});
const submission=(overrides={})=>({title:'Testni poziv za umjetnike',type:'OPEN_CALL',description:'Detaljan opis probnog oglasa.',conditions:'Probni uslovi.',countryCode:'ME',city:'Podgorica',isOpenEnded:true,applicationMethod:'EMAIL',applyValue:'apply@example.invalid',organizerName:'Test organizacija',contactEmail:'organizer@example.invalid',organizerType:'NGO',consent:true,...overrides});
const form=values=>{const f=new FormData();for(const[k,v]of Object.entries(values))if(v!==undefined)f.set(k,String(v));return f;};
async function submit(values){const r=await h.request('/opportunities/submit',{method:'POST',form:form(values)});assert.equal(r.status,201,JSON.stringify(r.body));return r.body.submissionId;}
test('Admin approval of an open-ended public submission accepts the editor empty-date payload and publishes it',async()=>{
 const id=await submit(submission());let r=await h.request('/opportunities/'+id,{token:h.token});assert.equal(r.body.submissionStatus,'PENDING');assert.equal(r.body.isDraft,true);
 assert.equal((await h.request('/opportunities/public/'+id)).status,404);
 r=await h.request('/opportunities/'+id,{method:'PATCH',token:h.token,body:{submissionStatus:'APPROVED',isDraft:false,isOpenEnded:true,deadlineAt:''}});assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.deadlineAt,null);assert.equal(r.body.isDraft,false);
 r=await h.request('/opportunities/public/'+id);assert.equal(r.status,200);assert(!('contactEmail'in r.body));assert(!('reviewNotes'in r.body));assert(!('consentAcceptedAt'in r.body));
 const notes=h.messages.filter(m=>m.kind==='review'&&m.title===r.body.title);assert.equal(notes.length,1);assert.equal(notes[0].recipientEmail,'organizer@example.invalid');assert.equal(notes[0].approved,true);
 await h.request('/opportunities/'+id,{method:'PATCH',token:h.token,body:{submissionStatus:'APPROVED',isDraft:false}});assert.equal(h.messages.filter(m=>m.kind==='review'&&m.title===r.body.title).length,1);
});
test('Anonymous, invalid and artist tokens cannot moderate; a second valid admin can',async()=>{
 const id=await submit(submission({title:'Test pristupa administratora'}));
 for(const token of [undefined,'invalid'])for(const route of ['/opportunities/admin','/opportunities/'+id])assert.equal((await h.request(route,{token})).status,401);
 for(const method of ['PATCH','DELETE'])assert.equal((await h.request('/opportunities/'+id,{method,body:method==='PATCH'?{submissionStatus:'APPROVED'}:undefined})).status,401);
 const{hashPassword}=require('../src/modules/auth/auth-crypto');
 const artist=await h.db.artistAccount.create({data:{name:'Test Artist',email:'artist@example.invalid',passwordHash:await hashPassword('Synthetic-artist-123!'),artist:{create:{name:'Test Artist',slug:'test-opportunity-role',bio:'Isolated test profile',isDraft:true}}}});
 const artistLogin=await h.request('/auth/artist/login',{method:'POST',body:{email:artist.email,password:'Synthetic-artist-123!'}});assert.equal(artistLogin.status,201);
 assert.equal((await h.request('/opportunities/admin',{token:artistLogin.body.token})).status,401);
 assert.equal((await h.request('/opportunities/'+id,{method:'PATCH',token:artistLogin.body.token,body:{submissionStatus:'APPROVED'}})).status,401);
 const admin=await h.db.adminUser.create({data:{email:'second@example.invalid',name:'Second reviewer',passwordHash:await hashPassword('Synthetic-second-123!')}});
 const login=await h.request('/auth/login',{method:'POST',body:{email:admin.email,password:'Synthetic-second-123!'}});assert.equal(login.status,201);
 assert.equal((await h.request('/opportunities/'+id,{method:'PATCH',token:login.body.token,body:{submissionStatus:'REJECTED'}})).status,200);
});
test('Rejection stays private; archive and draft hide an approved opportunity',async()=>{
 const id=await submit(submission({title:'Test odbijanja i arhiviranja'}));let r=await h.request('/opportunities/'+id,{method:'PATCH',token:h.token,body:{submissionStatus:'REJECTED',isDraft:false,reviewNotes:'Potrebna je dorada.'}});assert.equal(r.status,200);assert.equal(r.body.isDraft,true);assert.equal((await h.request('/opportunities/public/'+id)).status,404);
 assert(h.messages.some(m=>m.kind==='review'&&m.approved===false&&m.reviewNotes==='Potrebna je dorada.'));
 for(const flags of [{submissionStatus:'APPROVED',isDraft:true},{submissionStatus:'APPROVED',isDraft:false,isArchived:true}]){await h.request('/opportunities/'+id,{method:'PATCH',token:h.token,body:flags});assert.equal((await h.request('/opportunities/public/'+id)).status,404);}
});
test('Changing a dated opportunity to open-ended clears its date; malformed dates are rejected',async()=>{
 const id=await submit(submission({title:'Test roka za prijavljivanje',isOpenEnded:false,deadlineAt:'2027-02-01'}));
 let r=await h.request('/opportunities/'+id,{method:'PATCH',token:h.token,body:{isOpenEnded:true}});assert.equal(r.status,200);assert.equal(r.body.deadlineAt,null);
 assert.equal((await h.request('/opportunities/'+id,{method:'PATCH',token:h.token,body:{deadlineAt:'not-a-date'}})).status,400);
 assert.equal((await h.request('/opportunities/submit',{method:'POST',form:form(submission({isOpenEnded:false}))})).status,400);
});
test('Cover upload and deletion are cleaned up; fake email failures do not lose submissions or saved decisions',async()=>{
 const f=form(submission({title:'Test uklanjanja naslovne fotografije'}));f.set('coverImage',new Blob([Buffer.from('synthetic-cover')],{type:'image/png'}),'test-cover.png');
 const created=await h.request('/opportunities/submit',{method:'POST',form:f});assert.equal(created.status,201);assert.equal(h.objects.size,1);
 const id=created.body.submissionId;assert.equal((await h.request('/opportunities/'+id,{method:'DELETE',token:h.token})).status,200);assert.equal(h.objects.size,0);assert.equal(h.deleted.length,1);assert.equal((await h.request('/opportunities/'+id,{token:h.token})).status,404);
 h.mail.fail=true;try{const r=await h.request('/opportunities/submit',{method:'POST',form:form(submission({title:'Test nedostupnog email servisa'}))});assert.equal(r.status,201);assert.equal(r.body.emailNotificationSent,false);assert.equal((await h.request('/opportunities/'+r.body.submissionId,{method:'PATCH',token:h.token,body:{submissionStatus:'APPROVED',isDraft:false}})).status,200);}finally{h.mail.fail=false}
});

test('Admin search and pagination include pending ads; public filters cannot expose them',async()=>{
 await h.db.opportunity.createMany({data:Array.from({length:26},(_,i)=>({title:'Pagination fixture '+i,slug:'pagination-fixture-'+i,description:'Synthetic pending ad',submissionStatus:'PENDING',isDraft:true,isOpenEnded:true}))});
 const first=await h.request('/opportunities/admin?search=Pagination%20fixture&page=1&pageSize=24&status=PENDING',{token:h.token});
 const second=await h.request('/opportunities/admin?search=Pagination%20fixture&page=2&pageSize=24&status=PENDING',{token:h.token});
 assert.equal(first.status,200);assert.equal(first.body.meta.total,26);assert.equal(first.body.meta.totalPages,2);assert.equal(first.body.items.length,24);assert.equal(second.body.items.length,2);
 assert.equal(new Set([...first.body.items,...second.body.items].map(item=>item.id)).size,26);
 const publicList=await h.request('/opportunities?search=Pagination%20fixture&includeDrafts=true&status=PENDING');assert.equal(publicList.status,200);assert.equal(publicList.body.items.length,0);
});
