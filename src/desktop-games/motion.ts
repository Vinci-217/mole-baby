import {arc,blend,clamp,contactPoint,smooth,type Motion,type Point,type Viewport} from './core'

export type Gesture={dx:number;dy:number;leaf:number;eyes:number;beat:number;glow:number;pose:string}
export const rest=():Gesture=>({dx:0,dy:0,leaf:0,eyes:0,beat:1,glow:0,pose:'idle'})
export const fit=(p:Point,size:Viewport)=>({
  x:clamp(p.x,-30,size.width-130),y:clamp(p.y,-71,size.height-179)
})

export function gait(m:Motion,pose:string,travel:number,speed:number,land:number,tapAge:number){
  const g=rest(),u=travel/m.period,step=u-Math.floor(u)
  const tap=arc(clamp(tapAge/.32,0,1))
  const amount=speed/m.speed
  const touchdown=arc(clamp(land/.36,0,1))
  g.pose=pose
  switch(m.style){
    case 'hop':
      g.dy=-5*arc(step)*amount-5*touchdown
      break
    case 'leaf':
      g.leaf=10*Math.sin(land*17)*touchdown
      g.dy=-2.8*arc(step)*amount-3*touchdown
      break
    case 'rotor':
      g.beat=1+.52*amount+.43*tap
      g.dy=-(9+Math.sin(travel*7)*3)*amount-4*touchdown
      break
    case 'glide':
      g.beat=1+.28*amount
      g.dy=-(12+6*Math.sin(travel*5))*amount-6*touchdown
      g.glow=.45*amount
  }
  g.eyes=land>.12&&land<.3?2:0
  return g
}

export function catchGesture(m:Motion,pose:string,lift:number,age:number,combo:number){
  const g=rest()
  g.pose=pose
  g.dy=-lift*(m.lift+Math.min(10,Math.max(0,combo-1)*3))
  const contact=arc(clamp(age/.31,0,1))
  g.eyes=age<.145?2:age<.21?1:0
  switch(m.style){
    case 'hop': // one small second bounce after the first landing
      g.dy-=10*arc(clamp((age-.27)/.24,0,1))
      break
    case 'leaf':
      g.leaf=-11*lift+18*Math.sin(age*18)*contact
      break
    case 'rotor':
      g.beat=1+lift*.91+contact*.22
      g.dx=6*Math.sin(age*15)*contact
      break
    case 'glide':
      g.beat=1+.58*lift
      g.glow=Math.max(lift*.6,contact)
      g.dx=16*Math.sin(age*11)*contact
  }
  return g
}

// A forward cast accelerates past the butterfly. The loose bag follows a
// little later, then droops under its own weight when the stick comes to rest.
const netBeats=[1.58,4.38]
const pulse=(u:number)=>1-smooth(Math.abs(u))
export function swingAt(t:number,side:number,pet:Point,m:Motion,approach:number){
  const u=t-(t<2.9?netBeats[0]:netBeats[1])
  const load=pulse((u+.41)/.31)
  const swing=smooth((u+.29)/.45)*(1-smooth((u-.18)/.74))
  const recover=pulse((u-.72)/.35)
  const angle=.53-.36*load+.87*swing-.12*recover+.05*Math.sin(t*4)
  const cast=pulse((u-.035)/.23)
  const alpha=smooth((t-.05)/.42)*(1-smooth((t-approach+.46)/.83))
  const grip={x:pet.x+80+side*(m.style==='hop'?26:23),y:pet.y+(m.style==='hop'?139:145)}
  const length=m.style==='hop'?66:74
  const hoop={x:grip.x+side*Math.sin(angle)*length,y:grip.y-Math.cos(angle)*length}
  return {grip,hoop,angle,side,alpha,length,cast,load,swing,u,
    bag:-pulse((u-.065)/.32)+.5*pulse((u-.56)/.29)}
}
export type NetPose=ReturnType<typeof swingAt>

export class Butterfly {
  elapsed=0
  readonly approach=5.88
  get done(){return this.elapsed>=this.approach+5.33}
  sample(base:Point,size:Viewport,m:Motion){
    const t=this.elapsed,side=base.x+80<size.width/2?1:-1
    const a=t-this.approach
    const arrival=smooth(a/1.17)
    const leave=smooth((a-3.72)/1.53)
    const resting=arrival*(1-leave)
    const g=rest()
    const stride=Math.sin(t*1.72-1)
    const follow=smooth(t/.84)*(1-arrival)
    const reach=m.reach*.9
    const sweep=swingAt(t,side,base,m,this.approach)
    const push=follow*(sweep.swing*18-sweep.load*9)
    g.dx=side*(follow*reach*(.58+.49*stride)+push)
    const beat=arc(clamp((a-1.08)/.48,0,1))
    const step=t/m.period%1
    const wave=Math.sin(t*3.2)
    const moving=follow>.34&&Math.abs(Math.cos(t*1.72-1))>.41
    if(moving&&m.style!=='hop'&&m.style!=='leaf'&&t<this.approach)
      g.pose=side>0?'walk-right':'walk-left'
    switch(m.style){
      case 'hop':g.dy=-11*arc(step)*follow-8*beat;break
      case 'leaf':
        g.leaf=wave*6*follow+beat*13+resting*Math.sin(a*4)*3
        g.dy=-4*arc(step)*follow-9*arc(clamp((a-3.72)/.53,0,1));break
      case 'rotor':g.dy=-(30+18*wave)*follow-10*resting;g.beat=1+.65*follow-.64*resting;break
      case 'glide':g.dy=-(37+24*wave)*follow-12*resting;g.beat=1+.42*follow;g.glow=.48*follow+.37*beat;break
    }
    g.dy+=follow*(5*sweep.load-18*sweep.cast)
    g.eyes=a>1.27&&a<1.64||a>2.46&&a<2.72?2:0
    const pet=fit({x:base.x+g.dx,y:base.y+g.dy},size)
    const net=swingAt(t,side,pet,m,this.approach)
    const crown=contactPoint(m,pet,side,size)
    const perch=m.style==='rotor'?{x:pet.x+80+side*27,y:pet.y+102}
      :{x:crown.x+g.leaf*.44,y:crown.y-9+g.leaf*.23}
    const phase=t*1.72
    const free={x:base.x+80+side*(108+reach*.48+73*Math.sin(phase)+19*Math.sin(phase*2.6)),
      y:base.y+60-39*Math.sin(phase*1.97)-40*Math.sin(phase*.56)}
    // Aim just inside the hoop before the widest arc, then break upward.
    const u=net.u
    const lure=smooth((u+.63)/.55)*(1-smooth((u+.01)/.49))
    const dodge=smooth((u+.075)/.3)*(1-smooth((u-.24)/.57))
    const flight={
      x:blend(free.x,net.hoop.x+side*3,lure)+side*42*dodge,
      y:blend(free.y,net.hoop.y-4,lure)-73*dodge,
    }
    const p={
      x:blend(flight.x,perch.x,arrival)+side*arc(arrival)*34+side*196*leave,
      y:blend(flight.y,perch.y,arrival)-arc(arrival)*55-92*leave-28*Math.sin(leave*Math.PI*2)
    }
    const butterfly={x:clamp(p.x,29,size.width-29),y:clamp(p.y,26,size.height-26)}
    return {pet,net,gesture:g,butterfly,side,resting,perched:a>=1.17&&a<3.72,leaving:a>=3.72,
      flap:blend(.54+.44*Math.sin(29*t),.51+.28*Math.sin(5*t),resting),
      tilt:side*(1-resting)*(.28*Math.cos(1.72*t)+.13*Math.sin(t*5)),
      opacity:smooth(t/.25)*(1-smooth((a-4.62)/.64))}
  }
}
