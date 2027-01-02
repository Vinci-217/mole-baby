import {describe,it,expect} from 'vitest';
import {createPet,parseSave,care} from './game';
import {DIARY_ID,changeDiaryMode,normalizeDiary,settleDiary,updateDiary,type PageDraft} from './ram-diary';
import {placeFurniture,placementKey,removeFurniture} from './room-furnishings';
import {beginActivity,settleActivity,learned} from './pet-school';
import {createMemory,recordEvent} from './companion-memory';
import {buildChatMessages} from './ram-chat';
import {emptyChat} from './ram-chat-memory';

const now=new Date(2026,6,1,12).getTime();
const pet=()=>({...createPet('花花','pink',now),growth:60});
const inRoom=()=>placeFurniture(pet(),DIARY_ID,21,60);
const context={memory:recordEvent(createMemory(pet()),{kind:'growth',at:now-3600000,detail:'我长成了中级拉姆。'}),journal:emptyChat(now)};
const draft:PageDraft={title:'',text:'  今天见！  ',tone:'pink',mood:0,notes:[]};
describe('拉姆日记',()=>{
  it('preserves both signatures and frequency across saving, renaming and moving the book',()=>{
    const recent=updateDiary(settleDiary(inRoom(),now,context),{kind:'save',draft},now+10);
    const saved=parseSave(JSON.stringify({...recent,name:'新名字'}),now+50)!;
    expect(saved.diary).toEqual(recent.diary);
    expect(saved.diary?.entries).toMatchObject([{author:'mole',name:'小摩尔',text:'今天见！'},{author:'ram',name:'花花'}]);
    const packed=removeFurniture(saved,placementKey(saved.room!.placed[0]));
    const due=now+86400000;
    expect(settleDiary(packed,due,context)).toBe(packed);
    const returned=settleDiary(placeFurniture(packed,DIARY_ID,50,60),due,{...context,memory:recordEvent(context.memory,{kind:'growth',at:due-3600000,detail:'我长成了高级拉姆。'})});
    expect(returned.diary!.entries).toHaveLength(3);
    expect(returned.diary!.entries[0].name).toBe('新名字');
  });
  it.each([['daily',1],['weekly',7]] as const)('persists %s schedules',(mode,days)=>{
    const initial=changeDiaryMode(inRoom(),mode,now);
    const due=new Date(2026,6,1+days).getTime();
    expect(initial.diary!.nextAt).toBe(due);
    expect(settleDiary(initial,due-1,context)).toBe(initial);
    const wrote=settleDiary(initial,due,context);
    expect(wrote.diary?.entries).toHaveLength(1);
    expect(settleDiary(wrote,due+5000,context)).toBe(wrote);
    expect(settleDiary(wrote,due+35*86400000,context).diary!.entries).toHaveLength(2);
  });
  it('does not write automatically when off or sleeping',()=>{
    const closed=changeDiaryMode(inRoom(),'off',now);
    for(const idle of [closed,{...inRoom(),sleeping:true}])expect(settleDiary(idle,now,context)).toBe(idle);
    expect(updateDiary(closed,{kind:'save',draft:{...draft,text:'  '}})).toBe(closed);
    expect(normalizeDiary({mode:'daily',entries:[null,{}, {author:'other',at:now,text:'text'}]})).toMatchObject({entries:[]});
    expect(normalizeDiary({mode:[],entries:[]})).toBeUndefined();
  });
  it('upgrades a legacy page without losing the content, date or signature',()=>{
    const older={at:now,author:'ram',name:'花花',text:'今天读了一本书。\n下次再看。'};
    const restored=normalizeDiary({mode:'weekly',nextAt:now+6000,entries:[older]})!;
    expect(restored.entries).toEqual([{...older,title:'今天读了一本书',tone:'pink',mood:0,notes:['','','','']}]);
    expect(normalizeDiary(restored)).toEqual(restored);
    const damaged={...older,mood:8,notes:[null,77,'abc','x'.repeat(99),'extra'],tone:'off',locked:'true'};
    expect(normalizeDiary({...restored,entries:[damaged,damaged]})?.entries)
      .toEqual([{...older,title:'今天读了一本书',tone:'pink',mood:0,notes:['','','abc','x'.repeat(16)]}]);
  });
  it('does not send private page content or notes to the chat service',()=>{
    const secret={...draft,title:'私人标题',text:'私人正文',notes:['私人悄悄话']};
    const saved=updateDiary(inRoom(),{kind:'save',draft:secret},now);
    const messages=buildChatMessages(saved,createMemory(saved),emptyChat(saved.createdAt),{kind:'message',text:'说说日记吧'},true,now);
    expect(JSON.stringify(messages)).not.toMatch(/私人标题|私人正文|私人悄悄话/);
  });
  it('retains the original signature, date, metadata and next writing time when editing',()=>{
    const start=changeDiaryMode(inRoom(),'daily',now);
    const saved=updateDiary(start,{kind:'save',draft},now);
    const change:PageDraft={title:'第一天',text:'今天一起看书。',tone:'green',mood:3,notes:['玩球','','魔法课','晴']};
    const edited=updateDiary(saved,{kind:'save',at:now,draft:change},now+1000);
    expect(edited.diary?.entries).toEqual([{...change,author:'mole',at:now,name:'小摩尔'}]);
    expect(edited.diary?.nextAt).toBe(start.diary?.nextAt);
    expect(parseSave(JSON.stringify(edited),now+2000)?.diary).toEqual(edited.diary);
    expect(updateDiary(edited,{kind:'save',at:now,draft:change})).toBe(edited);
    expect(updateDiary(edited,{kind:'save',at:now+1,draft})).toBe(edited);
    expect(updateDiary(edited,{kind:'save',draft:{...draft,text:'x'.repeat(301)}})).toBe(edited);
    expect(updateDiary(edited,{kind:'delete',at:now+1})).toBe(edited);
    expect(updateDiary(edited,{kind:'delete',at:now}).diary?.entries).toHaveLength(0);
  });
  it('keeps entries independently protected and prevents impersonating the pet',()=>{
    const first=settleDiary(inRoom(),now,context);
    expect(updateDiary(first,{kind:'save',at:now,draft})).toBe(first);
    const second=updateDiary(first,{kind:'save',draft},now);
    const locked=updateDiary(second,{kind:'lock',at:now+1});
    expect(locked.diary?.entries[0].locked).toBe(true);
    expect(updateDiary(locked,{kind:'delete',at:now+1})).toBe(locked);
    expect(updateDiary(locked,{kind:'save',at:now+1,draft:{...draft,text:'换一句'}})).toBe(locked);
    const removed=updateDiary(locked,{kind:'delete',at:now});
    expect(removed.diary?.entries).toHaveLength(1);
    const unlocked=updateDiary(removed,{kind:'lock',at:now+1});
    expect(updateDiary(unlocked,{kind:'delete',at:now+1}).diary?.entries).toHaveLength(0);
  });
  it('protects the book without preventing scheduled writing or resetting page locks',()=>{
    const first=updateDiary(inRoom(),{kind:'save',draft},now);
    const locked=updateDiary(updateDiary(first,{kind:'lock',at:now}),{kind:'lock'});
    const weekly=changeDiaryMode(locked,'weekly',now);
    const saved=parseSave(JSON.stringify(weekly),now+1)!;
    expect(saved.diary).toMatchObject({locked:true,mode:'weekly',entries:[{locked:true}]});
    expect(updateDiary(saved,{kind:'lock',at:now})).toBe(saved);
    expect(updateDiary(saved,{kind:'delete',at:now})).toBe(saved);
    expect(updateDiary(saved,{kind:'save',draft})).toBe(saved);
    const automatic=settleDiary(saved,saved.diary!.nextAt,context);
    expect(automatic.diary).toMatchObject({locked:true,entries:[{author:'ram'},{locked:true}]});
    const open=updateDiary(automatic,{kind:'lock'});
    expect(open.diary?.locked).toBeFalsy();
    expect(open.diary?.entries[1].locked).toBe(true);
  });
});
it('unlocks four drawing actions only after completing the full lesson and reloading',()=>{
  const started=beginActivity(pet(),'course','drawing',now);
  expect(started.ok).toBe(true);
  const due=started.state.activity!.endsAt;
  expect(learned(settleActivity(started.state,due-1),'drawing')).toBe(false);
  const graduate=parseSave(JSON.stringify(settleActivity(started.state,due)),due)!;
  for(const id of ['tuya1','tuya2','tuya3','tuya4'])expect(care(graduate,'use',id,due).ok).toBe(true);
});
