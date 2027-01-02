import type {CompanionEvent} from './companion-memory'
import type {PetStats} from './game'
import type {CareGain} from './care-feedback'
import {STATUS_FIELDS} from './pet-status'

// Only observations from the running client enter these fields. Never parse
// numbers from chat, old prose (which includes abandoned rounds), or model output.
export type BubbleRound={type:'bubbles';count:number;gold:number;score:number;combo:number;seconds:30}
export type DesktopActivity=BubbleRound
  | {type:'walk';places:number}
  | {type:'butterfly';perch:'leaf'|'body'}
export type ActivityData=DesktopActivity
  | {type:'focus';seconds:number;plannedMinutes:number;completed:boolean}
  | {type:'restaurant';coins:number}
  | {type:'room-game';score:number;coins:number}
  | {type:'course';course:string}
  | {type:'item';itemId:string;gains:Partial<PetStats>}
  | {type:'outfit';outfitId:string|null}

const whole=(n:unknown,max:number,min=0):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9-]{1,64}$/i.test(value)

export function itemExperience(itemId:string,gains:CareGain[]):ActivityData{
  return {type:'item',itemId,gains:Object.fromEntries(gains.filter(g=>g.amount!==undefined).map(g=>[g.key,g.amount]))}
}

/** Check event and payload together. Reconstruct the allowed fields on import. */
export function parseActivity(kind:string,raw:unknown):ActivityData|undefined{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return
  const {type,count,gold,score,combo,seconds,places,perch,plannedMinutes,completed,coins,course,itemId,gains,outfitId}=raw as Record<string,unknown>
  switch(type){
    case 'bubbles':
      if(kind==='game'&&seconds===30&&whole(count,120)&&whole(gold,count)&&score===count+2*gold&&whole(combo,count,count?1:0))
        return {type,count,gold,score,combo,seconds}
      break
    case 'walk':
      if(kind==='play'&&whole(places,1e6,1))return {type,places}
      break
    case 'butterfly':
      if(kind==='play'&&(perch==='leaf'||perch==='body'))return {type,perch}
      break
    case 'focus':
      if(kind==='focus-timer'&&whole(plannedMinutes,240,1)&&whole(seconds,plannedMinutes*60,1)&&
        typeof completed==='boolean'&&(!completed||seconds===plannedMinutes*60))return {type,seconds,plannedMinutes,completed}
      break
    case 'restaurant':
      if(kind==='job-complete'&&whole(coins,1e9))return {type,coins}
      break
    case 'room-game':
      if(kind==='game'&&whole(score,10,1)&&whole(coins,1e9))return {type,score,coins}
      break
    case 'course':
      if(kind==='course-complete'&&typeof course==='string'&&/^[a-z-]{1,30}$/.test(course))return {type,course}
      break
    case 'item':
      if(['feed','drink','wash','use','play-original'].includes(kind)&&validId(itemId)&&gains&&typeof gains==='object'&&!Array.isArray(gains)){
        const actual:Partial<PetStats>={}
        for(const [key] of STATUS_FIELDS){
          const amount=(gains as Record<string,unknown>)[key]
          if(whole(amount,100,1))actual[key]=amount
        }
        return {type,itemId,gains:actual}
      }
      break
    case 'outfit':
      if(kind==='dress'&&(outfitId===null||validId(outfitId)))return {type,outfitId}
  }
}

export function desktopExperience(activity:DesktopActivity){
  switch(activity.type){
    case 'walk':return {kind:'play',activity,detail:'我们在桌面散步，走到了 '+activity.places+' 个地方。'}
    case 'butterfly':return {kind:'play',activity,detail:activity.perch==='leaf'
      ?'我把网收好，小蝴蝶停在我的叶尖上，我连叶子都不敢晃啦。'
      :'我挥着网没追上，小蝴蝶却自己落在我身上了。'}
    case 'bubbles':{
      const {count,gold,score,combo}=activity
      const catches=count?'抓到了 '+count+' 个'+(gold?'，其中 '+gold+' 个是金泡泡':''):'这次一个也没抓到'
      return {kind:'game',activity,detail:'我们玩了 30 秒抓泡泡，'+catches+'，得了 '+score+' 分'+(combo>1?'，最高 '+combo+' 连击':'')+'。'}
    }
  }
}

type RoundEvent=CompanionEvent&{activity:BubbleRound}
export const bubbleRounds=(events:CompanionEvent[],now:number)=>events.filter(
  (e):e is RoundEvent=>e.at<=now&&e.kind==='game'&&e.activity?.type==='bubbles'
)

// Keep the observations behind the records, not a separate, undeletable total.
export function bubbleHistory(events:CompanionEvent[],now=Date.now()){
  const rounds=bubbleRounds(events,now)
  const latest=rounds.at(-1)
  if(!latest)return
  const previous=rounds.at(-2)
  const best=(field:'count'|'score'|'combo')=>rounds.reduce((a,b)=>a.activity[field]>b.activity[field]?a:b)
  const most=best('count'),high=best('score'),longest=best('combo')
  const change=previous?latest.activity.count-previous.activity.count:undefined
  const priorBest=previous&&rounds.slice(0,-1).reduce((a,b)=>a.activity.count>b.activity.count?a:b)
  const record=!!priorBest&&priorBest.activity.count<latest.activity.count
  return {latest,previous,most,high,longest,priorBest,change,record}
}
export type BubbleHistory=ReturnType<typeof bubbleHistory>

// A query-time view of today's surviving receipts. No chat transcripts,
// additional storage keys or notification timers.
export function activityToday(events:CompanionEvent[],now:number){
  const day=new Date(now).toDateString()
  const totals={bubbleRounds:0,caught:0,gold:0,walkStops:0,perches:0,focusMinutes:0,
    courses:0,restaurantCoins:0,roomGames:0,gameCoins:0,itemsUsed:0,outfitChanges:0}
  const seen=new Set<string>()
  for(const {id,at,activity:a} of events){
    if(!a||at>now||new Date(at).toDateString()!==day||seen.has(id))continue
    seen.add(id)
    switch(a.type){
      case 'bubbles':totals.bubbleRounds++;totals.caught+=a.count;totals.gold+=a.gold;break
      case 'walk':totals.walkStops+=a.places;break
      case 'butterfly':totals.perches++;break
      case 'focus':if(a.completed)totals.focusMinutes+=a.seconds/60;break
      case 'course':totals.courses++;break
      case 'restaurant':totals.restaurantCoins+=a.coins;break
      case 'room-game':totals.roomGames++;totals.gameCoins+=a.coins;break
      case 'item':totals.itemsUsed++;break
      case 'outfit':totals.outfitChanges++;break
    }
  }
  return totals
}

export function keepActivityRecords(events:CompanionEvent[],limit:number,now:number){
  if(events.length<=limit)return events
  const h=bubbleHistory(events,now)
  if(!h)return events.slice(-limit)
  const keep=new Set<CompanionEvent|undefined>([h.latest,h.previous,h.most,h.high,h.longest,h.priorBest])
  keep.delete(undefined)
  for(let i=events.length-1;i>=0&&keep.size<limit;i--)keep.add(events[i])
  return events.filter(event=>keep.has(event))
}
