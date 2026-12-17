const assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module'),{test}=require('node:test'),{build}=require('esbuild');
test('stars survive the memory draft, keep inclusion independent, and map guest IDs consistently for preview and purchase',async()=>{
 const root=path.resolve(__dirname,'../../..');const result=await build({stdin:{resolveDir:root,contents:`export{toggleFeaturedArtwork}from'./apps/web/lib/portfolio-featured-artworks';export{createGuestPortfolioMemoryAdapter}from'./apps/web/lib/guest-portfolio-memory';export{guestDocumentForm}from'./apps/web/lib/portfolio-guest-transport';`,loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:path.join(root,'apps/web/tsconfig.json')});
 const compiled=new Module('isolated-featured',module);compiled.paths=module.paths;compiled._compile(result.outputFiles[0].text,'isolated-featured.cjs');const{toggleFeaturedArtwork,createGuestPortfolioMemoryAdapter,guestDocumentForm}=compiled.exports;
 const adapter=createGuestPortfolioMemoryAdapter({artistName:'Test',email:'test@example.invalid'});
 try{
  await adapter.uploadArtworks(adapter.getSnapshot(),[new File([new Uint8Array([137,80,78,71])],'test.png',{type:'image/png'})]);let p=adapter.getSnapshot();const id=p.artworks[0].id;
  const first=toggleFeaturedArtwork(p,id);assert.equal(first.sections.featured,true);assert.deepEqual(first.featuredArtworkIds,[id]);p=await adapter.updateProject(p.id,{documentSelection:first});
  assert.deepEqual(adapter.getSnapshot().documentSelection.featuredArtworkIds,[id]);assert.equal(p.artworks[0].isSelected,true);
  for(const preview of [true,false]){const form=await guestDocumentForm(p,adapter,'operation','secret',preview),raw=JSON.parse(form.get('document'));assert.deepEqual(raw.project.documentSelection.featuredArtworkIds,['guest-work-0']);assert.equal(form.getAll('images').length,1);}
  p=await adapter.updateArtwork(p.id,id,{isSelected:false});assert.deepEqual(p.documentSelection.featuredArtworkIds,[id]);assert.equal(p.artworks[0].isSelected,false);
  assert.deepEqual(toggleFeaturedArtwork(p,id).featuredArtworkIds,[]);assert.deepEqual(adapter.getSnapshot().documentSelection.featuredArtworkIds,[id],'toggle returns a new value without mutating the draft');
 }finally{adapter.dispose?.();}
});
