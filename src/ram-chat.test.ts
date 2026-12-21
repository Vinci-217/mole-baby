import {describe,expect,it} from 'vitest';
import {makeChatApiRequest,normalizeChatSettings} from '../electron/ram-chat-transport.mjs';
import {createMemory,getDiary,recordEvent,type CompanionMemory} from './companion-memory';
import {createPet} from './game';
import {buildChatMessages,parseModelReply,prepareChatTurn,type ChatTurn} from './ram-chat';
import {chatAssetContext,chatHappinessGain,chatReaction,parseChatAction} from './ram-chat-actions';
import {
 addChatLines,addChatReminder,chatDiaryMoments,chatForgetTarget,chatKey,CHAT_HISTORY_LIMIT,CHAT_IMPORTANT_LIMIT,CHAT_MEMORY_DAYS,
 dueChatReminders,emptyChat,forgetChatFact,forgetChatTerm,isImportantMemory,parseChat,recordChatMessage,rememberChatFact,setMemoryImportance,
} from './ram-chat-memory';
import {petBackupText,restorePetBackup} from './pet-backup';

const now=1_700_000_000_000;
const learner={...createPet('小蓝','blue',now-5000),growth:180};
const pet={...learner,education:{lessons:{language:1},graduated:{language:now-2000}}};
const memory=createMemory(pet),journal=emptyChat(pet.createdAt);
const turn:ChatTurn={kind:'message',text:'你还记得下雨天吗？'};
const say=(session:typeof journal,text:string,at=now)=>recordChatMessage(session,text,at).journal;
const reply=(session:typeof journal,text:string,at=now)=>addChatLines(session,{role:'ram',text,at});
const context=(session:typeof journal,asked=turn,companion=memory)=>JSON.parse(buildChatMessages(pet,companion,session,asked,true,now)[1].content);

describe('Ram API dialogue harness',()=>{
 it('offers free teasing and drawing through chat while requiring purchased toys in the backpack',()=>{
  const empty={...pet,inventory:{}};
  const actions=chatAssetContext(empty,'玩具',true).toyActions.map(action=>action.id);
  expect(actions).toEqual(['180011','180012','180013','tuya1','tuya2','tuya3','tuya4']);
  const owned={...empty,inventory:{'180004':1,'180023':1,'180026':1,'180097':1}};
  expect(chatAssetContext(owned,'玩具',true).toyActions).toHaveLength(11);
  expect(parseModelReply('{"text":"画给你看。","action":{"kind":"use-item","itemId":"tuya3"}}',empty,{kind:'message',text:'给我画个涂鸦'}).action).toEqual({kind:'use-item',itemId:'tuya3'});
 });
 it('uses live pet state, care history, relationship, and preferences, scoped to the pet',()=>{
  const care=recordEvent(memory,{kind:'play-original',detail:'你陪我玩了魔法弹簧。',at:now-2000});
  const played:CompanionMemory={...care,facts:[{kind:'boundary',value:'请不要说教',id:'legacy',at:now-3000}]};
  const named=say(say(journal,'叫我小芽，记住这个称呼。',now-3),'我喜欢下雨天',now-2);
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
  expect(other).toMatchObject({importantMemories:[],recalledMemories:[],relatedChat:[],recent:[],sharedEvents:[],boundaries:[],pet:{affection:0}});
 });

 it('retrieves older topically relevant text and shared play beyond the recent window',()=>{
  let saved=say(journal,'蓝风铃在窗外响了，听起来像小小的雨点。',now-100);
  let events=recordEvent(memory,{kind:'play-original',detail:'我们一起玩了蓝风铃。',at:now-2000});
  for(let i=0;i<12;i++){
   saved=reply(say(saved,`早安，今天第 ${i} 次问候。`,now-60+i),`早安～${i}`,now-60+i);
   events=recordEvent(events,{kind:'feed',detail:`你给我吃了第 ${i} 块饼干。`,at:now-60+i});
  }
  const recalled=context(saved,{kind:'message',text:'你还记得蓝风铃吗？'},events);
  expect(recalled.recent).toHaveLength(8);
  expect(recalled.relatedChat).toEqual([{text:'蓝风铃在窗外响了，听起来像小小的雨点。',at:now-100}]);
  expect(recalled.sharedEvents[0].detail).toBe('我们一起玩了蓝风铃。');
  expect(context(saved,{kind:'message',text:'土星环的颜色？'},events).relatedChat).toEqual([]);
 });

 it('records a sent line before completion and reuses the pending line on retry',()=>{
  const sent=say(journal,'我昨天在北桥捡到一片银杏叶。',now-50);
  const reopened=parseChat(JSON.stringify(sent),pet.createdAt,now);
  expect(reopened.lines).toEqual(sent.lines);
  expect(say(reopened,sent.lines[0].text).lines).toHaveLength(1);
  const diary=getDiary(memory,chatDiaryMoments(reopened,now));
  expect(diary[0].moments).toContain('你说过「我昨天在北桥捡到一片银杏叶。」');
  const removed=forgetChatFact(reopened,reopened.memories[0]);
  expect(removed.lines).toEqual([]);
  expect(chatDiaryMoments(removed,now)).toEqual([]);
 });

 it('keeps confirmed or pinned memories through ordinary churn, expiry, and old save migration',()=>{
  const old=now-(CHAT_MEMORY_DAYS+1)*86_400_000;
  const migrated=parseChat(JSON.stringify({...journal,memories:[{kind:'name',text:'小芽'}]}),pet.createdAt,old);
  expect(isImportantMemory(migrated.memories[0])).toBe(true);
  let saved=say(say(migrated,'请记住我和妹妹的银杏叶。',old),'我昨天收到普通旧信。',old+1);
  for(let i=0;i<70;i++)saved=reply(say(saved,`我今天收到第 ${i} 封星星信。`,now-100+i),'bibo～',now-100+i);
  const retained=parseChat(JSON.stringify(saved),pet.createdAt,now);
  expect(retained.lines).toHaveLength(CHAT_HISTORY_LIMIT);
  expect(retained.memories.filter(isImportantMemory).map(note=>note.text)).toEqual(['小芽','我和妹妹的银杏叶。']);
  expect(retained.memories).toHaveLength(26);
  const later=parseChat(JSON.stringify(retained),pet.createdAt,now+32*86_400_000);
  expect(later.lines).toEqual([]);
  expect(later.memories.map(note=>note.text)).toEqual(['小芽','我和妹妹的银杏叶。']);
 });

 it('lets the user protect or unprotect notes and refuses new pins at the cap',()=>{
  let saved=say(journal,'我喜欢红茶',now-1);
  const ordinary=saved.memories[0];
  expect(isImportantMemory(ordinary)).toBe(false);
  saved=setMemoryImportance(saved,ordinary,true,now)!;
  expect(isImportantMemory(saved.memories[0])).toBe(true);
  for(let i=1;i<CHAT_IMPORTANT_LIMIT;i++)saved=say(saved,`记住玻璃花 ${i}`,now);
  saved=say(saved,'我喜欢柚子皮',now);
  const unpinned=saved.memories.at(-1)!;
  expect(setMemoryImportance(saved,unpinned,true,now)).toBeNull();
  const additional=recordChatMessage(saved,'记住这个新地方',now);
  expect(additional.importantFull).toBe(true);
  expect(additional.journal.memories).toEqual(saved.memories);
  const available=setMemoryImportance(saved,saved.memories[0],false,now)!;
  expect(setMemoryImportance(available,unpinned,true,now)?.memories.filter(isImportantMemory)).toHaveLength(CHAT_IMPORTANT_LIMIT);
 });

 it('prefers corrections while preserving the visible transcript and removes paired paraphrases when asked',()=>{
  const named=reply(say(journal,'叫我小葵',now-10),'你好，葵葵！',now-9);
  const preferred=reply(say(named,'我喜欢红茶',now-8),'给你留好红茶。',now-7);
  const corrected=say(say(preferred,'以后叫我豆包',now-6),'我不喜欢红茶了',now-5);
  const data=JSON.stringify(context(corrected));
  expect(corrected.lines.some(line=>line.text.includes('葵葵'))).toBe(true);
  expect(corrected.memories).toEqual([
   expect.objectContaining({kind:'name',text:'豆包'}),expect.objectContaining({kind:'dislike',text:'红茶'}),
  ]);
  expect(data).not.toMatch(/小葵|葵葵|我喜欢红茶|给你留好红茶/);
  const target=chatForgetTarget('请忘掉「小葵」。');
  expect(target).toBe('小葵');
  const forgotten=forgetChatTerm(corrected,target!);
  expect(JSON.stringify(forgotten)).not.toMatch(/小葵|葵葵/);
  expect(chatForgetTarget('你忘掉小葵了吗？')).toBeUndefined();
  expect(chatForgetTarget('忘记带伞了。')).toBeUndefined();
 });

 it('accepts source quotations and only allows player turns to request actions',()=>{
  const text='我家的恒温箱上周刚修好';
  const said={kind:'message',text} as const;
  const content=JSON.stringify({text:'bibo，我听到啦！',reaction:'look-around',action:{kind:'use-item',itemId:'180004'},memory:{kind:'story',text}});
  const parsed=parseModelReply(content,pet,said);
  expect(parsed).toMatchObject({text:'bibo，我听到啦！',reaction:'look-around',memory:{kind:'story',text,source:text,important:false}});
  expect(parsed.action).toBeUndefined();
  expect(parseModelReply(content,pet,{kind:'message',text:'你现在去踢足球吧'}).action)
   .toEqual({kind:'use-item',itemId:'180004'});
  expect(parseModelReply(content,pet,turn).memory).toBeUndefined();
  expect(parseModelReply(content,pet,{kind:'message',text:`如果要举个例子，就说${text}。`}).memory).toBeUndefined();
  expect(parseModelReply(content,pet,{kind:'message',text:`${text}，我的密码是 0055`}).memory).toBeUndefined();
  const proactive=parseModelReply(content,pet,{kind:'proactive'});
  expect(proactive.memory).toBeUndefined();
  expect(proactive.action).toBeUndefined();
 });

 it('reports invalid provider output without supplying a canned reply',()=>{
  expect(()=>parseModelReply('not JSON',pet,turn)).toThrow();
  expect(()=>parseModelReply('{"text":"  "}',pet,turn)).toThrow();
  expect(parseModelReply('{"text":"bibo～","reaction":"run-code"}',pet,turn)).toMatchObject({text:'bibo～',reaction:undefined});
 });

 it('gives a local language lesson notice without executing late replies for a learner',()=>{
  for(const content of ['bad JSON','{"text":"你好呀"}','{"text":"bibo～","action":{"kind":"eat"}}']){
   expect(parseModelReply(content,learner,{kind:'message',text:'吃点东西'}))
    .toEqual({text:expect.stringContaining('拉姆现在还不能和你说话，要学习语言')});
  }
 });

 it('admits a lost memory and only accepts a recall reference present in this turn',()=>{
  const asked={kind:'message',text:'还记得红茶吗？'} as const;
  const remembered=say(journal,'我喜欢红茶',now-500);
  const prepared=prepareChatTurn(pet,memory,remembered,asked,true,now);
  const content='{"text":"我记得你喜欢红茶。","recall":"recalledMemories:0"}';
  expect(parseModelReply(content,pet,asked,prepared).text).toBe('我记得你喜欢红茶。');
  const forgotten=prepareChatTurn(pet,memory,forgetChatTerm(remembered,'红茶'),asked,true,now);
  expect(parseModelReply(content,pet,asked,forgotten).text).toContain('记不起来');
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

 it('uses the explicit activity or named supply without accepting unrelated model actions',()=>{
  const reply=(text:string,action?:unknown)=>parseModelReply(JSON.stringify({text:'我来看看。',action}),pet,{kind:'message',text});
  expect(reply('给我变个魔术吧').action).toEqual({kind:'magic-box'});
  expect(reply('给我变个魔法').action).toEqual({kind:'spell'});
  expect(reply('你自己去吃点东西').action).toEqual({kind:'eat'});
  expect(reply('吃一个熊熊饼干',{kind:'use-item',itemId:'berry'}).action).toEqual({kind:'use-item',itemId:'biscuit'});
  expect(reply('你会变魔术吗？',{kind:'magic-box'}).action).toBeUndefined();
  expect(reply('比如你去吃一个熊熊饼干',{kind:'use-item',itemId:'biscuit'}).action).toBeUndefined();
  expect(reply('今天看什么动画？',{kind:'use-item',itemId:'biscuit'}).action).toBeUndefined();
 });

 it('uses mood-compatible gestures and a capped, paced gain for genuinely joyful replies',()=>{
  const happy={...pet,stats:{...pet.stats,happiness:99,energy:90}};
  const line='跟你聊天，我真的很开心！';
  expect(chatReaction('mood-joy',line,'cheerful')).toBe('mood-joy');
  expect(chatReaction('mood-joy','我还好呀。','cheerful')).toBeUndefined();
  expect(chatReaction('mood-joy','你现在真的很开心！','cheerful')).toBeUndefined();
  expect(chatReaction('mood-joy',line,'downcast')).toBeUndefined();
  expect(chatReaction('mood-grumpy','哼。','cheerful')).toBeUndefined();
  expect(chatHappinessGain(happy,'cheerful',line,now-60001,now)).toBe(1);
  expect(chatHappinessGain(happy,'cheerful',line,now-59999,now)).toBe(0);
  expect(chatHappinessGain(happy,'cheerful','我不太开心。',0,now)).toBe(0);
  expect(chatHappinessGain(happy,'cheerful','bibo～',0,now,'mood-content')).toBe(1);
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
  const session=say(say(journal,'一段本机对话'),'叫我小芽');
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
