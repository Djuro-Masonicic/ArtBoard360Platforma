'use strict';
// Deliberate failure in the same isolated fixture, never a production target.
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const start=Date.now();
const child=spawn(process.execPath,['deployment/vps/test/database.cjs','--cleanup-probe'],{stdio:['ignore','pipe','pipe']});
let output='';const timer=setTimeout(()=>{child.kill('SIGKILL');process.exitCode=1},20000);
for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{output+=data;if(output.length>131072){child.kill('SIGKILL');process.exitCode=1}});
child.on('error',()=>{clearTimeout(timer);process.exitCode=1});
child.on('close',code=>{
 clearTimeout(timer);
 assert.equal(code,1,'Intentional failure must propagate');
 assert(output.includes('INTENTIONAL_CLEANUP_PROBE'),'Failure assertion must remain visible');
 assert(Date.now()-start<20000,'Failure cleanup must terminate promptly');
 // Any leaked owned Node child in this container is a failure, not a PASS exit.
 const fs=require('node:fs');
 for(const entry of fs.readdirSync('/proc').filter(value=>/^\d+$/.test(value))){
  if(Number(entry)===process.pid)continue;
  let cmd;try{cmd=fs.readFileSync('/proc/'+entry+'/cmdline','utf8')}catch{continue}
  assert(!cmd.includes('setInterval(()=>{},1000)'),'Owned subprocess leaked after failure');
 }
 console.log('PASS intentional database failure: bounded exit, connections closed, owned subprocess terminated');
});
