import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Send} from 'lucide-react';
import {getPetCondition,getStage,type GameState} from '../game';
import {getCompanionMood,type CompanionMemory} from '../companion-memory';
import {buildChatMessages,chatIdentity,CHAT_PROMPTS,parseModelReply,type ChatOffer,type ChatReaction,type ChatTurn} from '../ram-chat';
import {getChatConnection,requestChatCompletion,chatConnectionError} from '../ram-chat-api';
import {addChatLines,chatKey,chatText,CHAT_INPUT_LIMIT,emptyChat,forgetChatFact,parseChat,rememberChatFact,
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
 compact?:boolean;
 onOpenSettings:()=>void;
 desktopShortcut?:{enabled:boolean;onChange:(enabled:boolean)=>void};
}

function readJournal(petId:number){
 try{return parseChat(localStorage.getItem(chatKey(petId)),petId);}
 catch{return emptyChat(petId);}
}

const memoryLabels={name:'称呼',like:'喜欢',dislike:'不喜欢',story:'故事'};

export default function RamChatPanel({pet,memory,mayAsk,cadenceMinutes,canPlay,onAccept,compact,onOpenSettings,desktopShortcut}:Props){
 const [journal,setJournal]=useState(()=>readJournal(pet.createdAt));
 const [draft,setDraft]=useState('');
 const [proposal,setProposal]=useState<ChatMemory>();
 const [offer,setOffer]=useState<ChatOffer>();
 const [reaction,setReaction]=useState<ChatReaction>();
 const [desktopReply,setDesktopReply]=useState('');
 const [saveError,setSaveError]=useState(false);
 const [connection,setConnection]=useState<'loading'|'ready'|'unavailable'>('loading');
 const [error,setError]=useState('');
 const [sending,setSending]=useState(false);
 const journalRef=useRef(journal);
 const live=useRef({pet,memory,mayAsk,canPlay});
 live.current={pet,memory,mayAsk,canPlay};
 const request=useRef<{controller:AbortController;kind:ChatTurn['kind']}|null>(null);
 const lastSentAt=useRef(0);
 const log=useRef<HTMLOListElement|null>(null);
 const input=useRef<HTMLInputElement|null>(null);
 const identity=chatIdentity(pet);
 const condition=getPetCondition(pet);
 const mood=getCompanionMood(memory,pet);
 const unavailable=pet.sleeping||Boolean(pet.activity||pet.outing);

 useEffect(()=>{
  let mounted=true;
  void getChatConnection().then(info=>{if(mounted)setConnection(info.ready?'ready':'unavailable');})
   .catch(()=>{if(mounted)setConnection('unavailable');});
  return()=>{mounted=false;request.current?.controller.abort();request.current=null;};
 },[]);
 useEffect(()=>{if(compact&&connection==='ready')input.current?.focus();},[compact,connection]);
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[journal.lines]);

 function commit(next:ChatJournal){
  journalRef.current=next;
  setJournal(next);
  try{localStorage.setItem(chatKey(next.petId),JSON.stringify(next));setSaveError(false);}
  catch{setSaveError(true);}
 }

 async function runTurn(turn:ChatTurn){
  if(connection!=='ready'||request.current)return false;
  const controller=new AbortController();
  request.current={controller,kind:turn.kind};
  setSending(true);setError('');setProposal(undefined);setOffer(undefined);
  try{
   const context=live.current;
   const content=await requestChatCompletion(buildChatMessages(context.pet,context.memory,journalRef.current,turn,context.canPlay),controller.signal);
   if(controller.signal.aborted||request.current?.controller!==controller)return false;
   const fresh=live.current;
   const reply=parseModelReply(content,fresh.pet,turn,fresh.canPlay);
   const previous=journalRef.current;
   const next=turn.kind==='message'?addChatLines(previous,{role:'player',text:turn.text}):previous;
   commit(addChatLines(next,{role:'ram',text:reply.text}));
   setProposal(reply.memory);setOffer(reply.offer);
   if(compact)setDesktopReply(reply.text);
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
  if(connection!=='ready'||!mayAsk||unavailable||journal.quiet||draft.trim()||sending||proposal||offer)return;
  const now=Date.now(),period=cadenceMinutes*60000;
  const delay=Math.max(2800,journal.lastQuestionAt?period-(now-journal.lastQuestionAt):0,
   lastSentAt.current?45000-(now-lastSentAt.current):0);
  const timer=window.setTimeout(()=>{
   if(!live.current.mayAsk||document.hidden||request.current)return;
   const state=journalRef.current;
   commit({...state,lastQuestionAt:Date.now()});
   void runTurn({kind:'proactive'});
  },delay);
  return()=>clearTimeout(timer);
 },[connection,mayAsk,unavailable,journal.quiet,journal.lastQuestionAt,draft,sending,proposal,offer,cadenceMinutes]);

 async function send(value:string){
  const text=chatText(value);
  if(!text||connection!=='ready'||request.current)return;
  lastSentAt.current=Date.now();
  setDraft('');
  if(!await runTurn({kind:'message',text})&&input.current)setDraft(current=>current||text);
 }

 function submit(event:FormEvent){
  event.preventDefault();
  void send(draft);
 }

 function confirmMemory(confirmed:boolean){
  if(!proposal)return;
  if(confirmed)commit(rememberChatFact(journalRef.current,proposal));
  void runTurn(confirmed?{kind:'memory-confirmed',memory:proposal}:{kind:'memory-declined'});
  input.current?.focus();
 }

 function toggleQuiet(){
  const state=journalRef.current;
  if(!state.quiet){
   setOffer(undefined);
   if(request.current?.kind==='proactive')request.current.controller.abort();
  }
  commit({...state,quiet:!state.quiet});
 }

 const memoryActions=proposal&&<div className="ram-chat-proposal" role="group" aria-label="确认记忆">
  <p>记下{memoryLabels[proposal.kind]}「{proposal.text}」？</p>
  <button type="button" onClick={()=>confirmMemory(true)}>记下来</button>
  <button type="button" onClick={()=>confirmMemory(false)}>不用记</button>
 </div>;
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
 </form>;
 const configuration=connection==='unavailable'&&<div className="ram-chat-connect">
  <p>配置聊天 API 后就能和拉姆说话。</p>
  <button type="button" onClick={onOpenSettings}>前往设置</button>
 </div>;
 const saveNotice=saveError&&<p role="alert">这次聊天暂时没存进设备。</p>;
 const requestNotice=error?<p role="alert">{error}</p>:sending?<p className="ram-chat-hint" role="status">{identity.name}在想怎么回你…</p>:null;

 if(compact)return <div className="ram-chat ram-chat-desktop">
  {(desktopReply||saveError||requestNotice||configuration)&&<div className="desktop-chat-bubble">
   {desktopReply&&<p role="status" aria-label="拉姆的回复">{desktopReply}</p>}
   {memoryActions}{offerActions}{configuration}{requestNotice}{saveNotice}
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
   {journal.lines.map((line,index)=><li key={`${journal.lines.length===30?line.text:''}:${index}`} className={`ram-chat-line is-${line.role}`}>
    <span className="ram-chat-speaker">{line.role==='player'?'你':identity.name}</span><p>{line.text}</p>
   </li>)}
   {!journal.lines.length&&<li className="ram-chat-empty">{connection==='ready'?`和${identity.name}说句话吧。`:'还没有聊天记录'}</li>}
  </ol>
  {memoryActions}{offerActions}{requestNotice}
  {connection==='ready'&&<div className="ram-chat-prompts" aria-label="聊天小话题">
   {CHAT_PROMPTS.map(prompt=><button type="button" key={prompt.label} disabled={sending} onClick={()=>void send(prompt.text)}>{prompt.label}</button>)}
  </div>}
  {composer}
  <details className="ram-chat-memories">
   <summary>小本子{journal.memories.length?` · ${journal.memories.length}`:''}</summary>
   {!journal.memories.length&&<p>还没有记忆</p>}
   {journal.memories.length>0&&<ul>{journal.memories.map(item=><li key={`${item.kind}:${item.text}`}>
    <span>{memoryLabels[item.kind]} · {item.text}</span>
    <button type="button" aria-label={`忘掉${item.text}`} onClick={()=>commit(forgetChatFact(journalRef.current,item))}>忘掉</button>
   </li>)}</ul>}
  </details>
  {saveNotice}
 </section>;
}
