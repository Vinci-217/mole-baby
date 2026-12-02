import {createContext,useCallback,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export const RoomRamPaintSurface = createContext<HTMLElement|null>(null);

type Movable = HTMLElement & {moveBefore?: (node: Node, before: Node|null) => void};

function createStage() {
  const stage=document.createElement('span');
  stage.className='room-ram-stage';
  return stage;
}

/** The room and status card display the same action and playback clock. */
export function useRoomRamSurface() {
  const [stage,setStage]=useState(createStage);
  const stageRef=useRef(stage);
  const sceneRef=useRef<HTMLButtonElement|null>(null);
  const portraitRef=useRef<HTMLDivElement|null>(null);
  const [surface,setSurface]=useState<HTMLElement|null>(null);

  const show=useCallback((target: Movable|null)=>{
    setSurface(target);
    if(!target)return;
    const current=stageRef.current;
    if(current.parentElement===target)return;

    let moved=false;
    if(current.isConnected&&target.isConnected&&target.moveBefore){
      try{target.moveBefore(current,null);moved=true;}catch{}
    }
    if(!moved){
      if(current.parentElement&&current.querySelector('iframe')){
        // An ordinary DOM move reloads an iframe. Mount a fresh player and
        // let its persisted appearance cover loading on older runtimes.
        const replacement=createStage();
        current.remove();
        target.append(replacement);
        stageRef.current=replacement;
        setStage(replacement);
      }else target.append(current);
    }
  },[]);

  const scene=useCallback((node: HTMLButtonElement|null)=>{
    sceneRef.current=node;
    if(!portraitRef.current)show(node);
  },[show]);

  const portrait=useCallback((node: HTMLDivElement|null)=>{
    portraitRef.current=node;
    // The ref is cleared before React removes the portrait from the document.
    show(node??sceneRef.current);
  },[show]);

  return {
    scene,
    portrait,
    // Ref attachment runs after its children. Mount the player only once the
    // portal is connected, so a parked native iframe can be moved into it.
    render: (child: ReactNode)=>surface&&stage.isConnected
      ? createPortal(<RoomRamPaintSurface.Provider value={surface}>{child}</RoomRamPaintSurface.Provider>,stage)
      : null,
  };
}
