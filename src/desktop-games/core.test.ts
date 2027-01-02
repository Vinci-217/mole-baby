import {describe,it,expect} from 'vitest'
import {Butterfly,catchGesture,gait} from './motion'
import {meetAt,pressure,touchPose} from './touch'
import {Bubbles,Walk,walkDestination,motionFor,contactAt,burstTime} from './core'

const view={width:1280,height:720}
const start={x:500,y:320}

describe('desktop walk',()=>{
  it('redirects in flight and credits only the destination that was reached',()=>{
    const walk=new Walk(start)
    walk.aim({x:850,y:500},view)
    walk.step(1)
    expect(Math.hypot(walk.pet.x-start.x,walk.pet.y-start.y)).toBeCloseTo(10.8)
    expect(walk.pose).toBe('walk-right')
    walk.aim({x:130,y:240},view)
    expect(walk.pose).toBe('walk-left')
    for(let i=0;i<180;i++)walk.step(1/60)
    expect(walk.pet).toEqual({x:50,y:84})
    expect(walk.pose).toBe('idle')
    walk.aim({x:130,y:240},view)
    walk.step(.01)
    expect(walk.score).toBe(1)
  })
  it('keeps the actual model in view even if the transparent margins extend outside',()=>{
    expect(walkDestination({x:-5,y:10},view)).toEqual({x:-30,y:-71})
    expect(walkDestination({x:1300,y:900},view)).toEqual({x:1150,y:541})
  })
})

describe('desktop bubbles',()=>{
  it('lets the pet chase each bubble and prevents repeated points for the same bubble',()=>{
    const round=new Bubbles(()=>.4)
    round.layout(view,start)
    expect(round.pop(0,start,view)).toBe(true)
    expect(round.pop(0,start,view)).toBe(false)
    let point=start
    for(let i=0;i<83;i++){
      round.step(.01,view,start)
      point=round.chaseStep(point,.01).point
    }
    expect(point.x).toBeLessThan(start.x)
    expect(round.jump).toBeCloseTo(1)
    round.step(1.3,view,start)
    expect(round.orbs[0].gold).toBe(true)
    expect(round.jump).toBe(0)
    round.pop(0,point,view)
    expect(round.score).toBe(4)
    expect(round.count).toBe(2)
    expect(round.result).toBeUndefined()
    round.step(30,view,start)
    expect(round.done).toBe(true)
    expect(round.pop(1,point,view)).toBe(false)
    expect(round.result).toEqual({type:'bubbles',count:2,gold:1,score:4,combo:1,seconds:30})
  })
  it('distinguishes an abandoned game from a completed zero-catch round',()=>{
    const round=new Bubbles()
    round.step(29.99,view,start)
    expect(round.result).toBeUndefined()
    round.step(.02,view,start)
    expect(round.result).toMatchObject({count:0,gold:0,combo:0,score:0})
  })
})

describe('four desktop movement styles',()=>{
  it('bends the leaf under a held bubble, compresses the film, then releases it',()=>{
    const pose=(t:number)=>touchPose('leaf',t,1)
    expect(pose(.35).squash).toBeGreaterThan(.15)
    expect(pose(meetAt).right).toBeLessThan(-15)
    expect(pressure(meetAt)).toBe(0)
    expect(pressure(meetAt+.16)).toBeGreaterThan(.9)
    expect(pose(meetAt+.17).right).toBeGreaterThan(20)
    expect(pose(meetAt+.17).lids).toBe(2)
    expect(pose(contactAt+.07).right).toBeLessThan(-18)
    expect(pose(contactAt+burstTime).squash).toBe(0)
  })
  it('sustains rapid hits until every bubble has reached the pet and burst',()=>{
    const game=new Bubbles()
    game.layout(view,start)
    for(let i=0;i<4;i++){
      game.pop(i,start,view)
      game.step(.06,view,start)
    }
    expect(game.chain).toBe(4)
    expect(game.score).toBe(4)
    expect(game.orbs.every(b=>b.flight!==null)).toBe(true)
    game.step(contactAt-.24,view,start)
    expect(game.jump).toBeCloseTo(1)
    game.step(burstTime+.91,view,start)
    expect(game.orbs.every(b=>b.flight===null)).toBe(true)
    game.step(2,view,start)
    game.pop(1,start,view)
    expect(game.chain).toBe(1)
    expect(game.best).toBe(4)
  })
  for(const form of ['junior','middle','senior','super'] as const){
    it('brings the butterfly through both swings before perching on '+form,()=>{
      const m=motionFor(form),b=new Butterfly()
      for(const t of [1.51,4.31]){
        b.elapsed=t
        const {butterfly,net}=b.sample(start,view,m)
        expect(Math.hypot(butterfly.x-net.hoop.x,butterfly.y-net.hoop.y)).toBeLessThan(9)
        expect(net.alpha).toBe(1)
        b.elapsed+=.31
        const escape=b.sample(start,view,m)
        expect(escape.butterfly.y).toBeLessThan(escape.net.hoop.y-36)
      }
      b.elapsed=b.approach+2
      const landed=b.sample(start,view,m)
      expect(landed.net.alpha).toBe(0)
      expect(landed.perched).toBe(true)
      expect(Math.abs(landed.butterfly.x-landed.pet.x-80)).toBeLessThan(31)
    })
    it('chases, rests and leaves smoothly as '+form,()=>{
      const m=motionFor(form)
      const b=new Butterfly()
      const hit=catchGesture(m,'idle',1,.07,3)
      expect(hit.dy).toBeLessThan(-30)
      if(form==='middle')expect(hit.leaf).not.toBe(0)
      if(form==='senior')expect(hit.beat).toBeGreaterThan(1)
      if(form==='super')expect(hit.glow).toBeGreaterThan(0)
      if(form==='junior')expect(hit.eyes).toBe(2)
      expect(m.speed).toBeLessThanOrEqual(220)
      expect(gait(m,'idle',1,0,0,1).dy).toBeCloseTo(0)
      let old=b.sample(start,view,m),rested=false
      for(let i=1;i<690;i++){
        b.elapsed=i/60
        const shot=b.sample(start,view,m)
        expect(Math.hypot(old.butterfly.x-shot.butterfly.x,old.butterfly.y-shot.butterfly.y)).toBeLessThan(12)
        if(shot.perched)rested=true
        old=shot
      }
      expect(rested&&b.done).toBe(true)
      expect(old.pet).toEqual(start)
      expect(old.opacity).toBe(0)
    })
  }
})
