'use strict';
// Offline artifact preparation ONLY. Never runs Docker, subprocesses or network.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const delta=require('./namespace-candidate.rules.json');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function prepare(baseBytes,provenance,mode='candidate'){
 assert.equal(provenance.status,'reviewed-exact-daemon-source','Exact daemon source provenance has not been reviewed');
 assert.equal(provenance.reportedEngineVersion,'29.10.2','Review is for the reported engine only');
 assert.equal(provenance.architecture,'amd64');
 assert.match(provenance.engineGitCommit||'',/^[a-f0-9]{7,40}$/);
 assert.match(provenance.profileSourceRevision||'',/^[a-f0-9]{40}$/);
 assert.ok(typeof provenance.packageSource==='string'&&provenance.packageSource.trim().length>3);
 const source=new URL(provenance.profileSourceURL);assert.equal(source.protocol,'https:');assert(!source.username&&!source.password);
 assert.equal(digest(baseBytes),provenance.baseProfileSha256,'Base profile bytes do not match the reviewed digest');
 const baseline=JSON.parse(baseBytes);assert.equal(baseline.defaultAction,'SCMP_ACT_ERRNO');assert.equal(baseline.defaultErrnoRet,1);assert(Array.isArray(baseline.syscalls));
 // These checks do not establish provenance or fully interpret Moby/libseccomp.
 // Require review of conditional rules and compiled BPF before any runtime use.
 const relevant=baseline.syscalls.filter(r=>r.names?.includes('clone3'));
 assert(relevant.some(r=>r.action==='SCMP_ACT_ERRNO'&&r.errnoRet===38&&!r.args?.length&&!r.includes&&r.excludes?.caps?.includes('CAP_SYS_ADMIN')),'Expected unchanged clone3 ENOSYS fallback absent');
 assert(!relevant.some(r=>r.action==='SCMP_ACT_ALLOW'&&!r.includes?.caps?.length),'Unexpected clone3 allowance; stop and review');
 assert(['candidate','unshare-probe'].includes(mode));
 const additions=mode==='candidate'?delta:delta.filter(r=>r.names[0]==='unshare');
 const profile=structuredClone(baseline);profile.syscalls.push(...structuredClone(additions));
 assert.deepEqual({...profile,syscalls:profile.syscalls.slice(0,baseline.syscalls.length)},baseline);
 return {profile,record:{reviewOnly:true,runtimeTested:false,mode,baseSha256:digest(baseBytes),provenance,addedRules:additions}};
}
module.exports={prepare};
if(require.main===module){try{
 const [baseFile,provenanceFile,mode='candidate']=process.argv.slice(2);if(!baseFile||!provenanceFile)throw Error('Pass reviewed base JSON and provenance file');
 const {profile,record}=prepare(fs.readFileSync(baseFile),JSON.parse(fs.readFileSync(provenanceFile,'utf8')),mode);
 const dir=path.resolve(__dirname,'../results/sandbox-review');fs.mkdirSync(dir,{recursive:true});
 const output=path.join(dir,mode+'.review-only.json');fs.writeFileSync(output,JSON.stringify(profile,null,2)+'\n',{flag:'wx'});
 fs.writeFileSync(output+'.record.json',JSON.stringify(record,null,2)+'\n',{flag:'wx'});console.log('Prepared for manual review only: '+output);
}catch(error){console.error('Profile preparation refused: '+error.message);process.exitCode=2}}
