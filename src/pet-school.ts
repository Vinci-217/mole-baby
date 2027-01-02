import {getStage,type GameState} from './game'
import {ELEMENT_TYPES,elementSkillById} from './element-skills'
import {reconcileCourseRewards} from './course-rewards'
import {ACTIVITY_REQUIREMENTS,RESTAURANT_REQUIREMENTS,RESTAURANT_ENERGY_COST,unmetNeedReason} from './pet-status'
import {JOB_BEANS_PER_SECOND} from './economy'

const COURSE_DEFINITIONS=[
 {id:'language',name:'语言课',skill:'说中文',minutes:3,lessons:1,requires:null,icon:'language'},
 {id:'english',name:'英文课',skill:'英文问候',minutes:3,lessons:1,requires:'language',icon:'english'},
 {id:'magic',name:'魔法入门课',skill:'魔术盒变身',minutes:3,lessons:1,requires:null,icon:'magic'},
 {id:'drawing',name:'涂鸦课',skill:'彩色涂鸦',minutes:3,lessons:1,requires:null,icon:'drawing'},
 {id:'element-fire',name:'火系变身课',skill:'火系变身',minutes:3,lessons:1,requires:'magic',icon:'fire'},
 {id:'element-water',name:'水系变身课',skill:'水系变身',minutes:3,lessons:1,requires:'magic',icon:'water'},
 {id:'element-wood',name:'木系变身课',skill:'木系变身',minutes:3,lessons:1,requires:'magic',icon:'wood'},
 {id:'wind',name:'旋风术',skill:'旋风术',minutes:3,lessons:1,requires:'magic',icon:'wind'},
 {id:'fire',name:'流火术',skill:'流火术',minutes:3,lessons:1,requires:'magic',icon:'fire'},
 {id:'ice',name:'寒冰术',skill:'寒冰术',minutes:3,lessons:1,requires:'magic',icon:'ice'},
 {id:'meteor',name:'陨石术',skill:'陨石术',minutes:3,lessons:1,requires:'magic',icon:'meteor'},
] as const
export type CourseId=typeof COURSE_DEFINITIONS[number]['id']
export const COURSES=COURSE_DEFINITIONS.map(course=>({...course,minStage:course.id.startsWith('element-')?4:1,legacy:['wind','fire','ice','meteor'].includes(course.id)}))
export const courseIcon=(id:unknown)=>{const c=courseById(id);return id==='drawing'?'./assets/original/uploaded-actions/junior-tuya1/poster.png':c?.id.startsWith('element-')?`./assets/original/element-skills/icons/${c.icon}.png`:`./assets/generated/school/icons/${c?.icon??'language'}.png`}
export interface Education {lessons:Partial<Record<CourseId,number>>;graduated:Partial<Record<CourseId,number>>}
export interface PetActivity {id:string;kind:'course'|'restaurant';course?:CourseId;startedAt:number;endsAt:number;continuous?:boolean;paidCoins?:number}
export const JOB_MS=120_000,JOB_PAY=JOB_MS/1000*JOB_BEANS_PER_SECOND
export const COURSE_MS=180_000
export const courseById=(id:unknown)=>COURSES.find(c=>c.id===id)
export const learned=(pet:Pick<GameState,'education'>,id:CourseId)=>Boolean(pet.education?.graduated[id])
export const hasLearnedMagic=(pet:Pick<GameState,'education'>)=>learned(pet,'magic')||ELEMENT_TYPES.some(type=>learned(pet,`element-${type.id}`))
export const isSchoolAction=(action:string)=>Boolean(elementSkillById(action.replace(/^element-/,'')))&&action.startsWith('element-')||action==='school-language'||action==='school-english'||action==='school-magic'||action==='restaurant'||action==='skill-language'||action==='skill-english'||action==='skill-magic'||['wind','fire','ice','meteor'].some(id=>action===`skill-${id}`)
export function petSpeech(pet:Pick<GameState,'education'>|null,text:string){return pet&&!learned(pet,'language')?'bibo～ bibobibo！':text}
export function normalizeEducation(value:unknown,now:number):Education|undefined{
 if(!value||typeof value!=='object')return
 const raw=value as Partial<Education>,out:Education={lessons:{},graduated:{}}
 for(const c of COURSES){
  // Old versions required three/six sessions. One completed session now
  // graduates; retain valid old progress and its certificate timestamp.
  const n=raw.lessons?.[c.id],limit=c.id.startsWith('element-')?6:3
  if(Number.isInteger(n)&&n!>=0&&n!<=limit&&(!c.requires||learned({education:out},c.requires)))out.lessons[c.id]=Math.min(n!,c.lessons)
  const at=raw.graduated?.[c.id]
  if(out.lessons[c.id]===c.lessons)out.graduated[c.id]=Number.isSafeInteger(at)&&at!>0&&at!<=now?at!:now
 }
 return out
}
export function normalizeActivity(value:unknown,pet:Pick<GameState,'createdAt'|'education'|'growth'|'evolution'>,now:number):PetActivity|undefined{
 if(!value||typeof value!=='object')return
 const a=value as PetActivity,c=courseById(a.course)
 if(a.kind!=='course'&&a.kind!=='restaurant'||!Number.isSafeInteger(a.startedAt)||!Number.isSafeInteger(a.endsAt)||a.startedAt<pet.createdAt||a.startedAt>now||a.id!==`${pet.createdAt}:${a.startedAt}`)return
 const duration=a.kind==='restaurant'?JOB_MS:c?c.minutes*60_000:0
 const oldDuration=a.kind==='course'&&c?(c.id==='language'?120_000:c.id==='english'||c.id==='magic'?180_000:240_000):duration
 if(!duration||![duration,oldDuration].includes(a.endsAt-a.startedAt)||a.kind==='course'&&(!c||learned(pet,c.id)||getStage(pet.growth,pet.evolution)<c.minStage||c.requires&&!learned(pet,c.requires)))return
 // Honor a lesson already due under the old rules. Ongoing lessons retain
 // their elapsed time and adopt the new three-minute deadline.
 const endsAt=a.kind==='course'&&a.endsAt>now?a.startedAt+COURSE_MS:a.endsAt
 return {id:a.id,kind:a.kind,...(a.kind==='course'?{course:c!.id}:{}),startedAt:a.startedAt,endsAt}
}
export function activityBlockReason(pet:GameState,kind:'course'|'restaurant',id?:CourseId):string|null{
 const c=courseById(id)
 if(pet.activity)return '我还在忙这一场呢，等我做完再开始呀！'
 if(pet.sleeping)return '唔……我睡着啦，轻轻叫醒我，我就能来啦。'
 if(pet.outing)return '我还在外面呢，先叫我回来呀！'
 if(getStage(pet.growth,pet.evolution)<1)return '我还是小种子呀！长到初级，就能上课和打工啦。'
 if(kind==='course'){
  if(!c)return '帮我选一门课吧，今天学什么好呢？'
  if(learned(pet,c.id))return '我已经学完这门课啦，要看看我的本领吗？'
  if(c.requires&&!learned(pet,c.requires))return `让我先学完${courseById(c.requires)!.name}，就能来啦！`
  if(getStage(pet.growth,pet.evolution)<c.minStage)return '等我长到第五阶段，变成神力拉姆，就能学三系变身啦！'
 }
 return unmetNeedReason(pet.stats,kind==='restaurant'?RESTAURANT_REQUIREMENTS:ACTIVITY_REQUIREMENTS)
}
export function beginActivity(pet:GameState,kind:'course'|'restaurant',id?:CourseId,now=Date.now()){
 const c=courseById(id)
 const fail=(message:string)=>({state:pet,ok:false,message})
 const reason=activityBlockReason(pet,kind,id);if(reason)return fail(reason)
 if(!Number.isSafeInteger(now)||now<pet.lastTick)return fail('时间暂时不正确，请稍后再试。')
 const activity:PetActivity={id:`${pet.createdAt}:${now}`,kind,...(kind==='course'?{course:c!.id}:{continuous:true,paidCoins:0}),startedAt:now,endsAt:now+(kind==='restaurant'?JOB_MS:c!.minutes*60_000)}
 return {state:{...pet,activity,stats:{...pet.stats,energy:pet.stats.energy-(kind==='restaurant'?RESTAURANT_ENERGY_COST:5)}},ok:true,message:kind==='restaurant'?'围裙系好啦，我去餐厅送餐咯！':`我要上${c!.name}啦，一点一点学给你看！`}
}
/** A persisted single activity settles once, even after reopening the app. */
export function settleActivity(pet:GameState,now:number):GameState{
 const a=pet.activity;if(!a)return pet
 if(a.kind==='restaurant'&&a.continuous){
  if(!Number.isFinite(now)||now<a.startedAt)return pet;
  const earned=Math.min(1e9,Math.floor((now-a.startedAt)*JOB_PAY/JOB_MS)),paid=a.paidCoins??0;
  if(earned<=paid)return pet;
  return {...pet,coins:Math.min(1e9,pet.coins+earned-paid),activity:{...a,paidCoins:earned}};
 }
 if(now<a.endsAt)return pet
 const next={...pet};delete next.activity
 if(a.kind==='restaurant')return {...next,coins:Math.min(1e9,next.coins+JOB_PAY),stats:{...next.stats,happiness:Math.min(100,next.stats.happiness+5)}}
 const c=courseById(a.course);if(!c)return next
 const education:Education={lessons:{...pet.education?.lessons},graduated:{...pet.education?.graduated}}
 education.lessons[c.id]=Math.min(c.lessons,(education.lessons[c.id]??0)+1)
 if(education.lessons[c.id]===c.lessons)education.graduated[c.id]=a.endsAt
 return reconcileCourseRewards({...next,education})
}
export function activityAction(a?:PetActivity){return !a?null:a.kind==='restaurant'?'restaurant':a.course==='language'?'school-language':a.course==='english'?'school-english':'school-magic'}
export const activityName=(a:PetActivity)=>a.kind==='restaurant'?'餐厅打工':courseById(a.course)?.name??'上课'
/** Arrange original body poses around the newly drawn prop keyframes. */
export function schoolBody(action:string,elapsed:number){
 if(action==='restaurant'){const t=elapsed%3000;return {action:t<1100?'walk-right':t<2200?'idle':'walk-left',elapsed:t<1100?t:t<2200?t-1100:t-2200}}
 if(action.startsWith('school-'))return {action:'focus',elapsed}
 return elapsed<600?{action:'look-around',elapsed}:elapsed<1700?{action:'waving',elapsed:elapsed-600}:{action:'idle',elapsed:elapsed-1700}
}
export function cancelActivity(pet:GameState){const next={...pet};delete next.activity;return next}
/** Only call for a currently present session; reopening still drops work. */
export function finishRestaurantWork(pet:GameState,now=Date.now()){
 return cancelActivity(pet.activity?.kind==='restaurant'?settleActivity(pet,now):pet);
}
