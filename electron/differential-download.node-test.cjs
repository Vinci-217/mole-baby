const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{gzipSync}=require('node:zlib');
const{buildBlockMap}=require('app-builder-lib/out/targets/blockmap/blockmap');
const{parseBlockMap}=require('./differential-download.cjs');
const{createUpdates}=require('./updates.cjs');
const{createUpdateServer,mappedFetch}=require('../scripts/incremental-test-server.cjs');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
async function fixture(t,{baseline=true,corruptBase=false,corruptIndex=false,unrelated=false,largeInsertion=false,prepareInstall}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mole-delta-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const cache=path.join(dir,'cache');fs.mkdirSync(cache);
 const oldName='mole-baby-1.0.0-mac-arm64.dmg',name='mole-baby-1.0.1-mac-arm64.dmg';
 const before=crypto.randomBytes(4*1024*1024),after=unrelated?crypto.randomBytes(before.length):Buffer.concat([before.subarray(0,100000),largeInsertion?crypto.randomBytes(10*1024*1024):Buffer.from('A real insertion changes offsets'),before.subarray(100000)]);
 const oldFile=path.join(dir,oldName),file=path.join(dir,name);fs.writeFileSync(oldFile,before);fs.writeFileSync(file,after);
 for(const f of[oldFile,file])await buildBlockMap(f,'gzip',f+'.blockmap');
 const map=fs.readFileSync(file+'.blockmap'),oldMap=fs.readFileSync(oldFile+'.blockmap');
 const sums=Buffer.from(`${hash(after)}  ${name}\n${hash(map)}  ${name}.blockmap\n`);
 const files=new Map([[`/releases/download/v1.0.1/${name}`,file],[`/releases/download/v1.0.1/${name}.blockmap`,corruptIndex?Buffer.from('bad map'):map],[`/releases/download/v1.0.0/${oldName}.blockmap`,oldMap],['/releases/download/v1.0.1/SHA256SUMS.txt',sums]]);
 if(baseline){const bytes=Buffer.from(before);if(corruptBase)bytes.fill(0);fs.writeFileSync(path.join(cache,oldName),bytes);fs.writeFileSync(path.join(cache,oldName+'.blockmap'),oldMap)}
 const server=await createUpdateServer(files);t.after(()=>server.close());
 const states=[];let opened;
 const updates=createUpdates({version:'1.0.0',platform:'darwin',arch:'arm64',macSigned:false,configFile:path.join(dir,'updates.json'),cacheDirectory:cache,prepareInstall,fetch:mappedFetch(server.origin,'1.0.1'),openPath:async file=>{opened=file;return''},onChange:state=>states.push(state)});t.after(()=>updates.dispose());
 return{updates,server,states,cache,name,oldName,before,after,map,file,dir,get opened(){return opened}};
}
test('Mac reconstructs a byte-identical package with range downloads and retains separate consent',async t=>{
 const f=await fixture(t);await f.updates.check();assert.equal(f.updates.getState().status,'available');
 assert.equal(await f.updates.download(false),false);assert.equal(await f.updates.install(true),false);assert.equal(f.server.requests.some(r=>r.path.endsWith('.dmg')),false);
 assert.equal(await f.updates.download(true),true);const state=f.updates.getState();
 assert.equal(state.downloadMode,'differential');assert.ok(state.reusedBytes>f.after.length*.9);assert.ok(state.transferredBytes<f.after.length*.1);
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);assert.deepEqual(fs.readFileSync(path.join(f.cache,f.oldName)),f.before);
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name+'.blockmap')),f.map);
 const requests=f.server.requests.filter(r=>r.path.endsWith('.dmg'));assert.ok(requests.length>0);assert.ok(requests.every(r=>r.status===206&&r.range));
 assert.equal(requests.reduce((sum,r)=>sum+r.bodyBytes,0),state.transferredBytes);
 assert.equal(f.opened,undefined);assert.equal(await f.updates.install(true),true);assert.equal(f.opened,path.join(f.cache,f.name));
});
test('missing cached baseline downloads and verifies the complete package',async t=>{
 const f=await fixture(t,{baseline:false});await f.updates.check();assert.equal(await f.updates.download(true),true);
 assert.equal(f.updates.getState().downloadMode,'full');assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);
 assert.deepEqual(f.server.requests.filter(r=>r.path.endsWith('.dmg')).map(r=>[r.range,r.status]),[[null,200]]);
});
test('a complete content replacement chooses full transfer without attempting any Range request',async t=>{
 const f=await fixture(t,{unrelated:true});await f.updates.check();assert.equal(await f.updates.download(true),true);const state=f.updates.getState();
 assert.equal(state.downloadMode,'full');assert.equal(state.fallbackReason,'large-change');assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);
 assert.deepEqual(f.server.requests.filter(r=>r.path.endsWith('.dmg')).map(r=>[r.range,r.status]),[[null,200]]);
});
test('full download preference persists across check toggles and bypasses differences without granting consent',async t=>{
 const f=await fixture(t);await f.updates.check();f.updates.setDownloadPolicy('full');f.updates.setEnabled(false);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.dir,'updates.json'))),{enabled:false,downloadPolicy:'full'});assert.equal(await f.updates.download(false),false);
 assert.equal(await f.updates.download(true),true);assert.equal(f.updates.getState().fallbackReason,'user-full');assert.equal(f.updates.getState().downloadMode,'full');
 assert.equal(f.server.requests.some(r=>r.path.endsWith('.blockmap')),false,'Explicit full policy bypasses difference indexes as well as Range transfers');
 assert.deepEqual(f.server.requests.filter(r=>r.path.endsWith('.dmg')).map(r=>[r.range,r.status]),[[null,200]]);
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);assert.throws(()=>f.updates.setDownloadPolicy('delta-url'));
});
test('server without Range support falls back to a complete verified package',async t=>{
 const f=await fixture(t);f.server.behavior.range='unsupported';await f.updates.check();assert.equal(await f.updates.download(true),true);
 assert.equal(f.updates.getState().downloadMode,'full');assert.equal(f.updates.getState().fallbackReason,'range-unsupported');
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);assert.ok(f.server.requests.some(r=>r.path.endsWith('.dmg')&&!r.range));
});
test('a temporary range failure retries the difference instead of starting a full Mac download',async t=>{
 const f=await fixture(t);let failures=0;
 f.server.behavior.onRequest=({req,send})=>{if(req.headers.range&&failures++===0){send(503,{},Buffer.from('Temporarily unavailable'));return true}};
 await f.updates.check();assert.equal(await f.updates.download(true),true);
 assert.equal(f.updates.getState().downloadMode,'differential');
 assert.ok(f.server.requests.filter(r=>r.path.endsWith('.dmg')).every(r=>r.range));
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);
});
test('an interrupted Mac range resumes exactly after the bytes already verified by its range header',async t=>{
 const f=await fixture(t);let interrupted;
 f.server.behavior.onRequest=({req,record,file,start,end,headers,send})=>{
  if(!req.headers.range||interrupted)return;
  const bytes=fs.readFileSync(file).subarray(start,start+Math.floor((end-start+1)/2));
  interrupted={start,end,bytes:bytes.length};
  send(206,{...headers,'Content-Length':bytes.length},bytes);return true;
 };
 await f.updates.check();assert.equal(await f.updates.download(true),true);
 const requests=f.server.requests.filter(r=>r.path.endsWith('.dmg'));
 assert.equal(requests[1].range,`bytes=${interrupted.start+interrupted.bytes}-${interrupted.end}`);
 assert.equal(f.updates.getState().downloadMode,'differential');
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);
});
test('persistent range errors stop with a retryable difference and never spend a full package',async t=>{
 const f=await fixture(t);
 f.server.behavior.onRequest=({req,send})=>{if(req.headers.range){send(503,{},Buffer.from('Offline'));return true}};
 await f.updates.check();assert.equal(await f.updates.download(true),false);
 assert.equal(f.updates.getState().status,'available');assert.equal(f.updates.getState().downloadMode,'differential');
 assert.match(f.updates.getState().message,/重试/);
 const requests=f.server.requests.filter(r=>r.path.endsWith('.dmg'));
 assert.equal(requests.length,3);assert.ok(requests.every(r=>r.range));
 assert.equal(fs.existsSync(path.join(f.cache,f.name)),false);
 assert.equal(fs.existsSync(path.join(f.cache,f.name+'.part')),false);
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.oldName)),f.before);
 f.server.behavior.onRequest=null;
 assert.equal(await f.updates.download(true),true);assert.equal(f.updates.getState().downloadMode,'differential');
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);
});
test('large inserted content is downloaded in bounded ranges and verified as one complete package',async t=>{
 const f=await fixture(t,{largeInsertion:true});await f.updates.check();assert.equal(await f.updates.download(true),true);
 const requests=f.server.requests.filter(r=>r.path.endsWith('.dmg'));
 assert.ok(requests.length>=2);
 for(const request of requests){const match=/^bytes=(\d+)-(\d+)$/.exec(request.range);assert.ok(match);assert.ok(Number(match[2])-Number(match[1])+1<=8*1024*1024)}
 assert.equal(f.updates.getState().downloadMode,'differential');
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);
});
test('corrupted baseline fails final verification and recovers without changing the old cache',async t=>{
 const f=await fixture(t,{corruptBase:true});await f.updates.check();assert.equal(await f.updates.download(true),true);
 assert.equal(f.updates.getState().downloadMode,'full');assert.ok(f.states.some(s=>s.fallbackReason==='incremental-unavailable'));
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.name)),f.after);assert.deepEqual(fs.readFileSync(path.join(f.cache,f.oldName)),Buffer.alloc(f.before.length));
});
test('an invalid new index never enters the cache and falls back to the full download',async t=>{
 const f=await fixture(t,{corruptIndex:true});await f.updates.check();assert.equal(await f.updates.download(true),true);
 assert.equal(f.updates.getState().downloadMode,'full');assert.equal(fs.existsSync(path.join(f.cache,f.name+'.blockmap')),false);
});
test('aborting a range request removes partial files and never offers installation',async t=>{
 const f=await fixture(t);f.server.behavior.range='wait';await f.updates.check();let rangeStarted;
 const range=new Promise(resolve=>rangeStarted=resolve);f.server.behavior.onRange=rangeStarted;
 const download=f.updates.download(true);await range;f.updates.dispose();assert.equal(await download,false);
 assert.equal(fs.existsSync(path.join(f.cache,f.name)),false);assert.equal(fs.existsSync(path.join(f.cache,f.name+'.part')),false);assert.equal(await f.updates.install(true),false);
 assert.deepEqual(fs.readFileSync(path.join(f.cache,f.oldName)),f.before);
});
test('a validated already-downloaded target is reused without fetching package bytes',async t=>{
 const f=await fixture(t);fs.writeFileSync(path.join(f.cache,f.name),f.after);await f.updates.check();assert.equal(await f.updates.download(true),true);
 assert.equal(f.updates.getState().downloadMode,'cached');assert.equal(f.server.requests.some(r=>r.path.endsWith('.dmg')),false);
});
test('rejects invalid blockmaps before constructing filesystem copy operations',()=>{
 const valid={version:'2',files:[{name:'file',offset:0,sizes:[10],checksums:[Buffer.alloc(18).toString('base64')]}]};
 assert.equal(parseBlockMap(gzipSync(JSON.stringify(valid))).size,10);
 for(const mutate of[m=>m.version='3',m=>m.files[0].offset=-1,m=>m.files[0].sizes=[-1],m=>m.files[0].sizes=[1024**3+1],m=>m.files[0].checksums=['not a checksum'],m=>m.files.push(m.files[0])]){
  const copy=JSON.parse(JSON.stringify(valid));mutate(copy);assert.throws(()=>parseBlockMap(gzipSync(JSON.stringify(copy))));
 }
 assert.throws(()=>parseBlockMap(gzipSync(Buffer.alloc(9*1024*1024))),/larger|size|length/i);
});

test('cache cleanup preserves the installed baseline and removes unrelated old release packages only',async t=>{
 const f=await fixture(t),stale='mole-baby-0.9.0-mac-arm64.dmg';
 fs.writeFileSync(path.join(f.cache,stale),'old');fs.writeFileSync(path.join(f.cache,stale+'.blockmap'),'old index');fs.writeFileSync(path.join(f.cache,'preferences.json'),'keep');
 await f.updates.check();assert.equal(await f.updates.download(true),true);
 assert.equal(fs.existsSync(path.join(f.cache,stale)),false);assert.equal(fs.existsSync(path.join(f.cache,stale+'.blockmap')),false);
 assert.equal(fs.readFileSync(path.join(f.cache,'preferences.json'),'utf8'),'keep');assert.ok(fs.existsSync(path.join(f.cache,f.oldName)));
});
for(const mode of ['differential','full'])test(`${mode} download and manual installation preserve browser storage and independent save backups byte for byte`,async t=>{
 const f=await fixture(t),files=['Local Storage/leveldb/000001.log','Local Storage/leveldb/000002.ldb','save-backups/latest.json','save-backups/old-memory.json'];
 const original=new Map(files.map(file=>[file,Buffer.from('original colour, clothes, identity, growth and memories '+file)]));
 for(const[file,bytes]of original){const target=path.join(f.dir,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes)}
 if(mode==='full')f.updates.setDownloadPolicy('full');
 await f.updates.check();assert.equal(await f.updates.download(true),true);assert.equal(f.updates.getState().downloadMode,mode);assert.equal(await f.updates.install(true),true);
 for(const[file,bytes]of original)assert.deepEqual(fs.readFileSync(path.join(f.dir,file)),bytes,file);
});
test('manual Mac installation stops if the save checkpoint fails, and only opens the DMG after a successful retry',async t=>{
 let allowed=false,saves=0;const f=await fixture(t,{prepareInstall:async()=>{saves++;return allowed}});await f.updates.check();await f.updates.download(true);
 assert.equal(await f.updates.install(true),false);assert.equal(f.opened,undefined);assert.equal(f.updates.getState().status,'ready');allowed=true;assert.equal(await f.updates.install(true),true);assert.equal(saves,2);assert.equal(f.opened,path.join(f.cache,f.name));
});
test('the update cache cannot be the profile, its ancestor, browser storage or backup directory',()=>{
 const directory=path.resolve('isolated-profile');for(const cacheDirectory of [directory,path.dirname(directory),path.join(directory,'Local Storage'),path.join(directory,'save-backups')])assert.throws(()=>createUpdates({version:'1.0.0',platform:'darwin',arch:'arm64',configFile:path.join(directory,'updates.json'),cacheDirectory}),/Unsafe update cache/);
});
