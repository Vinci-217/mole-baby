const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {importAppModule}=require('./import-app-module.cjs');

let transport;
const loadTransport=()=>transport??=importAppModule('ram-chat-transport.mjs');

function createRamChatConnection({directory,safeStorage,platform=process.platform,request}){
 const file=path.join(directory,'ram-chat-provider-v1.json');
 const pending=new Map();
 let settings,loaded=false;
 function canEncrypt(){
  try{return safeStorage.isEncryptionAvailable()&&(platform!=='linux'||
    Boolean(safeStorage.getSelectedStorageBackend?.())&&!['basic_text','unknown'].includes(safeStorage.getSelectedStorageBackend()));}
  catch{return false;}
 }
 async function load(){
  const api=await loadTransport();
  if(loaded)return api;
  loaded=true;
  try{
   const stored=JSON.parse(fs.readFileSync(file,'utf8'));
   const restored=typeof stored.key==='string'&&canEncrypt()?safeStorage.decryptString(Buffer.from(stored.key,'base64')):'';
   settings=api.normalizeChatSettings({...stored,apiKey:restored});
  }catch{
   try{const stored=JSON.parse(fs.readFileSync(file,'utf8'));settings=api.normalizeChatSettings({...stored,apiKey:''});}
   catch{settings=null;}
  }
  return api;
 }
 function cancel(id){pending.get(id)?.abort();}
 function cancelAll(){for(const controller of pending.values())controller.abort();}
 async function info(){const api=await load();return api.chatConnectionInfo(settings,canEncrypt()?'system':'session');}
 async function save(draft){
  const api=await load();
  const next=api.normalizeChatSettings(draft,settings);
  const temporary=file+'.'+randomUUID()+'.tmp';
  try{
   const encrypted=next.apiKey&&canEncrypt()?safeStorage.encryptString(next.apiKey).toString('base64'):undefined;
   fs.writeFileSync(temporary,JSON.stringify({apiUrl:next.apiUrl,model:next.model,webSearch:next.webSearch,key:encrypted}),{flag:'wx',mode:0o600});
   fs.renameSync(temporary,file);
  }catch{throw new Error('聊天设置暂时无法保存。');}
  finally{fs.rmSync(temporary,{force:true});}
  cancelAll();
  settings=next;
  return info();
 }
 async function clear(){
  await load();
  fs.rmSync(file,{force:true});
  cancelAll();settings=null;
  return info();
 }
 async function run(id,messages,jsonReply,searchText){
  const api=await load(),configured=settings;
  if(typeof id!=='string'||id.length>80||pending.has(id)||pending.size>=2)throw new Error('请等拉姆回完这句。');
  const controller=new AbortController();
  pending.set(id,controller);
  const timeout=setTimeout(()=>controller.abort(),configured?.webSearch&&searchText?api.CHAT_SEARCH_TIMEOUT_MS:api.CHAT_API_TIMEOUT_MS);
  try{
   return await api.completeChatApi(configured,messages,(url,packet)=>request(url,packet,controller.signal,api),
    {jsonReply,signal:controller.signal,searchText});
  }finally{clearTimeout(timeout);pending.delete(id);}
 }
 const complete=async (id,messages,searchText)=>{
  const reply=await run(id,messages,true,searchText);
  return reply.sources||reply.searchUnavailable?reply:reply.content;
 };
 async function test(){const api=await loadTransport();await run(randomUUID(),api.CHAT_TEST_MESSAGES,false);return true;}
 return {info,save,clear,complete,cancel,test,cancelAll};
}

function requestRamChat(net,url,{headers,body},signal,api){
 return new Promise((resolve,reject)=>{
  const req=net.request({method:'POST',url,redirect:'error'});
  let settled=false;
  const finish=(error,value)=>{
   if(settled)return;
   settled=true;signal.removeEventListener('abort',abort);
   if(error)reject(error);else resolve(value);
  };
  const abort=()=>{finish(new Error('聊天请求已取消或超时。'));req.abort();};
  if(signal.aborted){abort();return;}
  signal.addEventListener('abort',abort,{once:true});
  for(const [key,value] of Object.entries(headers))req.setHeader(key,value);
  req.on('error',()=>finish(new Error('连不上聊天 API，请检查地址及网络。')));
  req.on('response',response=>{
   if(response.statusCode<200||response.statusCode>=300){
    finish(new Error(api.apiStatusMessage(response.statusCode)));req.abort();return;
   }
   let bytes=0;
   const chunks=[];
   response.on('data',chunk=>{
    bytes+=chunk.length;
    if(bytes>api.MAX_CHAT_RESPONSE_BYTES){finish(new Error('聊天 API 回传的数据过大。'));req.abort();}
    else chunks.push(chunk);
   });
   response.on('error',()=>finish(new Error('聊天 API 连接中断。')));
   response.on('end',()=>{
    try{finish(null,JSON.parse(Buffer.concat(chunks).toString('utf8')));}
    catch{finish(new Error('聊天 API 返回的格式不正确。'));}
   });
  });
  req.end(body);
 });
}
module.exports={createRamChatConnection,requestRamChat};
