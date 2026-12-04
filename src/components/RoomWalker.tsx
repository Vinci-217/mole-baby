import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import type {CSSProperties,KeyboardEvent,PointerEvent,ReactNode} from 'react'
import type {Stage,Evolution} from '../game'
import visibility from '../../electron/edge-visibility.json'
import {ramForm} from '../original-actions'
import {roomWalkLayout,roomWalkTarget,stepRoomWalk,type RoomPoint} from '../room-walk'
import {fitRoomDrawing,useNativeDrawingBounds} from '../original-viewport'
import {MIDDLE_WALK_RISE} from '../frame-registration'
import './RoomWalker.css'
import {ROOM_PET_BASE,ROOM_PET_MIN_SCALE,roomPetScale} from '../room-pet-size'
import RoomPetSizeEditor,{RoomPetSizeActions} from './RoomPetSizeEditor'

type WalkTarget = RoomPoint & {automatic:boolean}

interface RoomWalkerProps {
 stage:Stage; evolution?:Evolution; blocked:boolean; paused?:boolean; decorating?:boolean; randomWalk?:boolean;
 scale?:number; defaultScale?:number; sizing?:boolean; onScale?:(scale:number)=>void; onSizeFinish?:(commit:boolean)=>void;
 furnitureActive?:boolean; furnitureSeat?:RoomPoint; stroll?:number; onDismount?:()=>void;
 onWalkingChange?:(walking:boolean)=>void; children:(action:string|null)=>ReactNode;
}

export default function RoomWalker({stage,evolution,blocked:interactionBlocked,paused=false,decorating=false,randomWalk=true,scale=1,defaultScale=1,sizing=false,onScale,onSizeFinish,furnitureActive=false,furnitureSeat,stroll=0,onDismount,onWalkingChange,children}:RoomWalkerProps) {
 const blocked=interactionBlocked||stage===0||sizing
 const inputBlocked=blocked||paused
 const root=useRef<HTMLDivElement>(null),petAnchor=useRef<HTMLDivElement>(null)
 const point=useRef<RoomPoint>({x:0,y:0}),positioned=useRef(false),hasMoved=useRef(false)
 const measuredRoom=useRef<{width:number;height:number}|null>(null)
 const lastStroll=useRef(0)
 const paintPosition=useRef<(point:RoomPoint)=>void>(()=>{})
 const drawing=useNativeDrawingBounds(root)
 const body=visibility.forms[ramForm(stage,evolution)].body
 const restingHeadroom=(body[3]-body[1])*1.5
 const headroom=Math.max(restingHeadroom,stage===2?MIDDLE_WALK_RISE*ROOM_PET_BASE.height:0)
 const [{area,floor,walkTop,scale:effectiveScale,maxScale},setLayout]=useState(()=>roomWalkLayout(1000,750,undefined,scale,headroom,undefined,restingHeadroom))
 const minScale=Math.min(maxScale,roomPetScale(ROOM_PET_MIN_SCALE*defaultScale))
 const [drawingArea,setDrawingArea]=useState({top:0,width:1000,height:750})
 const [target,setTarget]=useState<WalkTarget|null>(null),[walkAction,setWalkAction]=useState<string|null>(null)
 const walkingBlocked=blocked||furnitureActive||(target?.automatic===true&&!randomWalk)
 // Keep the original body baseline registered independently of the name label.
 const footOffset=ROOM_PET_BASE.nameOffset+(ROOM_PET_BASE.height-body[3]*1.5)*effectiveScale
 useLayoutEffect(()=>{
  if(decorating)return
  const element=root.current;if(!element)return
  const room=element.parentElement;
  const header=room?.querySelector('.cottage-top'),dock=room?.querySelector('.room-dock');
  const tools=room?.querySelector('.room-side-tools'),footer=room?.querySelector('.classic-footer');
  const measure=()=>{
   const box=element.getBoundingClientRect(),dockRect=dock?.getBoundingClientRect();
   if(box.width<=0||box.height<=0)return;
   const top=Math.max(0,(header?.getBoundingClientRect().bottom??box.top)-box.top);
   const bottom=Math.min(dockRect?.top??box.bottom,footer?.getBoundingClientRect().top??box.bottom)-box.top;
   const width=Math.max(1,(tools?.getBoundingClientRect().left??box.right)-box.left);
   setDrawingArea({top,width,height:Math.max(1,bottom-top-28)});
   const dockSpan=dockRect?{left:dockRect.left-box.left,right:dockRect.right-box.left}:undefined
   const layout=roomWalkLayout(box.width,box.height,dockRect?dockRect.top-box.top:undefined,scale,headroom,dockSpan,restingHeadroom),next=layout.area
   setLayout(layout)
   const center={x:box.width/2,y:box.height/2+restingHeadroom*layout.scale/2};
   // Resizing the pet inside the same room does not move its feet. Clamp
   // only when the new silhouette would leave the walkable area.
   const sameRoomSize=measuredRoom.current?.width===box.width&&measuredRoom.current.height===box.height
   point.current=roomWalkTarget(hasMoved.current||sameRoomSize?point.current:center,next)
   measuredRoom.current={width:box.width,height:box.height};positioned.current=true
   setTarget(previous=>{
    if(!previous)return null
    const clamped=roomWalkTarget(previous,next)
    return clamped.x===previous.x&&clamped.y===previous.y?previous:{...previous,...clamped}
   })
  }
  const observer=new ResizeObserver(measure);observer.observe(element)
  for(const chrome of [header,dock,tools,footer])if(chrome)observer.observe(chrome);
  measure();return()=>observer.disconnect()
 },[decorating,scale,headroom,restingHeadroom])
 useLayoutEffect(()=>{
  const element=petAnchor.current;if(!element)return
  const paint=(position:RoomPoint)=>{
   const anchor={x:position.x,y:position.y+footOffset}
   const fit=drawing&&drawingArea.width>1&&drawingArea.height>1
    ?fitRoomDrawing(drawing,{x:anchor.x,y:anchor.y-drawingArea.top},drawingArea):null
   const x=fit?.x??anchor.x,y=fit?fit.y+drawingArea.top:anchor.y;
   const scale=fit?.scale??1
   element.style.transform=`translate(${x}px,${y}px)${scale<1?` scale(${scale})`:''}`
   if(fit)element.dataset.ramDrawingScale=String(scale)
   else if(element.hasAttribute('data-ram-drawing-scale'))delete element.dataset.ramDrawingScale
   if(drawing)element.style.setProperty('--room-performance-caption',`${Math.max(8,drawing.y+drawing.height+5)}px`);
   else element.style.removeProperty('--room-performance-caption');
   const side=position.x>area.width/2?'left':'right'
   if(element.dataset.speechSide!==side)element.dataset.speechSide=side
   element.dataset.x=position.x.toFixed(2)
   element.dataset.y=position.y.toFixed(2)
  }
  paintPosition.current=paint
  if(positioned.current)paint(point.current)
 },[area,drawing,drawingArea,footOffset])
 useLayoutEffect(()=>{
  if(!furnitureSeat)return
  hasMoved.current=true
  const seat={x:furnitureSeat.x*area.width/100,y:furnitureSeat.y*area.height/100};
  point.current=roomWalkTarget(seat,area)
  paintPosition.current(point.current)
 },[furnitureSeat,area])
 useEffect(()=>()=>onWalkingChange?.(false),[onWalkingChange])
 useEffect(()=>{
  if(walkingBlocked||!target){setWalkAction(null);if(walkingBlocked)setTarget(null);onWalkingChange?.(false);return}
  // Room panels suspend the route. The destination survives until walking is possible again.
  if(paused)return
  const media=window.matchMedia('(prefers-reduced-motion: reduce)')
  // The middle form's hop needs more room above its feet than its idle pose.
  const travelPose=Math.min(point.current.y,target.y)<walkTop?'still':target.x<point.current.x?'walk-left':'walk-right'
  let frame=0,last=0,started=false
  const finish=()=>{point.current=target;paintPosition.current(target);setWalkAction(null);setTarget(null)}
  const tick=(now:number)=>{
   if(media.matches){finish();return}
   const delta=last&&!document.hidden?now-last:0;last=now
   const result=stepRoomWalk(point.current,target,delta,stage>=3?105:125)
   if(result.finished){finish();return}
   point.current=result.point;paintPosition.current(result.point)
   if(!started){started=true;setWalkAction(travelPose)}
   frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
  return()=>cancelAnimationFrame(frame)
 },[target,walkingBlocked,paused,stage,walkTop,onWalkingChange])
 useEffect(()=>{
  if(!randomWalk||walkingBlocked||paused||target||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const timer=window.setInterval(()=>{
   if(document.hidden)return;
   hasMoved.current=true
   onWalkingChange?.(true);
   setTarget({x:floor.left+Math.random()*(floor.right-floor.left),y:floor.top+Math.random()*(floor.bottom-floor.top),automatic:true});
  },10000+Math.random()*8000);
  return()=>window.clearInterval(timer);
 },[randomWalk,walkingBlocked,paused,target,stage,floor,onWalkingChange]);
 useEffect(()=>{
  if(!stroll||lastStroll.current===stroll||!positioned.current||blocked||paused||furnitureActive)return
  lastStroll.current=stroll
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const x=point.current.x>(floor.left+floor.right)/2?floor.left:floor.right
  hasMoved.current=true
  setTarget({...roomWalkTarget({x,y:(floor.top+floor.bottom)/2},area),automatic:false})
  onWalkingChange?.(true)
 },[stroll,blocked,paused,furnitureActive,floor,area,onWalkingChange])
 const go=(next:RoomPoint)=>{
  if(inputBlocked)return
  hasMoved.current=true
  onWalkingChange?.(true)
  onDismount?.()
  setTarget({...roomWalkTarget(next,area),automatic:false})
 }
 useEffect(()=>{
  const element=root.current;if(!element)return
  const redirect=(event:Event)=>{
   if(paused)return
   const detail=(event as CustomEvent<{clientX:number;clientY:number}>).detail,box=element.getBoundingClientRect();if(!detail)return
   // The pet's transparent padding must yield to a visible furniture control
   // underneath it before treating the point as a floor destination.
   const furniture=document.elementsFromPoint(detail.clientX,detail.clientY).map(node=>node.closest<HTMLButtonElement>('[data-room-interactive="true"]')).find(Boolean)
   if(furniture){furniture.click();return}
   go({x:detail.clientX-box.left,y:detail.clientY-box.top})
  }
  element.addEventListener('room-walk-redirect',redirect);return()=>element.removeEventListener('room-walk-redirect',redirect)
 },[area,blocked,paused,onDismount,onWalkingChange])
 const down=(e:PointerEvent<HTMLButtonElement>)=>{
  if(e.button!==0||!e.isPrimary)return
  const box=root.current?.getBoundingClientRect();if(box)go({x:e.clientX-box.left,y:e.clientY-box.top})
 }
 const key=(e:KeyboardEvent<HTMLButtonElement>)=>{
  const delta=({ArrowLeft:[-50,0],ArrowRight:[50,0],ArrowUp:[0,-30],ArrowDown:[0,30]} as Record<string,number[]>)[e.key]
  if(delta){e.preventDefault();go({x:point.current.x+delta[0],y:point.current.y+delta[1]})}
 }
 const motion=walkingBlocked?null:walkAction
 const moving=Boolean(motion)&&!paused
 return <div ref={root} className={`room-walker ${moving?'is-moving':''} ${sizing?'is-sizing':''}`} aria-hidden={decorating||undefined} data-stage={stage} data-moving={moving} data-pet-scale={effectiveScale}
  style={{'--room-pet-width':`${ROOM_PET_BASE.width*effectiveScale}px`,'--room-pet-height':`${ROOM_PET_BASE.height*effectiveScale}px`,'--room-pet-foot-offset':`${footOffset}px`} as CSSProperties}>
  <button className="room-walk-surface" aria-label="小屋地面，点击让拉姆走过去" disabled={inputBlocked} onPointerDown={down} onKeyDown={key}/>
  {!walkingBlocked&&!paused&&target&&<span className="room-walk-target" aria-hidden="true" style={{left:target.x,top:target.y}}/>}
  <div ref={petAnchor} className="room-pet-position">{children(motion)}{sizing&&onScale&&onSizeFinish&&<RoomPetSizeEditor scale={effectiveScale} minScale={minScale} maxScale={maxScale} onChange={onScale}/>}</div>
  {sizing&&onScale&&onSizeFinish&&<RoomPetSizeActions scale={effectiveScale} onDefault={()=>onScale(defaultScale)} onFinish={onSizeFinish}/>}
 </div>
}
