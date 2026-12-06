import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Send,X} from 'lucide-react';
import {getPetCondition,getStage,type GameState} from '../game';
import {getCompanionMood,type CompanionMemory} from '../companion-memory';
import {buildChatMessages,chatIdentity,CHAT_PROMPTS,parseModelReply,type ChatOffer,type ChatReaction,type ChatTurn} from '../ram-chat';
import {getChatConnection,requestChatCompletion,chatConnectionError} from '../ram-chat-api';
import {addChatLines,chatForgetTarget,chatKey,chatPrefersQuiet,chatText,CHAT_IMPORTANT_LIMIT,CHAT_INPUT_LIMIT,CHAT_MEMORY_DAYS,
 forgetChatFact,forgetChatTerm,isImportantMemory,readChatJournal,recordChatMessage,rememberChatFact,setMemoryImportance,
 type ChatJournal,type ChatMemory} from '../ram-chat-memory';
import Ram from './Ram';
import SettingsSwitch from './SettingsSwitch';
import './RamChatPanel.css';

interface Props {
 pet:GameState;
 memory:CompanionMemory;
 mayAsk:boolean;
 cadenceMinutes:number;
 canPlay:boolean;
 onAccept:(offer:ChatOffer)=>boolean;
 onReaction?:(reaction:ChatReaction)=>void;
 compact?:boolean;
 onOpenSettings:()=>void;
 onClose?:()=>void;
 desktopShortcut?:{enabled:boolean;onChange:(enabled:boolean)=>void};
}

const memoryLabels={name:'称呼',like:'喜欢',dislike:'不喜欢',story:'故事',boundary:'陪伴偏好'};
const importantFull=`重要记忆已满（${CHAT_IMPORTANT_LIMIT} 条）。取消一条的重要标记后，可以继续添加。`;

export default function RamChatPanel({pet,memory,mayAsk,cadenceMinutes,canPlay,onAccept,onReaction,compact,onOpenSettings,onClose,desktopShortcut}:Props){
 const [journal,setJournal]=useState(()=>readChatJournal(pet.createdAt));
 const [draft,setDraft]=useState('');
 const [memoryNotice,setMemoryNotice]=useState('');
 const [offer,setOffer]=useState<ChatOffer>();
 const [reaction,setReaction]=useState<ChatReaction>();
 const [desktopReply,setDesktopReply]=useState('');
 const [saveError,setSaveError]=useState(false);
 const [connection,setConnection]=useState<'loading'|'ready'|'unavailable'>('loading');
 const [error,setError]=useState('');
 const [sending,setSending]=useState(false);
 const journalRef=useRef(journal);
 const live=useRef({pet,memory,mayAsk,canPlay,onReaction});
 live.current={pet,memory,mayAsk,canPlay,onReaction};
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
  void getChatConnection().then(info=>{if(mounted)setConnection(info.ready?'ready':'unavailable');})
   .catch(()=>{if(mounted)setConnection('unavailable');});
  return()=>{mounted=false;request.current?.controller.abort();request.current=null;};
 },[]);
 useEffect(()=>{if(compact&&connection==='ready')input.current?.focus();},[compact,connection]);
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[journal.lines]);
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
  window.addEventListener('storage',sync);
  window.addEventListener('ram-save-imported',imported);
  return()=>{
   window.removeEventListener('storage',sync);
   window.removeEventListener('ram-save-imported',imported);
  };
 },[pet.createdAt]);

 function commit(next:ChatJournal){
  journalRef.current=next;
  setJournal(next);
  try{localStorage.setItem(chatKey(next.petId),JSON.stringify(next));setSaveError(false);}
  catch{setSaveError(true);}
 }

 async function runTurn(turn:ChatTurn,spokenAt?:number){
  if(connection!=='ready'||request.current)return false;
  const controller=new AbortController();
  request.current={controller,kind:turn.kind};
  setSending(true);setError('');setOffer(undefined);
  try{
   const context=live.current;
   const content=await requestChatCompletion(buildChatMessages(context.pet,context.memory,journalRef.current,turn,context.canPlay),controller.signal);
   if(controller.signal.aborted||request.current?.controller!==controller)return false;
   const fresh=live.current;
   const reply=parseModelReply(content,fresh.pet,turn,fresh.canPlay);
   const previous=journalRef.current;
   const next=reply.memory?rememberChatFact(previous,{...reply.memory,at:spokenAt}):previous;
   commit(addChatLines(next,{role:'ram',text:reply.text,at:Date.now()}));
   setOffer(reply.offer);
   if(compact){
    setDesktopReply(reply.text);
    if(reply.reaction)fresh.onReaction?.(reply.reaction);
   }
   else setReaction(reply.reaction);
   return true;
  }catch(cause){
   if(!controller.signal.aborted)setError(chatConnectionError(cause));
   return false;
  }finally{
   if(request.current?.controller===controller){request.current=null;setSending(false);}
  }
 }

 useEffect(()=>{
  if(connection!=='ready'||!mayAsk||unavailable||journal.quiet||quietPreference||draft.trim()||sending||offer)return;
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
 },[connection,mayAsk,unavailable,journal.quiet,quietPreference,journal.lastQuestionAt,journal.lines,draft,sending,offer,cadenceMinutes]);

 async function send(value:string){
  const text=chatText(value);
  if(!text||connection!=='ready'||request.current)return;
  const now=Date.now();
  lastSentAt.current=now;
  setDraft('');
  setMemoryNotice('');
  const target=chatForgetTarget(text);
  if(target){
   forget(forgetChatTerm(journalRef.current,target));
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

 function forget(next:ChatJournal){
  request.current?.controller.abort();
  setOffer(undefined);setDesktopReply('');setError('');
  commit(next);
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
   setOffer(undefined);
   if(request.current?.kind==='proactive')request.current.controller.abort();
  }
  commit({...state,quiet:!state.quiet});
 }

 const offerActions=offer&&<div className="ram-chat-offer">
  <button type="button" disabled={!canPlay} onClick={()=>{if(onAccept(offer))setOffer(undefined);}}>{offer==='ball'?'一起玩球':'轻轻摸摸'}</button>
  <button type="button" onClick={()=>{setOffer(undefined);input.current?.focus();}}>等下吧</button>
 </div>;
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
  <p>配置聊天 API 后就能和拉姆说话。</p>
  <button type="button" onClick={onOpenSettings}>前往设置</button>
 </div>;
 const saveNotice=saveError&&<p role="alert">这次聊天暂时没存进设备。</p>;
 const requestNotice=error?<p role="alert">{error}</p>:sending?<p className="ram-chat-hint" role="status">{identity.name}在想怎么回你…</p>:null;
 const memoryStatus=memoryNotice&&<p className="ram-chat-hint" role="status">{memoryNotice}</p>;

 if(compact)return <div className="ram-chat ram-chat-desktop">
  {(desktopReply||saveError||requestNotice||configuration||memoryNotice||offerActions)&&<div className="desktop-chat-bubble">
   {desktopReply&&<p role="status" aria-label="拉姆的回复">{desktopReply}</p>}
   {memoryStatus}{offerActions}{configuration}{requestNotice}{saveNotice}
  </div>}
  {composer}
 </div>;

 return <section className="ram-chat" aria-label="和拉姆聊天">
  <header className="ram-chat-identity">
   <div className="ram-chat-portrait" aria-hidden="true">
    <Ram companionId={pet.createdAt} color={pet.color} stage={getStage(pet.growth,pet.evolution)} evolution={pet.evolution}
     action={reaction??'still'} sleeping={pet.sleeping} sound={false} onActionEnd={()=>setReaction(undefined)}/>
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
   {!journal.lines.length&&<li className="ram-chat-empty">{connection==='ready'?`和${identity.name}说句话吧。`:'还没有聊天记录'}</li>}
  </ol>
  {offerActions}{requestNotice}{memoryStatus}
  {connection==='ready'&&<div className="ram-chat-prompts" aria-label="聊天小话题">
   {CHAT_PROMPTS.map(prompt=><button type="button" key={prompt.label} disabled={sending} onClick={()=>void send(prompt.text)}>{prompt.label}</button>)}
  </div>}
  {composer}
  <details className="ram-chat-memories">
   <summary>小本子{journal.memories.length?` · ${journal.memories.length}`:''}</summary>
   <p>普通记忆最多留 {CHAT_MEMORY_DAYS} 天。想一直留着，可以说「记住……」或标为重要。</p>
   {journal.memories.length>0&&<ul>{journal.memories.map(item=><li key={`${item.kind}:${item.text}`}>
    <span>{memoryLabels[item.kind]} · {item.text}</span>
    <div className="ram-chat-note-actions">
     <button type="button" aria-label={`标记「${item.text}」为重要`} aria-pressed={isImportantMemory(item)} onClick={()=>toggleImportant(item)}>重要</button>
     <button type="button" aria-label={`忘掉${item.text}`} onClick={()=>forget(forgetChatFact(journalRef.current,item))}>忘掉</button>
    </div>
   </li>)}</ul>}
  </details>
  {saveNotice}
 </section>;
}
