const {test,before,after}=require('node:test');
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
let h,superToken,regularToken,artistToken,profiles,account,project;
const route=(id,view='dashboard')=>`/admin/artists/${id}/inspection/${view}`;
async function snapshot(){
 const tables=await h.db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'AuditLog' ORDER BY tablename`;
 const rows={};for(const{tablename}of tables)rows[tablename]=await h.db.$queryRawUnsafe(`SELECT to_jsonb(t) AS row FROM "${tablename.replaceAll('"','""')}" t ORDER BY to_jsonb(t)::text`);
 return JSON.stringify(rows);
}
before(async()=>{
 h=await require('./opportunities.fixture.cjs').opportunityHarness({admin:true,inspection:true,container:'artboard-super-admin-fixture'});
 regularToken=h.token;
 // db push is fixture-only; apply the real audit constraints from the migration.
 const migration=fs.readFileSync(path.join(__dirname,'../prisma/migrations/20261223100000_admin_support_roles/migration.sql'),'utf8');
 for(const sql of migration.slice(migration.indexOf('ALTER TABLE "AuditLog" DROP CONSTRAINT')).split(';').map(s=>s.trim()).filter(Boolean))await h.db.$executeRawUnsafe(sql.replace('DROP CONSTRAINT "AuditLog_action_check"','DROP CONSTRAINT IF EXISTS "AuditLog_action_check"'));
 const{hashPassword,signSessionToken}=require('../src/modules/auth/auth-crypto');
 const passwordHash=await hashPassword('SyntheticSuperAdmin123!');
 const admin=await h.db.adminUser.create({data:{email:'super@example.invalid',name:'Synthetic Super Admin',passwordHash,role:'SUPER_ADMIN'}});
 superToken=signSessionToken({sub:admin.id,email:admin.email,kind:'admin',exp:Math.floor(Date.now()/1000)+3600},process.env.ADMIN_AUTH_SECRET);
 profiles=[];
 for(const state of ['published','draft','archived','no-account','inactive']){
  const p=await h.db.artist.create({data:{name:'Synthetic '+state,slug:'support-'+state,isDraft:state==='draft',isArchived:state==='archived',bio:'Synthetic biography',profileImageUrl:'https://storage.invalid/avatar.png',coverImageUrl:'https://storage.invalid/cover.png',
   account:state==='no-account'?undefined:{create:{email:state+'@example.invalid',name:'Synthetic Artist',passwordHash,isActive:state!=='inactive'}}},include:{account:true}});
  await h.db.artistCollection.create({data:{artistId:p.id,title:'Synthetic collection',coverImageStoragePath:'PRIVATE_COLLECTION_SENTINEL'}});
  for(let n=0;n<7;n++)await h.db.artwork.create({data:{artistId:p.id,title:'Rad '+(n+1),imageUrl:'https://storage.invalid/'+n+'.png',storagePath:'PRIVATE_STORAGE_SENTINEL',orderIndex:n}});
  profiles.push(p);
 }
 account=profiles[1].account;
 const pending=await h.db.artistSubmission.create({data:{fullName:profiles[1].name,email:account.email,biography:'Synthetic biography',confirmedRules:true}});
 for(let n=0;n<7;n++)await h.db.artistSubmissionArtwork.create({data:{submissionId:pending.id,imageUrl:'https://storage.invalid/'+n+'.png',storagePath:'PRIVATE_SUBMISSION_SENTINEL',originalFileName:'work-'+n+'.png',mimeType:'image/png',fileSizeBytes:100,orderIndex:n}});
 artistToken=signSessionToken({sub:account.id,email:account.email,kind:'artist',sessionVersion:0,exp:Math.floor(Date.now()/1000)+3600},process.env.ADMIN_AUTH_SECRET);
 project=await h.db.portfolioProject.create({data:{artistAccountId:account.id,sourceArtistId:profiles[1].id,source:'ARTBOARD_PROFILE',artistName:'Synthetic draft',title:'Portfolio draft',publicShareToken:'PRIVATE_SHARE_SENTINEL',biography:'Synthetic biography',artworks:{create:{title:'Draft work',imageUrl:'https://storage.invalid/work.png',storagePath:'PRIVATE_STORAGE_SENTINEL'}}}});
 await h.db.promotionGeneration.create({data:{artistAccountId:account.id,operationKey:randomUUID(),versionNumber:1,contentHash:'0'.repeat(64),kind:'FREE',status:'FAILED',snapshot:{config:{template:1,title:'Generated snapshot',token:'PRIVATE_CONFIG_SENTINEL'},source:{secret:'PRIVATE_SOURCE_SENTINEL'}}}});
 await h.db.qrCardExport.create({data:{artistAccountId:account.id,operationKey:randomUUID(),versionNumber:1,kind:'FREE',status:'FAILED',expiresAt:new Date(),contentHash:'0'.repeat(64),pdfPath:'PRIVATE_FILE_SENTINEL',snapshot:{config:{template:'no-cover',name:'Exported QR'},secret:'PRIVATE_CONFIG_SENTINEL'}}});
 await h.db.promotionDraft.create({data:{artistAccountId:account.id,config:{template:1,title:'Saved Generator',token:'PRIVATE_CONFIG_SENTINEL'}}});
 await h.db.qrCardDraft.create({data:{artistAccountId:account.id,config:{template:'no-cover',name:'Saved QR',secret:'PRIVATE_CONFIG_SENTINEL'}}});
 await h.db.portfolioPurchase.create({data:{artistAccountId:account.id,product:'GENERATOR_PACK',amountCents:490,status:'FAILED',snapshot:{secret:'PRIVATE_SNAPSHOT_SENTINEL'},snapshotHash:'0'.repeat(64),providerPaymentRef:'PRIVATE_PROVIDER_SENTINEL'}});
});
after(async()=>{if(h)await h.close()});

for(const state of ['published','draft','archived','no-account','inactive'])test('SUPER_ADMIN inspects '+state+' without public visibility changes',async()=>{
 const p=profiles[['published','draft','archived','no-account','inactive'].indexOf(state)];
 for(const view of ['profile','dashboard']){const before=await snapshot();const r=await h.request(route(p.id,view),{token:superToken});assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.artist.artworks.length,7);assert.match(r.headers['cache-control'],/private, no-store/);assert(!JSON.stringify(r.body).includes('PRIVATE_'));assert.equal(await snapshot(),before);
  const row=await h.db.auditLog.findFirst({orderBy:{occurredAt:'desc'}});
  const admin=await h.app.get(require('../src/modules/auth/auth.service').AuthService).getAuthenticatedAdminUser(superToken);
  assert.equal(row.actorId,admin.id);assert.equal(row.entityId,p.id);assert.equal(row.action,'support.'+view);assert.equal(row.afterSummary.status,'ALLOWED');assert(row.requestId);assert(row.occurredAt instanceof Date);
 }
 const publicResult=await h.request('/artists/'+p.slug);assert.equal(publicResult.status,state==='draft'||state==='archived'?404:200);
});
for(const actor of ['anonymous','invalid','artist','ADMIN'])test(actor+' denied and audited on every inspection endpoint',async()=>{
 const token=actor==='anonymous'?undefined:actor==='invalid'?'invalid':actor==='artist'?artistToken:regularToken;
 for(const view of ['profile','dashboard','portfolio/'+project.id]){const before=await snapshot(),audits=await h.db.auditLog.count();const r=await h.request(route(profiles[1].id,view),{token});assert.equal(r.status,actor==='ADMIN'?403:401);assert.match(r.headers['cache-control'],/no-store/);assert.equal(await snapshot(),before);assert.equal(await h.db.auditLog.count(),audits+1);const row=await h.db.auditLog.findFirst({orderBy:{occurredAt:'desc'}});assert.equal(row.afterSummary.status,'DENIED');assert.equal(row.entityId,profiles[1].id);if(actor!=='ADMIN')assert.equal(row.actorId,null);else assert(row.actorId);}
});
test('Shared artist Dashboard independently returns all seven draft artworks',async()=>{
 const r=await h.request('/artist/dashboard',{token:artistToken});assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.artist.isDraft,true);assert.equal(r.body.artist.artworks.length,7);
});
test('Safe purchase, draft, quota and project data with no credentials or private file grants',async()=>{
 const before=await snapshot(),r=await h.request(route(profiles[1].id),{token:superToken});assert.equal(r.status,200);assert.equal(r.body.projects.portfolios[0].id,project.id);assert.equal(r.body.projects.purchases[0].status,'FAILED');assert.equal(r.body.projects.promotionDraft.config.title,'Saved Generator');assert.equal(r.body.projects.qrDraft.config.name,'Saved QR');assert.equal(r.body.projects.generations[0].config.title,'Generated snapshot');assert.equal(r.body.projects.qrCards[0].config.name,'Exported QR');assert(Object.values(r.body.subscription.capabilities).every(v=>v===false));assert.equal(r.body.subscription.billing.paymentMethod,null);
 const detail=await h.request(route(profiles[1].id,'portfolio/'+project.id),{token:superToken});assert.equal(detail.status,200);assert.equal(detail.body.artworks.length,1);assert(!JSON.stringify(detail.body).includes('PRIVATE_'));assert.equal(await snapshot(),before);
});
test('Cross-artist project ID cannot escape selected artist scope',async()=>{
 assert.equal((await h.request(route(profiles[0].id,'portfolio/'+project.id),{token:superToken})).status,404);
});

test('Premium, purchased credits and failed invoice history are read without card/provider data or quota writes',async()=>{
 const now=new Date(),start=new Date(now.getTime()-86400000),end=new Date(now.getTime()+29*86400000);
 const subscription=await h.db.artistSubscription.create({data:{artistAccountId:account.id,plan:'PLATINUM',status:'ACTIVE',provider:'allsecure',monthlyAmountCents:890,currentPeriodStart:start,currentPeriodEnd:end,nextBillingDate:end,registeredTransactionId:'PRIVATE_REGISTERED_CARD_SENTINEL',recurringConsentVersion:'premium-monthly-v1',billingCustomer:{card:'PRIVATE_CUSTOMER_SENTINEL'}}});
 const purchase=await h.db.portfolioPurchase.create({data:{artistAccountId:account.id,product:'GENERATOR_PACK',status:'PAID',amountCents:490,snapshot:{secret:'PRIVATE_SNAPSHOT_SENTINEL'},snapshotHash:'1'.repeat(64)}});
 const invoice=await h.db.subscriptionInvoice.create({data:{subscriptionId:subscription.id,periodStart:start,periodEnd:end,dueDate:now,amountCents:890,status:'ACTION_REQUIRED',attempts:{create:{operationKey:randomUUID(),kind:'RECURRING',status:'FAILED',attemptDate:now,gatewayTransactionId:'PRIVATE_PROVIDER_SENTINEL',settledAt:now}}}});
 const credit=await h.db.promotionCreditLedger.create({data:{artistAccountId:account.id,purchaseId:purchase.id,credits:10}});
 const generation=await h.db.promotionGeneration.create({data:{artistAccountId:account.id,operationKey:randomUUID(),versionNumber:2,kind:'PAID',status:'READY',snapshot:{},contentHash:'2'.repeat(64)}});
 try{
  const before=await snapshot(),r=await h.request(route(profiles[1].id),{token:superToken});
  assert.equal(r.status,200);assert.equal(r.body.subscription.effectivePlan,'PREMIUM');
  assert.equal(r.body.subscription.usage.instagram.purchased,9);assert.equal(r.body.subscription.usage.instagram.purchasedUsed,1);
  assert.equal(r.body.subscription.usage.portfolio.limit,5);assert.equal(r.body.projects.invoices[0].attempts[0].status,'FAILED');
  assert.equal(r.body.subscription.billing.paymentMethod,null);assert.equal(r.body.subscription.billing.cardRemoval,null);
  assert(!JSON.stringify(r.body).includes('PRIVATE_'));assert.equal(await snapshot(),before);
  await h.db.artistSubscription.update({where:{id:subscription.id},data:{currentPeriodEnd:new Date(now.getTime()-1000),status:'EXPIRED'}});
  const expiredBefore=await snapshot(),expired=await h.request(route(profiles[1].id),{token:superToken});
  assert.equal(expired.status,200);assert.equal(expired.body.subscription.effectivePlan,'FREE');assert.equal(expired.body.subscription.state,'EXPIRED');assert.equal(await snapshot(),expiredBefore);
 }finally{
  await h.db.subscriptionPaymentAttempt.deleteMany({where:{invoiceId:invoice.id}});await h.db.subscriptionInvoice.delete({where:{id:invoice.id}});
  await h.db.promotionCreditLedger.delete({where:{id:credit.id}});await h.db.portfolioPurchase.delete({where:{id:purchase.id}});
  await h.db.promotionGeneration.delete({where:{id:generation.id}});await h.db.artistSubscription.delete({where:{id:subscription.id}});
 }
});
test('Demotion takes effect on the next request without changing sessions',async()=>{
 const user=await h.app.get(require('../src/modules/auth/auth.service').AuthService).getAuthenticatedAdminUser(superToken);
 await h.db.adminUser.update({where:{id:user.id},data:{role:'ADMIN'}});assert.equal((await h.request(route(profiles[0].id),{token:superToken})).status,403);
 await h.db.adminUser.update({where:{id:user.id},data:{role:'SUPER_ADMIN'}});
});
test('No mutation handlers, charges, generations, mail or credit consumption',async()=>{
 const before=await snapshot();for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal((await h.request(route(profiles[1].id),{token:superToken,method,body:{}})).status,404);
 assert.equal(await snapshot(),before);assert.equal(h.messages.length,0);assert.equal(h.objects.size,0);
});
test('Audit failure closes access; normal administrative functions remain available',async()=>{
 await h.db.$executeRawUnsafe('ALTER TABLE "AuditLog" RENAME TO "AuditLog_offline"');
 try{assert.equal((await h.request(route(profiles[1].id),{token:superToken})).status,503)}finally{await h.db.$executeRawUnsafe('ALTER TABLE "AuditLog_offline" RENAME TO "AuditLog"')}
 assert.equal((await h.request('/admin/artists',{token:regularToken})).status,200);
});
test('Controlled role assignment is compare-and-set, audited and creates no account',async()=>{
 const{assignAdminRole}=require('../scripts/assign-admin-role');const user=await h.app.get(require('../src/modules/auth/auth.service').AuthService).getAuthenticatedAdminUser(regularToken);
 assert.equal(user.role,'ADMIN');await assignAdminRole(h.db,{id:user.id,expected:'ADMIN',role:'SUPER_ADMIN'});assert.equal((await h.request(route(profiles[0].id),{token:regularToken})).status,200);
 await assert.rejects(assignAdminRole(h.db,{id:user.id,expected:'ADMIN',role:'SUPER_ADMIN'}));
 await assignAdminRole(h.db,{id:user.id,expected:'SUPER_ADMIN',role:'ADMIN'});
 assert.equal((await h.db.adminUser.findUnique({where:{id:user.id}})).role,'ADMIN');
 await assert.rejects(assignAdminRole(h.db,{id:user.id,expected:'ADMIN',role:'OWNER'}));
 await assert.rejects(assignAdminRole(h.db,{id:'invalid',expected:'ADMIN',role:'SUPER_ADMIN'}));
});

test('Malformed inspection requests are rejected and audited without data access',async()=>{
 for(const suffix of ['dashboard?page=0','dashboard?page=-1','dashboard?page=1000000','unknown','portfolio/invalid']){
  const count=await h.db.auditLog.count();
  assert.equal((await h.request(route(profiles[1].id,suffix),{token:superToken})).status,400);
  assert.equal(await h.db.auditLog.count(),count+1);
 }
});

test('Bounded pagination and concurrent support reads preserve all business rows',async()=>{
 const ids=[];
 try{
  for(let n=0;n<25;n++)ids.push((await h.db.portfolioProject.create({data:{artistAccountId:account.id,source:'ARTBOARD_PROFILE',artistName:'Synthetic',title:'Page '+n}})).id);
  const before=await snapshot();
  const first=await h.request(route(profiles[1].id),{token:superToken});
  const second=await h.request(route(profiles[1].id,'dashboard?page=2'),{token:superToken});
  assert.equal(first.body.projects.portfolios.length,24);assert.equal(second.body.projects.portfolios.length,2);
  assert.equal(new Set([...first.body.projects.portfolios,...second.body.projects.portfolios].map(p=>p.id)).size,26);
  const concurrent=await Promise.all(Array.from({length:8},()=>h.request(route(profiles[1].id),{token:superToken})));
  assert(concurrent.every(r=>r.status===200));assert.equal(await snapshot(),before);
 }finally{await h.db.portfolioProject.deleteMany({where:{id:{in:ids}}})}
});

test('Real additive SQL preserves existing admin/audit rows and append-only/privacy constraints',async()=>{
 const {Client}=require('pg'),client=new Client({connectionString:process.env.DATABASE_URL});
 await client.connect();
 try{
  await client.query('BEGIN');
  await client.query('CREATE SCHEMA support_migration_probe');
  await client.query('SET LOCAL search_path = support_migration_probe, public');
  await client.query('CREATE TABLE "AdminUser" (id uuid PRIMARY KEY,email text,"passwordHash" text)');
  const id=randomUUID();await client.query('INSERT INTO "AdminUser" VALUES ($1,$2,$3)',[id,'synthetic@example.invalid','SYNTHETIC_PASSWORD_HASH']);
  const audit=fs.readFileSync(path.join(__dirname,'../prisma/migrations/20261220180000_add_application_errors_and_audit_logs/migration.sql'),'utf8');
  await client.query(audit.slice(audit.indexOf('CREATE TABLE "AuditLog"'),audit.indexOf('CREATE FUNCTION public.artboard_purge_application_errors')));
  await client.query(`INSERT INTO "AuditLog" ("actorId",action,release) VALUES ($1,'logs.list','before-migration')`,[id]);
  await client.query(fs.readFileSync(path.join(__dirname,'../prisma/migrations/20261223100000_admin_support_roles/migration.sql'),'utf8'));
  assert.deepEqual((await client.query('SELECT email,"passwordHash",role FROM "AdminUser"')).rows,[{email:'synthetic@example.invalid',passwordHash:'SYNTHETIC_PASSWORD_HASH',role:'ADMIN'}]);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM "AuditLog"')).rows[0].n,1);
  await client.query(`INSERT INTO "AuditLog" (action,release,"afterSummary") VALUES ('support.dashboard','after-migration','{"status":"DENIED"}')`);
  for(const sql of [
   `INSERT INTO "AuditLog" (action,release) VALUES ('support.dashboard','invalid')`,
   `INSERT INTO "AuditLog" (action,release,"afterSummary") VALUES ('logs.list','invalid','{"status":"DENIED"}')`,
   `INSERT INTO "AuditLog" (action,release,"afterSummary") VALUES ('support.profile','invalid','{"status":"ALLOWED"}')`,
   `INSERT INTO "AuditLog" (action,release,"afterSummary") VALUES ('support.profile','invalid','{"status":"DENIED","email":"private@example.invalid"}')`,
   'UPDATE "AuditLog" SET release=\'changed\'', 'DELETE FROM "AuditLog"', 'TRUNCATE "AuditLog"'
  ]){
   await client.query('SAVEPOINT rejected_write');await assert.rejects(client.query(sql));await client.query('ROLLBACK TO SAVEPOINT rejected_write');
  }
 }finally{await client.query('ROLLBACK');await client.end()}
});
