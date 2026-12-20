'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),tls=require('node:tls');
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
const {ActivationLimiter,activationTokenHash}=require('../src/modules/auth/artist-activation');
const {databasePoolConfig,migrationDatabaseConfig,bootstrapDatabaseConfig}=require('../src/config/database-connection');
test('activation tokens reject malformed/padded input before hashing; canonical token is not persisted raw',()=>{
 const value='a'.repeat(64);assert.notEqual(activationTokenHash(value),value);assert.equal(activationTokenHash(value).length,64);
 for(const token of ['',value+' ', ' '+value, 'A'.repeat(64),'x'.repeat(64),'<token>',value+'\n'])assert.throws(()=>activationTokenHash(token));
});
test('resend, per-token and global limits are bounded, expire, and retain no raw credentials',()=>{
 const limiter=new ActivationLimiter(),email='private-person@example.invalid';
 for(let i=0;i<3;i++)limiter.take('resend',email,1000);
 assert.throws(()=>limiter.take('resend',email,1000),e=>e.status===429);
 limiter.take('resend',email,901001);
 for(let i=0;i<20;i++)limiter.take('complete','private-token',901001);
 assert.throws(()=>limiter.take('complete','private-token',901001),e=>e.status===429);
 assert(!JSON.stringify([...limiter.entries]).includes(email));assert(!JSON.stringify([...limiter.entries]).includes('private-token'));
 const global=new ActivationLimiter();for(let i=0;i<600;i++)global.take('inspect','synthetic-'+i,1000);assert.throws(()=>global.take('inspect','other',1000),e=>e.status===429);
 global.take('inspect','after-window',61001);assert.equal(global.entries.size,1);
});
test('all three fixed DB roles share canonical profile, CA, identity and target requirements',()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'artboard-role-contract-')),ca=path.join(folder,'ca.crt');
 const env={ARTBOARD_DEPLOYMENT_PROFILE:'vps',VPS_DATABASE_HOST:'fixture.invalid',PG_TLS_CA_FILE:ca};
 try{fs.writeFileSync(ca,tls.rootCertificates[0]);
  for(const[role,fn]of [['artboard_app',databasePoolConfig],['artboard_migrator',migrationDatabaseConfig],['artboard_bootstrap',bootstrapDatabaseConfig]]){
   const url='postgresql://'+role+':synthetic@fixture.invalid:5432/artboard';assert.equal(fn(url,env).ssl.rejectUnauthorized,true);
   for(const profile of ['',' vps','vps ','VPS','unknown'])assert.throws(()=>fn(url,{...env,ARTBOARD_DEPLOYMENT_PROFILE:profile}));
   for(const target of [url+'?sslmode=disable',url.replace('/artboard','/other'),url.replace(':5432',':5433'),url.replace(role+':','postgres:'),url.replace('fixture.invalid','other.invalid')])assert.throws(()=>fn(target,env));
   assert.throws(()=>fn(url,{...env,PG_TLS_CA_FILE:undefined}));assert.throws(()=>fn(url,{...env,PG_TLS_CA_FILE:'/absent'}));
  }
  fs.writeFileSync(ca,'invalid CA');for(const[role,fn]of [['artboard_app',databasePoolConfig],['artboard_migrator',migrationDatabaseConfig],['artboard_bootstrap',bootstrapDatabaseConfig]])assert.throws(()=>fn('postgresql://'+role+':synthetic@fixture.invalid:5432/artboard',env));
  assert.deepEqual(databasePoolConfig('legacy',{}),{connectionString:'legacy'});assert.throws(()=>migrationDatabaseConfig('legacy',{}));assert.throws(()=>bootstrapDatabaseConfig('legacy',{}));
 }finally{fs.rmSync(folder,{recursive:true})}
});
