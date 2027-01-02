import {journalPage,type HarnessContext} from './companion-harness';
import type {GameState} from './game';

export const DIARY_ID='original-160410';
export const DIARY_MODES={daily:'每天',weekly:'每周',random:'随机',off:'关闭'} as const;
export type DiaryMode=keyof typeof DIARY_MODES;
export type PageDraft={
  title:string;text:string;tone:'pink'|'green'|'blue'|'yellow';mood:number;notes:string[];
};
export type DiaryChange=
  | {kind:'save';draft:PageDraft;at?:number}
  | {kind:'delete';at:number}
  | {kind:'lock';at?:number};
export type DiaryEntry=PageDraft&{at:number;author:'mole'|'ram';name:string;locked?:boolean};
export type RamDiary={mode:DiaryMode;nextAt:number;lastRamAt?:number;entries:DiaryEntry[];locked?:boolean};
export const DIARY_LIMIT=500;
export const PAGE_LENGTH=300;
export const TITLE_LENGTH=16;
export const NOTE_LENGTH=16;

function shortLine(value:unknown,limit:number){
  if(typeof value!=='string')return '';
  return Array.from(value.trim().replace(/\s+/gu,' ')).slice(0,limit).join('');
}
// Older pages only have a body. Keep their signatures and dates and derive
// the same directory title that an untitled new page would receive.
function pageFields(page:Partial<PageDraft>,text:string):PageDraft{
  const title=shortLine(page.title,TITLE_LENGTH)||shortLine(text.split(/[。！？\r\n]/u,1)[0]||text,TITLE_LENGTH);
  const tone=page.tone==='green'||page.tone==='blue'||page.tone==='yellow'?page.tone:'pink';
  const mood=page.mood===1||page.mood===2||page.mood===3?page.mood:0;
  const notes=Array.isArray(page.notes)?page.notes:[];
  return {title,text,tone,mood,notes:Array.from({length:4},(_,i)=>shortLine(notes[i],NOTE_LENGTH))};
}
const blankBook=():RamDiary=>({mode:'random',nextAt:0,entries:[]});
const validTime=(at:number)=>Number.isSafeInteger(at)&&at>0&&at<=8.64e15;

export function normalizeDiary(raw:unknown):RamDiary|undefined {
  if(!raw||typeof raw!=='object')return;
  const value=raw as RamDiary;
  if(typeof value.mode!=='string'||!Object.hasOwn(DIARY_MODES,value.mode)||!Array.isArray(value.entries))return;
  const entries:DiaryEntry[]=[],seen=new Set<number>();
  for(const row of value.entries){
    if(!row||!validTime(row.at)||seen.has(row.at)||
       (row.author!=='mole'&&row.author!=='ram')||typeof row.name!=='string'||!row.name.trim()||
       typeof row.text!=='string'||!row.text.trim())continue;
    seen.add(row.at);
    entries.push({at:row.at,author:row.author,name:row.name.slice(0,32),
      ...pageFields(row,row.text.slice(0,PAGE_LENGTH)),...(row.locked===true?{locked:true}:{})});
    if(entries.length===DIARY_LIMIT)break;
  }
  entries.sort((a,b)=>b.at-a.at);
  const nextAt=validTime(value.nextAt)?value.nextAt:0;
  const lastRamAt=Math.max(value.lastRamAt&&validTime(value.lastRamAt)?value.lastRamAt:0,entries.find(e=>e.author==='ram')?.at??0);
  return {entries,mode:value.mode,nextAt,...(lastRamAt?{lastRamAt}:{}),...(value.locked===true?{locked:true}:{})};
}
function nextDate(mode:DiaryMode,now:number){
  if(mode==='off'||mode==='random')return 0;
  const date=new Date(now);
  date.setDate(date.getDate()+(mode==='weekly'?7:1));
  return date.setHours(0,0,0,0);
}
export function changeDiaryMode(pet:GameState,mode:DiaryMode,now=Date.now()):GameState{
  const diary=pet.diary??blankBook();
  return {...pet,diary:{...diary,mode,nextAt:nextDate(mode,now)}};
}
function appendPage(pet:GameState,diary:RamDiary,author:DiaryEntry['author'],fields:PageDraft,now:number):GameState{
  const at=Math.max(now,(diary.entries[0]?.at??0)+1);
  if(diary.entries.length>=DIARY_LIMIT||!validTime(at))return pet;
  const entry={...fields,at,author,name:author==='ram'?pet.name:'小摩尔'};
  return {...pet,diary:{...diary,entries:[entry,...diary.entries]}};
}
function toggleLock<T extends {locked?:boolean}>(record:T){
  const next={...record};
  if(next.locked)delete next.locked;
  else next.locked=true;
  return next;
}
// User changes cannot supply an author, replace a signature, or advance the
// automatic writing schedule. A missing edit target must never create a page.
export function updateDiary(pet:GameState,change:DiaryChange,now=Date.now()):GameState{
  const diary=pet.diary??blankBook();
  if(change.kind==='lock'&&change.at===undefined)return {...pet,diary:toggleLock(diary)};
  if(diary.locked)return pet;
  const entry=diary.entries.find(page=>page.at===change.at);
  if(change.at!==undefined&&!entry)return pet;
  if(entry?.locked&&change.kind!=='lock')return pet;
  if(change.kind==='lock'){
    return {...pet,diary:{...diary,entries:diary.entries.map(row=>row===entry?toggleLock(row):row)}};
  }
  if(change.kind==='delete'){
    return {...pet,diary:{...diary,entries:diary.entries.filter(row=>row!==entry)}};
  }
  const text=change.draft.text.trim();
  if(!text||text.length>PAGE_LENGTH||entry?.author==='ram')return pet;
  const fields=pageFields(change.draft,text);
  if(!entry)return appendPage(pet,diary,'mole',fields,now);
  if(entry.text===fields.text&&entry.title===fields.title&&entry.tone===fields.tone&&
    entry.mood===fields.mood&&fields.notes.every((note,i)=>entry.notes[i]===note))return pet;
  return {...pet,diary:{...diary,entries:diary.entries.map(row=>row===entry?{...entry,...fields}:row)}};
}
// Keep the last automatic timestamp even if its page is deleted, the settings
// change, or the diary furniture moves. Human authors do not use this quota.
export function settleDiary(pet:GameState,now:number,context:HarnessContext):GameState{
  const diary=pet.diary??blankBook();
  if(pet.sleeping||pet.outing||pet.activity||diary.mode==='off'||diary.entries.length>=DIARY_LIMIT)return pet;
  const random=diary.mode==='random';
  const last=diary.lastRamAt??diary.entries.find(e=>e.author==='ram')?.at??0;
  if(last>=new Date(now).setHours(0,0,0,0)||(!random&&diary.nextAt>now))return pet;
  const page=journalPage(pet,context,now,last,random);
  if(!page)return pet;
  const fields=pageFields(page,page.text.slice(0,PAGE_LENGTH));
  return appendPage(pet,{...diary,lastRamAt:now,nextAt:nextDate(diary.mode,now)},'ram',fields,now);
}
