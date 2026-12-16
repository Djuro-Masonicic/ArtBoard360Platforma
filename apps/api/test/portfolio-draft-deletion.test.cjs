const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'postgresql://unused@127.0.0.1:1/unused',DIRECT_URL:'postgresql://unused@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',ADMIN_AUTH_SECRET:'isolated-delete-test',RESEND_API_KEY:''});
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
const {PortfolioProjectsService}=require('../src/modules/portfolio-projects/portfolio-projects.service');
test('deleting a draft removes only its own files, preserving source artist images and payment history',async()=>{
 const id='00000000-0000-4000-8000-000000000001',owned=`portfolio-projects/${id}/artworks/work.jpg`,removed=[];let deleted=0,usage=0;
 const service=new PortfolioProjectsService({portfolioExportUsage:{count:async()=>usage},portfolioProject:{delete:async query=>{assert.equal(query.where.artistAccountId,'owner');deleted++}}},{deleteFile:async key=>removed.push(key)});
 service.readProject=async()=>({id,artistAccountId:'owner',status:'DRAFT',profileImageStoragePath:'artist-submissions/original/profile.jpg',artworks:[{storagePath:owned},{storagePath:owned},{storagePath:'artists/original/work.jpg'}],versions:[]});
 await assert.rejects(()=>service.deleteDraftForArtist('foreign',id),e=>e.getStatus()===404);assert.equal(deleted,0);
 usage=1;await assert.rejects(()=>service.deleteDraftForArtist('owner',id),e=>e.getStatus()===409);assert.equal(deleted,0);
 usage=0;const result=await service.deleteDraftForArtist('owner',id);assert.equal(result.deleted,true);assert.equal(deleted,1);assert.deepEqual(removed,[owned]);
});
