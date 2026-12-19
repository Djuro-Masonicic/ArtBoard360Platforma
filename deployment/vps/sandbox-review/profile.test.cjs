'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {prepare}=require('./prepare-profile.cjs'),rules=require('./namespace-candidate.rules.json');
// Deliberately SYNTHETIC baseline, never presented as Docker 29.10.2's profile.
const baseline={defaultAction:'SCMP_ACT_ERRNO',defaultErrnoRet:1,archMap:[{architecture:'SCMP_ARCH_X86_64',subArchitectures:['SCMP_ARCH_X86','SCMP_ARCH_X32']}],syscalls:[
 {names:['read','write','exit'],action:'SCMP_ACT_ALLOW'},
 {names:['clone'],action:'SCMP_ACT_ALLOW',args:[{index:0,value:2114060288,valueTwo:0,op:'SCMP_CMP_MASKED_EQ'}]},
 {names:['clone3'],action:'SCMP_ACT_ERRNO',errnoRet:38,excludes:{caps:['CAP_SYS_ADMIN']}}
]};
const bytes=Buffer.from(JSON.stringify(baseline));
const provenance=()=>({status:'reviewed-exact-daemon-source',reportedEngineVersion:'29.10.2',engineGitCommit:'a'.repeat(40),profileSourceRevision:'b'.repeat(40),packageSource:'synthetic test fixture only',profileSourceURL:'https://fixture.invalid/immutable-source',baseProfileSha256:crypto.createHash('sha256').update(bytes).digest('hex'),architecture:'amd64'});
test('missing, pending or mismatched provenance prevents profile output',()=>{
 assert.throws(()=>prepare(bytes,require('./provenance.pending.json')));
 for(const change of [{reportedEngineVersion:'29.1.3'},{architecture:'arm64'},{baseProfileSha256:'0'.repeat(64)},{profileSourceRevision:'main'},{engineGitCommit:null},{packageSource:null}])assert.throws(()=>prepare(bytes,{...provenance(),...change}));
});
test('entire baseline is preserved; additions are the four exact reviewed rules',()=>{
 const {profile,record}=prepare(bytes,provenance());assert.deepEqual(profile.syscalls.slice(0,baseline.syscalls.length),baseline.syscalls);assert.deepEqual(profile.archMap,baseline.archMap);assert.equal(profile.defaultAction,baseline.defaultAction);assert.deepEqual(profile.syscalls.slice(baseline.syscalls.length),rules);assert.equal(record.runtimeTested,false);
});
test('namespace candidates admit exact combinations, not all flags or namespace syscalls',()=>{
 const allow=(name,arg)=>rules.some(r=>r.names.includes(name)&&r.args.every(c=>c.index===0&&c.op==='SCMP_CMP_EQ'&&c.value===arg));
 for(const flags of [0x10000011,0x70000011,0x20000011])assert(allow('clone',flags));assert(allow('unshare',0x10000000));
 for(const flags of [0,0x20000000,0x40000000,0x10020000,0x12000000,0x14000000,0x18000000,0x30000000,0x50000000])assert(!allow('unshare',flags));
 for(const extra of [0x20000,0x2000000,0x4000000,0x8000000,0x10000,0x4000,0x400,0x100000000])assert(!allow('clone',0x10000011+extra));
 for(const name of ['clone3','setns','mount','chroot','bpf','ptrace','unshare-other'])assert(!allow(name,0x10000000));
});
test('single-variable probe adds only unshare NEWUSER',()=>{const {profile}=prepare(bytes,provenance(),'unshare-probe');assert.deepEqual(profile.syscalls.slice(baseline.syscalls.length),[rules[3]])});
test('unexpected clone3 baseline requires a new review',()=>{const bad=Buffer.from(JSON.stringify({...baseline,syscalls:[{names:['clone3'],action:'SCMP_ACT_ALLOW'}]}));assert.throws(()=>prepare(bad,{...provenance(),baseProfileSha256:crypto.createHash('sha256').update(bad).digest('hex')}))});
