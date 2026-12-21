import {
 apiStatusMessage,CHAT_API_TIMEOUT_MS,CHAT_SEARCH_TIMEOUT_MS,CHAT_TEST_MESSAGES,chatConnectionInfo,completeChatApi,
 MAX_CHAT_RESPONSE_BYTES,normalizeChatSettings,
 type ChatApiConnection,type ChatApiDraft,type ChatApiMessage,type ChatApiRequest,type ChatApiSettings,
} from '../electron/ram-chat-transport.mjs';

export type {ChatApiConnection,ChatApiDraft} from '../electron/ram-chat-transport.mjs';
const settingsKey='ramu-chat-api-provider-v1';
type BrowserSettings=ChatApiSettings&{keyError?:string};
let browserSettings:Promise<BrowserSettings|null>|undefined;
let requestNumber=0;

function normalizeBrowserSettings(input:ChatApiDraft,previous?:ChatApiSettings|null){
 const next=normalizeChatSettings(input,previous);
 if(window.mobile&&!next.apiUrl.startsWith('https://'))throw new Error('安卓聊天 API 需要 HTTPS 地址。');
 return next;
}

async function restoreBrowserSettings(){
 const raw=localStorage.getItem(settingsKey);
 if(!raw)return null;
 let stored,settings;
 try{
  stored=JSON.parse(raw);
  // Never trust a plaintext key injected into provider metadata.
  settings=normalizeBrowserSettings({...stored,apiKey:''});
 }catch{return null;}
 if(window.mobile&&stored.sealedKey){
  try{
   const apiKey=await window.mobile.restoreChatKey(settings.apiUrl);
   return normalizeBrowserSettings({...settings,apiKey});
  }catch{
   // Keep the provider editable even after a system key reset.
   return {...settings,keyError:'无法读取已保存的 API Key，请在设置中重新填写。'};
  }
 }
 return settings;
}
function getBrowserSettings():Promise<BrowserSettings|null>{
 return browserSettings??=restoreBrowserSettings();
}
function browserInfo(settings:BrowserSettings|null){
 const info=chatConnectionInfo(settings,window.mobile?'system':'session');
 return settings?.keyError?{...info,keyError:settings.keyError}:info;
}
export async function getChatConnection():Promise<ChatApiConnection>{
 if(window.desktop?.ramChat)return window.desktop.ramChat.getConnection();
 return browserInfo(await getBrowserSettings());
}
export async function saveChatConnection(draft:ChatApiDraft){
 if(window.desktop?.ramChat)return window.desktop.ramChat.saveConnection(draft);
 const previous=await getBrowserSettings();
 if(previous?.keyError&&!draft.apiKey.trim())throw new Error(previous.keyError);
 const next=normalizeBrowserSettings(draft,previous);
 const sealedKey=window.mobile&&next.apiKey?await window.mobile.sealChatKey(next.apiUrl,next.apiKey):undefined;
 if(window.mobile&&next.apiKey&&!sealedKey)throw new Error('无法安全保存 API Key。');
 localStorage.setItem(settingsKey,JSON.stringify({apiUrl:next.apiUrl,model:next.model,webSearch:next.webSearch,sealedKey}));
 browserSettings=Promise.resolve(next);
 return browserInfo(next);
}
export async function clearChatConnection(){
 if(window.desktop?.ramChat)return window.desktop.ramChat.clearConnection();
 localStorage.removeItem(settingsKey);browserSettings=Promise.resolve(null);
 return browserInfo(null);
}
async function requestBrowserChat(url:string,packet:ChatApiRequest,signal:AbortSignal){
  let response:Response;
  try{response=await fetch(url,{...packet,method:'POST',credentials:'omit',redirect:'error',signal});}
  catch{throw new Error(signal.aborted?'聊天请求已取消或超时。':'连不上聊天 API，请检查地址、网络及服务商的跨域支持。');}
  if(!response.ok)throw new Error(apiStatusMessage(response.status));
  const reader=response.body?.getReader();
  if(!reader)throw new Error('聊天 API 没有返回可用的数据。');
  const decoder=new TextDecoder();
  let body='',bytes=0;
  try{
   for(;;){
    const part=await reader.read();
    if(part.done)break;
    bytes+=part.value.byteLength;
    if(bytes>MAX_CHAT_RESPONSE_BYTES)throw new Error('聊天 API 回传的数据过大。');
    body+=decoder.decode(part.value,{stream:true});
   }
  }finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
  try{return JSON.parse(body+decoder.decode()) as unknown;}
  catch{throw new Error('聊天 API 返回的格式不正确。');}
}
async function browserCompletion(messages:ChatApiMessage[],signal?:AbortSignal,jsonReply=true,searchText?:string){
 const settings=await getBrowserSettings();
 const controller=new AbortController(),abort=()=>controller.abort();
 if(signal?.aborted)abort();
 else signal?.addEventListener('abort',abort,{once:true});
 const timeout=window.setTimeout(abort,settings?.webSearch&&searchText?CHAT_SEARCH_TIMEOUT_MS:CHAT_API_TIMEOUT_MS);
 try{
  return await completeChatApi(settings,messages,(url,packet)=>requestBrowserChat(url,packet,controller.signal),
   {jsonReply,signal:controller.signal,searchText});
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);}
}
export async function requestChatCompletion(messages:ChatApiMessage[],signal:AbortSignal,searchText?:string){
 if(signal.aborted)throw new Error('聊天请求已取消。');
 const native=window.desktop?.ramChat;
 if(!native)return browserCompletion(messages,signal,true,searchText);
 const id=`ram-chat-${Date.now()}-${++requestNumber}`;
 const cancel=()=>native.cancel(id);
 signal.addEventListener('abort',cancel,{once:true});
 try{
  const reply=await native.complete(id,messages,searchText);
  return typeof reply==='string'?{content:reply}:reply;
 }
 finally{signal.removeEventListener('abort',cancel);}
}
export function testChatConnection():Promise<boolean>{
 return window.desktop?.ramChat?.testConnection()??browserCompletion(CHAT_TEST_MESSAGES,undefined,false).then(()=>true);
}

export function chatConnectionError(cause:unknown){
 if(!(cause instanceof Error))return '聊天 API 暂时无法使用。';
 return cause.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'').slice(0,180);
}
