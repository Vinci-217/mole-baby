import {useLayoutEffect,useRef,useState,type RefObject} from 'react'
import {Footprints,RotateCcw,X} from 'lucide-react'
import type {PetGaze} from '../pet-attention'
import type {RamForm} from '../original-actions'
import type {DesktopActivity,BubbleHistory} from '../companion-activities'
import {Bubbles,Walk,bubbleSeconds,burstTime,contactAt,contactPoint,motionFor,smooth,clamp,arc,blend,type Point} from './core'
import {Butterfly,catchGesture,fit,gait,rest} from './motion'
import {drawBubble,drawButterfly,drawNet,drawRipple,drawBurst,drawStar,drawTarget} from './props'
import {activeTouches,castPose,meetAt,pressure,touchPose} from './touch'
import './desktop-games.css'

const games={
  walk:{name:'点点走',hint:'左键点桌面，拉姆走过去'},
  bubbles:{name:'抓泡泡',hint:'点泡泡，金色的得 3 分'},
  butterfly:{name:'和蝴蝶玩',hint:'看拉姆挥网追蝴蝶'},
}

export function GameIcon({mode}:{mode:DesktopGameMode}){
  if(mode==='walk')return <Footprints size={23} strokeWidth={2.4} color="#6b963e"/>
  return <canvas aria-hidden="true" width="60" height="60" style={{width:25,height:25}} ref={el=>{
    const c=el?.getContext('2d')
    if(!c)return
    c.clearRect(0,0,60,60)
    if(mode==='butterfly')drawButterfly(c,30,30,1,-.2)
    else {drawBubble(c,24,34,22,false,0);drawBubble(c,46,13,10,true,0)}
  }}/>
}

export function DesktopGameActivities({disabled,onBegin}:{disabled:boolean;onBegin:(mode:DesktopGameMode)=>Promise<boolean>}){
  const [busy,setBusy]=useState(false)
  return <>{(Object.keys(games) as DesktopGameMode[]).map(mode=>
    <button key={mode} aria-label={games[mode].name} aria-description={games[mode].hint} disabled={disabled||busy}
      onClick={async()=>{setBusy(true);try{await onBegin(mode)}finally{setBusy(false)}}}>
      <GameIcon mode={mode}/>{games[mode].name}
    </button>)}</>
}

interface LayerProps {
  mode:DesktopGameMode
  origin?:Point
  gaze:RefObject<PetGaze>
  form:RamForm
  blocked:boolean
  onPose:(pose:string)=>void
  onMemory:(activity:DesktopActivity)=>void
  history:BubbleHistory
}

function surface(el:HTMLElement,size:number){
  const canvas=el instanceof HTMLCanvasElement?el:el.querySelector('canvas')!
  const scale=Math.min(3,window.devicePixelRatio||1)
  canvas.width=canvas.height=Math.round(size*scale)
  canvas.style.width=canvas.style.height=size+'px'
  const c=canvas.getContext('2d')!
  c.scale(canvas.width/size,canvas.width/size)
  return (x:number,y:number)=>{
    el.style.transform='translate3d('+(x-size/2)+'px,'+(y-size/2)+'px,0)'
    c.clearRect(0,0,size,size)
    return c
  }
}

// Props are the only new artwork. Movement is applied to the mounted desktop
// companion, so its renderer keeps its existing clothing, tint and animation clock.
export function DesktopGameLayer(props:LayerProps){
  const {mode,blocked}=props
  const latest=useRef(props)
  latest.current=props
  const root=useRef<HTMLDivElement>(null)
  const controls=useRef({exit:()=>{},reset:()=>{},pop:(_i:number)=>{},aim:(_p:Point)=>{}})
  const [hud,setHud]=useState({score:0,hint:games[mode].hint,remaining:bubbleSeconds,done:false})
  useLayoutEffect(()=>{
    const host=root.current!
    const pet=host.parentElement!.querySelector<HTMLElement>('.compact-pet')!
    const sprite=pet.querySelector<HTMLElement>('.ram-sprite')
    const {gaze,origin,form}=latest.current
    const motion=motionFor(form)
    const size=()=>({width:window.innerWidth,height:window.innerHeight})
    const walk=new Walk(origin??{x:innerWidth/2-80,y:innerHeight/2-125},motion)
    const lanes=walk.pet
    let bubbles=new Bubbles(Math.random,motion)
    bubbles.layout(size(),lanes)
    const butterfly=new Butterfly()
    const target=mode==='walk'?surface(host.querySelector('.desktop-game-target')!,88):null
    const net=mode==='butterfly'?surface(host.querySelector('.desktop-game-net')!,232):null
    const wings=mode==='butterfly'?surface(host.querySelector('.desktop-game-butterfly')!,74):null
    const glints=surface(host.querySelector('.desktop-game-glints')!,180)
    const buttons=Array.from(host.querySelectorAll<HTMLButtonElement>('.desktop-game-bubble'))
    const orbs=buttons.map(el=>surface(el,74))
    const fx=Array.from(host.querySelectorAll<HTMLCanvasElement>('.desktop-game-burst')).map(el=>surface(el,152))
    const clicks=Array.from(host.querySelectorAll<HTMLCanvasElement>('.desktop-game-ripple')).map(el=>({
      paint:surface(el,108),at:-Infinity,x:0,y:0,gold:false
    }))
    let nextClick=0,tapTime=-Infinity
    function ripple(p:Point,gold=false){
      tapTime=performance.now()
      Object.assign(clicks[nextClick++%clicks.length],{x:p.x,y:p.y,at:tapTime,gold})
    }
    const reduce=matchMedia('(prefers-reduced-motion: reduce)')
    host.dataset.motion=motion.style
    let ended=false,recorded=false,frame=0,then=performance.now(),pose='idle'
    const showPose=(next:string)=>{if(pose!==next){pose=next;latest.current.onPose(pose)}}
    let previous='',lastPoint='',lastLeaf=''
    function memory(){
      if(recorded)return
      const activity:DesktopActivity|undefined=mode==='bubbles'?bubbles.result
        :mode==='walk'&&walk.score?{type:'walk',places:walk.score}
        :mode==='butterfly'&&butterfly.elapsed>=butterfly.approach+1.17
          ?{type:'butterfly',perch:motion.style==='leaf'?'leaf':'body'}:undefined
      if(activity){recorded=true;latest.current.onMemory(activity)}
    }
    function exit(){
      if(ended)return
      ended=true
      memory()
      void window.desktop?.endDesktopGame?.(mode==='butterfly'?undefined:walk.pet)
    }

    function reset(){
      if(!bubbles.done||ended)return
      bubbles=new Bubbles(Math.random,motion)
      bubbles.layout(size(),lanes)
      recorded=false
      then=performance.now()
      frame=requestAnimationFrame(update)
    }
    controls.current={
      exit,reset,
      pop:i=>{
        const orb=bubbles.orbs[i]
        if(bubbles.pop(i,walk.pet,size()))ripple(orb,orb.gold)
      },
      aim:p=>{ripple(p);if(mode==='walk')walk.aim(p,size())},
    }
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();exit()}
    }
    function update(now:number){
      if(ended)return
      const dt=Math.max(0,(now-then)/1000),time=now/1000
      then=now
      const view=size()
      let score=0,hint=games[mode].hint,remaining=bubbleSeconds,done=false
      let g=rest(),look:Point|null=null
      const anchor=walk.pet
      let body=anchor
      for(const r of clicks){
        if(!Number.isFinite(r.at))continue
        const u=clamp((now-r.at)/360,0,1)
        drawRipple(r.paint(r.x,r.y),54,54,u,r.gold)
        if(u===1)r.at=-Infinity
      }
      if(target){
        walk.step(dt)
        if(walk.target){
          look={x:walk.target.x+80,y:walk.target.y+156}
          drawTarget(target(look.x,look.y),44,44,(now-tapTime)/1000)
        }else target(-100,-100)
        g=gait(motion,walk.pose,walk.movingTime,walk.speed,walk.landing,(now-tapTime)/1000)
        body=fit({x:walk.pet.x,y:walk.pet.y+(reduce.matches?0:g.dy)},view)
        score=walk.score
      }else if(wings&&net){
        butterfly.elapsed+=dt
        const shot=butterfly.sample(anchor,view,motion)
        const p=shot.butterfly
        body=shot.pet
        g=shot.gesture
        if(sprite){
          if(shot.net.alpha>0&&!reduce.matches)activeTouches.set(sprite,castPose(motion.style,shot.net,butterfly.elapsed))
          else activeTouches.delete(sprite)
        }
        look=p
        host.dataset.phase=shot.perched?'perched':shot.leaving?'leaving':'chase'
        drawNet(net(shot.net.grip.x,shot.net.grip.y),116,116,shot.net)
        host.dataset.net=shot.net.alpha<.1?'away':shot.net.cast>.4?'swing':'ready'
        drawButterfly(wings(p.x,p.y),37,37,reduce.matches?.86:shot.flap,shot.tilt,shot.opacity)
        if(butterfly.done){exit();return}
      }else{
        bubbles.step(dt,view,lanes)
        const chase=bubbles.chaseStep(walk.pet,dt)
        walk.pet=chase.point
        done=bubbles.done
        g=done?rest():catchGesture(motion,chase.pose,bubbles.jump,bubbles.impactAge,bubbles.chain)
        const hit=bubbles.touch
        const rig=hit&&!done&&!reduce.matches?touchPose(motion.style,hit.flight!,hit.side):null
        if(rig){
          g.pose='idle'
          g.eyes=rig.lids
          g.dx+=rig.lean*.5
          g.dy+=rig.squash*28
          if(sprite)activeTouches.set(sprite,rig)
        }else if(sprite)activeTouches.delete(sprite)
        body=reduce.matches?walk.pet:fit({x:walk.pet.x+g.dx,y:walk.pet.y+g.dy},view)
        let closest=Infinity,contact=false,pressed=false
        for(const b of bubbles.orbs){
          const i=b.lane,button=buttons[i]
          let {x,y}=b
          const incoming=b.flight!==null
          if(button.disabled!==incoming)button.disabled=incoming
          const label=b.gold?'金泡泡，3 分':'泡泡，1 分'
          if(button.ariaLabel!==label)button.ariaLabel=label
          if(b.flight!==null){
            const t=clamp(b.flight/meetAt,0,1)
            const touch=contactPoint(motion,body,b.side,view)
            const press=pressure(b.flight)
            const tip=rig&&!sprite?.classList.contains('ram-outfit-host')?rig.tip:0
            const offset=rig?.lean??0
            const r=blend(b.gold?30:28,20,t)+2*Math.sin(t*5*Math.PI)*(1-t)
            const trailing=rig&&hit!==b&&b.flight<meetAt?smooth((b.flight-.18)/.21)*(1-smooth((b.flight-.38)/.2)):0
            x=blend(x,touch.x+offset*.43,smooth(t))+(arc(t)*23+trailing*29)*b.side
            y=blend(y,touch.y+tip-r*(.96-press*.47),smooth(t))-arc(t)*Math.min(100,y*.32)-trailing*26
            y=Math.max(r+2,y)
            const c=orbs[i](x,y)
            if(b.flight<contactAt){
              if(b.flight>=meetAt)pressed=true
              drawBubble(c,37,37,r,b.gold,time,press)
              if(press>.05){
                c.strokeStyle='#fffbdc'
                c.lineWidth=2.6
                c.lineCap='round'
                for(const side of [-1,1]){
                  c.beginPath();c.moveTo(37+side*20,46);c.lineTo(37+side*(20+9*press),46+7*press);c.stroke()
                }
              }
            }else{
              contact=true
              drawBurst(fx[i](x,y),76,76,(b.flight-contactAt)/burstTime,b.gold,b.combo)
            }
          }else{
            fx[i](-100,-100)
            drawBubble(orbs[i](x,y),37,37,b.gold?30:28,b.gold,time)
          }
          const distance=Math.hypot(x-body.x-80,y-body.y-125)-(incoming?view.width+view.height:0)
          if(distance<closest){look={x,y};closest=distance}
        }
        host.dataset.phase=pressed?'press':contact?'contact':bubbles.orbs.some(o=>o.flight!==null)?'approach':'float'
        host.dataset.combo=String(bubbles.chain)
        score=bubbles.score
        remaining=Math.max(0,Math.ceil(bubbleSeconds-bubbles.elapsed))
        if(bubbles.chain>=2)hint=bubbles.chain+' 连击！'
        if(done){
          const past=latest.current.history
          const previous=past?.latest.activity.count
          const best=past?.most.activity.count
          const record=best!==undefined&&bubbles.count>best
          hint='本局 '+bubbles.count+' 个'+(previous!==undefined?' · 上局 '+previous+' 个':'')
            +(record?' · 新纪录！':best!==undefined?' · 最多 '+best+' 个':'')
            +(bubbles.best>1?' · '+bubbles.best+' 连击':'')
          memory()
          look=null
        }
      }
      showPose(g.pose)
      const {x,y}=body
      const leaf=reduce.matches?0:g.leaf
      if(sprite){
        if(sprite.dataset.gameLids!==String(g.eyes))sprite.dataset.gameLids=String(g.eyes)
        const beat=g.beat.toFixed(2)
        if(sprite.dataset.gameBeat!==beat)sprite.dataset.gameBeat=beat
      }
      if(!reduce.matches&&g.glow>0){
        const c=glints(x+80,y+98)
        for(let i=0;i<7;i++){
          const a=i*2*Math.PI/7+time*2
          drawStar(c,90+Math.cos(a)*59,90+Math.sin(a)*22,7*g.glow*(.8+.22*Math.cos(4*a)),a)
        }
      }else glints(-100,-100)
      gaze.current=look?{x:clamp((look.x-x-80)/92,-1,1),y:clamp((look.y-y-125)/90,-1,1)}:{x:0,y:0}
      const point=x+' '+y
      if(point!==lastPoint){
        pet.style.setProperty('--game-x',x+'px')
        pet.style.setProperty('--game-y',y+'px')
        lastPoint=point
      }
      if(lastLeaf!==String(leaf)){sprite?.style.setProperty('--pull-leaf',String(leaf));lastLeaf=String(leaf)}
      const status=score+hint+remaining
      if(previous!==status){previous=status;setHud({score,hint,remaining,done})}
      if(!done)frame=requestAnimationFrame(update)
    }
    window.addEventListener('keydown',key,true)
    frame=requestAnimationFrame(update)
    return ()=>{
      window.removeEventListener('keydown',key,true)
      cancelAnimationFrame(frame)
      pet.style.removeProperty('--game-x')
      pet.style.removeProperty('--game-y')
      sprite?.style.removeProperty('--pull-leaf')
      if(sprite){activeTouches.delete(sprite);delete sprite.dataset.gameBeat;delete sprite.dataset.gameLids}
      gaze.current={x:0,y:0}
      memory()
    }
  },[mode])
  useLayoutEffect(()=>{if(blocked)controls.current.exit()},[blocked])

  return <div ref={root} className="desktop-game-layer" data-score={hud.score} data-done={hud.done}
    onPointerDown={e=>{if(mode!=='butterfly'&&!hud.done&&e.button===0&&e.target===e.currentTarget)controls.current.aim({x:e.clientX,y:e.clientY})}}>
    {mode==='walk'&&<canvas className="desktop-game-target"/>}
    <canvas className="desktop-game-glints"/>
    {mode==='butterfly'&&<canvas className="desktop-game-net"/>}
    {mode==='butterfly'&&<canvas className="desktop-game-butterfly" aria-hidden="true"/>}
    {mode!=='butterfly'&&[0,1,2,3,4,5].map(i=><canvas key={i} className="desktop-game-ripple"/>)}
    {mode==='bubbles'&&[0,1,2,3].map(i=><canvas key={i} className="desktop-game-burst"/>)}
    {mode==='bubbles'&&[0,1,2,3].map(i=>
      <button key={i} className="desktop-game-bubble" hidden={hud.done} onClick={()=>controls.current.pop(i)}><canvas/></button>)}
    {mode!=='butterfly'&&<div className="desktop-game-hud" data-low={(props.origin?.y??0)<22}>
      <GameIcon mode={mode}/><strong>{games[mode].name}</strong>
      <span>{hud.hint}</span>
      {mode==='bubbles'&&!hud.done&&<time>{hud.remaining}s</time>}
      {(mode==='bubbles'||hud.score>0)&&<b>{hud.score}{mode==='walk'?' 处':' 分'}</b>}
      {hud.done&&<button className="game-again" onClick={()=>controls.current.reset()}><RotateCcw size={15}/>再玩</button>}
      <button className="game-exit" aria-label="退出桌面游戏" title="退出桌面游戏 (Esc)" onClick={()=>controls.current.exit()}><X size={16}/>Esc</button>
    </div>}
  </div>
}
