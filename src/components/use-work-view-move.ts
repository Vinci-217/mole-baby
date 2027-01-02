import {useEffect,useLayoutEffect,useRef,useState,type KeyboardEvent,type MouseEvent,type PointerEvent,type RefObject} from 'react';

type Point={x:number;y:number};
interface Gesture {
  pointer:number;
  x:number;
  y:number;
  offset:Point;
  moved:boolean;
  prepared?:Promise<boolean>;
  started?:Promise<boolean>;
}

export function useWorkViewMove(surface:RefObject<HTMLElement|null>,native=false) {
  const [offset,setOffset]=useState<Point>({x:0,y:0});
  const gesture=useRef<Gesture|null>(null);
  const dragged=useRef(false);
  const finish=()=>{
    const active=gesture.current;
    gesture.current=null;
    if(active?.prepared)void (active.started??active.prepared).finally(()=>window.desktop?.endPetDrag()).catch(()=>{});
  };
  useEffect(()=>()=>finish(),[]);
  const position=(point:Point)=>{
    const box=surface.current?.getBoundingClientRect();
    if(!box)return;
    const x=box.left-offset.x,y=box.top-offset.y;
    const next={
      x:Math.max(0-x,Math.min(innerWidth-x-box.width,point.x)),
      y:Math.max(0-y,Math.min(innerHeight-y-box.height,point.y)),
    };
    if(next.x!==offset.x||next.y!==offset.y)setOffset(next);
  };
  useLayoutEffect(()=>{
    const node=surface.current;
    if(native||!node)return;
    const fit=()=>position(offset);
    const observer=new ResizeObserver(fit);
    observer.observe(node);
    window.addEventListener('resize',fit);
    return()=>{observer.disconnect();window.removeEventListener('resize',fit);};
  },[offset,native,surface]);
  const down=(event:PointerEvent<HTMLElement>)=>{
    if(event.button!==0||!event.isPrimary||gesture.current)return;
    dragged.current=false;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current={pointer:event.pointerId,x:event.screenX,y:event.screenY,offset,moved:false,
      prepared:native?window.desktop?.preparePetDrag().catch(()=>false):undefined};
  };
  const move=(event:PointerEvent<HTMLElement>)=>{
    const active=gesture.current;
    if(active?.pointer!==event.pointerId)return;
    const dx=event.screenX-active.x,dy=event.screenY-active.y;
    if(!active.moved&&Math.hypot(dx,dy)<4)return;
    active.moved=true;
    dragged.current=true;
    if(native){
      active.started??=Promise.resolve(active.prepared).then(async ready=>
        Boolean(ready&&gesture.current===active&&await window.desktop?.startPetDrag()));
      void active.started.then(ready=>{if(ready&&gesture.current===active)return window.desktop?.dragPetToCursor();}).catch(()=>{});
    }else position({x:active.offset.x+dx,y:active.offset.y+dy});
  };
  const up=(event:PointerEvent<HTMLElement>)=>{
    if(gesture.current?.pointer===event.pointerId)finish();
  };
  const keys=(event:KeyboardEvent<HTMLElement>)=>{
    const delta:Record<string,Point>={ArrowLeft:{x:-12,y:0},ArrowRight:{x:12,y:0},ArrowUp:{x:0,y:-12},ArrowDown:{x:0,y:12}};
    const step=delta[event.key];
    if(!step)return;
    event.preventDefault();event.stopPropagation();
    if(native)void window.desktop?.movePet(step.x,step.y).catch(()=>{});
    else position({x:offset.x+step.x,y:offset.y+step.y});
  };
  // The browser also dispatches a click after pointer capture ends.
  const onClickCapture=(event:MouseEvent<HTMLElement>)=>{
    if(dragged.current&&event.detail!==0){event.preventDefault();event.stopPropagation()}
  };
  return {offset,handle:{onClickCapture,onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerCancel:up,onLostPointerCapture:up,onKeyDown:keys}};
}
