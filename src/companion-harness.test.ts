import {describe,it,expect} from 'vitest';
import {createPet,parseSave} from './game';
import {createMemory,recordEvent} from './companion-memory';
import {choosePresence,newPresenceJournal} from './companion-presence';
import {canAskPlayerName,personalMemory,journalPage} from './companion-harness';
import {changeDiaryMode,settleDiary,updateDiary,normalizeDiary} from './ram-diary';
import {prepareChatTurn,parseModelReply} from './ram-chat';
import {chatBackup,playerName,emptyChat,recordChatMessage,rememberChatNotes,parseChat,forgetChatTerm,rememberReflection,type ChatJournal} from './ram-chat-memory';

const day=86400000,now=+new Date(2026,6,2,14),earlier=now-3600000;
const pet={...createPet('小蓝','blue',now-5*day),growth:80,education:{lessons:{language:1},graduated:{language:now-4*day}}};
const memory=createMemory(pet),empty=emptyChat(pet.createdAt);
// Explicit server annotations for these diary scenarios. The app never infers them from a phrase.
const said=(text:string,at=earlier,journal=empty,memories:unknown[]=[{kind:'story',text}])=>{
 const sent=recordChatMessage(journal,text,at);
 const parsed=parseModelReply(JSON.stringify({text:'已收到',memories}),pet,{kind:'message',text});
 return rememberChatNotes(sent.journal,parsed.memories,at,at).journal;
};
const milestone=(text:string,at=earlier,journal=empty)=>said(text,at,journal,[{kind:'story',text,important:true}]);
const named=(name:string,at=earlier,journal=empty)=>said('叫我'+name,at,journal,[{kind:'name',text:name}]);
const quiet=(journal=empty)=>said('别主动打扰我',earlier,journal,[{kind:'boundary',text:'别主动打扰我'}]);
const preference=(kind:'like'|'dislike',at:number,journal:ChatJournal)=>said(kind==='like'?'我喜欢红茶':'我不再喜欢红茶了',at,journal,[{kind,text:'红茶'}]);
const introduction=(name:string,at=earlier)=>said('叫我'+name+'，我最喜欢向日葵',at,empty,[
 {kind:'name',text:name,source:'叫我'+name},{kind:'like',text:'向日葵',source:'我最喜欢向日葵',important:true}
]);
const context=(journal:ChatJournal)=>({memory,journal});
const event=(kind:string,detail:string,at=earlier)=>({memory:recordEvent(memory,{kind,detail,at}),journal:empty});

describe('Shared companion harness',()=>{
 it('asks only a free, speaking pet’s owner and respects the answer across saves',()=>{
  expect(canAskPlayerName(pet,context(empty))).toBe(true);
  expect(canAskPlayerName({...pet,education:undefined},context(empty))).toBe(false);
  expect(canAskPlayerName({...pet,sleeping:true},context(empty))).toBe(false);
  for(const state of [{...empty,quiet:true},{...empty,petId:3},quiet(),named('小芽')]){
   expect(canAskPlayerName(pet,context(state))).toBe(false);
  }
  const parsed=parseChat(chatBackup(JSON.stringify({...empty,namePromptDone:true}),pet.createdAt)!,pet.createdAt);
  expect(canAskPlayerName(pet,context(parsed))).toBe(false);
  const corrected=named('小满',earlier,named('小芽',earlier-100));
  expect(corrected.memories.map(n=>n.text)).toEqual(['小满']);
  expect(canAskPlayerName(pet,context(forgetChatTerm(corrected,'小满')))).toBe(false);
 });
 it('allows explicit nicknames or validated model notes, never infers them locally',()=>{
  expect(playerName('小芽')).toBe('小芽');
  expect(playerName('我叫小芽。')).toBeUndefined();
  for(const phrase of ['小芽','叫我小芽','我叫什么名字？','叫我起床','我今天第一次捡到红枫叶','别记我的名字','sk-abcdefghijklmnop']){
   expect(recordChatMessage(empty,phrase,now).journal.memories).toEqual([]);
  }
  expect(prepareChatTurn(pet,memory,empty,{kind:'proactive'},true,now).askName).toBe(true);
  expect(prepareChatTurn(pet,memory,named('小芽'),{kind:'proactive'},true,now).askName).toBe(false);
 });
 it('keeps milestones and repeated preferences across expiry, separates facts and honors corrections',()=>{
  let j=introduction('豆包',now-2*day);
  j=preference('like',now-day,j);
  j=preference('like',now-12000,j);
  j=said('我今天毕业了！',now-500,j,[{kind:'story',text:'我今天毕业了！',important:true}]);
  j=said('我今天吃了面',now,j);
  const later=parseChat(JSON.stringify(j),pet.createdAt,now+31*day);
  expect(later.memories.map(n=>n.text)).toEqual(['豆包','向日葵','红茶','我今天毕业了！']);
  expect(later.lines).toHaveLength(0);
  const updated=preference('dislike',now+day,j);
  expect(updated.memories.filter(n=>n.text==='红茶')).toMatchObject([{kind:'dislike'}]);
  const remaining=forgetChatTerm(updated,'向日葵');
  expect(remaining.memories.some(n=>n.text==='豆包')).toBe(true);
  expect(JSON.stringify(remaining)).not.toContain('向日葵');
 });
 it('reuses a nickname and recent feelings outside chat without storing a duplicate',()=>{
  const j=said('我今天有点累',earlier,named('豆包'));
  const view=personalMemory(memory,j,now);
  expect(view.facts).toContainEqual(expect.objectContaining({kind:'nickname',value:'豆包'}));
  expect(view.messages).toEqual([]);
  const pending=recordChatMessage(empty,'我今天有点累',earlier).journal;
  expect(personalMemory(memory,pending,now).messages).toEqual([]);
  expect(memory.messages).toEqual([]);
  expect(personalMemory(memory,forgetChatTerm(j,'豆包'),now).facts.some(f=>f.kind==='nickname')).toBe(false);
  expect(personalMemory(memory,{...j,petId:5},now)).toBe(memory);
 });
 it('checks in on a plan only on its day, within existing cadence, never when quiet, focused or cancelled',()=>{
  const text='我明天有一场面试',encouragement='祝面试顺利，等你回来。';
  const plan=said(text,now-day,empty,[{kind:'story',text,followUp:{afterDays:1,text:encouragement}}]);
  const check=(j:ChatJournal,at=now,reading=false)=>choosePresence(pet,personalMemory(memory,j,at),newPresenceJournal(pet),at,false,reading);
  expect(check(plan)?.text).toBe(encouragement);
  expect(check(said(text,now-day))?.id).not.toBe('personal-plan');
  expect(check(parseChat(JSON.stringify(plan),pet.createdAt,now))?.text).toBe(encouragement);
  expect(JSON.stringify(prepareChatTurn(pet,memory,plan,{kind:'proactive'},true,now))).not.toContain(encouragement);
  expect(check(forgetChatTerm(plan,'面试'))?.id).not.toBe('personal-plan');
  expect(check(plan,now-day)?.id).not.toBe('personal-plan');
  expect(check(plan,now,true)?.id).not.toBe('personal-plan');
  expect(check(said('我今天面试取消了',earlier,plan))?.id).not.toBe('personal-plan');
  expect(check(quiet(plan))).toBeNull();
  const seen={...newPresenceJournal(pet),history:[{id:'personal-plan',topic:'memory' as const,at:earlier}]};
  expect(choosePresence(pet,personalMemory(memory,plan,now),seen,now)?.id).not.toBe('personal-plan');
 });
 it('uses a new experience and real graduation in the same entry, even before placing the book',()=>{
  const j=milestone('我今天学会了骑车',earlier,introduction('小满'));
  const student={...pet,education:{lessons:{drawing:1},graduated:{drawing:earlier}}};
  const before=settleDiary(student,earlier,context(j));
  expect(before).toBe(student);
  const entry=settleDiary(student,now,context(j)).diary!.entries[0];
  expect(entry).toMatchObject({name:'小蓝',author:'ram',title:'我们俩的新本领'});
  expect(entry.text).toMatch(/小满.*骑车[\s\S]+涂鸦课.*向日葵/);
  expect(settleDiary(pet,now,context(empty))).toBe(pet);
  expect(settleDiary(pet,now,context({...j,petId:2}))).toBe(pet);
 });
 it('does not write twice after reload, deleting the page, mode changes or a backward clock',()=>{
  const next=event('growth','我长大了。',now+60000);
  const first=settleDiary(pet,now,context(milestone('我毕业了！')));
  const deleted=updateDiary(first,{kind:'delete',at:now});
  const saved=parseSave(JSON.stringify(deleted),now)!;
  expect(saved.diary?.entries).toHaveLength(0);
  const changed=changeDiaryMode(changeDiaryMode(saved,'off',now),'random',now);
  expect(settleDiary(changed,now+3600000,next)).toBe(changed);
  expect(settleDiary(changed,now-1000,context(milestone('我毕业了！')))).toBe(changed);
  const tomorrow=settleDiary(changed,+new Date(2026,6,3,0,1),next);
  expect(tomorrow.diary?.entries).toHaveLength(1);
  expect(settleDiary(tomorrow,now+day*10,next)).toBe(tomorrow);
  expect(normalizeDiary({...first.diary,lastRamAt:undefined})?.lastRamAt).toBe(now);
 });
 it('considers completed pet activities, skips unfinished ones and does not fabricate a result',()=>{
  for(const [kind,detail] of [['outing-return','我去了浆果林。'],['dress','你给我戴上了粉兔帽。'],['job-complete','我赚了 40 摩尔豆。'],['game','我们一起玩了足球。']]){
   const page=journalPage(pet,event(kind,detail),now,0,false)!;
   expect(page.text).toContain(detail);
   expect(page.text.length).toBeGreaterThan(detail.length);
  }
  expect(journalPage(pet,event('focus-timer','倒数计时结束：00:20（计划 5 分钟）。'),now,0,true)).toBeUndefined();
  expect(journalPage(pet,event('outing-start','我去了浆果林。'),now,0,true)).toBeUndefined();
 });
 it('only associates model reflections with their own grounded story and never feeds them back',()=>{
  const text='我今天毕业了！',reflection='我想把你毕业这天夹进小屋的书里。';
  const message={kind:'message' as const,text};
  const response=JSON.stringify({text:'真替你开心。',reflection});
  const result=parseModelReply(response,pet,message);
  expect(result.reflection).toBe(reflection);
  expect(parseModelReply(response,pet,{kind:'proactive'}).reflection).toBeUndefined();
  const j=milestone(text);
  expect(rememberReflection(j,earlier,'别的话',reflection)).toBe(j);
  const saved=parseChat(JSON.stringify(rememberReflection(j,earlier,text,result.reflection)),pet.createdAt,now);
  const page=settleDiary(pet,now,context(saved));
  expect(page.diary!.entries[0].text).toContain(reflection);
  expect(JSON.stringify(prepareChatTurn(page,memory,saved,{kind:'proactive'},true,now))).not.toContain(reflection);
  expect(settleDiary(pet,now,context(forgetChatTerm(saved,'毕业')))).toBe(pet);
 });
 it('keeps private, speculative or time-sensitive content off the page',()=>{
  for(const text of ['我的密码是123456','我今天毕业了，请保密','如果我毕业了','我今天可能毕业了','我明天要考试','我今天去住院了','我今天终于学会了游泳吗？']){
   expect(settleDiary(pet,now,context(said(text)))).toBe(pet);
  }
 });
 it('waits to write about fresh milestones and never celebrates a failed exam',()=>{
  const recent=milestone('我刚毕业了',now);
  const events={...event('growth','我长成了中级拉姆。'),journal:recent};
  expect(settleDiary(pet,now,events)).toBe(pet);
  expect(settleDiary(pet,now+3600000,events).diary?.entries[0].text).toContain('毕业');
  const low=journalPage(pet,context(said('我今天没考上理想的学校')),now,now-day,false);
  expect(low?.mood).toBe(2);
  expect(low?.text).not.toContain('好消息');
 });
});
