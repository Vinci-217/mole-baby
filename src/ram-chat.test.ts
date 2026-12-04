import {describe,expect,it} from 'vitest';
import {createMemory,recordEvent} from './companion-memory';
import {createPet} from './game';
import {buildChatMessages,parseModelReply,type ChatTurn} from './ram-chat';
import {addChatLines,chatKey,emptyChat,forgetChatFact,parseChat,rememberChatFact} from './ram-chat-memory';
import {petBackupText,restorePetBackup} from './pet-backup';

const now=1_700_000_000_000;
const learner={...createPet('小蓝','blue',now),growth:180};
const pet={...learner,education:{lessons:{language:1},graduated:{language:now-2000}}};
const memory=createMemory(pet),journal=emptyChat(pet.createdAt);
const turn:ChatTurn={kind:'message',text:'你还记得下雨天吗？'};

describe('Ram API dialogue harness',()=>{
 it('includes real game state, current history, and confirmed memories in every model turn',()=>{
  const played=recordEvent(memory,{kind:'play-original',detail:'你陪我玩了魔法弹簧。',at:now-2000});
  const saved=rememberChatFact(addChatLines(journal,{role:'player',text:'我喜欢下雨天'}),{kind:'like',text:'下雨天'});
  const [instruction,context]=buildChatMessages({...learner,sleeping:true},played,saved,turn,false);
  expect(instruction.role).toBe('system');
  expect(JSON.parse(context.content)).toMatchObject({
   pet:{name:'小蓝',stage:'中级拉姆',color:'蓝色',speaking:false,sleeping:true,canPlay:false},
   confirmedMemories:[{kind:'like',text:'下雨天'}],
   recent:[{role:'player',text:'我喜欢下雨天'}],
   sharedEvents:[{kind:'play-original',detail:'你陪我玩了魔法弹簧。'}],turn,
  });
  const other=JSON.parse(buildChatMessages(pet,played,saved,{kind:'proactive'},true)[1].content);
  expect(other.turn).toEqual({kind:'proactive'});
  const switched=JSON.parse(buildChatMessages({...pet,createdAt:pet.createdAt+10},played,saved,turn,true)[1].content);
  expect(switched).toMatchObject({confirmedMemories:[],recent:[],sharedEvents:[]});
 });

 it('accepts model proposals and leaves confirmation and action gating to the app',()=>{
  const content=JSON.stringify({text:'bibo，想和你一起听雨！',reaction:'look-around',offer:'ball',memory:{kind:'like',text:'下雨天'}});
  const reply=parseModelReply(content,pet,turn,false);
  expect(reply).toMatchObject({text:'bibo，想和你一起听雨！',reaction:'look-around',memory:{kind:'like',text:'下雨天'}});
  expect(reply.offer).toBeUndefined();
  expect(journal.memories).toHaveLength(0);
  const saved=rememberChatFact(journal,reply.memory!);
  expect(forgetChatFact(saved,saved.memories[0]).memories).toEqual([]);
  const proactive=parseModelReply(content,pet,{kind:'proactive'},true);
  expect(proactive.memory).toBeUndefined();
  expect(proactive.offer).toBe('ball');
 });

 it('reports invalid provider output without supplying a canned reply',()=>{
  expect(()=>parseModelReply('not JSON',pet,turn,true)).toThrow();
  expect(()=>parseModelReply('{"text":"  "}',pet,turn,true)).toThrow();
  expect(()=>parseModelReply('{"text":"你好呀"}',learner,turn,true)).toThrow('语言状态');
  expect(parseModelReply('{"text":"bibo～","reaction":"run-code"}',learner,turn,true)).toMatchObject({text:'bibo～',reaction:undefined});
 });

 it('exports confirmed memories while keeping transcripts local',()=>{
  const key=chatKey(pet.createdAt);
  const session=rememberChatFact(addChatLines(journal,{role:'player',text:'一段本机对话'}),{kind:'name',text:'小芽'});
  const exported=petBackupText(pet,memory,{getItem:id=>id===key?JSON.stringify(session):null});
  expect(exported).toContain('小芽');
  expect(exported).not.toContain('一段本机对话');
  const values=new Map([[key,JSON.stringify(addChatLines(journal,{role:'ram',text:'目标设备自己的聊天'}))]]);
  const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);},removeItem:(k:string)=>{values.delete(k);}};
  restorePetBackup(exported,storage,now);
  expect(parseChat(storage.getItem(key),pet.createdAt)).toMatchObject({
   memories:[{kind:'name',text:'小芽'}],lines:[{role:'ram',text:'目标设备自己的聊天'}],
  });
 });
});
