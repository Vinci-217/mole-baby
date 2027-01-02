import {stepRoomWalk,roomWalkTarget} from '../../../../src/room-walk'
import {easeGaze} from '../../../../src/pet-attention'
import {gesturePulse as pulse} from '../../../../src/social-motion'
import {butterfly,clamp,drawRam,mix,neutralPose,oval,shadow,smooth,tau,type Pen,type Point} from './actor'
import {bubble,FX,gate,glint,hoop,marker,star,type Orb} from './effects'
import {drawFootball} from './football'

export type Mode='walk'|'bubbles'|'pass'
export const width=900,height=500
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const lerp=(a:Point,b:Point,t:number)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)})
const arc=(t:number)=>4*t*(1-t)
const walkArea={width,height,left:98,right:802,top:180,bottom:445}
const route=[{x:659,y:356},{x:414,y:429},{x:153,y:316},{x:584,y:408}]
const palette=['#fffada','#ffd865','#effeba']
interface Hop{from:Point;to:Point;age:number;duration:number}
interface Prize extends Point{age:number;gold:boolean}

export class Scene{
  time=0
  demo=true
  phase='idle'
  score=0
  best=0
  pointer?:Point
  pet=neutralPose()
  fx=new FX()
  focus:Point={x:490,y:255}
  // All times use the simulation clock, including input windows and rewards.
  private lastJoy=-5
  private lastLanding=-5
  private retarget=0
  private destination?:Point
  private hop?:Hop
  private routeIndex=0
  private bug={x:440,y:160}
  private perch=0
  private callBug=false
  private idleSince=0
  private flyAway?:{from:Point;start:number}
  orbs:Orb[]=[]
  private nextOrb=0
  private catches:Prize[]=[]
  private regular=0
  remaining=30
  private autoPop=1
  private ball={x:294,y:327}
  private spin=0
  private leg:'out'|'wait'|'back'|'miss'='out'
  private legAge=0
  private lastContact=0
  private launchFrom={...gate}
  private trail:Point[]=[]
  private trailAt=0
  private notice=''
  private noticeUntil=0
  private pupilTarget={x:0,y:0}
  private gaze={x:0,y:0}
  private jumpAt=-5
  private jumpRange=0
  private jumpHeight=0
  private power=0
  constructor(readonly mode:Mode){
    if(mode==='bubbles'){
      for(const y of [148,293,185,360,105,255,422])this.spawn(y)
    }
    if(mode==='walk')this.walkTo(route[0])
    if(mode==='pass')this.fx.burst({x:261,y:330},'hit')
  }

  get done(){return this.remaining<=0}
  get canReturn(){return this.leg==='wait'||(this.leg==='out'&&distance(this.ball,gate)<63)}
  get status(){
    if(this.time<this.noticeUntil)return this.notice
    if(this.mode==='pass')return this.canReturn?'现在，点黄圈！':this.leg==='back'?'接住啦！':this.leg==='miss'?'再来一球！':'等球飞进黄圈'
    if(this.mode==='bubbles')return this.done?'这一局结束啦！':this.orbs.some(b=>b.gold)?'金泡泡出现了！':'点破泡泡，把星星送给拉姆'
    if(this.perch>.75)return '嘘，它停下来了！'
    return this.hop?'出发啦！':'点草地走一走，也可以点蝴蝶'
  }
  private tell(text:string,seconds:number){this.notice=text;this.noticeUntil=this.time+seconds}
  hitAt(pos:Point){return [...this.orbs].reverse().find(b=>distance(pos,b)<=b.radius+9)}
  press(pos?:Point){
    if(this.done)return
    const justStarted=this.demo
    this.demo=false
    if(justStarted){this.score=0;this.best=0;this.noticeUntil=0;this.regular=0}
    if(this.mode==='walk'){
      const target=pos??route[++this.routeIndex%route.length]
      if(pos&&distance(pos,this.bug)<45){
        this.callBug=true
        this.walkTo({x:pos.x+(pos.x>450?50:-50),y:pos.y+165})
      }else{
        this.callBug=false
        this.walkTo(target)
      }
    }else if(this.mode==='bubbles'){
      const b=pos?this.hitAt(pos):this.orbs.find(b=>b.gold)??this.orbs.find(b=>b.y>60&&b.y<430)
      if(b)this.pop(b)
    }else if(this.canReturn&&(!pos||distance(pos,gate)<106||distance(pos,this.ball)<55)){
      this.returnBall()
    }else if(this.leg==='out')this.tell('等一等，球还在路上',Math.min(.65,this.duration-this.legAge))
  }
  private walkTo(pos:Point){
    if(this.perch>.01)this.flyAway={from:this.bug,start:this.time}
    this.destination=roomWalkTarget(pos,walkArea)
    this.retarget=this.time
    this.idleSince=this.time
  }
  private walk(dt:number){
    const t=this.time,p=this.pet
    if(!this.hop&&this.destination){
      const from={x:p.x,y:p.y}
      // Commit to the current jump. Retargeting changes the next takeoff only.
      const step=stepRoomWalk(from,this.destination,100,1480)
      this.hop={from,to:step.point,age:0,duration:.32+distance(from,step.point)*.00115}
    }
    if(this.hop){
      const h=this.hop
      h.age+=dt
      const u=clamp(h.age/h.duration)
      const airborne=clamp((u-.18)/.76)
      const ground=lerp(h.from,h.to,airborne)
      const power=clamp(distance(h.from,h.to)/130,.28,1)
      const dir=clamp((h.to.x-h.from.x)/100,-1,1)
      p.x=ground.x;p.y=ground.y
      p.lift=arc(airborne)*power*49
      p.lean=.19*dir*Math.sin(airborne*Math.PI)
      p.compression+=.17*pulse(u,.13,.13)-.12*pulse(u,.38,.19)+.1*pulse(u,.96,.12)
      p.flutter+=.22*Math.sin(airborne*tau-.3)*power
      p.surprise=.65*arc(airborne)
      if(u>=1){
        this.lastLanding=t
        this.fx.burst(p,'landing')
        this.hop=undefined
        if(this.destination&&distance(p,this.destination)<1){
          this.destination=undefined;this.lastJoy=t;this.idleSince=t;this.score++
        }
      }
    }
    const idle=this.destination?0:t-this.idleSince
    const hover={x:458+251*Math.sin(t*1.11-.4),y:142+53*Math.sin(t*2.4)+17*Math.sin(t*4.3)}
    const side=p.x>450?-1:1
    const land={x:p.x+side*41,y:p.y-131+5*Math.sin(t*2.8)}
    const approach=smooth((idle-(this.callBug?.05:.62))/.95)
    this.perch=approach*smooth((3.2-idle)/.7)
    const source=this.flyAway?lerp(this.flyAway.from,hover,smooth((t-this.flyAway.start)/.85)):hover
    this.bug=lerp(source,land,this.perch)
    if(!this.destination&&this.demo&&idle>3.42)this.walkTo(route[++this.routeIndex%route.length])
    p.flutter+=this.perch*.057
    p.joy=Math.max(p.joy,pulse(idle,2.03,.43))
    this.focus=this.destination??(idle>3.3&&this.pointer?this.pointer:this.bug)
    this.phase=this.hop?'walking':this.perch>.8?'perched':'arrived'
  }
  private spawn(y:number,gold=false){
    const id=this.nextOrb++
    const cols=[365,492,601,760,814,233,394]
    const occupied=(x:number)=>this.orbs.some(b=>Math.abs(b.x-x)<110&&Math.abs(b.y-y)<114)
    let x=cols[id%cols.length]
    if(id>=cols.length){
      for(let k=0;k<6;k++){
        x=298+((id*3+k)%6)*102
        if(!occupied(x))break
      }
    }
    this.orbs.push({id,x,y,origin:x,speed:gold?53:45+(id*7)%27,radius:gold?53:33+(id*19)%13,gold})
  }
  private pop(b:Orb){
    this.fx.burst(b,b.gold?'gold':'pop')
    this.orbs=this.orbs.filter(o=>o!==b)
    this.catches.push({x:b.x,y:b.y,age:0,gold:b.gold})
    // Multiple rapid pops feed the same leap. A second prize must never
    // teleport the body back to the ground in the middle of a catch.
    if(this.time-this.jumpAt>=.93){
      this.jumpAt=this.time
      this.jumpRange=clamp((b.x-186)*.21,0,94)
      this.jumpHeight=b.gold?116:79
    }
    this.score+=b.gold?5:1
    if(!b.gold)this.regular++
    const gold=this.regular>=3&&!this.orbs.some(o=>o.gold)
    if(gold)this.regular=0
    this.spawn(gold?407:545,gold)
    this.tell(b.gold?'五颗星星！':'接住啦！',.72)
  }
  private bubbles(dt:number){
    if(!this.demo)this.remaining=Math.max(0,this.remaining-dt)
    const p=this.pet,t=this.time
    for(const b of this.orbs){
      b.y-=dt*b.speed
      b.x=b.origin+Math.sin(t*1.52+b.id*2)*17
      if(b.y<-60)b.y=553
    }
    if(this.demo&&t>=this.autoPop){
      const candidates=this.orbs.filter(b=>b.y>78&&b.y<422)
      const b=candidates.find(b=>b.gold)??candidates.sort((a,b)=>b.x-a.x)[0]
      if(b)this.pop(b)
      this.autoPop=t+1.36
    }
    this.catches=this.catches.filter(b=>{
      const before=b.age
      b.age+=dt
      if(before<.61&&b.age>=.61){
        this.lastJoy=t
        this.fx.burst({x:p.x+15,y:p.y-p.lift-106},b.gold?'gold':'hit')
      }

      return b.age<1.15
    })
    const prize=this.catches.at(-1)
    const a=t-this.jumpAt,flight=clamp((a-.28)/.65)
    p.x=188+this.jumpRange*arc(flight)
    p.lift=this.jumpHeight*arc(flight)
    p.lean=.13*Math.sin(flight*tau)
    p.compression+=.2*pulse(a,.23,.14)-.14*pulse(a,.39,.1)
    p.flutter+=.28*Math.sin(flight*tau)
    p.surprise=pulse(a,.42,.37)
    if(a>=.93&&a-dt<.93){this.lastLanding=t;this.fx.burst(p,'landing')}
    this.focus=prize&&prize.age<.61?this.starPoint(prize):this.pointer??this.orbs.find(b=>b.gold)??this.orbs[0]
    this.phase=this.done?'finished':prize?'catch':'float'
  }
  private starPoint(b:Prize){
    const u=clamp(b.age/.61),p=this.pet
    const pos=lerp(b,{x:p.x+14,y:p.y-p.lift-104},smooth(u))
    pos.y-=arc(u)*Math.min(130,b.y*.66)
    return pos
  }
  private get duration(){return Math.max(.8,1.26-this.power*.035)}
  private returnBall(){
    this.fx.burst(this.ball,'hit')
    this.launchFrom={...this.ball}
    this.leg='back';this.legAge=0
    this.score++;this.power=this.score;this.best=Math.max(this.score,this.best)
    this.tell(this.score%5===0?'好默契！':'传得漂亮！',.66)
  }
  private soccer(dt:number){
    const p=this.pet,t=this.time
    const old=this.ball,contact={x:294,y:327}
    const curve=131+(this.power%4)*17
    this.legAge+=dt
    const u=clamp(this.legAge/this.duration)
    if(this.leg==='out'){
      this.ball=lerp(contact,gate,u);this.ball.y-=arc(u)*curve
      if(u===1){this.leg='wait';this.legAge=0}
    }else if(this.leg==='wait'){
      this.ball={x:gate.x+Math.sin(this.legAge*4)*8,y:gate.y-18*Math.sin(this.legAge*6.2)}
      if(this.demo&&this.legAge>.16)this.returnBall()
      else if(this.legAge>.56){this.leg='miss';this.legAge=0;this.launchFrom=this.ball}
    }else if(this.leg==='back'){
      this.ball=lerp(this.launchFrom,contact,u);this.ball.y-=arc(u)*(curve+22)
      if(u===1){
        this.leg='out';this.legAge=0;this.lastContact=t
        this.fx.burst({x:261,y:330},'hit')
      }
    }else{
      const edge={x:866,y:365}
      if(this.legAge<.41){
        const m=this.legAge/.41
        this.ball=lerp(this.launchFrom,edge,m)
        this.ball.y-=arc(m)*45
      }else{
        if(this.legAge-dt<.41)this.fx.burst(edge,'hit')
        const m=clamp((this.legAge-.41)/1.14)
        this.ball=lerp(edge,contact,m)
        this.ball.y-=arc(m)*94
        if(m===1){
          this.score=0;this.power=0;this.leg='out';this.legAge=0;this.lastContact=t
          this.fx.burst({x:261,y:330},'hit')
        }
      }
    }
    if(Math.abs(this.ball.x-old.x)<90)this.spin+=(this.ball.x-old.x)/72
    if(t-this.trailAt>.022){this.trail.unshift(this.ball);this.trail.length=Math.min(this.trail.length,8);this.trailAt=t}
    const local=this.leg==='back'?this.legAge-this.duration:this.leg==='miss'?this.legAge-1.55:t-this.lastContact
    const spring=clamp((local+.2)/.46)
    p.x=188+18*arc(spring)
    p.lift=42*arc(spring)
    p.lean=.23*pulse(local,.02,.19)-.13*pulse(local,-.26,.17)
    p.compression+=.22*pulse(local,-.25,.13)-.09*pulse(local,-.1,.11)+.16*pulse(local,.29,.14)
    p.effort=pulse(local,.015,.12)
    p.flutter+=.24*Math.sin(tau*spring)
    p.surprise=this.leg==='miss'?1:pulse(local,-.39,.16)
    p.joy=pulse(local,.46,.3)
    this.focus=this.ball
    this.phase=this.canReturn?'ready':this.leg
  }
  tick(dt:number){
    if(this.done)return
    this.time+=dt
    const t=this.time,p=this.pet
    this.fx.tick(dt)
    p.lean=p.lift=p.surprise=p.effort=0
    p.compression=.019*Math.sin(t*3.55)+.094*pulse(t-this.lastLanding,.045,.12)
    p.flutter=.043*Math.cos(t*3.55)+.18*pulse(t-this.lastLanding,.11,.17)
    p.joy=pulse(t-this.lastJoy,.22,.37)
    p.blink=Math.max(pulse(t%4.7,1.91,.092),pulse(t%7.65,5.72,.1))
    if(this.mode==='walk')this.walk(dt)
    else if(this.mode==='bubbles')this.bubbles(dt)
    else this.soccer(dt)
    this.pupilTarget={x:(this.focus.x-p.x)/135,y:(this.focus.y-(p.y-p.lift-45))/135}
    p.gaze=this.gaze=easeGaze(this.gaze,this.pupilTarget,dt*1000)
  }

  draw(c:Pen,bg:CanvasImageSource,wheel:CanvasImageSource){
    const t=this.time,p=this.pet
    c.save()
    const parallax=(p.x-450)*.016
    c.drawImage(bg,-7-parallax,-4,914,508)
    c.save();c.translate(753*914/900-7-parallax,168*508/500-4);c.rotate(t*.54)
    c.drawImage(wheel,-44,-44,88,88);c.restore()
    for(let i=0;i<23;i++){
      const x=(i*117.6+31*t)%940-20,y=114+(i*163)%344+23*Math.sin(i+2*t)
      c.globalAlpha=.45+.3*Math.sin(i*4+t*3)
      oval(c,x,y,1+i%3,.9+i%2,palette[i%3],Math.cos(i+t))
    }
    c.globalAlpha=1
    if(this.destination){
      const d=distance(p,this.destination),n=Math.floor(d/28)
      for(let i=1;i<n;i++){
        const at=lerp(p,this.destination,i/n)
        oval(c,at.x,at.y+Math.sin(i*1.25)*4,4,3,'#fffce7df',.65)
      }
      marker(c,this.destination,t-this.retarget)
    }
    if(this.mode==='bubbles')for(const b of this.orbs)bubble(c,b,t,!!this.pointer&&distance(b,this.pointer)<b.radius)
    if(this.mode==='pass'){
      hoop(c,t,this.leg==='out'?this.legAge/this.duration:this.canReturn?1:0,this.canReturn)
      shadow(c,this.ball.x,405,36,Math.max(0,370-this.ball.y))
      this.trail.forEach((point,i)=>oval(c,point.x,point.y,19-i*2,12-i,'#ffef9c50'))
    }
    drawRam(c,p,t)
    if(this.mode==='walk'){
      butterfly(c,this.bug,t,this.perch,(1-this.perch)*Math.sin(t*3)*.48)
      if(this.perch>.84)glint(c,this.bug.x+30,this.bug.y-12,5+3*Math.cos(t*8))
    }else if(this.mode==='bubbles'){
      for(const b of this.catches){
        if(b.age>.61)continue
        const pos=this.starPoint(b)
        for(let i=1;i<6;i++){
          const v=this.starPoint({...b,age:Math.max(0,b.age-i*.022)})
          glint(c,v.x,v.y,11-i*1.7,'#fff4a4')
        }
        star(c,pos.x,pos.y,b.gold?36:24,b.age*6.2)
      }
    }else drawFootball(c,this.ball.x,this.ball.y,34,this.spin,.35*Math.sin(t*2.1))
    this.fx.draw(c)
    c.restore()
  }
}
