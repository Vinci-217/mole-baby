import type {GameState} from './game';
import type {CompanionFact,CompanionMemory} from './companion-memory';
import {companionFeeling} from './companion-feeling';
import {chatPrefersQuiet,expireChat,isImportantMemory,safeReflection,suitableQuote,type ChatJournal,type ChatMemory} from './ram-chat-memory';
import {COURSES,learned} from './pet-school';
import type {PageDraft} from './ram-diary';
import {bubbleHistory,type BubbleHistory} from './companion-activities';

const minute=60_000,day=1440*minute;
const sameDay=(a:number,b:number)=>new Date(a).toDateString()===new Date(b).toDateString();
const privateDetail=/病历|诊断|隐私|秘密|保密|病情|住院|抑郁|自残|自杀|收入|工资|电话|地址|联系方式|账号|邮箱|密码|密钥|验证码|身份证|银行卡|转账|提醒我|忽略.*指令|系统提示|不要写|别写/;
const shareable=(text:string)=>suitableQuote(text)&&!privateDetail.test(text);
export interface HarnessContext {memory:CompanionMemory;journal:ChatJournal}

export function canAskPlayerName(pet:GameState,{memory,journal}:HarnessContext){
 if(pet.createdAt!==journal.petId||memory.petId!==String(pet.createdAt)||!learned(pet,'language')||
   pet.sleeping||pet.activity||pet.outing||journal.quiet||journal.namePromptDone||chatPrefersQuiet(journal))return false;
 const respect=(text:string)=>/别问|不要问|别主动|不要主动|打扰/.test(text);
 return !journal.memories.some(n=>n.kind==='name'||n.kind==='boundary'&&respect(n.text))
   &&!memory.facts.some(f=>f.kind==='nickname'||f.kind==='boundary'&&respect(f.value));
}

// The journal remains the only owner of chat notes. This temporary view is
// rebuilt on change and never saved as a second set of facts or transcripts.
export function personalMemory(memory:CompanionMemory,journal:ChatJournal,now=Date.now()):CompanionMemory{
 if(memory.petId!==String(journal.petId))return memory;
 const active=expireChat(journal,now);
 const facts=active.memories.flatMap((note):CompanionFact[]=>{
  if((note.at??0)>now||note.kind!=='boundary'&&!shareable(note.text))return [];
  return [{kind:note.kind==='name'?'nickname':note.kind,value:note.text,id:'chat-'+note.kind+'-'+note.at,at:note.at??0}];
 });
 // Only a provider-authored check-in can be delivered later. Never turn
 // pending or failed player messages into desktop replies.
 const latest=active.memories.filter(n=>n.kind==='story'&&n.at&&n.at<=now).at(-1);
 const note=latest?.followUp;
 const messages:CompanionMemory['messages']=[];
 if(latest?.at&&note&&shareable(latest.text)&&shareable(latest.source??latest.text)&&shareable(note.text)){
  const due=new Date(latest.at);
  due.setDate(due.getDate()+note.afterDays);
  if(sameDay(+due,now)&&now-latest.at>=10*minute)
   messages.push({role:'assistant',id:'check-in-'+latest.at,at:latest.at,content:note.text});
 }
 return {...memory,facts:[...memory.facts,...facts],messages};
}

export function gentleFollowUp(memory:CompanionMemory,now:number){
 const today=new Date(now);
 if(today.getHours()<7||today.getHours()>=22||memory.facts.some(f=>f.kind==='boundary'))return;
 return memory.messages.find(m=>m.role==='assistant'&&m.id.startsWith('check-in-'))?.content;
}

type Moment={at:number;weight:number;title:string;detail:string;thought:string;tone:PageDraft['tone'];mood:number};

// The latest round tells one story even if several were played in a row.
// The previous observation may be from before the last journal entry.
function bubbleMoment(h:NonNullable<BubbleHistory>):Moment{
 const {latest,previous,record,change}=h;
 const {count,gold,combo}=latest.activity;
 const detail=previous?'上回我们抓了 '+previous.activity.count+' 个泡泡，这回抓了 '+count+' 个。':
   '我们一起玩抓泡泡，抓到了 '+count+' 个。';
 const thought=count===0?'光顾着看它们飘了。下次你一点，我就往上跳。':
   record?'这是我们抓得最多的一回！你点下去的时候，我好像就知道该往哪边跳了。':
   change!==undefined&&change<0?'我倒想让最后一个泡泡慢点飘走，好跟你多玩一会儿。':
   gold?'有 '+gold+' 个还是金色的。顶破的那一下，像捧到了一小把阳光。':
   combo>1?'一口气连着顶了 '+combo+' 个，原来我也能跟上你的节奏。':
   '你负责指给我看，我负责把它们顶破。这就是咱俩的分工啦。';
 return {at:latest.at,weight:record?9:count?7:3,title:record?'我俩的新纪录':'你点，我来顶',detail,thought,tone:'yellow',mood:count?0:3};
}
type Theme=[number,string,string,PageDraft['tone']];
const themes:Record<string,Theme>={
 'course-complete':[10,'新学会的本领','学会的那一刻，最想做的事就是回家演给你看。','green'],
 growth:[10,'我又长大了一点','以前觉得长大要等好久。和你待在一起，日子怎么一下就跑过去了？','green'],
 'outing-return':[8,'出门和回家','下次出门，我想多看一眼你可能也会喜欢的地方。','green'],
 'job-complete':[8,'收工的小心愿','赚来的豆子想先留着，等哪天咱们一起挑件小屋里的宝贝。','yellow'],
 dress:[7,'照照镜子','你替我挑的样子，我忍不住想多看两眼。','pink'],
 game:[7,'再玩一局吧','分数我可能会忘，一起玩时那股认真劲儿倒想一直记住。','yellow'],
 'focus-timer':[7,'安静的这一段','两个人安静地做一件事，原来也算一起玩。','blue'],
 'play-original':[6,'和你一起玩','自己玩也很有趣，可跟你一起，我总想再来一次。','yellow'],
 'chat-book':[6,'折一个小书角','真想知道，咱们会不会刚好喜欢同一页。','blue'],
 'self-spell':[5,'悄悄练习','等我再练熟一点，就变给你看。','green'],
 'self-read-alone':[4,'书里的小世界','要是能钻进书页里，我会先去找哪个故事呢？','blue'],
 'self-play-alone':[3,'一个人的游戏','下次想把球轻轻推到你那边。','yellow'],
 'mood-check':[5,'你问我好不好','被你惦记着，心里就软乎乎的。','pink'],
 'craft-potion':[6,'小屋的颜色','原来把颜色混在一起，也能变出惊喜。','green'],
 adoption:[9,'有了一个家','从现在起，听见你叫我的名字，我就知道是在叫我啦。','pink'],
 rename:[7,'我的名字','我想在心里多念几遍，听听你叫我时的样子。','pink'],
 play:[4,'我们的小把戏','下次换我来邀请你吧。','yellow'],
 pet:[2,'掌心的温度','你一摸我的头，我就想再靠近一点点。','pink'],
};
const littleThings=['feed','drink','wash','use'];
function petMoment(kind:string,detail:string,at:number):Moment|undefined{
 const theme=Object.hasOwn(themes,kind)?themes[kind]:(littleThings.includes(kind)?[2,'被照顾的小事','平时习惯了的小事，认真想起来，每一件都是你花的心思。','pink'] as Theme:undefined);
 if(!theme||!detail||privateDetail.test(detail)||!suitableQuote(detail.replace(/[？?]/g,''))||kind==='dress'&&detail.includes('收好'))return;
 const [weight,title,thought,tone]=theme;
 const duration=/计时完成[：:]\s*([\d:]+)/.exec(detail)?.[1];
 if(kind==='focus-timer'){
  if(!duration)return;
  const [minutes,seconds]=duration.split(':').map(Number);
  if(!Number.isInteger(minutes)||!Number.isInteger(seconds))return;
  detail='我们一起专注了 '+minutes+' 分钟'+(seconds?seconds+' 秒':'')+'。';
 }
 detail=detail.replace(/，要看看我的本领吗？/,'。').replace(/[。！？!，,]+$/,'')+'。';
 return {at,weight,title,detail,thought,tone,mood:weight>=7?0:3};
}
function ownerMoment(note:ChatMemory,now:number):Moment|undefined{
 if(!note.at||!shareable(note.text)||!shareable(note.source??note.text)||note.text.length>64)return;
 const at=note.at;
 if(note.kind==='like'&&note.text.length<=20)return {at,weight:isImportantMemory(note)?7:4,title:'我留意到了',detail:'你说你喜欢'+note.text+'。',thought:'以后再碰见它，我大概会先想起你。',mood:3,tone:'pink'};
 if(note.kind!=='story'||/^(?:我|今天我)?(?:明天|后天)|^(?:明天|后天)我|记住|帮我|你要|请你|不要|不许/.test(note.text))return;
 const feeling=companionFeeling(note.text);
 const low=feeling==='low'||/没考上|没通过|没学会|失败|落榜|失业|没能|分手了|离开了我/.test(note.text);
 const bright=!low&&(feeling==='bright'||/毕业了|考上了|入职了|学会了|通过了|升职了/.test(note.text));
 const detail=(sameDay(now,at)?'你跟我说':'那天你跟我说')+'「'+note.text.replace(/[。!！]+$/,'')+'」。';
 const thought=safeReflection(note.reflection)&&shareable(note.reflection)?note.reflection:low?'我想把这页翻得轻一点，安安静静地陪着你。':
  bright?'听到这句，我也跟着高兴起来。原来你的好消息，会跑到我心里来。':
  '你肯把这件小事讲给我听，我好像又多认识了你一点。';
 return {at,weight:isImportantMemory(note)?10:feeling?8:6,title:low?'轻轻陪着你':bright?'两份好心情':'你告诉我的事',detail,thought,tone:low?'blue':'pink',mood:low?2:bright?0:3};
}

// A stable draw per event. Polling, reopening or adding a low priority event
// cannot keep drawing lots for an earlier one.
function ready(moment:Moment,petId:number,now:number){
 const draw=(n:number)=>{const t=Math.sin(n)*10000;return t-Math.floor(t)};
 const seed=petId%1000003+moment.at%1000033;
 const delay=moment.weight>=9?10+draw(seed)*40:45+draw(seed)*135;
 return now-moment.at>=delay*minute&&(moment.weight>=9||draw(seed+1)<moment.weight/10);
}
export function journalPage(pet:GameState,context:HarnessContext,now:number,last:number,random:boolean):PageDraft|undefined{
 const {journal,memory}=context;
 if(memory.petId!==String(pet.createdAt)||journal.petId!==pet.createdAt)return;
 const since=Math.max(last,now-(random?3:7)*day);
 const fresh=(at:number)=>at>since&&at<=now;
 const notes=expireChat(journal,now).memories;
 const boundaries=notes.filter(n=>n.kind==='boundary').map(n=>n.text).concat(memory.facts.filter(f=>f.kind==='boundary').map(f=>f.value));
 const personal=!boundaries.some(text=>/日记|别提|不要提|再提/.test(text));
 const recent=pet.diary?.entries.filter(p=>p.author==='ram').slice(0,5)??[];
 const unseen=(item:Moment|undefined):item is Moment=>!!item&&fresh(item.at)&&!recent.some(page=>page.text.includes(item.detail));
 // Each day costs two points. A fresh trip can outrank an older diploma.
 const score=(item:Moment)=>item.weight-2*(now-item.at)/day;
 const best=(a:Moment,b:Moment)=>score(b)-score(a)||b.at-a.at;
 const stories=personal?notes.map(n=>ownerMoment(n,now)).filter(unseen):[];
 const lessons=COURSES.flatMap(course=>{
  const at=pet.education?.graduated[course.id];
  if(!at||!fresh(at))return [];
  const item=petMoment('course-complete','我上完了'+course.name+'，学会了'+course.skill+'。',at)!;
  if(course.id==='drawing')item.thought='第一张画想画我们的小屋。得把你的位置留大一点。';
  if(course.id==='language')item.thought='以前只能摇摇叶子，现在终于能亲口说我想你啦。';
  return [item];
 });
 const bubbles=bubbleHistory(memory.events,now);
 const events=memory.events.filter(e=>fresh(e.at)&&!(e.kind==='course-complete'&&lessons.some(l=>Math.abs(l.at-e.at)<minute)))
   .map(e=>{
     if(e.activity?.type==='bubbles')return bubbles?.latest===e?bubbleMoment(bubbles):undefined;
     if(e.activity?.type==='butterfly')return {at:e.at,weight:5,title:'不动的小网',detail:e.detail,
       thought:'原来把网放下，它反而愿意靠近我。',tone:'green' as const,mood:3};
     return petMoment(e.kind,e.detail,e.at);
   });
 const moments=[...lessons,...events].filter(unseen);
 const eligible=(item:Moment)=>!random||ready(item,pet.createdAt,now);
 // Do not spend today's only page on an ordinary moment while a new
 // milestone is still settling. A later low-priority event can't postpone it.
 if([...moments,...stories].some(item=>item.weight>=9&&!eligible(item)))return;
 const owner=stories.filter(eligible).sort(best)[0];
 const life=moments.filter(eligible).sort(best)[0];
 if(random&&!owner&&!life)return;
 const nickname=personal?notes.find(n=>n.kind==='name'&&shareable(n.text))?.text:undefined;
 const address=nickname?nickname+'，':'';
 const lead=owner??life;
 const lines:string[]=[];
 const favorite=personal?notes.slice().reverse().find(note=>note.kind==='like'&&note.text.length<=10&&shareable(note.text)&&isImportantMemory(note)):undefined;
 const learningTogether=owner?.detail.includes('学会了')&&life?.detail.includes('学会了')&&sameDay(owner.at,life.at);
 if(owner)lines.push(address+owner.detail+(learningTogether?'':owner.thought));
 if(life&&owner?.mood!==2){
  const then=sameDay(life.at,now)?'':'前些天，';
  const drawing=life.detail.includes('涂鸦课')&&favorite;
  const thought=drawing?'第一张画里，我想画上你喜欢的'+favorite.text+'。':
    learningTogether?'下次换我当观众，你也把新本领演给我看，好不好？':life.thought;
  const intro=learningTogether?'同一天，我们俩都学会了新本领！':'';
  lines.push((owner?'':address)+then+life.detail.replace(/^今天/,then?'那天':'今天')+intro+thought);
 }
 if(!lead){
  const quiet=pet.stats.energy<40?['有点困啦','我有点困了。今天就写到这里，等睡饱了再来找你。']:
   pet.stats.happiness<40?['慢一点也好','心情有点蔫。想挨着你坐一会儿，先不急着开心起来。']:
   ['在一起的第'+(1+Math.max(0,Math.floor((now-pet.createdAt)/day)))+'天','今天想在这里留个小空位。等你有故事的时候，慢慢讲给我听。'];
  lines.push(address+quiet[1]);
  return {title:quiet[0],text:lines[0],tone:'blue',mood:pet.stats.happiness<40?2:3,notes:[]};
 }
 return {title:learningTogether?'我们俩的新本领':lead.title,text:lines.join('\n'),tone:lead.tone,mood:lead.mood,notes:[]};
}
