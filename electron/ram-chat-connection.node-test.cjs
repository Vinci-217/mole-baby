const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createRamChatConnection}=require('./ram-chat-connection.cjs');

function fixture(t,options={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'ram-chat-api-'));
 t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const safeStorage={isEncryptionAvailable:()=>true,encryptString:input=>Buffer.from(input).reverse(),decryptString:input=>Buffer.from(input).reverse().toString()};
 const calls=[];
 const request=async (...args)=>{calls.push(args);return {choices:[{message:{content:'{"text":"bibo！"}'}}]};};
 const main=()=>createRamChatConnection({directory,platform:'win32',safeStorage,request,...options});
 return {main,calls,file:path.join(directory,'ram-chat-provider-v1.json')};
}
const draft={apiUrl:'https://model.example.test/v1',model:'test-model',apiKey:'fake-key-for-unit-test'};
const messages=[{role:'user',content:'你好'}];

test('native chat sends to the chosen model and protects the key on disk and across origins',async t=>{
 const {main,calls,file}=fixture(t);
 const app=main();
 assert.equal((await app.info()).ready,false);
 assert.equal((await app.save(draft)).keyStorage,'system');
 const stored=fs.readFileSync(file,'utf8');
 assert(!stored.includes(draft.apiKey));
 assert.equal((await main().info()).hasKey,true);
 assert.equal(await app.complete('first',messages),'{"text":"bibo！"}');
 assert.equal(calls[0][0],'https://model.example.test/v1/chat/completions');
 assert.equal(calls[0][1].headers.Authorization,`Bearer ${draft.apiKey}`);
 assert.deepEqual(JSON.parse(calls[0][1].body),{model:draft.model,messages,stream:false});
 const moved=await app.save({...draft,apiUrl:'https://another.example.test/v1',apiKey:''});
 assert.equal(moved.hasKey,false);
 assert.equal(moved.ready,false);
 await assert.rejects(app.complete('next',messages),/先在设置/);
 assert.equal(calls.length,1);
 await app.clear();
 assert.equal(fs.existsSync(file),false);
});

test('storage without an OS key vault keeps keys only for the current app run',async t=>{
 const {main,file}=fixture(t,{platform:'linux',safeStorage:{isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=> 'basic_text'}});
 const app=main();
 assert.equal((await app.save(draft)).keyStorage,'session');
 assert(!Object.hasOwn(JSON.parse(fs.readFileSync(file)),'key'));
 assert.equal((await main().info()).ready,false);
 await assert.rejects(app.save({...draft,apiUrl:'http://example.test:8080'}),/HTTPS/);
 assert.equal((await app.save({...draft,apiUrl:'http://127.0.0.1:8080/v1',apiKey:''})).ready,true);
});
