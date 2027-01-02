import {describe,it,expect} from 'vitest'
import {createPet} from './game'
import {createMemory,recordEvent,parseMemory,forgetEvent,clearMemory,MEMORY_LIMITS} from './companion-memory'
import {activityToday,bubbleHistory,bubbleRounds,desktopExperience,itemExperience,parseActivity} from './companion-activities'
import {getPetHabits} from './companion-instinct'
import {presenceCandidates} from './companion-presence'
import {journalPage} from './companion-harness'
import {todaysTimers} from './companion-moments'
import {emptyChat} from './ram-chat-memory'
import {prepareChatTurn} from './ram-chat'
import {petBackupText,restorePetBackup} from './pet-backup'

const now=+new Date(2026,9,4,14),start=now-3600000
const pet=createPet('小蓝','blue',now-86400000)
const memory=createMemory(pet),journal=emptyChat(pet.createdAt)
const round=(at:number,count:number,gold=0,combo=count)=>({
  ...desktopExperience({type:'bubbles',count,gold,score:count+gold*2,combo,seconds:30}),at
})
const first=recordEvent(memory,round(start,7,3,5))
const twice=recordEvent(first,round(start+31000,9,0,2))

describe('shared activity memory',()=>{
  it('keeps consecutive tied games, rejects duplicate commits and treats zero as a real result',()=>{
    const tied=recordEvent(first,round(start+31000,7,3,5))
    expect(recordEvent(tied,round(start+31000,7,3,5))).toBe(tied)
    expect(bubbleHistory(tied.events,now)).toMatchObject({record:false,change:0})
    const zero=recordEvent(tied,round(start+63000,0))
    expect(bubbleHistory(zero.events,now)).toMatchObject({change:-7,latest:{activity:{count:0}},most:{activity:{count:7}}})
    expect(forgetEvent(tied,tied.events[0].id).events).toHaveLength(1)
  })

  it('keeps the latest two and the observations behind each best across rollover, export and restore',()=>{
    let many=recordEvent(twice,round(start+62000,5,0,5))
    many=recordEvent(many,round(start+93000,6,0,3))
    for(let i=0;i<150;i++)many=recordEvent(many,{at:start+100000+i,kind:'feed',detail:'饼干'+i})
    expect(many.events).toHaveLength(MEMORY_LIMITS.events)
    const data=new Map<string,string>()
    const storage={getItem:(key:string)=>data.get(key)??null,setItem:(k:string,v:string)=>{data.set(k,v)},removeItem:(k:string)=>{data.delete(k)}}
    const restored=restorePetBackup(petBackupText(pet,many,storage),storage,now).memory
    const h=bubbleHistory(restored.events,now)!
    expect(h.latest.activity.count).toBe(6)
    expect(h.previous?.activity.count).toBe(5)
    expect(h.most.activity.count).toBe(9)
    expect(h.high.activity.score).toBe(13)
    expect(h.longest.activity.combo).toBe(5)
    expect(bubbleHistory(forgetEvent(restored,h.high.id).events,now)?.high.activity.score).toBe(9)
    expect(bubbleHistory(clearMemory(restored).events,now)).toBeUndefined()
    expect(bubbleHistory(parseMemory(many,{...pet,createdAt:42}).events,now)).toBeUndefined()
  })

  it('ignores future, untyped and malformed games, and never promotes an interrupted legacy line',()=>{
    const old=recordEvent(memory,{kind:'game',detail:'我们在桌面接到了 7 个泡泡，得了 9 分。',at:start})
    const saved=recordEvent(old,round(now+1,7))
    expect(bubbleHistory(saved.events,now)).toBeUndefined()
    expect(parseMemory(old,pet)).toEqual(old)
    const sample=round(start,3,1).activity
    for(const bad of [{seconds:15},{count:1.5},{gold:4},{gold:-1},{score:500},{combo:4},{combo:0},{count:Infinity}]){
      expect(parseActivity('game',{...sample,...bad})).toBeUndefined()
    }
    expect(parseActivity('game',{...sample,extra:'drop'})).toEqual(sample)
    expect(parseActivity('play',sample)).toBeUndefined()
    expect(bubbleRounds(twice.events,now)).toHaveLength(2)
  })

  it('uses the same exact results for chat comparison, a diary and a gentle presence line',()=>{
    expect(getPetHabits(twice,now).play).toMatchObject({name:'抓泡泡',count:2})
    const page=journalPage(pet,{memory:twice,journal},now,0,true)
    expect(page?.text).toMatch(/7 个泡泡.*9 个.*最多/)
    expect(journalPage(pet,{memory:twice,journal},now,now-1,true)).toBeUndefined()
    expect(presenceCandidates(pet,twice,now).find(x=>x.id==='memory-bubbles')?.text).toMatch(/9 个.*多了 2 个/)
    expect(presenceCandidates(pet,twice,now+86400000*3).some(x=>x.id==='memory-bubbles')).toBe(false)
  })

  it('offers chat specific evidence beyond the six most recent events without crossing pets',()=>{
    let mixed=twice
    for(let i=0;i<12;i++)mixed=recordEvent(mixed,{at:now-500+i,kind:'pet',detail:'摸摸'+i})
    const prepare=(text:string,owner=pet)=>prepareChatTurn(owner,mixed,journal,{kind:'message',text},true,now)
    const turn=prepare('还记得点泡泡吗？')
    expect(turn.recallSources.has('bubbleRecord')).toBe(true)
    expect(JSON.parse(turn.messages[1].content).bubbleRecord).toMatchObject({
      latest:{count:9,score:9},previous:{count:7,score:13},bestCount:9,highScore:13,bestCombo:5,change:2
    })
    expect(JSON.parse(prepare('你好').messages[1].content).bubbleRecord).toEqual(JSON.parse(turn.messages[1].content).bubbleRecord)
    expect(prepare('抓泡泡',{...pet,createdAt:12}).recallSources.has('bubbleRecord')).toBe(false)
  })

  it('summarizes only the current local day and only persisted, capped item gains',()=>{
    const item=itemExperience('180001',[{key:'hunger',label:'饱食',amount:3,image:'unused'}])
    const details=[
      {kind:'feed',activity:item},
      {kind:'dress',activity:{type:'outfit',outfitId:'original-1200038'}},
      {kind:'job-complete',activity:{type:'restaurant',coins:24}},
      {kind:'game',activity:{type:'room-game',coins:84,score:7}},
      {kind:'course-complete',activity:{type:'course',course:'drawing'}},
      {kind:'play',activity:{type:'walk',places:5}},
    ] as const
    let mixed=twice
    details.forEach((event,i)=>{mixed=recordEvent(mixed,{...event,at:now-20+i,detail:'活动'+i})})
    const rows=parseMemory(JSON.stringify(mixed),pet).events
    expect(rows[2].activity).toEqual({type:'item',itemId:'180001',gains:{hunger:3}})
    expect(activityToday([...rows,...rows],now)).toMatchObject({bubbleRounds:2,caught:16,gold:3,itemsUsed:1,
      courses:1,restaurantCoins:24,roomGames:1,gameCoins:84,walkStops:5,outfitChanges:1})
    expect(activityToday(rows,now+86400000)).toMatchObject({caught:0,courses:0,walkStops:0})
    const turn=prepareChatTurn(pet,mixed,journal,{kind:'message',text:'今天我们做了什么？'},true,now)
    expect(JSON.parse(turn.messages[1].content).todayRecorded).toMatchObject({bubbleRounds:2,caught:16,itemsUsed:1})
    expect(turn.recallSources.has('todayRecorded')).toBe(true)
  })

  it('treats butterfly perches as play, not a score, and counts only finished focus time',()=>{
    const played=recordEvent(twice,{...desktopExperience({type:'butterfly',perch:'leaf'}),at:now-10})
    expect(played.events.at(-1)).toMatchObject({kind:'play',activity:{perch:'leaf'}})
    expect(bubbleHistory(played.events,now)?.latest.activity.count).toBe(9)
    const timed=recordEvent(played,{kind:'focus-timer',detail:'看书',at:now-1,
      activity:{type:'focus',completed:true,plannedMinutes:3,seconds:180}})
    const canceled=recordEvent(timed,{kind:'focus-timer',detail:'看书',at:now,
      activity:{type:'focus',completed:false,plannedMinutes:3,seconds:15}})
    expect(todaysTimers(parseMemory(canceled,pet),now)).toEqual({count:1,minutes:3})
  })
})
