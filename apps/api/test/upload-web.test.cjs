"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
// Source-level Web contract tests. Actual bundled-image HTTP tests are separate.
function load(file){const filename=path.resolve(file),module={exports:{}};const source=ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;vm.runInThisContext("(function(require,module,exports){"+source+"\n})",{filename})(name=>name==="../../api/src/config/deployment-profile"?load("apps/api/src/config/deployment-profile.ts"):require(name),module,module.exports);return module.exports}
const first=load("apps/web/lib/upload-admission.ts"),second=load("apps/web/lib/upload-admission.ts");
const req=(body,headers={})=>new Request("http://fixture.invalid/upload",{method:"POST",body,headers,duplex:"half"});
test("Web admission preserves unset TEST, rejects invalid explicit profile, and checks length before reading",async()=>{
 delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;assert.equal((await first.withUploadBudget(req("large"),1,async r=>new Response(await r.text()))).status,200);
 process.env.ARTBOARD_DEPLOYMENT_PROFILE=" vps";await assert.rejects(first.withUploadBudget(req("x"),1,async()=>new Response()));process.env.ARTBOARD_DEPLOYMENT_PROFILE="vps";
 let reads=0;const stream=new ReadableStream({pull(){reads++}},{highWaterMark:0}),r=req(stream,{"content-length":"100"});const before=reads;assert.equal((await first.withUploadBudget(r,10,async()=>assert.fail("must not parse"))).status,413);assert.equal(reads,before);
});
test("Web byte counter bounds chunked bodies and releases admission after malformed/aborted requests",async()=>{
 const overflow=req(new ReadableStream({start(c){c.enqueue(new Uint8Array(11));c.close()}}));assert.equal((await first.withUploadBudget(overflow,10,async r=>new Response(await r.arrayBuffer()))).status,413);
 const malformed=req("not a multipart",{"content-type":"multipart/form-data; boundary=missing"});assert.equal((await first.withUploadBudget(malformed,100,async r=>new Response(String(await r.formData())))).status,400);
 const controller=new AbortController();controller.abort();const r=new Request("http://fixture.invalid/upload",{method:"POST",body:"x",signal:controller.signal});assert.equal((await first.withUploadBudget(r,10,async request=>{request.signal.throwIfAborted();return new Response()})).status,400);
 assert.equal(await (await first.withUploadBudget(req("ok"),2,async r=>new Response(await r.text()))).text(),"ok");
});
test("Web admission shares state across separately bundled modules and retains returned response streams",async()=>{
 let open;const waiting=new Promise(r=>{open=r});let entered;const started=new Promise(r=>{entered=r});
 const one=first.withUploadBudget(req("abc"),10,async r=>{await r.text();entered();await waiting;return new Response(new ReadableStream({start(c){c.enqueue(Buffer.from("response survives"));c.close()}}))});await started;
 const blocked=await second.withUploadBudget(req("x"),10,async()=>assert.fail("second bundle must not buffer"));assert.equal(blocked.status,503);assert.equal(blocked.headers.get("retry-after"),"2");open();assert.equal(await(await one).text(),"response survives");
});
