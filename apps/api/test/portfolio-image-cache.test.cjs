const assert = require('node:assert/strict'), path=require('node:path'), {test}=require('node:test');
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
const {cachedPortfolioImage}=require('../src/modules/portfolio-projects/portfolio-image-cache');
test('concurrent previews share one image download and reuse the same immutable bytes',async()=>{
 let downloads=0;const bytes=Buffer.from('image fixture'),url='https://storage.invalid/immutable/cache-coalescing';
 const load=async()=>{downloads++;await new Promise(r=>setTimeout(r,25));return bytes};
 const results=await Promise.all(Array.from({length:10},()=>cachedPortfolioImage(url,load)));
 assert.equal(downloads,1);assert(results.every(value=>value===bytes));assert.equal(await cachedPortfolioImage(url,load),bytes);assert.equal(downloads,1);
});
test('failed image reads can be retried; they are never cached as a missing artwork',async()=>{
 const url='https://storage.invalid/retry/image';let calls=0;
 await assert.rejects(()=>cachedPortfolioImage(url,async()=>{calls++;throw Error('temporary failure')}));
 const bytes=Buffer.from('recovered');assert.equal(await cachedPortfolioImage(url,async()=>{calls++;return bytes}),bytes);assert.equal(calls,2);
});
test('oversized cache entries are returned without retaining their memory',async()=>{
 const url='https://storage.invalid/large/image',bytes=Buffer.alloc(8*1024*1024+1);let calls=0;
 const load=async()=>{calls++;return bytes};await cachedPortfolioImage(url,load);await cachedPortfolioImage(url,load);assert.equal(calls,2);
});
