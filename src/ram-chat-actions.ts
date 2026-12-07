import {getItem,inventoryItems,ITEMS,SHOP_ITEMS,type PetItem} from './catalog';
import type {CompanionMood} from './companion-memory';
import {ELEMENT_SKILLS,elementSkillById,learnedElementSkill} from './element-skills';
import {getStage,type Action,type GameState} from './game';
import {learned} from './pet-school';
import {originalPlayTools} from './pet-original-actions';
import {RAM_BOOKS,ramBook,type RamBookId} from './reading-books';
import {chatText,relatedChatItems} from './ram-chat-memory';
import {petActionAppearance} from './wardrobe';

export type ChatAction =
  | {kind:'use-item';itemId:string}
  | {kind:'eat'}
  | {kind:'read';bookId?:RamBookId}
  | {kind:'open-book';bookId:RamBookId}
  | {kind:'magic-box'|'pet'|'rest'|'wake'}
  | {kind:'spell';skillId?:string}
  | {kind:'focus';minutes?:number}
  | {kind:'remind';text:string;at:number}
  | {kind:'cancel-reminder';id:string};

export type ChatReaction='look-around'|'waving'|'mood-joy'|'mood-dozy'|'mood-content'|'mood-grumpy';
export type ChatActionResult={ok:true;feedback?:string}|{ok:false;feedback:string};

export function chatAssetContext(pet:GameState,query:string,booksAvailable:boolean){
  const stage=getStage(pet.growth,pet.evolution);
  const supplies=inventoryItems(pet.inventory).filter(item=>pet.inventory[item.id]>0);
  const itemRow=(item:PetItem)=>({id:item.id,name:item.name,category:item.careCategory??item.category,count:pet.inventory[item.id]??0,usable:stage>=item.minStage});
  const relevant=relatedChatItems(SHOP_ITEMS,query,item=>item.name,8);
  const matchingBooks=relatedChatItems([...RAM_BOOKS],query,book=>book.title,12);
  const tools=originalPlayTools(petActionAppearance(pet,'play').form);
  return {
    backpack:supplies.map(itemRow),
    shopMatches:relevant.map(itemRow),
    books:[...new Set([...matchingBooks,...RAM_BOOKS.slice(0,4)])].map(({id,title})=>({id,title})),
    bookCount:RAM_BOOKS.length,
    booksAvailable,
    lastBook:pet.reading?.lastBook,
    actions:['翻书','摸摸','休息','叫醒','专注计时'],
    toyActions:tools.filter(({item})=>item.freeToUse||pet.inventory[item.id]>0).map(({sourceId,name})=>({id:sourceId,name})),
    magicBoxLearned:learned(pet,'magic'),
    spells:ELEMENT_SKILLS.map(({id,name})=>({id,name,learned:learnedElementSkill(pet,id)})),
  };
}

export function chatItemAction(item:PetItem):Action{
  if(item.category==='food')return 'feed';
  if(item.category==='drink')return 'drink';
  if(item.category==='clean')return 'wash';
  return 'use';
}

export function directChatAction(message:string):ChatAction|undefined{
  const request=message.normalize('NFKC').trim()
    .replace(/[。！!？?，,\s]+$/u,'')
    .replace(/(?:好不好|可以吗|吧|呀|好吗|嘛)$/u,'')
    .replace(/^(?:拉姆[，,\s]*)?(?:请)?(?:你)?(?:能不能|可不可以|能|可以)?(?:自己)?(?:给我|帮我)?\s*/u,'');
  if(/^(?:变(?:个|一个)?魔术|变成(?:个|一个)?(?:魔术)?盒子)(?:看看|给我看)?$/u.test(request))return {kind:'magic-box'};
  if(/^(?:变|施展|表演|来)(?:个|一个|点)?魔法(?:看看|给我看)?$/u.test(request))return {kind:'spell'};
  if(/^(?:去)?(?:读|阅读|看|翻)(?:一)?(?:会儿|点|本)?(?:书|书籍)$/u.test(request))return {kind:'read'};
  if(/^(?:去)?(?:拿(?:一点|点)?吃的(?:来吃)?|吃(?:一)?(?:点|些)(?:东西|食物))$/u.test(request))return {kind:'eat'};
  const item=ITEMS.find(entry=>request.endsWith(entry.name));
  if(item&&/^(?:去)?(?:吃|喝|用|玩)(?:一点|一份|一个|一块|一瓶|点)?$/u.test(request.slice(0,-item.name.length)))
    return {kind:'use-item',itemId:item.id};
}

export function canRunChatAction(action:ChatAction,text:string){
  if(/^(?:假如|例如|比如|如果|要是|假设)|(?:上次|昨天|以前|刚才).*(?:了|过|吗|没)|(?:吃过|喝过|读过)|^你(?:会|能)(?:吃|喝|读|变|施展|用|玩).*(?:是什么|怎么|哪些|多少|几种|吗[？?]?$)/u.test(text))return false;
  if(action.kind!=='remind'&&/(?:不要|别)(?:再)?(?:吃|喝|用|玩|变|表演|读|看|打开|计时|专注|休息|睡|醒|摸|画|涂鸦|逗|刷)/u.test(text))return false;
  switch(action.kind){
    case 'use-item': {
      const category=getItem(action.itemId)?.category;
      if(category==='food')return /吃|喂/u.test(text);
      if(category==='drink')return /喝|喂/u.test(text);
      if(category==='clean')return /洗|清洁|刷牙|用/u.test(text);
      if(category==='medicine')return /喝|喂|用|服药/u.test(text);
      return /玩|用|踢|吹泡泡|画画|涂鸦|逗逗|刷/u.test(text);
    }
    case 'eat': return /(?:吃|喂)/u.test(text);
    case 'read':case 'open-book':return /(?:读|阅读|看|翻|打开|书架)/u.test(text);
    case 'magic-box':case 'spell':return /(?:变|施展|表演|放|来|演示).*(?:魔术|魔法|法术|盒|火|水|木)/u.test(text);
    case 'focus':return /(?:计时|专注|倒计时|番茄钟)/u.test(text)&&!/(?:还有|剩下|剩余|还剩|进行到)/u.test(text);
    case 'remind':return /(?:提醒|叫我|喊我|通知我)/u.test(text)&&/\d|[一二两三四五六七八九十半]点|[一二两三四五六七八九十半](?:个?小时|分钟)|明早|明晚|中午|今晚/u.test(text);
    case 'cancel-reminder':return /(?:取消|删|不用|不必).*(?:提醒|那条|那件事)/u.test(text);
    case 'pet':return /(?:摸|摸头|摸摸)/u.test(text);
    case 'rest':return /(?:休息|睡|歇)/u.test(text);
    case 'wake':return /(?:醒|起床)/u.test(text);
  }
}

export function parseChatAction(value:unknown,now=Date.now()):ChatAction|undefined{
  if(!value||typeof value!=='object')return;
  const {kind,itemId,bookId,skillId,minutes,afterMinutes,when,text,id}=value as Record<string,unknown>;
  switch(kind){
    case 'use-item':
      // Keep source IDs for toys with variants, including the four drawing animations.
      if(typeof itemId==='string'&&getItem(itemId))return {kind,itemId};
      return;
    case 'read':
    case 'open-book': {
      if(kind==='read'&&bookId===undefined)return {kind};
      const book=ramBook(bookId);
      if(book)return {kind,bookId:book.id};
      return;
    }
    case 'spell':
      if(skillId===undefined)return {kind};
      if(typeof skillId==='string'&&elementSkillById(skillId))return {kind,skillId};
      return;
    case 'magic-box':
    case 'eat':
    case 'pet':
    case 'rest':
    case 'wake':
      return {kind};
    case 'focus':
      if(minutes===undefined)return {kind};
      if(typeof minutes==='number'&&Number.isInteger(minutes)&&minutes>=1&&minutes<=240)return {kind,minutes};
      return;
    case 'remind': {
      if(typeof text!=='string')return;
      const summary=chatText(text,80);
      const at=typeof afterMinutes==='number'&&Number.isInteger(afterMinutes)
        ?now+afterMinutes*60000
        :typeof when==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)?$/.test(when)
          ?Date.parse(when):NaN;
      if(summary&&at>now&&at-now<=366*86400000)return {kind,text:summary,at};
      return;
    }
    case 'cancel-reminder':
      if(typeof id==='string'&&/^[0-9a-z-]{1,60}$/.test(id))return {kind,id};
  }
}

export function expressesChatJoy(text:string):boolean{
  return text.split(/[，,。！？!?；;]/).some(clause=>
    !/不|没|如果|要是|假装|原来|之前/.test(clause)&&
    !/^(?:你|他|她|它|主人).{0,8}(?:开心|高兴)/u.test(clause)&&
    /(?:真的|真|好|很|太|特别)(?:开心|高兴)|(?:开心|高兴)(?:极了|坏了)/.test(clause));
}

export function chatReaction(reaction:unknown,text:string,mood:CompanionMood['id']):ChatReaction|undefined{
  if(reaction==='look-around'||reaction==='waving')return reaction;
  if(reaction==='mood-joy')return (mood==='peaceful'||mood==='cheerful')&&expressesChatJoy(text)?reaction:undefined;
  if(reaction==='mood-grumpy')return mood==='downcast'?reaction:undefined;
  if(reaction==='mood-dozy')return mood==='sleepy'||mood==='drowsy'?reaction:undefined;
  if(reaction==='mood-content')return mood==='peaceful'||mood==='cheerful'?reaction:undefined;
}

export function chatHappinessGain(pet:GameState,mood:CompanionMood['id'],text:string,lastRewardAt:number,now=Date.now(),reaction?:ChatReaction){
  if(pet.sleeping||pet.activity||pet.outing||pet.stats.energy<45||
     (mood!=='peaceful'&&mood!=='cheerful')||now-lastRewardAt<60_000)return 0;
  const points=expressesChatJoy(text)?2:reaction==='mood-content'?1:0;
  return Math.min(points,100-pet.stats.happiness);
}
