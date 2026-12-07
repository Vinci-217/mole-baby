const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const{NodeHttpExecutor}=require('builder-util/out/nodeHttpExecutor');
// Loopback fixture traffic must reach its local server instead of inheriting
// the cloud host's outbound HTTP proxy. Production uses Electron's executor.
class LocalHttpExecutor extends NodeHttpExecutor{createRequest(options,callback){assert.equal(options.hostname,'127.0.0.1');return require('node:http').request(options,callback)}}
const{CancellationToken}=require('builder-util-runtime');
const{buildBlockMap}=require('app-builder-lib/out/targets/blockmap/blockmap');
const{createUpdateServer}=require('../scripts/incremental-test-server.cjs');
const{downloadWindowsDifference}=require('./windows-update-download.cjs');
async function fixture(t,{replacement=false,missing=false}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mole-windows-plan-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const before=crypto.randomBytes(2*1024*1024),after=replacement?crypto.randomBytes(before.length):Buffer.concat([before.subarray(0,100000),Buffer.from('New art and shifted bytes'),before.subarray(100000)]);
 const old=path.join(dir,'installer.exe'),next=path.join(dir,'next.exe');fs.writeFileSync(old,before);fs.writeFileSync(next,after);
 for(const file of[old,next])await buildBlockMap(file,'gzip',file+'.blockmap');
 fs.copyFileSync(old+'.blockmap',path.join(dir,'current.blockmap'));
 const server=await createUpdateServer(new Map([['/new.exe',next],['/old.blockmap',old+'.blockmap'],['/new.blockmap',next+'.blockmap']]));t.after(()=>server.close());
 if(missing)fs.unlinkSync(old);
 const pending=path.join(dir,'pending'),target=path.join(dir,'target.exe'),plans=[],progress=[];
 const engine={app:{version:'1.0.0'},httpExecutor:new LocalHttpExecutor(),downloadedUpdateHelper:{cacheDir:dir,cacheDirForPendingUpdate:pending},logger:{info(){},warn(){},error(){}},emit:(name,state)=>{if(name==='download-progress')progress.push(state)}};
 const provider={getBlockMapFiles:async()=>[new URL('/old.blockmap',server.origin),new URL('/new.blockmap',server.origin)]};
 const args=[{url:new URL('/new.exe',server.origin),info:{size:after.length,sha512:crypto.createHash('sha512').update(after).digest('base64')}},{cancellationToken:new CancellationToken(),updateInfoAndProvider:{info:{version:'1.0.1'},provider}},target,provider,'installer.exe'];
 const controller=new AbortController();args[1].cancellationToken.onCancel(()=>controller.abort());
 const transfer={signal:controller.signal,request:async(url,options)=>({response:await fetch(url,{...options,signal:controller.signal}),finish(){}})};
 return{engine,args,target,pending,server,after,before,old,plans,progress,run:()=>downloadWindowsDifference(engine,args,p=>plans.push(p),transfer)};
}
test('Windows uses the shared resumable SHA512 downloader with the optimized difference plan',async t=>{
 const f=await fixture(t);assert.equal(await f.run(),false);assert.deepEqual(fs.readFileSync(f.target),f.after);assert.deepEqual(fs.readFileSync(f.old),f.before);assert.equal(f.plans[0].mode,'differential');
 assert.ok(f.server.requests.filter(r=>r.path==='/new.exe').every(r=>r.range&&r.status===206));assert.ok(fs.existsSync(path.join(f.pending,'current.blockmap')));assert.ok(f.progress.length>0);
});
test('Windows selects full replacement before downloading package ranges and keeps the new baseline map for successful promotion',async t=>{
 const f=await fixture(t,{replacement:true});assert.equal(await f.run(),true);assert.equal(f.plans[0].reason,'large-change');assert.equal(f.server.requests.some(r=>r.path==='/new.exe'),false);assert.ok(fs.existsSync(path.join(f.pending,'current.blockmap')));
});
test('Windows without an old installer skips difference indexes and selects a full download',async t=>{
 const f=await fixture(t,{missing:true});assert.equal(await f.run(),true);assert.equal(f.plans[0].reason,'baseline-missing');assert.equal(f.server.requests.length,0);
});
test('a stale cached index after a full update is refreshed instead of unnecessarily abandoning the next differential update',async t=>{
 const f=await fixture(t);fs.copyFileSync(f.old+'.blockmap',path.join(path.dirname(f.old),'current.blockmap'));const wrong=require('node:zlib').gzipSync(JSON.stringify({version:'2',files:[{name:'old',offset:0,sizes:[10],checksums:[Buffer.alloc(18).toString('base64')]}]}));fs.writeFileSync(path.join(path.dirname(f.old),'current.blockmap'),wrong);
 assert.equal(await f.run(),false);assert.equal(f.plans[0].mode,'differential');assert.deepEqual(fs.readFileSync(f.target),f.after);assert.ok(f.server.requests.some(request=>request.path==='/old.blockmap'));
});
test('Windows resumes a shortened range and still verifies the complete SHA512 package',async t=>{
 const f=await fixture(t);let interrupted;
 f.server.behavior.onRequest=({req,file,start,end,headers,send})=>{
  if(!req.headers.range||interrupted)return;
  const bytes=fs.readFileSync(file).subarray(start,start+Math.floor((end-start+1)/2));
  interrupted={start,end,bytes:bytes.length};send(206,{...headers,'Content-Length':bytes.length},bytes);return true;
 };
 assert.equal(await f.run(),false);
 const requests=f.server.requests.filter(r=>r.path==='/new.exe');
 assert.equal(requests[1].range,`bytes=${interrupted.start+interrupted.bytes}-${interrupted.end}`);
 assert.ok(requests.every(r=>r.range));assert.deepEqual(fs.readFileSync(f.target),f.after);
 assert.deepEqual(fs.readFileSync(f.old),f.before);
 const progress=f.progress.map(p=>p.transferred);assert.deepEqual(progress,[...progress].sort((a,b)=>a-b));
});
test('Windows retries a temporary server rejection using the release URL',async t=>{
 const f=await fixture(t);let rejected=0;
 f.server.behavior.onRequest=({req,send})=>{if(req.headers.range&&rejected++===0){send(403,{},Buffer.from('Expired asset'));return true}};
 assert.equal(await f.run(),false);assert.deepEqual(fs.readFileSync(f.target),f.after);
 assert.ok(f.server.requests.filter(r=>r.path==='/new.exe').every(r=>r.range));
 assert.equal(f.plans[0].mode,'differential');
});
test('Windows resolves a fresh asset redirect after an interrupted signed response',async t=>{
 const f=await fixture(t);f.server.files.set('/signed.exe',f.server.files.get('/new.exe'));
 let grants=0,interrupted=false;const used=new Set();
 f.server.behavior.onRequest=({req,file,start,end,headers,send})=>{
  const url=new URL(req.url,f.server.origin);
  if(url.pathname==='/new.exe'){send(302,{Location:'/signed.exe?grant='+ ++grants},'');return true}
  if(url.pathname!=='/signed.exe')return;
  const grant=url.searchParams.get('grant');
  if(used.has(grant)){send(403,{},Buffer.from('Expired signed URL'));return true}
  used.add(grant);
  if(!interrupted){interrupted=true;const bytes=fs.readFileSync(file).subarray(start,start+Math.floor((end-start+1)/2));send(206,{...headers,'Content-Length':bytes.length},bytes);return true}
 };
 assert.equal(await f.run(),false);assert.ok(grants>=2);
 assert.deepEqual(fs.readFileSync(f.target),f.after);
 assert.ok(f.server.requests.filter(r=>r.path.endsWith('.exe')).every(r=>r.range));
});
test('Windows cancellation during a range cannot become an unapproved full transfer',async t=>{
 const f=await fixture(t);f.server.behavior.range='wait';
 const started=new Promise(resolve=>f.server.behavior.onRange=resolve);
 const download=f.run();await started;f.args[1].cancellationToken.cancel();
 await assert.rejects(download);
 assert.ok(f.server.requests.filter(r=>r.path==='/new.exe').every(r=>r.range));
 assert.deepEqual(fs.readFileSync(f.old),f.before);
});
test('Windows update state stays differential after exhausted retries and can recover without full download',async t=>{
 const f=await fixture(t),{EventEmitter}=require('node:events'),{createUpdates}=require('./updates.cjs');
 const engine=Object.assign(new EventEmitter(),f.engine),events=[];
 engine.emit=EventEmitter.prototype.emit;
 engine.differentialDownloadInstaller=()=>assert.fail('The update service must wrap the transport');
 engine.checkForUpdates=async()=>{engine.emit('update-available',{version:'1.0.1'})};
 engine.downloadUpdate=async token=>{
  f.args[1].cancellationToken=token;
  assert.equal(await engine.differentialDownloadInstaller(...f.args),false,'Network failure must not select full download');
  engine.emit('update-downloaded',{version:'1.0.1',downloadedFile:f.target});return[f.target];
 };
 const updates=createUpdates({version:'1.0.0',platform:'win32',arch:'x64',installed:true,
  configFile:path.join(f.pending,'preferences.json'),cacheDirectory:path.join(f.pending,'updates'),
  fetch,engineFactory:()=>engine,onChange:state=>events.push(state)});
 t.after(()=>updates.dispose());
 await updates.check(true);
 f.server.behavior.onRequest=({req,send})=>{if(req.headers.range){send(503,{},Buffer.from('Try later'));return true}};
 assert.equal(await updates.download(true),false);
 assert.equal(updates.getState().status,'available');assert.equal(updates.getState().downloadMode,'differential');
 assert.match(updates.getState().message,/重试/);assert.ok(!events.some(s=>s.downloadMode==='full'));
 assert.equal(f.server.requests.filter(r=>r.path==='/new.exe').length,3);
 f.server.behavior.onRequest=undefined;
 assert.equal(await updates.download(true),true);assert.equal(updates.getState().status,'ready');
 assert.equal(updates.getState().downloadMode,'differential');assert.deepEqual(fs.readFileSync(f.target),f.after);
 assert.ok(f.server.requests.filter(r=>r.path==='/new.exe').every(r=>r.range));
 assert.deepEqual(fs.readFileSync(f.old),f.before);
});
