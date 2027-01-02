import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Send,X} from 'lucide-react';
import {getStage,type GameState} from '../game';
import {getCompanionMood,type CompanionMemory} from '../companion-memory';
import {prepareChatTurn,chatIdentity,LANGUAGE_LESSON_NOTICE,parseModelReply,type ChatTurn} from '../ram-chat';
import type {ChatAction,ChatActionResult,ChatReaction} from '../ram-chat-actions';
import {type ChatSource} from '../../electron/ram-chat-transport.mjs';
import {getChatConnection,requestChatCompletion,chatConnectionError} from '../ram-chat-api';
import {addChatLines,addChatReminder,cancelChatReminder,chatKey,chatPrefersQuiet,chatText,
 CHAT_IMPORTANT_LIMIT,CHAT_INPUT_LIMIT,CHAT_MEMORY_DAYS,CHAT_JOURNAL_CHANGED,
 forgetChatFact,isImportantMemory,noRecall,playerName,readChatJournal,recordChatMessage,rememberChatFact,rememberChatNotes,rememberReflection,saveChatJournal,setMemoryImportance,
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
 onChatJoy:(lastAt:number,reaction?:ChatReaction)=>CareFeedbackData|null;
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
 const [editName,setEditName]=useState(false);
 const [nameError,setNameError]=useState('');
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
 const [notesOpen,setNotesOpen]=useState(false);
 const notes=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(notesOpen)notes.current?.showModal()},[notesOpen]);
 const identity=chatIdentity(pet);
 const unavailable=pet.sleeping||Boolean(pet.activity||pet.outing);
 const quietPreference=chatPrefersQuiet(journal);

 useEffect(()=>{
  if(!identity.speaking)return;
  let mounted=true;
  void getChatConnection().then(info=>{if(mounted){setConnection(info.ready?'ready':'unavailable');setWebSearch(info.webSearch);if(info.keyError)setError(info.keyError);}})
   .catch(cause=>{if(mounted){setConnection('unavailable');setError(chatConnectionError(cause));}});
  return()=>{mounted=false;request.current?.controller.abort();request.current=null;};
 },[identity.speaking]);
 useEffect(()=>{if(compact&&connection==='ready')input.current?.focus();},[compact,connection]);
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[journal.lines,sending,error,memoryNotice,connection]);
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
  setSending(true);setError('');setSources([]);setDesktopReply('');setMemoryNotice('');
  try{
   const context=live.current;
   const prepared=prepareChatTurn(context.pet,context.memory,journalRef.current,turn,context.canPlay,Date.now(),
    {booksAvailable:context.booksAvailable,focus:context.focus,webSearch});
   const completion=await requestChatCompletion(prepared.messages,controller.signal,turn.kind==='message'&&webSearch?turn.text:undefined);
   if(controller.signal.aborted||request.current?.controller!==controller)return false;
   const fresh=live.current;
   if(!chatIdentity(fresh.pet).speaking||fresh.pet.createdAt!==context.pet.createdAt)return false;
   const reply=parseModelReply(completion.content,fresh.pet,turn,{
    mood:getCompanionMood(fresh.memory,fresh.pet).id,recallSources:prepared.recallSources,
   });
   const saved=rememberChatNotes(journalRef.current,reply.memories,spokenAt);
   if(saved.importantFull)setMemoryNotice(importantFull);
   let next=saved.journal;
   if(prepared.askName)next={...next,namePromptDone:true};
   if(turn.kind==='message')next=rememberReflection(next,spokenAt,turn.text,reply.reflection);
   let outcome:ChatActionResult|undefined;
   if(reply.action?.kind==='remind'){
    const scheduled=addChatReminder(next,reply.action.text,reply.action.at);
    if(scheduled){
     next=scheduled.journal;
     const when=new Date(scheduled.reminder.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
     outcome={ok:true,feedback:'已设置提醒 · '+when+' '+scheduled.reminder.text};
    }else outcome={ok:false,feedback:'提醒已满，请先取消一条。'};
   }else if(reply.action?.kind==='cancel-reminder'){
    const id=reply.action.id;
    const present=next.reminders?.some(entry=>entry.id===id&&!entry.deliveredAt);
    outcome=present?{ok:true,feedback:'提醒已取消。'}:{ok:false,feedback:'找不到这条提醒。'};
    if(present)next=cancelChatReminder(next,id);
   }else if(reply.action)outcome=fresh.onAction(reply.action,reply.text);
   else if(reply.invalidAction)outcome={ok:false,feedback:'未执行动作，请检查请求或道具。'};
   if(outcome?.feedback)setMemoryNotice(outcome.feedback);
   const text=reply.text;
   if(completion.sources)setSources(completion.sources);
   const receipt=turn.kind==='message'&&(!outcome||outcome.ok)
    ?fresh.onChatJoy(next.lastJoyAt??0,outcome?undefined:reply.reaction):null;
   const showJoy=reply.reaction==='mood-joy'&&!reply.action&&!outcome&&turn.kind==='message'&&Date.now()-(next.lastJoyAt??0)>=60_000;
   const gesture=reply.reaction==='mood-joy'&&!showJoy?'mood-content':reply.reaction;
   if(receipt||showJoy)next={...next,lastJoyAt:receipt?.id??Date.now()};
   if(receipt)setChatJoy(receipt);
   commit(addChatLines(next,{role:'ram',text,at:Date.now(),...(turn.kind==='message'&&noRecall(turn.text)?{recall:false as const}:{})}));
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
  if(editName||notesOpen||focus.running||connection!=='ready'||!identity.speaking||error||!mayAsk||unavailable||journal.quiet||quietPreference||draft.trim()||sending)return;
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
 },[notesOpen,focus.running,editName,connection,identity.speaking,error,mayAsk,unavailable,journal.quiet,quietPreference,journal.lastQuestionAt,journal.lines,draft,sending,cadenceMinutes]);

 async function send(value:string){
  const text=chatText(value);
  if(!text||!identity.speaking||connection!=='ready'||request.current)return;
  const now=Date.now();
  lastSentAt.current=now;
  setDraft('');
  const spoken=recordChatMessage(journalRef.current,text,now);
  commit(spoken.journal);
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
  setMemoryNotice('已忘掉相关聊天和记忆。写好的日记会保留。');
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

 function submitName(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(connection!=='ready'||!identity.speaking||sending)return;
  const name=playerName(String(new FormData(e.currentTarget).get('nickname')??''));
  if(!name){setNameError('写个 1 到 16 字的昵称吧。');return}
  const state=journalRef.current;
  const now=Date.now();
  const next=rememberChatFact(state,{kind:'name',text:name,important:true},now);
  if(!next.memories.some(n=>n.kind==='name'&&n.text===name&&isImportantMemory(n))){
   setNameError(importantFull);return;
  }
  if(!saveChatJournal(next)){setNameError('这次没存好，请再试一次。');return}
  setNameError('');setMemoryNotice('');setSaveError(false);
  setEditName(false);
 }
 const nicknameForm=<form className="ram-nickname" onSubmit={submitName}>
  <input aria-label="我的昵称" autoComplete="off" name="nickname" placeholder="你的昵称" onChange={()=>setNameError('')}/>
  <button type="submit" disabled={sending}>保存</button>
  <button type="button" onClick={()=>{setNameError('');setEditName(false)}}>取消</button>
  {nameError&&<small role="alert">{nameError}</small>}
 </form>;
 const searchSources=sources.length>0&&<ul className="ram-chat-sources" aria-label="联网资料">
  {sources.map(source=><li key={source.url} title={source.url}>{source.title} · {new URL(source.url).hostname}</li>)}
 </ul>;
 const composer=<form className="ram-chat-send" onSubmit={submit}>
  <input ref={input} autoFocus={compact} aria-label="和拉姆说句话" placeholder="和拉姆说句话…"
    disabled={!identity.speaking||connection!=='ready'} value={draft} maxLength={CHAT_INPUT_LIMIT} onChange={event=>setDraft(event.target.value)} />
  <button type="submit" disabled={!identity.speaking||connection!=='ready'||sending||!draft.trim()} aria-label={compact?'发送':undefined} title={compact?'发送（Enter）':undefined}>
   {compact?<Send aria-hidden="true" size={14}/>:'发送'}
  </button>
  {compact&&onClose&&<button type="button" className="ram-chat-close" aria-label="关闭聊天" title="关闭聊天（Esc）" onClick={onClose}>
   <X aria-hidden="true" size={15}/>
  </button>}
 </form>;
 const configuration=!identity.speaking?<p role="status" className="language-notice"><span>{LANGUAGE_LESSON_NOTICE}</span><span>拉姆还不能说话，请先去拉姆学院上语言课。</span></p>
  :connection==='unavailable'?<div className="ram-chat-connect">
    <p role="status">{error||'请先在设置中配置聊天 API。'}</p>
    <button type="button" onClick={onOpenSettings}>前往设置</button>
   </div>:null;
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
   </div>
   <div className="chat-options">
    {desktopShortcut&&<SettingsSwitch label="桌面聊天" ariaLabel="在桌面显示聊天" checked={desktopShortcut.enabled}
      onChange={desktopShortcut.onChange} rowClassName="ram-chat-desktop-setting"/>}
    <button type="button" className="ram-chat-quiet" aria-pressed={journal.quiet}
      title="开启后只回复你，不主动发起聊天" onClick={toggleQuiet}>{journal.quiet?'只回复你':'安静陪伴'}</button>
   </div>
  </header>
  <ol className="ram-chat-log" ref={log} role="log" aria-label="聊天记录" aria-live="polite" aria-relevant="additions">
   {journal.lines.map((line,index)=><li key={`${line.role}:${line.at??line.text}:${index}`} className={`ram-chat-line is-${line.role}`}>
    <span className="ram-chat-speaker">{line.role==='player'?'你':identity.name}</span><p>{line.text}</p>
   </li>)}
   {(configuration||!journal.lines.length)&&<li className="ram-chat-empty">
     {configuration??(connection==='ready'&&<p>和{identity.name}说句话吧。</p>)}
   </li>}
   {searchSources&&<li>{searchSources}</li>}
   {requestNotice&&<li>{requestNotice}</li>}
   {memoryStatus&&<li>{memoryStatus}</li>}
   {saveNotice&&<li>{saveNotice}</li>}
  </ol>
  <div className="room-composer">
    <button type="button" aria-label="小本子" title="小本子" className="chat-notes-button" aria-haspopup="dialog"
      onClick={()=>setNotesOpen(true)}><img src="./assets/original/ui/icon-book-large.png" alt=""/></button>
    {composer}
  </div>
  {notesOpen&&<dialog ref={notes} className="ram-chat-memories" role="dialog" aria-label="小本子"
    onClose={()=>{setNotesOpen(false);setEditName(false);setNameError('')}} onClick={e=>{if(e.target===e.currentTarget)notes.current?.close()}}>
   <div>
   <header><strong>小本子</strong><button type="button" aria-label="关闭小本子" onClick={()=>notes.current?.close()}>×</button></header>
   <p>近期的小事最多记 {CHAT_MEMORY_DAYS} 天。称呼、重要经历和常提的喜好会长期记住。点「重要」可以调整。</p>
   {identity.speaking&&connection==='ready'&&(editName?nicknameForm:<button type="button" onClick={()=>{setNameError('');setEditName(true)}}>
    {journal.memories.some(n=>n.kind==='name')?'修改称呼':'设置称呼'}
   </button>)}
   {journal.reminders?.some(entry=>!entry.deliveredAt)&&<ul aria-label="约好的提醒">
    {journal.reminders.filter(entry=>!entry.deliveredAt).map(entry=><li key={entry.id}>
     <span>{new Date(entry.at).toLocaleString('zh-CN')} · {entry.text}</span>
     <button type="button" onClick={()=>commit(cancelChatReminder(journalRef.current,entry.id))}>取消提醒</button>
    </li>)}
   </ul>}
   {[true,false].map(important=>{
    const group=journal.memories.filter(item=>isImportantMemory(item)===important).reverse();
    const heading=important?'长期记忆':'近期记忆';
    return group.length>0&&<section key={heading}><h4>{heading}</h4>
    <ul aria-label={heading}>{group.map(item=><li key={`${item.kind}:${item.text}`}>
    <span>{memoryLabels[item.kind]} · {item.text}</span>
    <div className="ram-chat-note-actions">
     <button type="button" aria-label={`标记「${item.text}」为重要`} aria-pressed={isImportantMemory(item)} onClick={()=>toggleImportant(item)}>重要</button>
     <button type="button" aria-label={`忘掉${item.text}`} onClick={()=>forget(forgetChatFact(journalRef.current,item),item.text)}>忘掉</button>
    </div>
   </li>)}</ul></section>;
   })}
   </div>
  </dialog>}
 </section>;
}
