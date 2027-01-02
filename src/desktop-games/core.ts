import type {RamForm} from '../original-actions'
import type {BubbleRound} from '../companion-activities'
import {stepRoomWalk,type RoomPoint} from '../room-walk'

export type Point = RoomPoint
export type Viewport = {width:number;height:number}
export const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
export const arc=(phase:number)=>4*phase*(1-phase)
export const blend=(a:number,b:number,t:number)=>a+(b-a)*t
export const bubbleSeconds=30
export const contactAt=.83
export const burstTime=.49
export const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t)}

// Offsets are measured from the existing model's 160 x 240 desktop anchor.
// The senior rotor stays clear of the butterfly; the other forms can perch.
export function motionFor(form:RamForm){
  switch(form){
    case 'junior':return {style:'hop',speed:165,reach:62,lift:31,crown:99,perch:1,period:.64}
    case 'middle':return {style:'leaf',speed:188,reach:85,lift:42,crown:90,perch:19,period:.67}
    case 'senior':return {style:'rotor',speed:213,reach:104,lift:55,crown:86,perch:0,period:.52}
    default:return {style:'glide',speed:220,reach:118,lift:63,crown:78,perch:0,period:.86}
  }
}
export type Motion=ReturnType<typeof motionFor>
export function contactPoint(m:Motion,pet:Point,side:number,size:Viewport){
  return {x:clamp(pet.x+80+(m.style==='leaf'?m.perch:side*m.perch),20,size.width-20),
    y:clamp(pet.y+m.crown,20,size.height-20)}
}


// Positions refer to the same 160 × 240 CSS-pixel pet as desktop-geometry.cjs.
// Its paint box is (30,71) to (130,179); the neutral foot is above the margin.
export function walkDestination(cursor:Point,screen:Viewport):Point {
  return {x:clamp(cursor.x-80,-30,screen.width-130),y:clamp(cursor.y-156,-71,screen.height-179)}
}

export class Walk {
  target:Point|null=null
  score=0
  pose='idle'
  movingTime=0
  landing=0
  speed=0
  constructor(public pet:Point,readonly motion=motionFor('middle')){}
  aim(cursor:Point,screen:Viewport){
    const point=walkDestination(cursor,screen)
    if(Math.hypot(this.pet.x-point.x,this.pet.y-point.y)<2){this.target=null;this.pose='idle';this.speed=0;return}
    this.target=point
    this.pose=point.x<this.pet.x?'walk-left':'walk-right'
  }
  step(dt:number){
    this.landing=Math.max(0,this.landing-dt)
    if(!this.target)return
    const distance=Math.hypot(this.target.x-this.pet.x,this.target.y-this.pet.y)
    this.speed=Math.min(this.motion.speed,this.speed+Math.min(dt,.1)*1080,Math.max(38,Math.sqrt(2*760*distance)))
    this.movingTime+=dt
    const result=stepRoomWalk(this.pet,this.target,dt*1000,this.speed)
    this.pet=result.point
    if(result.finished){this.score++;this.target=null;this.pose='idle';this.speed=0;this.landing=.36}
  }
}

export type Orb = Point & {lane:number;speed:number;phase:number;gold:boolean;flight:number|null;combo:number;side:number}
export class Bubbles {
  orbs:Orb[]=[]
  score=0
  count=0
  gold=0
  elapsed=0
  private next=0
  private lastCatch=-1
  private lastLaunch=-1
  private lastPop=-2
  combo=0
  best=0
  get chain(){return this.elapsed-this.lastPop<1.25?this.combo:0}
  private chase:Point|null=null
  get done(){return this.elapsed>=bubbleSeconds}
  get result():BubbleRound|undefined{
    if(this.done)return {type:'bubbles',count:this.count,gold:this.gold,score:this.score,combo:this.best,seconds:bubbleSeconds}
  }
  constructor(readonly random=Math.random,readonly motion=motionFor('middle')){
    for(let i=0;i<4;i++)this.orbs.push(this.make(i))
  }
  private make(lane:number):Orb{
    return {lane,x:0,y:0,speed:65+this.random()*42,phase:this.random()*Math.PI*2,gold:++this.next%5===0,flight:null,combo:0,side:1}
  }
  // Four separate lanes, even on a small display. Start within reach of the pet.
  layout(size:Viewport,pet:Point){
    const width=Math.min(770,size.width)
    const left=clamp(pet.x+80-width/2,0,size.width-width)
    for(const b of this.orbs){
      b.x=left+width*(b.lane+.5)/4
      b.y=80+(size.height-130)*[.58,.33,.8,.47][b.lane]
    }
  }
  pop(index:number,pet:Point,size:Viewport){
    const b=this.orbs[index]
    if(this.done||!b||b.flight!==null)return false
    this.score+=b.gold?3:1
    this.count++
    if(b.gold)this.gold++
    this.combo=this.chain+1
    this.best=Math.max(this.best,this.combo)
    this.lastPop=this.elapsed
    b.combo=this.combo
    b.side=b.x<pet.x+80?-1:1
    // Keep successive hits readable, even when all four taps land in one frame.
    this.lastLaunch=Math.max(this.elapsed,this.lastLaunch+.28)
    b.flight=this.elapsed-this.lastLaunch
    const advance=clamp((b.x-pet.x-80)*.58,-this.motion.reach,this.motion.reach)
    this.chase={x:clamp(pet.x+advance,-30,size.width-130),y:pet.y}
    return true
  }
  chaseStep(pet:Point,dt:number){
    if(!this.chase)return {point:pet,pose:'idle'}
    const direction=this.chase.x<pet.x?'walk-left':'walk-right'
    const {point,finished}=stepRoomWalk(pet,this.chase,dt*1000,this.motion.reach/.31)
    if(finished)this.chase=null
    return {point,pose:finished?'idle':direction}
  }
  step(dt:number,size:Viewport,pet:Point){
    this.elapsed+=dt
    const width=Math.min(770,size.width)
    const left=clamp(pet.x+80-width/2,0,size.width-width)
    for(const b of this.orbs){
      if(b.flight!==null){
        const before=b.flight
        b.flight+=dt
        if(before<contactAt&&b.flight>=contactAt)this.lastCatch=this.elapsed-(b.flight-contactAt)
        if(b.flight>=contactAt+burstTime)this.respawn(b,size)
      }else{
        b.y-=dt*b.speed
        b.x=left+width*(b.lane+.5)/4+Math.sin(b.phase+this.elapsed*1.8)*Math.min(26,Math.max(0,width/8-36))
        if(b.y<30)this.respawn(b,size)
      }
    }
  }
  private respawn(b:Orb,size:Viewport){
    const next=this.make(b.lane)
    next.y=size.height+35;next.x=b.x
    this.orbs[b.lane]=next
  }
  // Overlapping hits share the same continuous jump, yet each has its own
  // incoming bubble and contact burst.
  get touch(){
    const hits=this.orbs.filter(b=>b.flight!==null&&b.flight>=.23)
    return hits.sort((a,b)=>Math.abs(a.flight!-contactAt)-Math.abs(b.flight!-contactAt))[0]
  }
  get jump(){
    const flying=this.motion.style==='rotor'||this.motion.style==='glide'
    const rise=flying?.51:.39,fall=flying?.48:.34
    let lift=0
    for(const b of this.orbs)if(b.flight!==null&&b.flight<=contactAt){
      const t=clamp(1-(contactAt-.06-b.flight)/rise,0,1)
      lift=Math.max(lift,flying?smooth(t):1-(1-t)**2)
    }
    const t=clamp((this.elapsed-this.lastCatch)/fall,0,1)
    return Math.max(lift,flying?1-smooth(t):1-t*t)
  }
  get impactAge(){return this.elapsed-this.lastCatch}
}
