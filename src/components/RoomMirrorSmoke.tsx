import {useEffect,useRef,useState} from 'react';
import {loadAnimationImage} from '../animation-image';
import {magicBoxImage,TRANSFORMATION_SMOKE_IN} from '../magic-box';
import {isPlaybackVisible,onPlaybackVisibilityChange} from '../playback-visibility';

const smokeFrames=TRANSFORMATION_SMOKE_IN;
const swapFrame=Math.max(0,smokeFrames.findIndex(frame=>frame.subject==='box'));
let prepared:Promise<unknown>|undefined;
const preload=()=>prepared??=Promise.all(smokeFrames.map(frame=>loadAnimationImage(magicBoxImage('smoke',frame.smoke))))
  .catch(error=>{prepared=undefined;throw error});

export default function RoomMirrorSmoke({onSwap,onFinish}:{onSwap:()=>void;onFinish:()=>void}){
  const [frame,setFrame]=useState<number|null>(null);
  const callbacks=useRef({onSwap,onFinish});
  callbacks.current={onSwap,onFinish};
  useEffect(()=>{
    let live=true,loaded=false,swapped=false,position=0,elapsed=0,request=0,last:number|undefined;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    function swap(){if(!swapped){swapped=true;callbacks.current.onSwap();}}
    function tick(now:number){
      if(!live||!isPlaybackVisible())return;
      const entry=smokeFrames[position];
      elapsed+=last===undefined?0:Math.min(entry.ms,now-last);
      last=now;
      if(elapsed>=entry.ms){
        if(reduced||position===smokeFrames.length-1){swap();callbacks.current.onFinish();return;}
        elapsed-=entry.ms;
        position++;
        if(position===swapFrame)swap();
        setFrame(smokeFrames[position].smoke);
      }
      request=requestAnimationFrame(tick);
    }
    function refresh(){
      cancelAnimationFrame(request);last=undefined;
      if(loaded&&isPlaybackVisible())request=requestAnimationFrame(tick);
    }
    const dispose=onPlaybackVisibilityChange(refresh);
    void preload().then(()=>{
      if(!live)return;
      if(!smokeFrames.length){swap();callbacks.current.onFinish();return;}
      loaded=true;
      setFrame(smokeFrames[reduced?swapFrame:0].smoke);
      if(reduced||swapFrame===0)swap();
      refresh();
    }).catch(()=>{if(live){swap();callbacks.current.onFinish();}});
    return()=>{live=false;cancelAnimationFrame(request);dispose();};
  },[]);
  return frame===null?null:<img className="room-mirror-smoke" alt="" aria-hidden="true" draggable={false} src={magicBoxImage('smoke',frame)}/>;
}
