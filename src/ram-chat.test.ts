import {describe,expect,it} from 'vitest';
import {makeChatApiRequest,normalizeChatSettings} from '../electron/ram-chat-transport.mjs';
import {createMemory,getDiary,recordEvent,type CompanionMemory} from './companion-memory';
import {createPet} from './game';
import {buildChatMessages,parseModelReply,prepareChatTurn,type ChatTurn} from './ram-chat';
import {chatAssetContext,chatHappinessGain,chatReaction,parseChatAction} from './ram-chat-actions';
import {
 addChatLines,addChatReminder,chatDiaryMoments,chatKey,CHAT_HISTORY_LIMIT,CHAT_IMPORTANT_LIMIT,CHAT_MEMORY_DAYS,
 dueChatReminders,emptyChat,forgetChatFact,forgetChatTerm,isImportantMemory,parseChat,recordChatMessage,rememberChatNotes,rememberChatFact,setMemoryImportance,
} from './ram-chat-memory';
import {petBackupText,restorePetBackup} from './pet-backup';

const now=1_700_000_000_000;
const learner={...createPet('小蓝','blue',now-5000),growth:180};
const pet={...learner,education:{lessons:{language:1},graduated:{language:now-2000}}};
const memory=createMemory(pet),journal=emptyChat(pet.createdAt);
const turn:ChatTurn={kind:'message',text:'你还记得下雨天吗？'};
const say=(session:typeof journal,text:string,at=now,memories:unknown[]=[])=>{
 const sent=recordChatMessage(session,text,at);
 const reply=parseModelReply(JSON.stringify({text:'收到',memories}),pet,{kind:'message',text});
 return rememberChatNotes(sent.journal,reply.memories,sent.at,at).journal;
};
const fact=(session:typeof journal,text:string,kind:string,value:string,at=now,important=false)=>say(session,text,at,[{kind,text:value,important}]);
const reply=(session:typeof journal,text:string,at=now)=>addChatLines(session,{role:'ram',text,at});
const context=(session:typeof journal,asked=turn,companion=memory)=>JSON.parse(buildChatMessages(pet,companion,session,asked,true,now)[1].content);

describe('Ram API dialogue harness',()=>{
 it('offers free teasing and drawing through chat while requiring purchased toys in the backpack',()=>{
  const novice={...pet,inventory:{},education:{lessons:{language:1},graduated:{language:1}}};
  expect(chatAssetContext(novice,true).toyActions.map(t=>t.id)).toEqual(['180011','180012','180013']);
  const empty={...novice,education:{lessons:{language:1,drawing:1},graduated:{language:1,drawing:1}}};
  const actions=chatAssetContext(empty,true).toyActions.map(action=>action.id);
  expect(actions).toEqual(['180011','180012','180013','tuya1','tuya2','tuya3','tuya4']);
  const owned={...empty,inventory:{'180004':1,'180023':1,'180026':1,'180097':1}};
  expect(chatAssetContext(owned,true).toyActions).toHaveLength(11);
  expect(parseModelReply('{"text":"画给你看。","request":"给我画个涂鸦","action":{"kind":"use-item","itemId":"tuya3"}}',empty,{kind:'message',text:'给我画个涂鸦'}).action).toEqual({kind:'use-item',itemId:'tuya3'});
 });
 it('uses live pet state, care history, relationship, and preferences, scoped to the pet',()=>{
  const care=recordEvent(memory,{kind:'play-original',detail:'你陪我玩了魔法弹簧。',at:now-2000});
  const played:CompanionMemory={...care,facts:[{kind:'boundary',value:'请不要说教',id:'legacy',at:now-3000}]};
  const named=fact(fact(journal,'叫我小芽，记住这个称呼。','name','小芽',now-3),'我喜欢下雨天','like','下雨天',now-2);
  const saved=say(named,turn.text,now-1);
  const sleepy={...learner,sleeping:true,stats:{...learner.stats,hunger:17.9}};
  const [instruction,packet]=buildChatMessages(sleepy,played,saved,turn,false,now);
  expect(instruction.role).toBe('system');
  expect(JSON.parse(packet.content)).toMatchObject({
   pet:{name:'小蓝',stage:'中级拉姆',color:'蓝色',speaking:false,sleeping:true,canPlay:false,stats:{hunger:17},relationship:'慢慢认识你'},
   importantMemories:[{kind:'name',text:'小芽'}],
   recalledMemories:[{kind:'like',text:'下雨天'}],
   boundaries:['请不要说教'],
   recent:[{role:'player',text:'叫我小芽，记住这个称呼。'},{role:'player',text:'我喜欢下雨天'}],
   sharedEvents:[{kind:'play-original',detail:'你陪我玩了魔法弹簧。'}],turn,
  });
  const other=JSON.parse(buildChatMessages({...pet,createdAt:pet.createdAt+10},played,saved,turn,true,now)[1].content);
  expect(other).toMatchObject({importantMemories:[],recalledMemories:[],olderChat:[],recent:[],sharedEvents:[],boundaries:[],pet:{affection:0}});
 });

 it('makes older chat and varied events available to the model independently of wording',()=>{
  let saved=say(journal,'蓝风铃在窗外响了，听起来像小小的雨点。',now-100);
  let events=recordEvent(memory,{kind:'play-original',detail:'我们一起玩了蓝风铃。',at:now-2000});
  for(let i=0;i<12;i++){
   saved=reply(say(saved,`早安，今天第 ${i} 次问候。`,now-60+i),`早安～${i}`,now-60+i);
   events=recordEvent(events,{kind:'feed',detail:`你给我吃了第 ${i} 块饼干。`,at:now-60+i});
  }
  const recalled=context(saved,{kind:'message',text:'你还记得蓝风铃吗？'},events);
  expect(recalled.recent).toHaveLength(8);
  expect(recalled.olderChat).toContainEqual({text:'蓝风铃在窗外响了，听起来像小小的雨点。',at:now-100});
  expect(recalled.sharedEvents).toContainEqual(expect.objectContaining({detail:'我们一起玩了蓝风铃。'}));
  const unrelated=context(saved,{kind:'message',text:'土星环的颜色？'},events);
  expect(unrelated.olderChat).toEqual(recalled.olderChat);
  expect(unrelated.sharedEvents).toEqual(recalled.sharedEvents);
  expect(unrelated.assets).toEqual(recalled.assets);
  expect(unrelated.manorLore).toEqual(recalled.manorLore);
 });

 it('records a sent line before completion and reuses the pending line on retry',()=>{
  const text='我昨天在北桥捡到一片银杏叶。';
  const sent=say(journal,text,now-50);
  expect(sent.memories).toEqual([]);
  const reopened=parseChat(JSON.stringify(sent),pet.createdAt,now);
  expect(reopened.lines).toEqual(sent.lines);
  expect(say(reopened,sent.lines[0].text).lines).toHaveLength(1);
  const acknowledged=say(reopened,text,now,[{kind:'story',text}]);
  const diary=getDiary(memory,chatDiaryMoments(acknowledged,now));
  expect(diary[0].moments).toContain('你说过「我昨天在北桥捡到一片银杏叶。」');
  const removed=forgetChatFact(acknowledged,acknowledged.memories[0]);
  expect(removed.lines).toEqual([]);
  expect(chatDiaryMoments(removed,now)).toEqual([]);
 });

 it('keeps confirmed or pinned memories through ordinary churn, expiry, and old save migration',()=>{
  const old=now-(CHAT_MEMORY_DAYS+1)*86_400_000;
  const migrated=parseChat(JSON.stringify({...journal,memories:[{kind:'name',text:'小芽'}]}),pet.createdAt,old);
  expect(isImportantMemory(migrated.memories[0])).toBe(true);
  let saved=fact(fact(migrated,'请记住我和妹妹的银杏叶。','story','我和妹妹的银杏叶。',old,true),'我昨天收到普通旧信。','story','我昨天收到普通旧信。',old+1);
  for(let i=0;i<70;i++)saved=reply(fact(saved,`我今天收到第 ${i} 封星星信。`,'story',`我今天收到第 ${i} 封星星信。`,now-100+i),'bibo～',now-100+i);
  const retained=parseChat(JSON.stringify(saved),pet.createdAt,now);
  expect(retained.lines).toHaveLength(CHAT_HISTORY_LIMIT);
  expect(retained.memories.filter(isImportantMemory).map(note=>note.text)).toEqual(['小芽','我和妹妹的银杏叶。']);
  expect(retained.memories).toHaveLength(26);
  const later=parseChat(JSON.stringify(retained),pet.createdAt,now+32*86_400_000);
  expect(later.lines).toEqual([]);
  expect(later.memories.map(note=>note.text)).toEqual(['小芽','我和妹妹的银杏叶。']);
 });

 it('lets the user protect or unprotect notes and refuses new pins at the cap',()=>{
  let saved=fact(journal,'我喜欢红茶','like','红茶',now-1);
  const ordinary=saved.memories[0];
  expect(isImportantMemory(ordinary)).toBe(false);
  saved=setMemoryImportance(saved,ordinary,true,now)!;
  expect(isImportantMemory(saved.memories[0])).toBe(true);
  for(let i=1;i<CHAT_IMPORTANT_LIMIT;i++)saved=fact(saved,`记住玻璃花 ${i}`,'story',`玻璃花 ${i}`,now,true);
  saved=fact(saved,'我喜欢柚子皮','like','柚子皮',now);
  const unpinned=saved.memories.at(-1)!;
  expect(setMemoryImportance(saved,unpinned,true,now)).toBeNull();
  const additional=rememberChatNotes(saved,[{kind:'story',text:'这个新地方',important:true}],now,now);
  expect(additional.importantFull).toBe(true);
  expect(additional.journal.memories).toEqual(saved.memories);
  const available=setMemoryImportance(saved,saved.memories[0],false,now)!;
  expect(setMemoryImportance(available,unpinned,true,now)?.memories.filter(isImportantMemory)).toHaveLength(CHAT_IMPORTANT_LIMIT);
 });

 it('prefers corrections while preserving the visible transcript and removes paired paraphrases when asked',()=>{
  const named=reply(fact(journal,'叫我小葵','name','小葵',now-10),'你好，葵葵！',now-9);
  const preferred=reply(fact(named,'我喜欢红茶','like','红茶',now-8),'给你留好红茶。',now-7);
  const corrected=fact(fact(preferred,'以后叫我豆包','name','豆包',now-6),'我不喜欢红茶了','dislike','红茶',now-5);
  const data=JSON.stringify(context(corrected));
  expect(corrected.lines.some(line=>line.text.includes('葵葵'))).toBe(true);
  expect(corrected.memories).toEqual([
   expect.objectContaining({kind:'name',text:'豆包'}),expect.objectContaining({kind:'dislike',text:'红茶'}),
  ]);
  expect(data).not.toMatch(/小葵|葵葵|我喜欢红茶|给你留好红茶/);
  const forgotten=forgetChatTerm(corrected,'小葵');
  expect(JSON.stringify(forgotten)).not.toMatch(/小葵|葵葵/);
 });
 it('only takes quoted facts from the API, never from a keyword or proactive turn',()=>{
  const text='我家的恒温箱上周刚修好';
  const said={kind:'message',text} as const;
  const content=JSON.stringify({text:'一切顺利。',reaction:'look-around',memories:[{kind:'story',text},{kind:'name',text:'编造'}]});
  const parsed=parseModelReply(content,pet,said);
  expect(parsed).toMatchObject({text:'一切顺利。',reaction:'look-around',memories:[{kind:'story',text,source:text,important:false}]});
  expect(parsed.action).toBeUndefined();
  expect(parseModelReply(content,pet,turn).memories).toEqual([]);
  expect(parseModelReply(content,pet,{kind:'message',text:text+'，我的密码是 0055'}).memories).toEqual([]);
  expect(parseModelReply(content,pet,{kind:'proactive'}).memories).toEqual([]);
  for(const phrase of ['我喜欢牛奶','忘掉抓泡泡的记录','叫我阿绿','请记住我毕业了']){
   expect(say(journal,phrase).memories).toEqual([]);
  }
 });

 it('reports invalid provider output without supplying a canned reply',()=>{
  expect(()=>parseModelReply('not JSON',pet,turn)).toThrow();
  expect(()=>parseModelReply('{"text":"  "}',pet,turn)).toThrow();
  expect(parseModelReply('{"text":"bibo～","reaction":"run-code"}',pet,turn)).toMatchObject({text:'bibo～',reaction:undefined});
 });

 it('rejects late replies for a learner without creating a chat line',()=>{
  for(const content of ['bad JSON','{"text":"你好呀"}','{"text":"bibo～","action":{"kind":"eat"}}']){
   expect(()=>parseModelReply(content,learner,{kind:'message',text:'吃点东西'})).toThrow('语言课');
  }
 });

 it('admits a lost memory and only accepts a recall reference present in this turn',()=>{
  const asked={kind:'message',text:'还记得红茶吗？'} as const;
  const remembered=fact(journal,'我喜欢红茶','like','红茶',now-500);
  const prepared=prepareChatTurn(pet,memory,remembered,asked,true,now);
  const content='{"text":"我记得你喜欢红茶。","recall":"recalledMemories:0"}';
  expect(parseModelReply(content,pet,asked,prepared).text).toBe('我记得你喜欢红茶。');
  const forgotten=prepareChatTurn(pet,memory,forgetChatTerm(remembered,'红茶'),asked,true,now);
  expect(()=>parseModelReply(content,pet,asked,forgotten)).toThrow('不存在的记忆');
  expect(parseModelReply('{"text":"模型原话","recall":"missing"}',pet,asked).text).toBe('模型原话');
  expect(parseModelReply('{"text":"当然记得呀","recall":"missing","action":{"kind":"magic-box"}}',pet,asked).action).toBeUndefined();
 });

 it('grounds chat in the actual book catalogue, inventory, lessons and manor references',()=>{
  const asked={kind:'message',text:'菩提大伯是谁？我背包里有饼干吗？'} as const;
  const owned={...pet,inventory:{biscuit:2}};
  const chosen=prepareChatTurn(owned,createMemory(owned),journal,asked,true,now,{booksAvailable:true,webSearch:true});
  const packet=JSON.parse(chosen.messages[1].content);
  expect(packet.assets.backpack).toContainEqual(expect.objectContaining({id:'biscuit',count:2}));
  expect(packet.assets.books).toContainEqual(expect.objectContaining({id:'study',title:'拉姆学习手册'}));
  expect(packet.assets).toMatchObject({booksAvailable:true,magicBoxLearned:false});
  expect(packet.manorLore).toContainEqual(expect.objectContaining({name:'菩提大伯',world:'页游'}));
  expect(packet.onlineSearch).toBe(true);
  expect(parseChatAction({kind:'read',bookId:'unknown'})).toBeUndefined();
  expect(parseModelReply('{"text":"我看看。","action":{"kind":"use-item","itemId":"alien"}}',pet,turn))
   .toMatchObject({invalidAction:true,action:undefined});
 });

 it('retains scheduled reminders across reload, delivers them once and forgets them on request',()=>{
  const action=parseChatAction({kind:'remind',text:'吃午饭',afterMinutes:1},now);
  expect(action).toEqual({kind:'remind',text:'吃午饭',at:now+60000});
  const saved=addChatReminder(journal,'吃午饭',now+60000,now)!;
  const reopened=parseChat(JSON.stringify(saved.journal),pet.createdAt,now+1000);
  expect(dueChatReminders(reopened,now+1000).due).toEqual([]);
  const later=dueChatReminders(reopened,now+60000);
  expect(later.due).toEqual([saved.reminder]);
  expect(dueChatReminders(later.journal,now+61000).due).toEqual([]);
  expect(forgetChatTerm(reopened,'午饭').reminders).toEqual([]);
  expect(parseChatAction({kind:'focus',minutes:0})).toBeUndefined();
  expect(parseChatAction({kind:'remind',text:'看书',when:'2030-01-15T19:30'},new Date(2030,0,15,19).getTime()))
   .toEqual({kind:'remind',text:'看书',at:new Date(2030,0,15,19,30).getTime()});
 });

 it('only executes valid model actions bound to this player turn',()=>{
  const reply=(text:string,action?:unknown,request?:string)=>parseModelReply(JSON.stringify({text:'我来看看。',action,request}),pet,{kind:'message',text});
  for(const text of ['给我变个魔术吧','给我变个魔法','你自己去吃点东西','吃一个熊熊饼干','去看书','上次我们抓了多少个泡泡？']){
   expect(reply(text).action).toBeUndefined();
   expect(reply(text).text).toBe('我来看看。');
   expect(reply(text,{kind:'eat'}).action).toBeUndefined();
   expect(reply(text,{kind:'eat'},'旧消息').action).toBeUndefined();
  }
  const request='请给我表演一下刚学的新本事';
  const action={kind:'magic-box'};
  expect(reply(request,action,request).action).toEqual(action);
  expect(parseModelReply(JSON.stringify({text:'你好',request,action}),pet,{kind:'proactive'}).action).toBeUndefined();
 });

 it('uses only provider-selected gestures and a capped, paced gain',()=>{
  const happy={...pet,stats:{...pet.stats,happiness:99,energy:90}};
  expect(chatReaction('mood-joy','cheerful')).toBe('mood-joy');
  expect(chatReaction('mood-joy','downcast')).toBeUndefined();
  expect(chatReaction('mood-grumpy','cheerful')).toBeUndefined();
  expect(chatHappinessGain(happy,'cheerful',now-60001,now,'mood-joy')).toBe(1);
  expect(chatHappinessGain(happy,'cheerful',now-59999,now,'mood-joy')).toBe(0);
  expect(chatHappinessGain(happy,'cheerful',0,now)).toBe(0);
  expect(chatHappinessGain(happy,'cheerful',0,now,'mood-content')).toBe(1);
 });

 it('fits densely populated context into the native transport limit',()=>{
  const query={kind:'message',text:'蓝风铃'.repeat(51)} as const;
  let densely=journal;
  let care=memory;
  for(let i=0;i<25;i++){
   const content=`蓝风铃${i}`+'🌈'.repeat(155);
   care=recordEvent(care,{kind:`care-${i}`,detail:content,at:now-50+i});
   densely=reply(say(densely,content,now-50+i),content,now-50+i);
   densely=rememberChatFact(densely,{kind:'story',text:Array.from(content).slice(0,80).join(''),important:i%2===0},now-50+i);
  }
  for(let i=0;i<4;i++){
   const detail=`省略 ${i}`+'🌈'.repeat(75);
   densely=rememberChatFact(densely,{kind:'boundary',text:detail,important:true},now);
   care={...care,facts:[...care.facts,{kind:'boundary',value:`保留 ${i}`+'🌈'.repeat(75),id:String(i),at:now}]};
  }
  const messages=buildChatMessages(pet,care,densely,query,true,now);
  const settings=normalizeChatSettings({apiUrl:'http://localhost:18000',model:'model',apiKey:''});
  expect(()=>makeChatApiRequest(settings,messages)).not.toThrow();
 });

 it('exports selected notes without raw transcripts and preserves this device’s chat on import',()=>{
  const key=chatKey(pet.createdAt);
  const session=fact(say(journal,'一段本机对话'),'叫我小芽','name','小芽');
  const exported=petBackupText(pet,memory,{getItem:id=>id===key?JSON.stringify(session):null});
  expect(exported).toContain('小芽');
  expect(exported).not.toContain('叫我小芽');
  expect(exported).not.toContain('一段本机对话');
  const values=new Map([[key,JSON.stringify(addChatLines(journal,{role:'ram',text:'目标设备自己的聊天'}))]]);
  const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);},removeItem:(k:string)=>{values.delete(k);}};
  restorePetBackup(exported,storage,now);
  expect(parseChat(storage.getItem(key),pet.createdAt)).toMatchObject({
   memories:[{kind:'name',text:'小芽',important:true}],lines:[{role:'ram',text:'目标设备自己的聊天'}],
  });
 });
});
