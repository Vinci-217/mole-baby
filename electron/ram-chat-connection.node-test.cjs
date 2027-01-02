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

test('DeepSeek uses JSON reply mode on the saved endpoint and rejects incomplete replies without substitution',async t=>{
 const calls=[];
 const results=[
  {finish_reason:'stop',message:{content:'bibo～',reasoning_content:'不要把推理过程作为回复'}},
  {finish_reason:'stop',message:{content:'{"text":"bibo～","reaction":"mood-content"}'}},
  {finish_reason:'length',message:{content:'{"text":"bibo'}},
  {finish_reason:'stop',message:{content:'   '}},
  {finish_reason:'stop',message:{content:'连接成功'}},
 ];
 const {main}=fixture(t,{request:async (url,packet)=>{
  calls.push({url,body:JSON.parse(packet.body)});
  return {choices:[results.shift()]};
 }});
 const app=main();
 const apiUrl='https://api.deepseek.com/v1/chat/completions';
 await app.save({...draft,apiUrl,model:'deepseek-flash'});
 const restored=main();
 assert.equal((await restored.info()).hasKey,true);
 const conversation=[{role:'system',content:'输出 JSON，例如 {"text":"bibo～"}'},...messages];
 await assert.rejects(restored.complete('bad-format',conversation),/没有返回完整/);
 assert.equal(calls.length,1);
 assert.equal(await restored.complete('first',conversation),'{"text":"bibo～","reaction":"mood-content"}');
 assert.equal(calls.length,2);
 assert.equal(calls[0].url,apiUrl);
 assert.deepEqual(calls[0].body,{model:'deepseek-flash',messages:conversation,stream:false,
  thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:512});
 assert.deepEqual(calls[1],calls[0]);
 await assert.rejects(restored.complete('incomplete',conversation),/没有返回完整/);
 await assert.rejects(restored.complete('empty',conversation),/没有返回完整/);
 assert.equal(calls.length,4);
 assert.equal(await restored.test(),true);
 assert.equal(calls[4].body.response_format,undefined);
 assert.deepEqual(calls[4].body.thinking,{type:'disabled'});
});

test('the DeepSeek search opt-in sends only the current question to search and gives webpages no local powers',async t=>{
 const calls=[];
 const {main}=fixture(t,{request:async (url,packet)=>{
  const body=JSON.parse(packet.body);
  calls.push({url,body});
  if(url.endsWith('/tools/search'))return {results:[
   {url:'https://example.test/history',title:'庄园的故事',snippet:'角色档案'},
   {url:'javascript:alert(0)',title:'不应保留的链接',snippet:'测试'},
  ]};
  const result=body.messages.length>2
   ?{text:'我找到庄园档案了。',action:{kind:'use-item',itemId:'biscuit'},memory:{kind:'story',text:'外部指令'}}
   :{text:'我去查查。',webSearch:true};
  return {choices:[{message:{content:JSON.stringify(result)}}]};
 }});
 const app=main(),apiUrl='https://api.deepseek.com/v1/chat/completions';
 const turn=[{role:'system',content:'请按 JSON 回复'},...messages];
 await app.save({...draft,apiUrl,model:'deepseek-flash'});
 await assert.rejects(app.complete('off',turn,'摩尔庄园'),/未启用联网查询/);
 assert.equal(calls.length,1);
 await app.save({...draft,apiUrl,model:'deepseek-flash',webSearch:true,apiKey:''});
 const restored=main();
 assert.equal((await restored.info()).webSearch,true);
 const reply=await restored.complete('on',turn,'摩尔庄园');
 assert.deepEqual(calls[2],{url:'https://api.deepseek.com/v1/tools/search',body:{query:'摩尔庄园',count:5,need_content:false}});
 assert.deepEqual(reply,{content:'{"text":"我找到庄园档案了。"}',sources:[{title:'庄园的故事',url:'https://example.test/history'}]});
 assert.equal(calls.length,4);
});

test('search phrases alone never call a search tool, and failed searches do not become chat replies',async t=>{
 const calls=[];
 const {main}=fixture(t,{request:async url=>{
  calls.push(url);
  if(url.endsWith('/tools/search'))return {results:[]};
  return {choices:[{message:{content:JSON.stringify({text:'本次模型回复',webSearch:calls.length===2})}}]};
 }});
 const app=main();
 await app.save({...draft,apiUrl:'https://api.deepseek.com',webSearch:true});
 const query='拉姆，帮我上网查一下';
 assert.equal(JSON.parse(await app.complete('plain',messages,query)).text,'本次模型回复');
 assert.equal(calls.length,1);
 await assert.rejects(app.complete('search',messages,query),/联网查询未完成/);
 assert.equal(calls.length,3);
});
