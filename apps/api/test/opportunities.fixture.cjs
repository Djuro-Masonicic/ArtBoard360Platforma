// A disposable local database; real Nest controllers/guards, fake mail and storage.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..');
async function opportunityHarness(options={}){
 const result=spawnSync('docker',['inspect',options.container||'artboard-allsecure-test-20261201'],{encoding:'utf8',windowsHide:true});assert.equal(result.status,0,'Local test PostgreSQL must be running');
 const container=JSON.parse(result.stdout)[0],cfg=Object.fromEntries(container.Config.Env.map(v=>{const i=v.indexOf('=');return[v.slice(0,i),v.slice(i+1)]}));
 const port=container.NetworkSettings.Ports['5432/tcp'][0];assert(['127.0.0.1','0.0.0.0'].includes(port.HostIp));
 const url=new URL('postgresql://127.0.0.1:'+port.HostPort);url.username=cfg.POSTGRES_USER||'postgres';url.password=cfg.POSTGRES_PASSWORD;url.pathname='/'+(cfg.POSTGRES_DB||'postgres');
 const {Client}=require('pg'),admin=new Client({connectionString:url.href});await admin.connect();
 const database='artboard_opportunities_test_'+randomUUID().replaceAll('-','');assert(/^artboard_opportunities_test_[a-f0-9]{32}$/.test(database));
 let app,db;const cleanup=async()=>{if(app)await app.close();else if(db)await db.$disconnect();await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()',[database]);await admin.query('DROP DATABASE IF EXISTS "'+database+'"');const remaining=await admin.query('SELECT 1 FROM pg_database WHERE datname=$1',[database]);assert.equal(remaining.rowCount,0);await admin.end();};
 try{
 await admin.query('CREATE DATABASE "'+database+'"');url.pathname='/'+database;
 Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:url.href,DIRECT_URL:url.href,ADMIN_AUTH_SECRET:'isolated-opportunity-tests-only',ADMIN_SEED_EMAIL:'reviewer@example.invalid',ADMIN_SEED_PASSWORD:'Synthetic-review-123!',RESEND_API_KEY:'',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',SITE_BASE_URL:'https://example.invalid',BILLING_WORKER_ENABLED:'false'});
 if(options.inspection)Object.assign(process.env,{PORTFOLIO_RECOVERY_WORKER_ENABLED:'false',PROMOTION_WORKER_ENABLED:'false',QR_CARD_WORKER_ENABLED:'false',UPLOAD_RECOVERY_WORKER_ENABLED:'false'});
 const schema=spawnSync(process.execPath,[path.join(root,'node_modules/prisma/build/index.js'),'db','push'],{cwd:path.join(root,'apps/api'),env:process.env,encoding:'utf8',windowsHide:true,timeout:60000});assert.equal(schema.status,0,'Disposable test schema setup failed: '+(schema.stderr||'').slice(-250));
 require('ts-node').register({project:path.join(root,'apps/api/tsconfig.json'),transpileOnly:true});require('reflect-metadata');
 const{Module,ValidationPipe}=require('@nestjs/common'),{NestFactory}=require('@nestjs/core'),{PrismaService}=require('../src/prisma/prisma.service'),{AuthService}=require('../src/modules/auth/auth.service'),{AuthController}=require('../src/modules/auth/auth.controller'),{AdminAuthGuard}=require('../src/modules/auth/admin-auth.guard'),{ArtistAuthGuard}=require('../src/modules/auth/artist-auth.guard'),{OpportunitiesController}=require('../src/modules/opportunities/opportunities.controller'),{OpportunitiesService}=require('../src/modules/opportunities/opportunities.service'),{ResendMailService}=require('../src/mail/resend-mail.service'),{R2StorageService}=require('../src/storage/r2-storage.service');
 const messages=[],objects=new Map(),deleted=[],mail={fail:false,async sendOpportunitySubmissionNotification(data){if(this.fail)throw Error('Synthetic mail failure');messages.push({kind:'submission',...data})},async sendOpportunityReviewNotification(data){if(this.fail)throw Error('Synthetic mail failure');messages.push({kind:'review',...data})}};
 const storage={async uploadFile(input){const key=(input.entityType==='artwork'?'artists/'+input.recordId+'/artwork/':'opportunity-test/'+input.recordId+'/')+randomUUID()+'/'+input.fileName;objects.set(key,input.body);return{path:key,publicUrl:'https://storage.invalid/'+key}},async deleteFile(key){deleted.push(key);objects.delete(key)}};
 const controllers=[AuthController,OpportunitiesController],providers=[PrismaService,AuthService,AdminAuthGuard,ArtistAuthGuard,OpportunitiesService,{provide:ResendMailService,useValue:mail},{provide:R2StorageService,useValue:storage}];
 if(options.admin){
  const features=[
   ['artist-submissions/artist-submissions','ArtistSubmissionsController','ArtistSubmissionsService'],
   ['artists/artists','ArtistsController','ArtistsService'],
   ['artworks/admin-artworks','AdminArtworksController',null],
   ['portfolio-projects/admin-portfolio-projects','AdminPortfolioProjectsController',null],
  ];
  for(const[file,controller,service]of features){if(options.inspection&&!file.startsWith("artists/"))continue;controllers.push(require('../src/modules/'+file+'.controller')[controller]);if(service)providers.push(require('../src/modules/'+file+'.service')[service]);}
  controllers.push(require('../src/modules/artists/artists.controller').AdminArtistsController);
  for(const[file,name]of [['artist-submissions/submission-revisions','SubmissionRevisionsService'],['artworks/artworks','ArtworksService'],['portfolio-projects/portfolio-projects','PortfolioProjectsService'],['portfolio-projects/portfolio-commerce','PortfolioCommerceService'],['artist-dashboard/artist-dashboard','ArtistDashboardService']]){if(options.inspection&&!["PortfolioCommerceService","ArtistDashboardService"].includes(name))continue;providers.push(require('../src/modules/'+file+'.service')[name]);}
  if(!options.inspection)providers.push(require('../src/modules/artist-submissions/submission-revision.guard').SubmissionRevisionGuard);
  const dashboard=require('../src/modules/artist-dashboard/artist-dashboard.controller');controllers.push(dashboard.AdminArtistDeletionController,dashboard.ArtistDashboardController);providers.push(dashboard.ArtistSensitiveActionGuard);
  controllers.push(require('../src/modules/portfolio-projects/portfolio-commerce.controller').AdminPortfolioPurchasesController);
  const {SubscriptionOverviewService}=require('../src/modules/artist-subscriptions/subscription-overview.service');providers.push(options.inspection?SubscriptionOverviewService:{provide:SubscriptionOverviewService,useValue:{get(){throw Error('Subscription rendering is outside this admin fixture')}}});
  if(options.inspection){controllers.push(require('../src/modules/artist-inspection/artist-inspection.controller').ArtistInspectionController);providers.push(require('../src/modules/artist-inspection/artist-inspection.service').ArtistInspectionService,require('../src/modules/artist-inspection/artist-inspection.guard').ArtistInspectionGuard);}
  for(const name of ['sendArtistSubmissionNotification','sendArtistAccountSetupEmail','sendArtistSubmissionRevision','sendArtistDeletionAcknowledgement','sendArtistDeletionNotification'])mail[name]=async data=>{if(mail.fail)throw Error('Synthetic mail failure');messages.push({kind:name,...data});};
 }
 class TestModule{}Module({controllers,providers})(TestModule);
 app=await NestFactory.create(TestModule,{logger:false,abortOnError:false});if(options.inspection){const{requestContext}=require('../src/observability/request-context');app.use((req,res,next)=>requestContext.run({requestId:randomUUID()},next));}app.useGlobalPipes(new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true}));await app.listen(0,'127.0.0.1');db=app.get(PrismaService);
 const base=await app.getUrl();async function request(route,{method='GET',token,body,form,headers={}}={}){const response=await fetch(base+route,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(!form&&body!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:form??(body===undefined?undefined:JSON.stringify(body))});const data=await response.json().catch(()=>null);return{status:response.status,body:data,headers:Object.fromEntries(response.headers)};}
 const auth=await request('/auth/login',{method:'POST',body:{email:process.env.ADMIN_SEED_EMAIL,password:process.env.ADMIN_SEED_PASSWORD}});assert.equal(auth.status,201);
 return{app,db,request,base,token:auth.body.token,messages,mail,objects,deleted,database,close:cleanup};
 }catch(error){await cleanup();throw error}
}
module.exports={opportunityHarness};
