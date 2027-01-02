import {useEffect,useState,type FormEvent} from 'react';
import {chatConnectionError,clearChatConnection,getChatConnection,saveChatConnection,testChatConnection,
 type ChatApiConnection,type ChatApiDraft} from '../ram-chat-api';
import {SettingsSection} from './SettingsPanel';
import SettingsSwitch from './SettingsSwitch';
import {supportsChatWebSearch} from '../../electron/ram-chat-transport.mjs';
import sites from '../../electron/external-sites.json';

const deepSeekDraft={apiUrl:'https://api.deepseek.com',model:'deepseek-flash',apiKey:'',webSearch:false};

export default function RamChatSettings(){
 const [draft,setDraft]=useState<ChatApiDraft>(deepSeekDraft);
 const [connection,setConnection]=useState<ChatApiConnection>();
 const [busy,setBusy]=useState(true);
 const [feedback,setFeedback]=useState<{message:string;error?:boolean}>();
 const update=(next:ChatApiConnection)=>{
  setConnection(next);
  setDraft(next.apiUrl?{apiUrl:next.apiUrl,model:next.model,apiKey:'',webSearch:next.webSearch}:deepSeekDraft);
 };
 useEffect(()=>{
  let active=true;
  void getChatConnection().then(next=>{if(active){
    update(next);
    if(next.keyError)setFeedback({message:next.keyError,error:true});
   }})
   .catch(cause=>{if(active)setFeedback({message:chatConnectionError(cause),error:true});})
   .finally(()=>{if(active)setBusy(false);});
  return()=>{active=false;};
 },[]);
 const field=<K extends keyof ChatApiDraft>(name:K,value:ChatApiDraft[K])=>{
  setDraft(previous=>({...previous,[name]:value}));
  setFeedback(undefined);
 };
 const perform=async(work:()=>Promise<string>)=>{
  setBusy(true);setFeedback(undefined);
  try{setFeedback({message:await work()});}
  catch(cause){setFeedback({message:chatConnectionError(cause),error:true});}
  finally{setBusy(false);}
 };
 function submit(event:FormEvent){
  event.preventDefault();
  if(busy)return;
  void perform(async()=>{
   const next=await saveChatConnection(draft);update(next);
   if(!next.ready)return '地址和模型已保存，请填写 API Key。';
   if(window.mobile&&next.hasKey)return 'API Key 已在本机加密保存。可以点击「测试连接」验证。';
   return '聊天设置已保存。';
  });
 }
 const changed=Boolean(draft.apiKey)||draft.apiUrl!==connection?.apiUrl||draft.model!==connection?.model||Boolean(draft.webSearch)!==connection?.webSearch;
 return <SettingsSection title="聊天 API" action={<a className="settings-chat-key-link" href={sites.deepSeekApiKeys} target="_blank" rel="noopener noreferrer" onClick={event=>{
    const open=window.desktop?.openDeepSeekApiKeys;
    if(!open)return;
    event.preventDefault();
    void open().catch(()=>setFeedback({message:'暂时打不开 DeepSeek API Key 管理页，请稍后再试。',error:true}));
   }}>管理 DeepSeek API Key <span aria-hidden="true">↗</span></a>}>
  <form className="settings-chat-provider" onSubmit={submit}>
   <label><span>API URL</span><input type="url" maxLength={500} required autoComplete="off" disabled={busy} value={draft.apiUrl}
    placeholder="https://服务商地址/v1" onChange={event=>field('apiUrl',event.target.value)}/></label>
   <label><span>模型</span><input maxLength={160} required autoComplete="off" disabled={busy} value={draft.model}
    placeholder="服务商提供的模型名" onChange={event=>field('model',event.target.value)}/></label>
   <label><span>API Key</span><input type="password" maxLength={2000} autoComplete="off" disabled={busy} value={draft.apiKey}
    placeholder={connection?.hasKey?'已保存，保持空白可继续使用':'填服务商的 Key'} onChange={event=>field('apiKey',event.target.value)}/></label>
   {supportsChatWebSearch(draft.apiUrl)&&<SettingsSwitch label="允许拉姆联网查询" checked={Boolean(draft.webSearch)}
     onChange={enabled=>field('webSearch',enabled)} disabled={busy}/>}
   <p>聊天时会发送对话、相关记忆和小屋状态。日记留在本机。{connection?.keyStorage==='session'?'此处的 Key 仅本次有效。':''}</p>
   <div className="settings-chat-actions">
    <button type="submit" className="game-button small" disabled={busy||!draft.apiUrl.trim()||!draft.model.trim()}>保存设置</button>
    <button type="button" className="game-button small" disabled={busy||changed||!connection?.ready}
     onClick={()=>void perform(async()=>{await testChatConnection();return '连接成功。';})}>测试连接</button>
    {connection?.apiUrl&&<button type="button" className="settings-chat-clear" disabled={busy}
     onClick={()=>void perform(async()=>{update(await clearChatConnection());return '聊天设置已清除。';})}>清除</button>}
   </div>
   {feedback&&<p role={feedback.error?'alert':'status'}>{feedback.message}</p>}
  </form>
 </SettingsSection>;
}
