'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{randomUUID}=require('node:crypto');
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://fixture.invalid',ANALYTICS_USERS_ENABLED:'true',ANALYTICS_FEATURES_ENABLED:'true',ANALYTICS_VISITORS_ENABLED:'true',ANALYTICS_INGEST_SECRET:'synthetic-offline-analytics-secret-12345'});
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const {readAnalyticsConfig}=require('../src/analytics/config'),{AnalyticsQueue}=require('../src/analytics/queue');
const {activity,attachAnalyticsSink,pageEvent,guestDownload}=require('../src/analytics/capture'),{analyticsRange}=require('../src/analytics/queries');
const id=randomUUID();
test('independent flags default OFF; malformed flags, reader IDs and visitor secret fail closed',()=>{
 const off=readAnalyticsConfig({});for(const key of ['users','features','visitors','admin','retention'])assert.equal(off[key],false);
 for(const env of [{ANALYTICS_USERS_ENABLED:'TRUE'},{ANALYTICS_VISITORS_ENABLED:'true'},{ANALYTICS_ADMIN_ENABLED:'true'},{ANALYTICS_READER_ADMIN_IDS:'email@example.invalid'},{ANALYTICS_READER_ADMIN_IDS:' '+id},{ANALYTICS_READER_ADMIN_IDS:id+','}])assert.throws(()=>readAnalyticsConfig(env));
 assert(readAnalyticsConfig({ANALYTICS_FEATURES_ENABLED:'true'}).features);
});
test('only allowlisted primitive visitor payload; reject PII, URLs, query, IP and extra data',()=>{
 const valid={id,visitorId:id,sessionId:id,page:'artist'};assert(pageEvent(valid));
 for(const extra of [{email:'private@example.invalid'},{ip:'127.0.0.1'},{url:'/secret?token=x'},{metadata:{}},{actorId:id}])assert.equal(pageEvent({...valid,...extra}),null);
 for(const page of ['admin','/health','/artist/private',null])assert.equal(pageEvent({...valid,page}),null);
 assert.equal(pageEvent({...valid,visitorId:'not-uuid'}),null);
});
test('meaningful authenticated activity excludes polling, preview, login, failures and aborts',()=>{
 const rows=[],detach=attachAnalyticsSink(row=>rows.push(row));try{
 activity(id,'PUT','/artist/promotions/draft',200);assert.equal(rows.length,1);
 for(const input of [[id,'GET','/artist/promotions',200],[id,'POST','/portfolio-commerce/guest/live-preview',200],[id,'POST','/artist/promotions/generations',500],[id,'POST','/artist/promotions/generations',201,true],[null,'PUT','/artist/promotions/draft',200]])activity(...input);
 assert.equal(rows.length,1);assert.equal(rows[0].actorId,id);assert.equal(rows[0].page,null);
 }finally{detach()}
});
test('guest observed delivery distinguishes cancellation/failure; no invalid-credential metrics',()=>{
 const rows=[],detach=attachAnalyticsSink(row=>rows.push(row));try{guestDownload(id,200,false);guestDownload(id,503,false);guestDownload(id,200,true);guestDownload(id,403,false);assert.deepEqual(rows.map(row=>row.outcome),['attempted','completed','attempted','failed','attempted','cancelled']);assert(rows.every(row=>row.operationId===id))}finally{detach()}
});
test('bounded analytics queue saturation, non-overlap, failure cooldown, recovery, shutdown',async()=>{
 let release,now=0,fail=false;const queue=new AnalyticsQueue(async()=>{if(fail)throw Error('synthetic');await new Promise(resolve=>release=resolve)},()=>now),row=pageEvent({id,visitorId:id,sessionId:id,page:'home'});
 for(let i=0;i<600;i++)queue.add(row);assert.equal(queue.status().queued,512);assert.equal(queue.dropped,88);
 const first=queue.flush();assert.equal(first,queue.flush());await new Promise(r=>setImmediate(r));release();await first;
 fail=true;await queue.flush();assert.equal(queue.failures,1);assert.equal(queue.status().queued,0);queue.add(row);assert.equal(queue.status().queued,0);
 now=30001;fail=false;queue.add(row);const end=queue.close();await new Promise(r=>setImmediate(r));release();await end;assert.equal(queue.written,51);queue.add(row);assert.equal(queue.status().queued,0);
});
test('range is exact UTC, bounded to retained data; future/arrays/injection rejected',()=>{
 const now=new Date('2026-12-20T12:00:00.000Z');assert.equal(+analyticsRange({},now).to,+now);
 for(const raw of [{from:'2026-01-01T00:00:00.000Z'},{from:'2026-12-20'},{from:['2026-12-19']},{to:'2026-12-22T00:00:00.000Z'},{unknown:'SQL'}])assert.throws(()=>analyticsRange(raw,now));
});
test('native rendering and quota implementations are not modified by analytics',()=>{
 const fs=require('node:fs'),capture=fs.readFileSync(path.join(__dirname,'../src/analytics/capture.ts'),'utf8');assert(!capture.includes('snapshot'));assert(!capture.includes('operationKey'));
});
