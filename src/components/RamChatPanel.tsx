import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Send,X} from 'lucide-react';
import {getPetCondition,getStage,type GameState} from '../game';
import {getCompanionMood,type CompanionMemory} from '../companion-memory';
import {prepareChatTurn,chatIdentity,LANGUAGE_LESSON_NOTICE,CHAT_PROMPTS,parseModelReply,type ChatTurn} from '../ram-chat';
import type {ChatAction,ChatActionResult,ChatReaction} from '../ram-chat-actions';
import {requestsChatWebSearch,type ChatSource} from '../../electron/ram-chat-transport.mjs';
import {getChatConnection,requestChatCompletion,chatConnectionError} from '../ram-chat-api';
import {addChatLines,addChatReminder,cancelChatReminder,chatForgetTarget,chatKey,chatPrefersQuiet,chatText,
 CHAT_IMPORTANT_LIMIT,CHAT_INPUT_LIMIT,CHAT_MEMORY_DAYS,CHAT_JOURNAL_CHANGED,
 forgetChatFact,forgetChatTerm,isImportantMemory,readChatJournal,recordChatMessage,rememberChatFact,saveChatJournal,setMemoryImportance,
 type ChatJournal,type ChatMemory} from '../ram-chat-memory';
import type {CareFeedbackData} from '../care-feedback';
import CareFeedback from './CareFeedback';
import Ram from './Ram';
import SettingsSwitch from './SettingsSwitch';
import './RamChatPanel.css';

interface Props {
 pet:GameState;
 memory:CompanionMemory;
 mayAsk:boolean;
 cadenceMinutes:number;
 canPlay:boolean;
 booksAvailable:boolean;
 focus:{running:boolean;seconds:number;defaultMinutes:number};
 onAction:(action:ChatAction,line:string)=>ChatActionResult;
 onChatJoy:(text:string,lastAt:number,reaction?:ChatReaction)=>CareFeedbackData|null;
 onForget:(term:string)=>void;
 onReaction?:(reaction:ChatReaction)=>void;
 compact?:boolean;
 onOpenSettings:()=>void;
 onClose?:()=>void;
 desktopShortcut?:{enabled:boolean;onChange:(enabled:boolean)=>void};
}

const memoryLabels={name:'称呼',like:'喜欢',dislike:'不喜欢',story:'故事',boundary:'陪伴偏好'};
const importantFull=`重要记忆已满（${CHAT_IMPORTANT_LIMIT} 条）。取消一条的重要标记后，可以继续添加。`;

export default function RamChatPanel({pet,memory,mayAsk,cadenceMinutes,canPlay,booksAvailable,focus,onAction,onChatJoy,onForget,
 onReaction,compact,onOpenSettings,onClose,desktopShortcut}:Props){
 const [journal,setJournal]=useState(()=>readChatJournal(pet.createdAt));
 const [draft,setDraft]=useState('');
 const [memoryNotice,setMemoryNotice]=useState('');
 const [reaction,setReaction]=useState<ChatReaction>();
 const [chatJoy,setChatJoy]=useState<CareFeedbackData|null>(null);
 const [sources,setSources]=useState<ChatSource[]>([]);
 const [desktopReply,setDesktopReply]=useState('');
 const [saveError,setSaveError]=useState(false);
 const [connection,setConnection]=useState<'loading'|'ready'|'unavailable'>('loading');
 const [webSearch,setWebSearch]=useState(false);
 const [error,setError]=useState('');
 const [sending,setSending]=useState(false);
 const journalRef=useRef(journal);
 const live=useRef({pet,memory,mayAsk,canPlay,booksAvailable,focus,onReaction,onAction,onChatJoy});
 live.current={pet,memory,mayAsk,canPlay,booksAvailable,focus,onReaction,onAction,onChatJoy};
 const request=useRef<{controller:AbortController;kind:ChatTurn['kind']}|null>(null);
 const lastSentAt=useRef(0);
 const log=useRef<HTMLOListElement|null>(null);
 const input=useRef<HTMLInputElement|null>(null);
 const identity=chatIdentity(pet);
 const condition=getPetCondition(pet);
 const mood=getCompanionMood(memory,pet);
 const unavailable=pet.sleeping||Boolean(pet.activity||pet.outing);
 const quietPreference=chatPrefersQuiet(journal);

 useEffect(()=>{
  let mounted=true;
  void getChatConnection().then(info=>{if(mounted){setConnection(info.ready?'ready':'unavailable');setWebSearch(info.webSearch);if(info.keyError)setError(info.keyError);}})
   .catch(cause=>{if(mounted){setConnection('unavailable');setError(chatConnectionError(cause));}});
  return()=>{mounted=false;request.current?.controller.abort();request.current=null;};
 },[]);
 useEffect(()=>{if(compact&&connection==='ready')input.current?.focus();},[compact,connection]);
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[journal.lines]);
 useEffect(()=>{
  if(!chatJoy)return;
  const timeout=setTimeout(()=>setChatJoy(null),2300);
  return()=>clearTimeout(timeout);
 },[chatJoy]);
 useEffect(()=>{
  function imported(){
   request.current?.controller.abort();
   const next=readChatJournal(pet.createdAt);
   journalRef.current=next;
   setJournal(next);
  }
  function sync(event:StorageEvent){
   if(event.key===chatKey(pet.createdAt)||event.key===null)imported();
  }
  function journalChanged(event:Event){
   if((event as CustomEvent<number>).detail!==pet.createdAt)return;
   const next=readChatJournal(pet.createdAt);
   journalRef.current=next;
   setJournal(next);
  }
  window.addEventListener('storage',sync);
  window.addEventListener(CHAT_JOURNAL_CHANGED,journalChanged);
  window.addEventListener('ram-save-imported',imported);
  return()=>{
   window.removeEventListener('storage',sync);
   window.removeEventListener(CHAT_JOURNAL_CHANGED,journalChanged);
   window.removeEventListener('ram-save-imported',imported);
  };
 },[pet.createdAt]);

 function commit(next:ChatJournal){
  journalRef.current=next;
  setJournal(next);
  setSaveError(!saveChatJournal(next));
 }

 async function runTurn(turn:ChatTurn,spokenAt?:number){
  if(connection!=='ready'||!chatIdentity(live.current.pet).speaking||request.current)return false;
  const controller=new AbortController();
  request.current={controller,kind:turn.kind};
  setSending(true);setError('');setSources([]);
  try{
   const context=live.current;
   const prepared=prepareChatTurn(context.pet,context.memory,journalRef.current,turn,context.canPlay,Date.now(),
    {booksAvailable:context.booksAvailable,focus:context.focus,webSearch});
   const completion=await requestChatCompletion(prepared.messages,controller.signal,turn.kind==='message'&&webSearch?turn.text:undefined);
   if(controller.signal.aborted||request.current?.controller!==controller)return false;
   const fresh=live.current;
   if(!chatIdentity(fresh.pet).speaking||fresh.pet.createdAt!==context.pet.createdAt)return false;
   const explicitlySearching=turn.kind==='message'&&requestsChatWebSearch(turn.text);
   const reply=parseModelReply(completion.content,fresh.pet,explicitlySearching?{kind:'proactive'}:turn,{
    mood:getCompanionMood(fresh.memory,fresh.pet).id,recallSources:prepared.recallSources,
   });
   const previous=journalRef.current;
   let next=reply.memory?rememberChatFact(previous,{...reply.memory,at:spokenAt}):previous;
   let outcome:ChatActionResult|undefined;
   if(reply.action?.kind==='remind'){
    const scheduled=addChatReminder(next,reply.action.text,reply.action.at);
    if(scheduled){
     next=scheduled.journal;
     const when=new Date(scheduled.reminder.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
     outcome={ok:true,feedback:'我记好啦，'+when+'提醒你'+scheduled.reminder.text+'。'};
    }else outcome={ok:false,feedback:'小本子里的提醒排满啦。先让我取消一条，再约新的时间吧。'};
   }else if(reply.action?.kind==='cancel-reminder'){
    const id=reply.action.id;
    const present=next.reminders?.some(entry=>entry.id===id&&!entry.deliveredAt);
    outcome=present?{ok:true,feedback:'那条提醒已经取消啦。'}:{ok:false,feedback:'我没找到这条还没到时间的提醒。'};
    if(present)next=cancelChatReminder(next,id);
   }else if(reply.action)outcome=fresh.onAction(reply.action,reply.text);
   else if(reply.invalidAction)outcome={ok:false,feedback:'我现在找不到这个动作或道具。'};
   const feedback=outcome?.feedback;
   const text=feedback||reply.text;
   if(explicitlySearching&&!webSearch)setMemoryNotice('联网查询已关闭。');
   else if(completion.searchUnavailable)setMemoryNotice('这次没有查到联网资料。');
   if(completion.sources)setSources(completion.sources);
   const receipt=turn.kind==='message'&&(!outcome||outcome.ok)
    ?fresh.onChatJoy(text,next.lastJoyAt??0,outcome?undefined:reply.reaction):null;
   const showJoy=reply.reaction==='mood-joy'&&!reply.action&&!outcome&&turn.kind==='message'&&Date.now()-(next.lastJoyAt??0)>=60_000;
   const gesture=reply.reaction==='mood-joy'&&!showJoy?'mood-content':reply.reaction;
   if(receipt||showJoy)next={...next,lastJoyAt:receipt?.id??Date.now()};
   if(receipt)setChatJoy(receipt);
   commit(addChatLines(next,{role:'ram',text,at:Date.now()}));
   if(compact){
    setDesktopReply(text);
    if(!reply.action&&!outcome&&gesture)fresh.onReaction?.(gesture);
   }
   else setReaction(reply.action||outcome?undefined:gesture);
   return true;
  }catch(cause){
   if(!controller.signal.aborted)setError(chatConnectionError(cause));
   return false;
  }finally{
   if(request.current?.controller===controller){request.current=null;setSending(false);}
  }
 }

 useEffect(()=>{
  if(connection!=='ready'||!identity.speaking||error||!mayAsk||unavailable||journal.quiet||quietPreference||draft.trim()||sending)return;
  const now=Date.now(),period=cadenceMinutes*60000;
  const latestPlayer=journal.lines.slice().reverse().find(line=>line.role==='player');
  const latestSent=Math.max(lastSentAt.current,latestPlayer?.at??0);
  const delay=Math.max(2800,journal.lastQuestionAt?period-(now-journal.lastQuestionAt):0,
   latestSent?45000-(now-latestSent):0);
  const timer=window.setTimeout(()=>{
   if(!live.current.mayAsk||document.hidden||request.current)return;
   const state=journalRef.current;
   commit({...state,lastQuestionAt:Date.now()});
   void runTurn({kind:'proactive'});
  },delay);
  return()=>clearTimeout(timer);
 },[connection,identity.speaking,error,mayAsk,unavailable,journal.quiet,quietPreference,journal.lastQuestionAt,journal.lines,draft,sending,cadenceMinutes]);

 async function send(value:string){
  const text=chatText(value);
  if(!text||connection!=='ready'||request.current)return;
  const now=Date.now();
  lastSentAt.current=now;
  setDraft('');
  setMemoryNotice('');
  const target=chatForgetTarget(text);
  if(target){
   const answer=identity.speaking?'我已经把那件事忘掉啦。':LANGUAGE_LESSON_NOTICE;
   forget(addChatLines(forgetChatTerm(journalRef.current,target),{role:'ram',text:answer,at:now,recall:false}),target);
   if(compact)setDesktopReply(answer);
   return;
  }
  if(!identity.speaking){
   setError('');setSources([]);setReaction(undefined);
   if(compact)setDesktopReply(LANGUAGE_LESSON_NOTICE);
   else commit(addChatLines(journalRef.current,{role:'player',text,at:now,recall:false},
    {role:'ram',text:LANGUAGE_LESSON_NOTICE,at:now,recall:false}));
   return;
  }
  const spoken=recordChatMessage(journalRef.current,text,now);
  commit(spoken.journal);
  if(spoken.importantFull)setMemoryNotice(importantFull);
  const completed=await runTurn({kind:'message',text},spoken.at);
  const stillSaved=journalRef.current.lines.some(line=>line.role==='player'&&line.at===spoken.at&&line.text===text);
  if(!completed&&stillSaved&&input.current)setDraft(current=>current||text);
 }

 function submit(event:FormEvent){
  event.preventDefault();
  void send(draft);
 }

 function forget(next:ChatJournal,term:string){
  request.current?.controller.abort();
  setDesktopReply('');setError('');
  commit(next);
  onForget(term);
  setMemoryNotice('相关记忆和聊天已移除。');
 }

 function toggleImportant(item:ChatMemory){
  const next=setMemoryImportance(journalRef.current,item,!isImportantMemory(item));
  if(next){commit(next);setMemoryNotice('');}
  else setMemoryNotice(importantFull);
 }

 function toggleQuiet(){
  const state=journalRef.current;
  if(!state.quiet){
   if(request.current?.kind==='proactive')request.current.controller.abort();
  }
  commit({...state,quiet:!state.quiet});
 }

 const searchSources=sources.length>0&&<ul className="ram-chat-sources" aria-label="联网资料">
  {sources.map(source=><li key={source.url} title={source.url}>{source.title} · {new URL(source.url).hostname}</li>)}
 </ul>;
 const composer=<form className="ram-chat-send" onSubmit={submit}>
  <input ref={input} autoFocus={compact} aria-label="和拉姆说句话" placeholder="和拉姆说句话…"
    disabled={connection!=='ready'} value={draft} maxLength={CHAT_INPUT_LIMIT} onChange={event=>setDraft(event.target.value)} />
  <button type="submit" disabled={connection!=='ready'||sending||!draft.trim()} aria-label={compact?'发送':undefined} title={compact?'发送（Enter）':undefined}>
   {compact?<Send aria-hidden="true" size={14}/>:'发送'}
  </button>
  {compact&&onClose&&<button type="button" className="ram-chat-close" aria-label="关闭聊天" title="关闭聊天（Esc）" onClick={onClose}>
   <X aria-hidden="true" size={15}/>
  </button>}
 </form>;
 const configuration=connection==='unavailable'&&<div className="ram-chat-connect">
  <p role="status">{!identity.speaking&&LANGUAGE_LESSON_NOTICE}{error||'请先在设置中填写聊天 API Key 并测试连接。'}</p>
  <button type="button" onClick={onOpenSettings}>前往设置</button>
 </div>;
 const saveNotice=saveError&&<p role="alert">这次聊天暂时没存进设备。</p>;
 const requestNotice=error&&connection!=='unavailable'?<p role="alert">{error}</p>:sending?<p className="ram-chat-hint" role="status">{identity.name}在想怎么回你…</p>:null;
 const memoryStatus=memoryNotice&&<p className="ram-chat-hint" role="status">{memoryNotice}</p>;

 if(compact)return <div className="ram-chat ram-chat-desktop">
  {(desktopReply||saveError||requestNotice||configuration||memoryNotice||searchSources)&&<div className="desktop-chat-bubble">
   {desktopReply&&<p role="status" aria-label="拉姆的回复">{desktopReply}</p>}
   {memoryStatus}{searchSources}{configuration}{requestNotice}{saveNotice}
  </div>}
  {composer}
 </div>;

 return <section className="ram-chat" aria-label="和拉姆聊天">
  <header className="ram-chat-identity">
   <div className="ram-chat-portrait" aria-hidden="true">
    <Ram companionId={pet.createdAt} color={pet.color} stage={getStage(pet.growth,pet.evolution)} evolution={pet.evolution}
     action={reaction??'still'} sleeping={pet.sleeping} sound={false} onActionEnd={()=>setReaction(undefined)}/>
    <CareFeedback feedback={chatJoy}/>
   </div>
   <div>
    <h3>{identity.name}</h3>
    <p>{identity.color}{identity.stage} <span aria-hidden="true">·</span> {pet.activity?pet.activity.kind==='course'?'在学院上课':'在餐厅打工':pet.outing?'出门逛逛':condition.id==='healthy'?mood.label:condition.label}</p>
   </div>
   <button type="button" className="ram-chat-quiet" aria-pressed={journal.quiet} onClick={toggleQuiet}>安静陪伴</button>
  </header>
  {desktopShortcut&&<SettingsSwitch label="在桌面显示聊天" checked={desktopShortcut.enabled}
   onChange={desktopShortcut.onChange} rowClassName="ram-chat-desktop-setting"/>}
  {configuration}
  <ol className="ram-chat-log" ref={log} role="log" aria-label="聊天记录" aria-live="polite" aria-relevant="additions">
   {journal.lines.map((line,index)=><li key={`${line.role}:${line.at??line.text}:${index}`} className={`ram-chat-line is-${line.role}`}>
    <span className="ram-chat-speaker">{line.role==='player'?'你':identity.name}</span><p>{line.text}</p>
   </li>)}
   {!journal.lines.length&&<li className="ram-chat-empty">{connection==='ready'?(identity.speaking?`和${identity.name}说句话吧。`:LANGUAGE_LESSON_NOTICE):'还没有聊天记录'}</li>}
  </ol>
  {searchSources}{requestNotice}{memoryStatus}
  {connection==='ready'&&identity.speaking&&<div className="ram-chat-prompts" aria-label="聊天小话题">
   {CHAT_PROMPTS.map(prompt=><button type="button" key={prompt.label} disabled={sending} onClick={()=>void send(prompt.text)}>{prompt.label}</button>)}
  </div>}
  {composer}
  <details className="ram-chat-memories">
   <summary>小本子{journal.memories.length?` · ${journal.memories.length}`:''}</summary>
   <p>普通记忆最多留 {CHAT_MEMORY_DAYS} 天。想一直留着，可以说「记住……」或标为重要。</p>
   {journal.reminders?.some(entry=>!entry.deliveredAt)&&<ul aria-label="约好的提醒">
    {journal.reminders.filter(entry=>!entry.deliveredAt).map(entry=><li key={entry.id}>
     <span>{new Date(entry.at).toLocaleString('zh-CN')} · {entry.text}</span>
     <button type="button" onClick={()=>commit(cancelChatReminder(journalRef.current,entry.id))}>取消提醒</button>
    </li>)}
   </ul>}
   {journal.memories.length>0&&<ul>{journal.memories.map(item=><li key={`${item.kind}:${item.text}`}>
    <span>{memoryLabels[item.kind]} · {item.text}</span>
    <div className="ram-chat-note-actions">
     <button type="button" aria-label={`标记「${item.text}」为重要`} aria-pressed={isImportantMemory(item)} onClick={()=>toggleImportant(item)}>重要</button>
     <button type="button" aria-label={`忘掉${item.text}`} onClick={()=>forget(forgetChatFact(journalRef.current,item),item.text)}>忘掉</button>
    </div>
   </li>)}</ul>}
  </details>
  {saveNotice}
 </section>;
}
