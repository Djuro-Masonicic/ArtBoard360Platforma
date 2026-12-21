// Synthetic repository only: exercise public/admin/detail service contracts without a DB or storage.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {test}=require('node:test'),{build}=require('esbuild');require('reflect-metadata');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/nsfw-catalog-api');
async function services(){
 fs.mkdirSync(out,{recursive:true});
 await build({stdin:{resolveDir:root,contents:`export{ArtistsService}from'./apps/api/src/modules/artists/artists.service';export{StatsService}from'./apps/api/src/modules/stats/stats.service';`},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:path.join(out,'services.cjs'),tsconfig:path.join(root,'apps/api/tsconfig.json'),plugins:[{name:'no-providers',setup(b){
  b.onResolve({filter:/(prisma\/prisma.service|storage\/r2-storage.service)$/},a=>({path:a.path.includes('prisma')?'prisma':'storage',namespace:'fixture'}));
  b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path==='prisma'?'export class PrismaService {}':'export class R2StorageService {}',loader:'ts'}));
 }}]});return require(path.join(out,'services.cjs'));
}
const makeArtist=(id,isNsfw,extra={})=>({id,slug:id,name:id,isNsfw,isArchived:false,isDraft:false,profileImageUrl:`https://synthetic.invalid/${id}/portrait`,profileThumbnailUrl:`https://synthetic.invalid/${id}/thumb`,thumbnailUrl:`https://synthetic.invalid/${id}/thumbnail`,coverImageUrl:`https://synthetic.invalid/${id}/cover`,artworks:[{id:id+'-work',imageUrl:`https://synthetic.invalid/${id}/work`}],collections:[{id:id+'-collection',coverImageUrl:`https://synthetic.invalid/${id}/collection`}],disciplines:[{discipline:{id:'painting',name:'Slikarstvo',slug:'slikarstvo'}}],socialLinks:[],testimonials:[],_count:{artworks:1,testimonials:0},...extra});
function matches(artist,where={}){
 if(where.AND&&!where.AND.every(w=>matches(artist,w)))return false;
 return ['slug','isArchived','isDraft','isNsfw'].every(key=>where[key]===undefined||artist[key]===where[key]);
}
test('Published NSFW identities retain portraits but not artwork/cover URLs; profile/admin retain full media',async()=>{
 const {ArtistsService,StatsService}=await services();
 const rows=[makeArtist('ordinary',false),makeArtist('adult',true),makeArtist('draft',true,{isDraft:true}),makeArtist('archived',true,{isArchived:true})];
 const prisma={artist:{findMany:async q=>rows.filter(a=>matches(a,q.where)).slice(q.skip,q.skip+q.take),count:async q=>rows.filter(a=>matches(a,q.where)).length,findFirst:async q=>rows.find(a=>matches(a,q.where))??null},artwork:{count:async q=>rows.filter(a=>matches(a,q.where.artist)).reduce((sum,a)=>sum+a.artworks.length,0)},artistDiscipline:{findMany:async q=>[...new Set(rows.filter(a=>matches(a,q.where.artist)).flatMap(a=>a.disciplines.map(d=>d.discipline.id)))].map(disciplineId=>({disciplineId}))},$transaction:async promises=>Promise.all(promises)};
 const service=new ArtistsService(prisma,{}),query={page:1,pageSize:100,includeNsfw:true};
 const list=await service.listArtists(query);assert.equal(list.meta.total,2);assert.deepEqual(list.items.map(a=>a.id),['ordinary','adult']);
 const adult=list.items.find(a=>a.isNsfw);assert(adult);assert.equal(adult.name,'adult');assert.equal(adult.slug,'adult');assert.equal(adult.counts.artworks,1);assert.equal(adult.disciplines[0].slug,'slikarstvo');
 assert.deepEqual(adult.artworks,[]);assert.deepEqual(adult.collections,[]);
 for(const key of ['profileImageUrl','profileThumbnailUrl'])assert.equal(adult[key],rows[1][key]);
 for(const key of ['thumbnailUrl','coverImageUrl'])assert.equal(adult[key],null);
 for(const key of ['thumbnailUrl','coverImageUrl'])assert(!JSON.stringify(adult).includes(rows[1][key]));
 assert(!JSON.stringify(adult).includes(rows[1].artworks[0].imageUrl));
 assert(!JSON.stringify(adult).includes(rows[1].collections[0].coverImageUrl));
 assert.equal(list.items[0].artworks[0].imageUrl,rows[0].artworks[0].imageUrl);
 assert.equal((await service.listArtists({...query,includeNsfw:false})).meta.total,1,'Explicit safe-only lists remain available');
 assert.equal((await service.listArtists({page:1,pageSize:100})).meta.total,1,'Existing list API default remains unchanged');
 const next=await service.listArtists({...query,page:2,pageSize:1});assert.equal(next.meta.total,2);assert.equal(next.items[0].id,'adult');
 const detail=await service.getArtistBySlug('adult');assert.equal(detail.artworks[0].imageUrl,rows[1].artworks[0].imageUrl);assert.equal(detail.coverImageUrl,rows[1].coverImageUrl);
 await assert.rejects(()=>service.getArtistBySlug('draft'),{status:404});await assert.rejects(()=>service.getArtistBySlug('archived'),{status:404});
 const admin=await service.listForAdmin({page:1,pageSize:100});assert.equal(admin.meta.total,4);assert.equal(admin.items.find(a=>a.id==='adult').artworks[0].imageUrl,rows[1].artworks[0].imageUrl);
 assert.deepEqual(await new StatsService(prisma).getArtBoardStats(),{artists:2,artworks:2,disciplines:1});
});
