import {useEffect,useRef,useState,type ReactNode} from 'react'
import type {PetColor} from '../game'
import type {RamForm} from '../original-actions'
import {frameClipFolder,frameClipRect,type FrameClipSpec} from '../frame-clip-spec'
import {clipPaintBounds,loadFrameClip} from '../frame-clips'
import {prepareFrameAtlases} from '../frame-atlases'
import {createPetSoundClock} from '../pet-audio'
import {itemSoundScore,socialSoundScore} from '../pet-sound-score'
import type {ItemMotion} from '../item-motion'
import {OFFICIAL_LOAD_TIMEOUT} from '../official-clips'
import {useDrawingSurface,type PortraitFrameFit} from '../original-viewport'
import {isPlaybackVisible,onPlaybackVisibilityChange} from '../playback-visibility'
/** Every pose comes from the supplied SWF frame table. No live deformation,
 * prop interpolation, leaf replacement or ActionScript playback is involved. */
export default function FrameClipPlayer({spec,form,color,fromColor,itemMotion,sound,onEnd,onFirstPaint,placement,loop=false,limit,action,paused=false,playInReducedMotion=false,reverse=false,retainPaint=false,fallback}:{spec:FrameClipSpec;form:RamForm;color:PetColor;fromColor?:PetColor;itemMotion?:ItemMotion;sound:boolean;fallback?:ReactNode;loop?:boolean;limit?:number;action?:string;paused?:boolean;playInReducedMotion?:boolean;reverse?:boolean;retainPaint?:boolean;onEnd?:(completed?:boolean)=>void;onFirstPaint?:()=>void;placement?:{left:number;top:number;width:number}}){
 const[ready,setReady]=useState(false)
 const rect=frameClipRect(spec,form)
 const layout=placement??{left:rect.x,top:rect.y/108*100,width:rect.width}
 const [paintedGeometry,setPaintedGeometry]=useState<{width:number;height:number;layout:typeof layout}>()
 const geometry=retainPaint&&paintedGeometry?paintedGeometry:{width:spec.width,height:spec.height,layout}
 const previousPaint=useRef(false)
 const ref=useRef<HTMLCanvasElement>(null),end=useRef(onEnd),voice=useRef(sound);end.current=onEnd;voice.current=sound
 const portraitFit=useRef<PortraitFrameFit|undefined>(undefined)
 const firstPaintReady=useDrawingSurface(ref,`${frameClipFolder(spec)}:${form}`,undefined,true,portraitFit)
 const paint=useRef(onFirstPaint);paint.current=onFirstPaint
 const playback=useRef({paused,refresh:()=>{}});playback.current.paused=paused
 useEffect(()=>playback.current.refresh(),[paused])
 useEffect(()=>{
  const canvas=ref.current,context=canvas?.getContext('2d')
  if(!canvas||!context){end.current?.(false);return}
  delete canvas.dataset.loaded;delete canvas.dataset.loadedColor;delete canvas.dataset.sourceFrame
  delete canvas.dataset.failed;delete canvas.dataset.failureReason
  if(!retainPaint||!previousPaint.current){setReady(false);previousPaint.current=false}
  const media=matchMedia('(prefers-reduced-motion: reduce)')
  let live=true,frame=0,finished=false,deadline:ReturnType<typeof setTimeout>|undefined,redraw:(()=>void)|undefined
  const loading=new AbortController()
  const finish=(completed=true)=>{if(!live||finished)return;finished=true;loading.abort();cancelAnimationFrame(frame);clearTimeout(deadline);audio?.stop();end.current?.(completed)}
  let lastTick:number|undefined
  const visibility=()=>{
   cancelAnimationFrame(frame);lastTick=undefined
   const visible=isPlaybackVisible()
   if(!visible||playback.current.paused)audio?.pause()
   if(visible)redraw?.()
  }
  playback.current.refresh=visibility
  const stopWatching=onPlaybackVisibilityChange(visibility)
  media.addEventListener('change',visibility)
  const audio=itemMotion?createPetSoundClock(itemSoundScore({...itemMotion,duration:spec.durationMs}),()=>voice.current):action?createPetSoundClock(socialSoundScore(action),()=>voice.current):null
  // Loading has its own budget. A slow decode must not consume the entire
  // reading/action duration before the first original frame is ever visible.
  deadline=setTimeout(()=>finish(false),OFFICIAL_LOAD_TIMEOUT)
  // Keep all original poses on mobile with a smaller backing atlas.
  const rasterScale=window.mobile ? .5 : 1
  const cycles=limit===undefined ? (loop?Infinity:1) : Math.max(1,Math.ceil(limit/spec.durationMs))
  void loadFrameClip(spec).then(async clip=>{
   if(!live||finished)return
   const [current,old]=await Promise.all([prepareFrameAtlases(clip.pages,color,rasterScale,loading.signal),
    fromColor&&fromColor!==color?prepareFrameAtlases(clip.pages,fromColor,rasterScale,loading.signal):null])
   if(!live||finished)return
   // Fit the whole gesture once. Transparent atlas margins must not shrink the pet in the card.
   const frameBounds=spec.assetRoot==='daily-frames'&&spec.id==='pet'?clipPaintBounds(clip):undefined
   portraitFit.current=frameBounds?{frame:frameBounds,largest:frameBounds}:undefined
   clearTimeout(deadline)
   let position=0,remaining=0,hasPainted=false,lastSource=-1,lastPose=-1,lastPalette:typeof current|undefined
   const frameMs=1000/clip.fps,totalFrames=spec.frames*cycles
   const draw=(now:number)=>{
    if(!live||finished||!isPlaybackVisible())return
    const firstFrame=!hasPainted
    const held=playback.current.paused
    if(held&&!firstFrame)return
    if(firstFrame&&!firstPaintReady.current()){frame=requestAnimationFrame(draw);return}
    const reduced=media.matches&&!playInReducedMotion&&cycles===Infinity
    // A slow or hidden renderer cannot spend the remaining frames in one
    // callback. Advance at most one source frame per paint and hold the tail.
    if(lastTick!==undefined&&!reduced)remaining+=Math.min(now-lastTick,frameMs)
    lastTick=now
    if(remaining>=frameMs){position++;remaining-=frameMs}
    if(position>=totalFrames){finish(hasPainted);return}
    const ordinal=reduced?0:position%spec.frames;
    const source=reverse?spec.frames-1-ordinal:ordinal,elapsed=position*frameMs+remaining
    const poseIndex=clip.frameMap[source],painted=old&&elapsed<spec.durationMs*.6?old:current
    const tiles=clip.poses[poseIndex]
    if(tiles.length&&(poseIndex!==lastPose||painted!==lastPalette)){
     // Changing backing dimensions erases the canvas. Commit them in the
     // same callback as the first replacement pose, after decoding succeeds.
     if(canvas.width!==spec.width)canvas.width=spec.width
     if(canvas.height!==spec.height)canvas.height=spec.height
     context.clearRect(0,0,spec.width,spec.height)
     for(const [tile,x,y] of tiles){
      const [page,sx,sy,w,h]=clip.rectangles[tile]
      context.save()
      context.beginPath();context.rect(x,y,w,h);context.clip()
      context.globalCompositeOperation='copy'
      context.drawImage(painted[page],sx*rasterScale,sy*rasterScale,w*rasterScale,h*rasterScale,x,y,w,h)
      context.restore()
     }
     lastPose=poseIndex;lastPalette=painted
     canvas.dataset.loadedColor=painted===old?fromColor:color
    }
    if(source!==lastSource){lastSource=source;canvas.dataset.sourceFrame=String(source+1)}
    if(firstFrame&&tiles.length){
     hasPainted=true
     if(retainPaint){
      const clipRect=frameClipRect(spec,form)
      setPaintedGeometry({width:spec.width,height:spec.height,
        layout:placement??{left:clipRect.x,top:clipRect.y/108*100,width:clipRect.width}})
     }
     canvas.dataset.loaded='true';previousPaint.current=true;setReady(true);paint.current?.()
    }
    if(!held){audio?.tick(elapsed);if(!reduced)frame=requestAnimationFrame(draw)}
   }
   redraw=()=>{frame=requestAnimationFrame(draw)};
   draw(performance.now())
  }).catch(error=>{
   if(!live||finished)return
   canvas.dataset.failed='true';canvas.dataset.failureReason=error instanceof Error?error.message:String(error)
   finish(false)
  })
  return()=>{live=false;loading.abort();playback.current.refresh=()=>{};cancelAnimationFrame(frame);clearTimeout(deadline);stopWatching();media.removeEventListener('change',visibility);audio?.stop()}
 },[spec,form,placement,color,fromColor,itemMotion,loop,limit,action,playInReducedMotion,reverse,retainPaint,firstPaintReady])
 return <>{!ready&&fallback}<canvas ref={ref} width={retainPaint?undefined:geometry.width} height={retainPaint?undefined:geometry.height} className={placement?'room-furniture-frame':spec.assetRoot==='daily-frames'?'ram-classic-frame ram-daily-frame':'ram-uploaded-frame'} style={{visibility:ready?'visible':'hidden',position:'absolute',left:`${geometry.layout.left}%`,top:`${geometry.layout.top}%`,width:`${geometry.layout.width}%`,height:'auto',pointerEvents:'none'}} data-sheet={spec.assetRoot==='daily-frames'?'daily':'uploaded'} data-form={form} data-source-form={spec.form} data-uploaded-id={spec.id} data-color={color} data-source-frames={spec.frames} aria-hidden="true"/></>
}
