import {afterEach,describe,expect,it,vi} from 'vitest';
import {apiStatusMessage,completeChatApi,normalizeChatSettings} from '../electron/ram-chat-transport.mjs';

const draft={apiUrl:'https://chat.example.org',model:'test',apiKey:'test-only-token'};
const storageKey='ramu-chat-api-provider-v1';
const endpoint=draft.apiUrl+'/v1/chat/completions';
function setup(){
 const values=new Map<string,string>();
 const mobile={
  sealChatKey:vi.fn(async()=> 'encrypted'),
  restoreChatKey:vi.fn(async()=>draft.apiKey),
 };
 vi.stubGlobal('localStorage',{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)});
 vi.stubGlobal('window',{mobile,setTimeout});
 return {values,mobile};
}
function restart(){vi.resetModules();return import('./ram-chat-api');}
afterEach(()=>vi.unstubAllGlobals());

describe('mobile chat provider',()=>{
 it('restores only the sealed key after restart and clears it with the provider',async()=>{
  const {values,mobile}=setup();
  const original=await restart();
  expect(await original.saveChatConnection(draft)).toMatchObject({ready:true,keyStorage:'system'});
  expect(mobile.sealChatKey).toHaveBeenCalledWith(endpoint,draft.apiKey);
  expect(values.get(storageKey)).not.toContain(draft.apiKey);
  const api=await restart();
  const info=await Promise.all([api.getChatConnection(),api.getChatConnection()]);
  expect(info[0]).toMatchObject({hasKey:true,ready:true});
  expect(info[0]).not.toHaveProperty('apiKey');
  expect(mobile.restoreChatKey).toHaveBeenCalledExactlyOnceWith(endpoint);
  const post=vi.fn(async()=>Response.json({choices:[{message:{content:'连接成功'}}]}));
  vi.stubGlobal('fetch',post);
  await expect(api.testChatConnection()).resolves.toBe(true);
  expect(post).toHaveBeenCalledWith(endpoint,expect.objectContaining({
   headers:expect.objectContaining({Authorization:'Bearer '+draft.apiKey}),redirect:'error',credentials:'omit',
  }));
  expect((await api.saveChatConnection({...draft,model:'new',apiKey:''})).ready).toBe(true);
  expect((await api.saveChatConnection({...draft,apiUrl:'https://other.example.org',apiKey:''})).ready).toBe(false);
  expect(values.get(storageKey)).not.toContain('sealedKey');
  await api.clearChatConnection();
  expect(values.size).toBe(0);
  expect((await (await restart()).getChatConnection()).ready).toBe(false);
 });
 it('does not silently discard saved credentials when a key store fails',async()=>{
  const {values,mobile}=setup();
  const original=await restart();
  await original.saveChatConnection(draft);
  const saved=values.get(storageKey);
  mobile.sealChatKey.mockRejectedValueOnce(new Error('无法安全保存'));
  await expect(original.saveChatConnection({...draft,apiKey:'another-token'})).rejects.toThrow('无法安全保存');
  mobile.restoreChatKey.mockRejectedValueOnce(new Error('unavailable'));
  const api=await restart();
  expect(await api.getChatConnection()).toMatchObject({ready:false,apiUrl:endpoint,keyError:expect.stringContaining('重新填写')});
  await expect(api.saveChatConnection({...draft,apiKey:''})).rejects.toThrow('重新填写');
  expect(values.get(storageKey)).toBe(saved);
  expect((await api.saveChatConnection(draft)).ready).toBe(true);
 });
 it('keeps old provider metadata without trusting plaintext and leaves web keys session-only',async()=>{
  const {values}=setup();
  values.set(storageKey,JSON.stringify(draft));
  expect(await (await restart()).getChatConnection()).toMatchObject({apiUrl:endpoint,ready:false});
  vi.stubGlobal('window',{});
  expect(await (await restart()).saveChatConnection(draft)).toMatchObject({ready:true,keyStorage:'session'});
  expect(values.get(storageKey)).not.toContain(draft.apiKey);
  expect((await (await restart()).getChatConnection()).ready).toBe(false);
 });
 it('distinguishes missing keys, denied credentials, credit and rate limits without echoing provider text',async()=>{
  const request=vi.fn(async()=>({error:{code:'invalid_api_key',message:draft.apiKey}}));
  const messages=[{role:'user' as const,content:'test'}];
  await expect(completeChatApi(null,messages,request)).rejects.toThrow('填写聊天 API Key');
  expect(request).not.toHaveBeenCalled();
  await expect(completeChatApi(normalizeChatSettings(draft),messages,request)).rejects.toThrow(apiStatusMessage(401));
  expect(request).toHaveBeenCalledTimes(1);
  expect(apiStatusMessage(403)).toContain('API Key');
  expect(apiStatusMessage(402)).toContain('余额不足');
  expect(apiStatusMessage(429)).toContain('限流');
 });
});
