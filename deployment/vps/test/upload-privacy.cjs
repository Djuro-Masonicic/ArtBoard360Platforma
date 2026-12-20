'use strict';
// Called inside the compiled-image private TLS fixture; zero provider network.
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
module.exports=async function(h){
 const {db,base,lifecycle,storage,objects,deletes,image,pdf,token,artist,record,sha,setFailPublic}=h;
 const request=async(path,{method='GET',body,auth}={})=>{const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:'Bearer '+auth}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=Buffer.from(await r.arrayBuffer());return {status:r.status,headers:r.headers,data,json:()=>JSON.parse(data.toString())}};
 const login=await request('/auth/login',{method:'POST',body:{email:'reviewer@example.invalid',password:'Synthetic-admin-123!'}});assert.equal(login.status,201);const admin=login.json().token;
 const submission=h.savedSubmission.id;
 let r=await request(`/artist-submissions/${submission}`,{auth:admin});assert.equal(r.status,200);let snapshot=r.json();
 const pdfPath=`/artist-submissions/${submission}/files/portfolio-pdf`;
 for(const auth of [undefined,token,'invalid'])assert.equal((await request(pdfPath,{auth})).status,401);
 r=await request(pdfPath,{auth:admin});assert.equal(r.status,200);assert.equal(sha(r.data),sha(pdf));assert.match(r.headers.get('content-disposition'),/attachment/);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 assert(snapshot.portfolioPdfUrl.includes('/api/admin/submissions/'));assert(!snapshot.portfolioPdfUrl.includes('r2.cloudflarestorage'));
 const originals=await db.$queryRaw`SELECT f.* FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE o."referenceId"=${submission}::uuid`;
 assert(originals.every(f=>objects.has('fixture-private/'+f.sealedKey)));assert(originals.every(f=>!objects.has('fixture-public/'+f.publicKey)));
 const wrong=await request(`/artist-submissions/${randomUUID()}/files/${originals[0].id}`,{auth:admin});assert.equal(wrong.status,404);
 record('private-original-PDF-auth-and-reference-binding',{anonymous:401,artist:401,admin:200,foreign:404,unapprovedPublicObjects:0,bytes:r.data.length});
 if(process.env.UPLOAD_WEB_FIXTURE==='true'){
  const path=`http://upload-web:3000/api/admin/submissions/${submission}/files/portfolio-pdf`;
  assert.equal((await fetch(path)).status,401);const r=await fetch(path,{headers:{Cookie:'artboard_admin_session='+admin}});assert.equal(r.status,200);assert.equal(sha(Buffer.from(await r.arrayBuffer())),sha(pdf));assert.equal(r.headers.get('cache-control'),'private, no-store');record('compiled-Web-private-file-auth-proxy',{anonymous:401,admin:200});
 }
 const file=()=>({buffer:image,size:image.length,mimetype:'image/png',originalname:'synthetic.png'});
 const signed=async()=>{const r=await request('/artworks/upload-url',{method:'POST',auth:token,body:{entityType:'artwork',fileName:'synthetic.png',mimeType:'image/png',fileSizeBytes:image.length}});assert.equal(r.status,201,r.data.toString());return r.json()};
 const allocate=async()=>{const signedObject=await signed();assert.equal(signedObject.completionRequired,true);assert.equal(signedObject.bucket,'fixture-private');assert(signedObject.expiresIn<=300);const u=new URL(signedObject.signedUrl);assert.equal(Number(u.searchParams.get('X-Amz-Expires')),signedObject.expiresIn);assert(!u.searchParams.has('x-amz-checksum-crc32'),'Never sign the checksum of an absent request body');const headers=u.searchParams.get('X-Amz-SignedHeaders');assert(headers.includes('content-type')&&headers.includes('content-length'));const [f]=await db.$queryRaw`SELECT * FROM "UploadObject" WHERE "publicKey"=${signedObject.path}`;return {signedObject,f}};
 assert.equal((await request('/artworks/upload-complete',{method:'POST',body:{path:'not-owned'}})).status,401);
 const {signedObject,f}=await allocate();assert(!objects.has('fixture-public/'+f.publicKey));objects.set('fixture-private/'+f.incomingKey,{body:image,mime:'image/png'});
 await assert.rejects(lifecycle.prepareSigned(randomUUID(),f.publicKey));
 await lifecycle.prepareSigned(artist.id,f.publicKey);
 const sealed=objects.get('fixture-private/'+f.sealedKey);assert.equal(sha(sealed.body),sha(image));
 objects.set('fixture-private/'+f.incomingKey,{body:Buffer.from('synthetic replacement after validation'),mime:'image/png'});
 const completed=await request('/artworks/upload-complete',{method:'POST',auth:token,body:{path:signedObject.path}});assert.equal(completed.status,201,completed.data.toString());assert.equal(sha(objects.get('fixture-public/'+f.publicKey).body),sha(image));
 const repeated=await request('/artworks/upload-complete',{method:'POST',auth:token,body:{path:signedObject.path}});assert.equal(repeated.status,201,repeated.data.toString());assert.equal(await db.artwork.count({where:{artistId:artist.id,imageUrl:signedObject.publicUrl}}),1);
 await assert.rejects(db.$executeRaw`UPDATE "UploadObject" SET "sha256"=${'0'.repeat(64)} WHERE id=${f.id}::uuid`);
 await assert.rejects(db.$executeRaw`UPDATE "UploadObject" SET "sealedKey"='foreign/key' WHERE id=${f.id}::uuid`);
 await assert.rejects(db.$executeRaw`UPDATE "UploadOperation" SET state='CLEANING' WHERE id=${f.operationId}::uuid`);
 record('signed-upload-private-300s-size-type-bound-seal-and-replay',{anonymous:401,foreign:'rejected',replays:2,artworks:1,incomingReplacementAffectsSealed:false});
 // Actual bogus content declared PNG must fail finalization and never publish.
 const bad=await allocate();objects.set('fixture-private/'+bad.f.incomingKey,{body:Buffer.alloc(image.length),mime:'image/png'});const rejected=await request('/artworks/upload-complete',{method:'POST',auth:token,body:{path:bad.f.publicKey}});assert.equal(rejected.status,400);assert(!objects.has('fixture-public/'+bad.f.publicKey));
 // Fail first public write after committed artwork; recovery publishes exact sealed bytes.
 const retry=await allocate();objects.set('fixture-private/'+retry.f.incomingKey,{body:image,mime:'image/png'});setFailPublic(1);
 const failed=await request('/artworks/upload-complete',{method:'POST',auth:token,body:{path:retry.f.publicKey}});assert.equal(failed.status,503,failed.data.toString());assert(!objects.has('fixture-public/'+retry.f.publicKey));assert.equal(await db.artwork.count({where:{imageUrl:retry.signedObject.publicUrl}}),1);
 await lifecycle.recover();assert.equal(sha(objects.get('fixture-public/'+retry.f.publicKey).body),sha(image));
 // Conditional write collision verifies bytes, not a mutable provider metadata hash.
 await assert.rejects(storage.publishManagedImage(retry.f.publicKey,Buffer.from('replacement'),'image/png',sha(Buffer.from('replacement'))));
 record('signed-content-rejection-and-publication-outbox',{bogus:400,temporaryFailure:503,recovered:true,conditionalOverwrite:'rejected'});
 const parallel=await allocate();objects.set('fixture-private/'+parallel.f.incomingKey,{body:image,mime:'image/png'});
 const simultaneous=await Promise.all([1,2].map(()=>request('/artworks/upload-complete',{method:'POST',auth:token,body:{path:parallel.f.publicKey}})));
 assert(simultaneous.every(r=>[201,503].includes(r.status)));assert(simultaneous.some(r=>r.status===201));
 assert.equal((await request('/artworks/upload-complete',{method:'POST',auth:token,body:{path:parallel.f.publicKey}})).status,201);
 assert.equal(await db.artwork.count({where:{imageUrl:parallel.signedObject.publicUrl}}),1);
 const expired=await allocate();await db.$executeRaw`UPDATE "UploadOperation" SET "expiresAt"=CURRENT_TIMESTAMP - interval '1 second' WHERE id=${expired.f.operationId}::uuid`;
 assert.equal((await request('/artworks/upload-complete',{method:'POST',auth:token,body:{path:expired.f.publicKey}})).status,404);
 // A response with headers but a stalled body must stop on cancellation.
 const priorSend=h.client.send;const stalled=await allocate();
 h.client.send=async command=>command.constructor.name==='GetObjectCommand'?{ContentLength:image.length,Body:new(require('stream').Readable)({read(){}})}:priorSend(command);
 const abort=new AbortController(),started=Date.now();setTimeout(()=>abort.abort(),30);
 await assert.rejects(storage.readManagedPrivate(stalled.f.incomingKey,image.length,abort.signal));assert(Date.now()-started<2000);h.client.send=priorSend;
 record('parallel-completion-expiry-and-stream-cancellation',{statuses:simultaneous.map(r=>r.status),duplicates:0,expired:404,cancellationMs:Date.now()-started});

 // No objects from COMMITTED operations may be collected, even when expiresAt is old.
 const committedPrivate='fixture-private/'+f.sealedKey,delBefore=deletes.length;for(let n=0;n<3;n++)await lifecycle.recover();assert(objects.has(committedPrivate));assert(!deletes.slice(delBefore).includes(committedPrivate));
 // Expired OPEN -> CLEANING prevents a late commit, only exact owned private keys removed.
 const abandoned=await lifecycle.begin('REVISION',randomUUID());const staged=await lifecycle.stage(abandoned.id,file(),'submission-artwork');const [ab]=await db.$queryRaw`SELECT * FROM "UploadObject" WHERE "operationId"=${abandoned.id}::uuid`;
 await assert.rejects(storage.deleteManagedPrivate('artists/'+artist.id+'/foreign.png'));
 await lifecycle.abandon(abandoned.id);for(let n=0;n<8;n++)await lifecycle.recover();assert(!objects.has('fixture-private/'+staged.path));await assert.rejects(db.$transaction(tx=>lifecycle.commit(tx,abandoned.id)));
 // Emulate provider PUT finishing after initial cleanup; retained tombstone reaping removes it.
 objects.set('fixture-private/'+ab.incomingKey,{body:image,mime:'image/png'});await db.$executeRaw`UPDATE "UploadObject" SET "cleanedAt"=CURRENT_TIMESTAMP - interval '2 hours' WHERE id=${ab.id}::uuid`;
 await lifecycle.recover();assert(!objects.has('fixture-private/'+ab.incomingKey));assert(objects.has(committedPrivate));assert(deletes.every(k=>k.startsWith('fixture-private/upload-quarantine/v3/')));
 record('cleanup-fencing-tombstones-and-late-provider-PUT',{lateCommit:'rejected',lateObjectReaped:true,activeOrForeignDeleted:false,publicDeletes:0});
 // Revisions may legitimately remove one flagged work without uploading a replacement.
 r=await request(`/artist-submissions/${submission}/request-revision`,{method:'POST',auth:admin,body:{message:'Synthetic revision.',artworkIds:[snapshot.artworks[0].id]}});assert.equal(r.status,201,r.data.toString());
 const revision=appRevision();let revisionToken;revision.mail.sendArtistSubmissionRevision=async input=>{revisionToken=new URL(input.url).hash.slice(1)};
 // Re-request captures the one-use token and supersedes the previous request.
 r=await request(`/artist-submissions/${submission}/request-revision`,{method:'POST',auth:admin,body:{message:'Synthetic revision capture.',artworkIds:[snapshot.artworks[0].id]}});assert.equal(r.status,201);assert(revisionToken);
 r=await request(`/artist-submissions/revisions/files/${snapshot.artworks[0].id}`,{method:'POST',body:{token:revisionToken}});assert.equal(r.status,201,r.data.toString());assert.equal(sha(r.data),sha(h.padded));
 const form=new FormData();form.set('token',revisionToken);form.set('removeArtworkIds',JSON.stringify([snapshot.artworks[0].id]));const noReplacement=await fetch(base+'/artist-submissions/revisions/resubmit',{method:'POST',headers:{'x-submission-revision-token':revisionToken},body:form});assert.equal(noReplacement.status,201,await noReplacement.text());
 assert.equal((await request(`/artist-submissions/revisions/files/${snapshot.artworks[1].id}`,{method:'POST',body:{token:revisionToken}})).status,410);
 record('revision-private-token-read-and-remove-without-replacement',{privateRead:201,resubmit:201,spentToken:410});
 // Approval failure leaves only committed intent. Recovery publishes images, never source PDF.
 snapshot=(await request(`/artist-submissions/${submission}`,{auth:admin})).json();setFailPublic(1);
 r=await request(`/artist-submissions/${submission}`,{method:'PATCH',auth:admin,body:{expectedUpdatedAt:snapshot.updatedAt,fullName:snapshot.fullName,email:snapshot.email,city:snapshot.city,biography:snapshot.biography,confirmedRules:true,status:'APPROVED',disciplines:['ilustracija'],portfolioLinks:[],socialLinks:['https://example.invalid/artist'],keptArtworkIds:snapshot.artworks.map(w=>w.id)}});assert.equal(r.status,200,r.data.toString());assert.equal(r.json().publicationPending,true);
 for(let n=0;n<10;n++)await lifecycle.recover();const publicPdf=originals.find(f=>f.mimeType==='application/pdf');assert(!objects.has('fixture-public/'+publicPdf.publicKey));
 const after=await db.$queryRaw`SELECT f.* FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE o."referenceId"=${submission}::uuid AND f."publicationRequested"`;
 assert.equal(after.length,snapshot.artworks.length+2);assert(after.every(f=>f.publishedAt&&objects.has('fixture-public/'+f.publicKey)));
 assert((await db.$queryRaw`SELECT count(*)::int n FROM "AuditLog" WHERE action='submission.review' AND "entityId"=${submission}::uuid`)[0].n>0);
 record('approval-outbox-recovery-private-PDF-and-audit',{publishedImages:after.length,publicPDF:false,audit:true});
 function appRevision(){return h.app.get(require('/app/apps/api/dist/src/modules/artist-submissions/submission-revisions.service').SubmissionRevisionsService)}
};
