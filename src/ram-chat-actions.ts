import {getItem,inventoryItems,SHOP_ITEMS,type PetItem} from './catalog';
import type {CompanionMood} from './companion-memory';
import {ELEMENT_SKILLS,elementSkillById,learnedElementSkill} from './element-skills';
import {getStage,type Action,type GameState} from './game';
import {learned} from './pet-school';
import {originalPlayTools} from './pet-original-actions';
import {RAM_BOOKS,ramBook,type RamBookId} from './reading-books';
import {chatText} from './ram-chat-memory';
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

export function chatAssetContext(pet:GameState,booksAvailable:boolean){
  const stage=getStage(pet.growth,pet.evolution);
  const supplies=inventoryItems(pet.inventory).filter(item=>pet.inventory[item.id]>0);
  const itemRow=(item:PetItem)=>({id:item.id,name:item.name,category:item.careCategory??item.category,count:pet.inventory[item.id]??0,usable:stage>=item.minStage&&(item.id!=='drawing-kit'||learned(pet,'drawing'))});
  const tools=originalPlayTools(petActionAppearance(pet,'play').form);
  return {
    backpack:supplies.map(itemRow),
    shop:Object.fromEntries(SHOP_ITEMS.map(item=>[item.id,item.name])),
    books:RAM_BOOKS.map(({id,title})=>({id,title})),
    bookCount:RAM_BOOKS.length,
    booksAvailable,
    lastBook:pet.reading?.lastBook,
    actions:['翻书','摸摸','休息','叫醒','专注计时'],
    toyActions:tools.filter(({item})=>(item.id!=='drawing-kit'||learned(pet,'drawing'))&&(item.freeToUse||pet.inventory[item.id]>0)).map(({sourceId,name})=>({id:sourceId,name})),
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

export function chatReaction(reaction:unknown,mood:CompanionMood['id']):ChatReaction|undefined{
  if(reaction==='look-around'||reaction==='waving')return reaction;
  if(reaction==='mood-joy')return (mood==='peaceful'||mood==='cheerful')?reaction:undefined;
  if(reaction==='mood-grumpy')return mood==='downcast'?reaction:undefined;
  if(reaction==='mood-dozy')return mood==='sleepy'||mood==='drowsy'?reaction:undefined;
  if(reaction==='mood-content')return mood==='peaceful'||mood==='cheerful'?reaction:undefined;
}

export function chatHappinessGain(pet:GameState,mood:CompanionMood['id'],lastRewardAt:number,now=Date.now(),reaction?:ChatReaction){
  if(pet.sleeping||pet.activity||pet.outing||pet.stats.energy<45||
     (mood!=='peaceful'&&mood!=='cheerful')||now-lastRewardAt<60_000)return 0;
  const points=reaction==='mood-joy'?2:reaction==='mood-content'?1:0;
  return Math.min(points,100-pet.stats.happiness);
}
