import {useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {type PetColor,petColorOffsets,petColorName} from '../pet-color';
import {body,ease,gesturePose,leaf,leafGestures,point,type GesturePose,type LeafGesture} from '../leaf-gesture';
import {isPlaybackVisible,onPlaybackVisibilityChange} from '../playback-visibility';
import type {RamProps} from './ram-types';

// Match the idle palette's neutral, shadow and half-white highlight.
function palette(color:PetColor) {
  const channel=(n:number)=>Math.max(0,Math.min(255,n));
  const rgb=(a:number[])=>'rgb('+a.join(',')+')';
  const base=petColorOffsets(color).map(x=>channel(x+255));
  return [rgb(base),rgb(petColorOffsets(color).map(x=>channel(x+204))),rgb(base.map(x=>Math.floor((255+x)/2)))];
}

function Eye({p,side}:{p:GesturePose;side:number}) {
  const id='lid'+useId().replace(/:/g,'');
  const [x,y]=point(p,100+16*side,132);
  const open=(side>0?p.eyeR:p.eye)*(1-p.smile);
  const top=15-32*Math.sqrt(open);
  const opacity=ease(.19,.34,open);
  return <g transform={`translate(${x+p.lookX*.47} ${y+p.lower}) rotate(${p.slant*1.5}) scale(1 ${1-p.squash*.4})`}>
    <clipPath id={id}><path d={`M-17 ${top} Q0 ${top+6*(1-open)} 17 ${top} V21 H-17Z`}/></clipPath>
    <g clipPath={`url(#${id})`} opacity={opacity}>
      <ellipse rx="13.75" ry="16.65" fill="white"/>
      <ellipse cx={-3.4*side+p.lookX} cy={1.3+p.lookY+Math.max(0,top)*.54} rx="5.75" ry="7.05" fill="black"/>
    </g>
    <path opacity={1-opacity} d={`M-9 3 Q0 ${9-26*p.smile} 9 3`} stroke="#08304a" strokeWidth="3.9" strokeLinecap="round" fill="none"/>
    <g opacity={p.blush} transform={`translate(${20*side} 10)`}>
      <ellipse rx="8" ry="4.6" fill="#ff9aaf"/>
      <path d="M-3 1 l1.2 -2 M1 1 l1.2 -2" stroke="#ffd0c8" strokeWidth="1.3"/>
    </g>
  </g>;
}

// Adapted from the owner's middle-blue still. Keep the original 192 × 208 baseline.
function MiddleBody({p,color}:{p:GesturePose;color:PetColor}){
  const b=body(p), [base,dark,gloss]=palette(color);
  return <g>
    <ellipse cx="100" cy="155" rx="74" ry="24" fill="#000" opacity=".28"/>
    <path d={b.edge} fill={dark}/><path d={b.top} fill={base}/><path d={b.gloss} fill={gloss}/>
    <Eye p={p} side={-1}/><Eye p={p} side={1}/>
    {[0,1].map(i=>{
      const l=leaf(i,p);
      return <g key={i}><path d={l.edge} fill={l.shade}/><path d={l.lit} fill="#72ba36"/></g>;
    })}
  </g>;
}

function Cue({p,original}:{p:GesturePose;original:boolean}){
  if(p.question>0)return <g opacity={p.question} transform={`translate(180 ${44-10*p.question}) rotate(12)`}
    strokeLinecap="round" strokeLinejoin="round">
    {[['white',8],['#4767af',4]].map(([stroke,width])=><path key={stroke} fill="none"
      stroke={String(stroke)} strokeWidth={width} d="M-6 -5 C-6 -14 9 -14 6 -4 C5 0 0 0 0 5 M0 12 v.4"/>)}
  </g>;
  const u=p.heart;
  const r=ease(0,.18,u)*(1+.18*Math.sin(u*20)*Math.exp(-u*2))*(1-ease(.72,1,u));
  return <>
    {original&&<g opacity={p.blush} stroke="#fd839c" strokeWidth="3.4" strokeLinecap="round">
      <path d="M23 120l3 -6m3 6l3 -6m126 6l3 -6m3 6l3 -6"/>
    </g>}
    {r>0&&<g transform={`translate(${170+6*Math.sin(3.4*u)} ${124-97*u}) rotate(${12*Math.cos(6*u)}) scale(${r})`}>
      <path d="M0 13 C-3 10 -17 2 -14 -7 Q-10 -16 0 -8 Q10 -16 14 -7 C17 2 3 10 0 13Z" fill="#ff648a"/>
      <path d="M-10 -5 Q-9 -8 -6 -8" stroke="#ffd9dc" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
    </g>}
  </>;
}

type Props=RamProps & {action:LeafGesture;children?:ReactNode};
export default function LeafPerformance({action,paused,color,stage,children,className,onActionEnd}:Props){
  const end=useRef(onActionEnd);
  end.current=onActionEnd;
  const elapsed=useRef(0);
  const [time,setTime]=useState(0);
  const {duration,label}=leafGestures[action];
  useLayoutEffect(()=>{
    if(paused)return;
    let last:number|undefined,request=0;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    function tick(now:number){
      if(!isPlaybackVisible())return;
      if(last!==undefined)elapsed.current+=Math.min(100,now-last);
      last=now;
      if(elapsed.current>=duration){end.current?.();return;}
      setTime(reduced?duration*.4:elapsed.current);
      request=requestAnimationFrame(tick);
    }
    function resume(){
      cancelAnimationFrame(request);last=undefined;
      if(isPlaybackVisible())request=requestAnimationFrame(tick);
    }
    const stop=onPlaybackVisibilityChange(resume);
    resume();
    return ()=>{cancelAnimationFrame(request);stop()};
  },[paused,duration]);
  const p=gesturePose(action,time);
  return <span role="img" aria-label={petColorName(color)+'拉姆 · '+label} data-action={action} data-stage={stage}
    data-color={color} className={`ram-sprite ram-classic ${className??''}`}>
    {children}
    <svg aria-hidden="true" viewBox="0 0 192 208" style={{position:'absolute',inset:0,width:'100%',height:'100%',overflow:'visible',zIndex:6}}>
      {!children&&<g transform="translate(96 170) scale(.94) translate(-96 -170)"><MiddleBody p={p} color={color}/></g>}
      <Cue p={p} original={!!children}/>
    </svg>
  </span>;
}
