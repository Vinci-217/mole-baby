const loopback=new Set(['localhost','127.0.0.1','[::1]']);
const maxContextBytes=20_000;
export const MAX_CHAT_RESPONSE_BYTES=200_000;
export const CHAT_API_TIMEOUT_MS=25_000;
export const CHAT_TEST_MESSAGES=[{role:'user',content:'请只回复「连接成功」。'}];

export function normalizeChatSettings(input,previous){
 const apiUrl=typeof input?.apiUrl==='string'?input.apiUrl.trim():'';
 const model=typeof input?.model==='string'?input.model.trim():'';
 const key=typeof input?.apiKey==='string'?input.apiKey.trim():'';
 let url;
 try{url=new URL(apiUrl);}catch{throw new Error('请输入有效的 API URL。');}
 const local=loopback.has(url.hostname);
 if(apiUrl.length>500||url.username||url.password||url.search||url.hash||
   (url.protocol!=='https:'&&!(url.protocol==='http:'&&local)))throw new Error('API URL 需要 HTTPS，本地服务可用 HTTP。');
 if(!model||model.length>160||/[\u0000-\u001f\u007f]/.test(model))throw new Error('请输入有效的模型名。');
 if(key.length>2000||/[\u0000-\u0020\u007f]/.test(key))throw new Error('API Key 格式有误。');
 url.pathname=url.pathname.replace(/\/+$/,'')||'/v1';
 if(!url.pathname.endsWith('/chat/completions'))url.pathname+='/chat/completions';
 const sameOrigin=previous?.apiUrl&&new URL(previous.apiUrl).origin===url.origin;
 return {apiUrl:url.href,model,apiKey:key||(sameOrigin?previous.apiKey:''),requiresKey:!local};
}

export function chatConnectionInfo(settings,keyStorage='session'){
 return {apiUrl:settings?.apiUrl??'',model:settings?.model??'',hasKey:Boolean(settings?.apiKey),
   ready:Boolean(settings&&(!settings.requiresKey||settings.apiKey)),keyStorage};
}

function officialDeepSeek(settings){
 return Boolean(settings)&&new URL(settings.apiUrl).origin==='https://api.deepseek.com';
}

export function makeChatApiRequest(settings,messages,jsonReply=false){
 if(!chatConnectionInfo(settings).ready)throw new Error('请先在设置里完成聊天 API 配置。');
 if(!Array.isArray(messages)||messages.length<1||messages.length>3||messages.some(message=>
  !['system','user'].includes(message?.role)||typeof message.content!=='string'||!message.content.length))
  throw new Error('聊天请求格式有误。');
 const deepSeek=officialDeepSeek(settings);
 const body=JSON.stringify({model:settings.model,messages:messages.map(({role,content})=>({role,content})),stream:false,
  ...(deepSeek?{thinking:{type:'disabled'}}:{}),
  ...(deepSeek&&jsonReply?{response_format:{type:'json_object'},max_tokens:512}:{})});
 if(new TextEncoder().encode(body).byteLength>maxContextBytes)throw new Error('聊天上下文太长。');
 return {body,headers:{'Content-Type':'application/json',Accept:'application/json',
   ...(settings.apiKey?{Authorization:`Bearer ${settings.apiKey}`}:{})}};
}

export function apiStatusMessage(status){
 if(status===401||status===403)return 'API Key 无效，或该 Key 没有使用此模型的权限。';
 if(status===429)return 'API 暂时限流，请稍后再试。';
 if(status===404)return '找不到 API 端点或模型，请检查设置。';
 return `聊天 API 返回了错误（${status}）。`;
}

function getCompletionText(json){
 const content=json?.choices?.[0]?.message?.content;
 if(typeof content!=='string'||!content.trim())throw new Error('聊天 API 没有返回可用的文字。');
 return content.trim();
}

export function parseChatObject(content){
 if(typeof content!=='string')return;
 try{
  const value=JSON.parse(content.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi,''));
  if(value&&typeof value==='object'&&!Array.isArray(value))return value;
 }catch{}
}

export async function completeChatApi(settings,messages,request,{jsonReply=true,signal}={}){
 const structured=officialDeepSeek(settings)&&jsonReply;
 const send=async input=>{
  if(signal?.aborted)throw new Error('聊天请求已取消或超时。');
  const packet=makeChatApiRequest(settings,input,structured);
  return request(settings.apiUrl,packet);
 };
 const first=await send(messages);
 if(!structured)return getCompletionText(first);

 // DeepSeek can return blank JSON output or end at the token limit.
 const usable=completion=>{
  const choice=completion?.choices?.[0];
  if(choice?.finish_reason==='content_filter')throw new Error('DeepSeek 没有提供这条消息的回复。');
  if(choice?.finish_reason==='length')return;
  const content=choice?.message?.content;
  const reply=parseChatObject(content);
  if(typeof reply?.text==='string'&&reply.text.trim())return content.trim();
 };
 const reply=usable(first);
 if(reply)return reply;
 const retry=messages.map((message,index)=>index===0?{...message,
  content:message.content+'\n请优先保证 JSON 完整并含有 text，先写这句拉姆台词，其他字段可以省略。'}:message);
 const repeated=usable(await send(retry));
 if(repeated)return repeated;
 throw new Error('DeepSeek 没有返回完整的聊天回复，请重试。');
}
