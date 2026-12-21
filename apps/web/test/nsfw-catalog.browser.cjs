// Real public catalogue/gate components, synthetic fixtures, all networking intercepted.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {build}=require('esbuild'),{chromium,webkit,expect}=require('@playwright/test'),sharp=require('sharp');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.tmp/nsfw-catalog-browser');
const artists=Array.from({length:18},(_,i)=>({id:'artist-'+i,name:(i<4?'Adult ':'Safe ')+String(i).padStart(2,'0'),slug:'artist-'+i,isNsfw:i<4,isDraft:false,isArchived:false,bio:i<4?'Podgorica':'Kotor',disciplines:[{id:i%2?'sculpture':'painting',slug:i%2?'skulptura':'slikarstvo',name:i%2?'Skulptura':'Slikarstvo'}],socialLinks:[],testimonials:[],counts:{artworks:18-i,testimonials:0},createdAt:'2026-12-21T00:00:00Z',updatedAt:'2026-12-21T00:00:00Z',profileImageUrl:'https://synthetic.invalid/'+(i<4?'adult':'safe')+'-portrait-'+i,coverImageUrl:'https://synthetic.invalid/'+(i<4?'adult':'safe')+'-cover-'+i,artworks:[{id:'work-'+i,title:'Work '+i,isFeatured:true,imageUrl:'https://synthetic.invalid/'+(i<4?'adult':'safe')+'-work-'+i}]}));
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const bundle=await build({stdin:{resolveDir:root,loader:'tsx',contents:`import{createRoot}from'react-dom/client';import{ArtistsPage}from'./apps/web/components/artists-page';import{NsfwProfileGate}from'./apps/web/components/nsfw-profile-gate';const artists=${JSON.stringify(artists)};createRoot(document.getElementById('root')).render(location.pathname.startsWith('/umjetnik/')?<NsfwProfileGate artistName="Adult 00" previewImageUrls={[]} slug="artist-0"><div id="profile-works">Direct profile works</div></NsfwProfileGate>:<ArtistsPage artists={artists} totalArtists={artists.length} communityAvatars={[]}/>);`},bundle:true,write:false,outdir:out,logLevel:'error',jsx:'automatic',tsconfig:path.join(root,'apps/web/tsconfig.json'),define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'local-links',setup(b){b.onResolve({filter:/components\/ui-link$/},()=>({path:'link',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'tsx',resolveDir:root,contents:'export default function Link(props){return <a {...props}/>;}'}));}}]});
 const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text,css=fs.readFileSync(path.join(root,'apps/web/app/globals.css'),'utf8')+'\n'+bundle.outputFiles.find(f=>f.path.endsWith('.css')).text;
 const html='<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'\nbody{margin:0}</style><div id="root"></div><script>'+js+'</script>';
 const png=await sharp({create:{width:600,height:800,channels:3,background:'#899db5'}}).png().toBuffer();
 const checks=[],errors=[],sensitiveRequests=[];
 for(const [name,engine] of [['chrome',chromium],['webkit',webkit]]){
  const browser=await engine.launch({headless:true,...(name==='chrome'?{channel:'chrome'}:{})});
  try{
   const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{const url=route.request().url();if(url.startsWith('http://fixture.invalid/'))return route.fulfill({contentType:'text/html',body:html});if(/\/adult-(cover|work)-/.test(url))sensitiveRequests.push(url);return url.startsWith('https://synthetic.invalid/')?route.fulfill({contentType:'image/png',body:png}):route.abort()});
   await page.goto('http://fixture.invalid/umjetnici');const cards=page.locator('.artboard-artist-catalog [data-ab-artist]');await expect(cards).toHaveCount(12);
   await expect(page.locator('#stats')).toContainText('18');
   const content=page.getByRole('combobox',{name:'Sadržaj profila'});
   await content.selectOption('adult');await expect(cards).toHaveCount(4);await expect(cards.first().getByRole('heading',{name:'Adult 00'})).toBeVisible();
   assert.equal(await cards.locator('img').count(),4);assert.equal(await cards.locator('.artboard-community__image-wrap img').count(),0);
   await expect(cards.first().locator('.artboard-community__avatar img')).toHaveAttribute('src','https://synthetic.invalid/adult-portrait-0');
   await expect(cards.first()).toContainText('Radovi su dostupni na profilu');
   assert.equal(await page.locator('#artists-showcase-catalog').getByRole('link',{name:/Adult/}).count(),0);
   await cards.first().hover();await page.waitForTimeout(1100);assert.equal(await cards.locator('.artboard-community__image-wrap img').count(),0,'Hover never reveals restricted artwork');
   await page.getByRole('button',{name:'Skulptura',exact:true}).click();await expect(cards).toHaveCount(2);
   await page.getByRole('button',{name:/Sve discipline/}).click();await expect(cards).toHaveCount(4);
   await page.getByRole('searchbox').fill('Adult 00');await expect(cards).toHaveCount(1);
   await content.selectOption('general');await expect(cards).toHaveCount(0);
   await page.getByRole('button',{name:'Poništi filtere'}).click();await expect(cards).toHaveCount(12);await expect(content).toHaveValue('all');
   await page.getByRole('button',{name:'Prikaži još',exact:true}).click();await expect(cards).toHaveCount(18);
   await content.selectOption('general');await expect(cards).toHaveCount(12);assert.equal(await cards.getByText('18+',{exact:true}).count(),0);
   await content.selectOption('adult');await expect(cards).toHaveCount(4);
   for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:1000});await content.scrollIntoViewIfNeeded();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' '+width+': filters do not overflow');
   }
   await page.setViewportSize({width:390,height:844});await cards.first().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,name+'-mobile.png')});
   await cards.first().getByRole('link').click();await expect(page).toHaveURL('http://fixture.invalid/umjetnik/artist-0');
   await expect(page.getByRole('checkbox')).toBeVisible();assert.equal(await page.locator('#profile-works').count(),0);
   await page.getByRole('checkbox').check();await page.getByRole('button',{name:/Nastavi|Uđi|Prikaži|Potvrdi/}).click();await expect(page.locator('#profile-works')).toBeVisible();
   checks.push(name+': portraits remain visible, filters/search/pagination, masked artwork on hover, responsive layout, profile link and existing 18+ consent PASS');
  }finally{await browser.close()}
 }
 assert.deepEqual(sensitiveRequests,[],'Restricted media is never requested by the catalogue');assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,sensitiveRequests,errors},null,2));console.log(JSON.stringify({checks,sensitiveRequests:0,errors:0}));
})().catch(e=>{console.error(e);process.exitCode=1});
