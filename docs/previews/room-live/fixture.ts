import {beginActivity} from '../../../src/pet-school';
import {createPet, STAGES} from '../../../src/game';
import {debugStorage} from '../../../src/local-debug';
import {PET_SAVE_KEY} from '../../../src/pet-backup';
import {chatKey,emptyChat,rememberChatFact} from '../../../src/ram-chat-memory';

// This entry never imports the user's save. Refresh creates a new example pet.
const params = new URLSearchParams(location.search);
const pet = createPet('小拉姆', 'pink');
pet.createdAt -= 86400000;
pet.growth = pet.highestGrowth = STAGES[2].threshold;
const form=params.get('form');
if(form==='seed'||form==='junior'||form==='middle'||form==='senior'){
  pet.growth=pet.highestGrowth=STAGES[['seed','junior','middle','senior'].indexOf(form)].threshold;
}else if(form==='classic'||form==='super'||form==='fire'||form==='wood'||form==='water'){
  pet.growth=pet.highestGrowth=STAGES[4].threshold;
  pet.evolution=form;
}
if(params.has('speaking'))pet.education={lessons:{language:1},graduated:{language:Date.now()-60000}};
Object.assign(pet.stats, {hunger:62, thirst:74, cleanliness:88, happiness:78, health:96, energy:85});
if(params.has('history')){
  pet.statHistory=Array.from({length:28},(_,i)=>({
    at:Date.now()-(27-i)*3600000*3,reason:'摸摸',delta:{happiness:1}
  }));
}
switch (params.get('mood')) {
  case 'happy': pet.stats.happiness=94; break;
  case 'low': pet.stats.happiness=25; break;
  case 'tired': pet.stats.energy=15; break;
}
Object.assign(pet.inventory, {
  '180018':3, '180025':2, '180010':5, '180007':2, '180020':1, '180001':3, '180019':2,
  '180043':1, '180002':3, '180021':1, '180014':2, '180003':2, '180009':1,
  '180022':3, '180024':1, '180005':1, '180004':1,
});
const activity=params.get('activity');
if(activity==='course'){
  const demo=beginActivity(pet,'course','language');
  if(demo.ok)Object.assign(pet,demo.state);
}
const diaryDemo=params.get('page')==='diary'||params.has('harness');
let chat=emptyChat(pet.createdAt);
if(diaryDemo||params.has('book')){
  pet.room={owned:[],placed:[{id:'original-160410',x:27,y:65}]};
}
if(diaryDemo){
  const earlier=Date.now()-90*60000;
  pet.education={lessons:{language:1,drawing:1},graduated:{language:earlier-3600000,drawing:earlier}};
  // Explicit sample memories, never player input or generated chat replies.
  chat=rememberChatFact(chat,{kind:'name',text:'小满'},earlier-1800000);
  chat=rememberChatFact(chat,{kind:'like',text:'向日葵'},earlier-1800000);
  chat=rememberChatFact(chat,{kind:'story',text:'我今天终于学会了骑自行车！'},earlier);
  chat=rememberChatFact(chat,{kind:'story',text:'我明天有一场面试',important:false},earlier+60000);
}
if(params.get('pages')==='2'){
  const titles=['窗边的小花','第一次去餐厅','我的新帽子','一起踢球','画了一片叶子','小屋换了灯','下雨啦','一起看书','第一次学魔法','午后的泡泡','收到一封信','搬进小屋'];
  pet.diary={mode:'random',nextAt:0,entries:titles.map((title,i)=>({
    at:Date.now()-(i+1)*3600000,author:'mole',name:'小摩尔',title,text:title+'。',mood:i%4,tone:'pink',notes:[],
  }))};
}
if(params.has('spells'))pet.education={lessons:{magic:1,'element-fire':1},graduated:{magic:Date.now()-2000,'element-fire':Date.now()-1000}};
if(params.has('drawing')){
  pet.education={lessons:{drawing:1},graduated:{drawing:Date.now()-1000}};
}
if(params.has('energy'))pet.stats.energy=Math.max(0,Math.min(100,Number(params.get('energy'))||0));
const sandbox = debugStorage({
  [PET_SAVE_KEY]: JSON.stringify(pet),
  ...(diaryDemo?{[chatKey(pet.createdAt)]:JSON.stringify(chat)}:{}),
  'ramu-house-preferences-v2': JSON.stringify({
    desktopChat:params.has('desktopChat'),sound:false, reminders:true, presence:params.has('presence'), outings:false, roomWander:false,
  }),
}, () => {});
Object.defineProperty(window,'localStorage',{value:sandbox,configurable:true});
