import {activeTouches,paintGroundTouch,paintFlightTouch} from '../desktop-games/touch'
import {dailyFrameSpec} from '../daily-frames';
import {classicSheetPlan,canPreloadDrag,type ClassicSheet} from '../classic-sheet-plan';
import FrameClipPlayer from './FrameClipPlayer';
import StudyPlayback from './StudyPlayback';
import OfficialRamClip from './OfficialRamClip';
import OfficialTransformation from './OfficialTransformation';
import {ambientOriginalClip,originalActionClip,originalItemClip,playbackForm,playsInReducedMotion,usesTransformationSmoke} from '../pet-original-actions';
import {needGesture} from '../need-gesture';
import NeedActionCue from './NeedActionCue';
import {isOfficialAction,sleepSources} from '../official-clips';
import {originalStudyActivity,originalStudyFrames} from '../ram-study';
import {preloadRestFrames} from '../ram-rest';
import {uploadedMotion,UPLOADED_TOYS} from '../uploaded-actions';
import {playToolClip,playToolSource} from '../original-play-tools';
import {originalCareClip} from '../original-care';
import {petColorName,petColorOffsets,isCustomPetColor} from '../pet-color';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode,RefObject } from 'react'
import { easeGaze, type PetGaze } from '../pet-attention'
import type { PetColor, Evolution } from '../game'
import { getItemMotion, getItemMotionByAction, getItemMouthAnchor, sampleItemMotion, sampleGentleMouth, colorBlend, type ItemMotion } from '../item-motion'
import { groundedMotion, usesGroundedPose } from '../grounded-motion'
import './Ram.css'
import SocialCue, { paintSocialCue } from './SocialCue'
import { createPetSoundClock } from '../pet-audio'
import { itemSoundScore, socialSoundScore } from '../pet-sound-score'
import { CARE_COLUMNS, CARE_ROWS, getRamActionDuration, sampleRamPose, sampleSeedPose, sampleFlyingPose } from './ram-animation'
import { edgePeekTilt } from '../edge-motion'
import {isDragForm,dragSpec,dragRegistration,sampleDragPose} from '../drag-poses'
import {bodyFrameRegistration} from '../frame-registration'
import {ramForm,sleepPose,affectionFrame,footballSpec,footballPose,footballDuration,slumberEmitter,type RamForm} from '../original-actions'
import {emotionSpec,emotionPose,emotionDuration,emotionViewport,emotionPortraitFrames,isEmotionClip} from '../mood-motion'
import {isPastime,pastimeBody,PASTIME_LABELS} from '../pet-pastimes'
import dizzySource from '../../public/assets/original/dizzy/source.json'
import {dizzyEyes} from '../dizzy-motion'
import RamSchool,{SCHOOL_CLIPS} from './RamSchool'
import {isSchoolAction} from '../pet-school'
import {originalElementClip} from '../element-playback'
import MagicPerformance from './MagicPerformance'
import flight from '../../public/assets/original/flight/runtime.json'
import {createFanMotion,sourceFlightPose,stepFanMotion} from '../fan-motion'
import {tintAtlas} from '../atlas-tint'
import {growthAtlasKey,loadGrowthAtlas,rememberGrowthAtlas} from '../growth-atlas-cache'

import type {RamProps} from './ram-types';
import CareAction,{paintCareAction} from './CareAction';
import {effectiveRamAction} from '../ram-action';
import {DecodedAssetCache} from '../decoded-asset-cache';
import {loadAnimationImage} from '../animation-image';
import {RAM_PORTRAIT_SELECTOR,useDrawingSurface,type PortraitFrameFit} from '../original-viewport';
import {isPlaybackVisible,onPlaybackVisibilityChange} from '../playback-visibility';

type Form = RamForm
type SheetKind = 'dizzy' | 'classic' | 'care' | 'seed' | 'item' | 'grounded' | 'slumber' | 'yawn' | 'drag' | 'affection' | 'gentle' | 'football' | 'emotion-joy' | 'emotion-grumpy' | 'flight'
interface SheetSource { neutral: ImageData; mask: Uint8ClampedArray }
const CELL_WIDTH = 192
const CELL_HEIGHT = 208
const sourceCache=new DecodedAssetCache<SheetSource>(()=>(window.mobile?12:32)*1024**2,
  ({neutral,mask})=>neutral.data.byteLength+mask.byteLength)
const tintedCache=new DecodedAssetCache<HTMLCanvasElement>(()=>(window.mobile?20:40)*1024**2,
  canvas=>canvas.width*canvas.height*4)
const ACTION_NAMES: Record<string, string> = {
  'mood-joy':'开心地舒展开身体','mood-grumpy':'有点闷闷的，轻轻皱起眉头','mood-content':'安心地眯眯眼','mood-dozy':'困倦地打个小哈欠',
  'watch-butterfly':'好奇地看着小蝴蝶', 'look-around':'轻轻转身张望',
  idle: '正在陪伴你', 'walk-right': '向右走', 'running-right': '向右走',
  'walk-left': '向左走', 'running-left': '向左走', pet: '被小手轻轻摸摸',
  waving: '正在打招呼', feed: '开心地吃东西', eat: '开心地吃东西', drink: '正在喝水',
  wash: '正在洗澡', medical: '正在接受照料', use: '正在接受照料',
  sad: '有点难过', failed: '有点难过', sick: '有些不舒服', hungry: '肚子饿了',
  thirsty: '有些口渴', dirty: '需要清洁', tired: '有点困了',
  sleep: '闭着眼睛睡觉，可以轻轻叫醒', wake: '慢慢醒来了', waiting: '安静地等你',
  drag: '被轻轻提起来了', running: '正在活动', play: '和小球一起玩耍', focus: '翻开书安静陪你专注', dizzy: '有点头晕，停下来缓一缓', happy: '很开心', reward: '很开心', review: '很开心',
  peek: '从角落探出头看你', hide: '在角落安静地陪伴',
}
function sheetSpec(form: Form, kind: SheetKind) {
  if(kind==='flight'&&(form==='senior'||form==='classic'||form==='super'))return {width:192*8,height:208*flight.forms[form].rows,neutral:`./assets/original/flight/${form}-neutral.png`,mask:`./assets/original/flight/${form}-mask.png`}
  if(kind==='dizzy')return {width:(form==='seed'?96:192)*2,height:form==='seed'?99:208,neutral:`./assets/original/dizzy/${form}-neutral.png`,mask:`./assets/original/dizzy/${form}-mask.png`}
  if(kind==='gentle')return {width:(form==='seed'?96:CELL_WIDTH)*8,height:form==='seed'?99:CELL_HEIGHT,neutral:`./assets/original/gentle-care/${form}-neutral.png`,mask:`./assets/original/gentle-care/${form}-mask.png`}
  if (kind === 'seed') return { width: 96 * 8, height: 99 * 8, neutral: './assets/original/seed/body.png', mask: './assets/original/seed/body-mask.png' }
  if (kind === 'grounded') return { width: CELL_WIDTH * 5, height: CELL_HEIGHT, neutral: `./assets/original/grounded/${form}-neutral.png`, mask: `./assets/original/grounded/${form}-mask.png` }
  if(kind==='drag'&&isDragForm(form))return {width:dragSpec(form).cell[0]*8,height:dragSpec(form).cell[1]*dragSpec(form).rows,neutral:`./assets/original/drag/${form}-neutral.png`,mask:`./assets/original/drag/${form}-mask.png`}
  if (kind === 'affection') return { width:CELL_WIDTH*8,height:CELL_HEIGHT,neutral:`./assets/original/affection/${form}-neutral.png`,mask:`./assets/original/affection/${form}-mask.png` }
  if (kind === 'yawn') return { width: (form==='seed'?96:CELL_WIDTH)*8, height:form==='seed'?99:CELL_HEIGHT, neutral:`./assets/original/yawn/${form}-neutral.png`, mask:`./assets/original/yawn/${form}-mask.png` }
  if (kind === 'slumber') return { width: (form==='seed'?96:CELL_WIDTH)*8, height:form==='seed'?99:CELL_HEIGHT, neutral:`./assets/original/slumber/${form}-neutral.png`, mask:`./assets/original/slumber/${form}-mask.png` }
  if (kind === 'football') return { width:160*8,height:192*footballSpec(form)!.rows,neutral:`./assets/original/football/${form}-neutral.png`,mask:`./assets/original/football/${form}-mask.png` }
  if(kind==='emotion-joy'||kind==='emotion-grumpy'){
    const emotion=kind==='emotion-joy'?'joy':'grumpy';
    const [,,width,height]=emotionViewport(form,emotion);
    return {width:width*8,height:height*emotionSpec(form,emotion)!.rows,neutral:`./assets/original/emotions/${form}-${emotion}-neutral.png`,mask:`./assets/original/emotions/${form}-${emotion}-mask.png`};
  }
  if (kind === 'care') return { width: CELL_WIDTH * CARE_COLUMNS, height: CELL_HEIGHT * CARE_ROWS, neutral: `./assets/original/care/${form}-neutral.png`, mask: `./assets/original/care/${form}-mask.png` }
  if (kind === 'item') return { width: CELL_WIDTH * CARE_COLUMNS, height: CELL_HEIGHT * 4, neutral: `./assets/original/item-motion/${form}-neutral.png`, mask: `./assets/original/item-motion/${form}-mask.png` }
  return { width: CELL_WIDTH * 8, height: CELL_HEIGHT * 9, neutral: `./assets/classic/${form}-neutral.png`, mask: `./assets/classic/${form}-mask.png` }
}
function getSource(form: Form, kind: SheetKind): Promise<SheetSource> {
  const key = kind === 'seed' ? 'seed' : `${kind}:${form}`
  return sourceCache.get(key,async()=>{
    const spec=sheetSpec(form,kind)
    const canvas = document.createElement('canvas')
    canvas.width = spec.width; canvas.height = spec.height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('无法初始化拉姆图片')
    const neutralImage=await loadAnimationImage(spec.neutral,spec)
    context.drawImage(neutralImage, 0, 0)
    neutralImage.removeAttribute('src')
    const neutral = context.getImageData(0, 0, spec.width, spec.height)
    const maskImage=await loadAnimationImage(spec.mask,spec)
    context.clearRect(0,0,spec.width,spec.height)
    context.drawImage(maskImage,0,0)
    maskImage.removeAttribute('src')
    const mask=context.getImageData(0,0,spec.width,spec.height).data
    canvas.width=0;canvas.height=0
    return {neutral,mask}
  })
}
/** Reproduce the original additive body transform. Coverage masks preserve the
 * original leaves, eye whites, pupils, props and pot. Seed uses the same four
 * colour offsets from adoption onwards, as requested for this desktop pet.
 */
function getTintedSheet(form: Form, color: PetColor, kind: SheetKind): Promise<HTMLCanvasElement> {
  if (['super', 'water', 'wood', 'fire'].includes(form) && !['seed','slumber','yawn','affection','gentle','football','flight','dizzy'].includes(kind)&&!kind.startsWith('emotion-')) kind = 'classic'
  const key = kind === 'seed' ? `seed:${color}` : `${kind}:${form}:${color}`
  const spec=sheetSpec(form,kind),persistentKey=growthAtlasKey(form,color,kind,spec.width,spec.height)
  return tintedCache.get(key,async()=>{
    const saved=await loadGrowthAtlas(persistentKey,spec.width,spec.height)
    if(saved)return saved
    const {neutral,mask}=await getSource(form,kind)
    const canvas = document.createElement('canvas')
    canvas.width = neutral.width; canvas.height = neutral.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法初始化拉姆配色')
    const pixels = new ImageData(new Uint8ClampedArray(neutral.data), neutral.width, neutral.height)
    await tintAtlas(pixels.data,mask,petColorOffsets(color))
    context.putImageData(pixels, 0, 0)
    rememberGrowthAtlas(persistentKey,canvas)
    return canvas
  })
}
/** Body and accessory consume the exact same elapsed event clock. The
 * accessory is moved, not used to resize/re-register the original body. */
function paintItemCue(canvas: HTMLCanvasElement, motion: ItemMotion | undefined, elapsed: number, reduced: boolean) {
  if (!motion) return
  const root = canvas.closest<HTMLElement>('.ram-sprite')
  if (!root) return
  const pose = sampleItemMotion(motion, elapsed, reduced)
  const sourceAnchor = getItemMouthAnchor(canvas.dataset.form, motion, pose.bodyFrame)
  const fit=bodyFrameRegistration(canvas.dataset.form??'seed','gentle')
  const anchor:readonly [number,number]=[sourceAnchor[0]*fit.scaleX+fit.x/CELL_WIDTH*100,sourceAnchor[1]*fit.scaleY+fit.y/CELL_HEIGHT*100]
  paintCareAction(root,motion,elapsed,anchor,reduced,canvas.dataset.form==='seed')

}
/** Readiness describes painted pixels, rather than the next React props. A
 * colour/action switch can retain a canvas while its source loads. */
function usePaintReadiness(ref:RefObject<HTMLCanvasElement|null>,key:string) {
  useLayoutEffect(()=>{const canvas=ref.current;if(canvas){delete canvas.dataset.loaded;delete canvas.dataset.loadedColor}},[ref,key])
}
function ClassicFrames({ form, color, fromColor, action, actionId, itemMotion, sound, gaze, startedAt, onError, onActionEnd }: {
  form: Form; color: PetColor; fromColor?: PetColor; action: string; actionId?: string | number;
  itemMotion?: ItemMotion;
  sound?: boolean; gaze?: RefObject<PetGaze>; startedAt:number;
  onError: () => void; onActionEnd?: (completed?:boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const flightClock = useRef(0)
  const walkClock = useRef(0)
  const eyePosition=useRef<PetGaze>({x:0,y:0})
  const gazeRef=useRef(gaze);gazeRef.current=gaze
  const soundRef=useRef(sound);soundRef.current=sound
  const errorRef = useRef(onError); errorRef.current = onError
  const endRef = useRef(onActionEnd); endRef.current = onActionEnd
  const [ready, setReady] = useState<{ key: string; classic: HTMLCanvasElement; care: HTMLCanvasElement; item: HTMLCanvasElement; grounded?: HTMLCanvasElement; slumber: HTMLCanvasElement; yawn: HTMLCanvasElement; affection:HTMLCanvasElement; drag?:HTMLCanvasElement; gentle:HTMLCanvasElement; previous: (HTMLCanvasElement | undefined)[] | null } | null>(null)
  const needed=useMemo(()=>classicSheetPlan(form,action,Boolean(itemMotion)).join(','),[form,action,Boolean(itemMotion)]);
  const key = `${form}:${color}:${fromColor??''}:${needed}`
  const sheets = ready?.key === key ? ready : null
  usePaintReadiness(canvasRef,`${key}:${action}:${actionId??0}`)
  useEffect(() => {
    let cancelled = false
    const load=async(c:PetColor)=>{
      const kinds=needed.split(',') as ClassicSheet[];
      const values=await Promise.all(kinds.map(kind=>getTintedSheet(form,c,kind)));
      const loaded=Object.fromEntries(kinds.map((kind,index)=>[kind,values[index]])) as Partial<Record<ClassicSheet,HTMLCanvasElement>>;
      const first=values[0];
      return {classic:loaded.classic??first,care:loaded.care??first,item:loaded.item??first,grounded:loaded.grounded,slumber:loaded.slumber??first,gentle:loaded.gentle??first,yawn:loaded.yawn??first,affection:loaded.affection??first,drag:loaded.drag};
    };
    Promise.all([load(color),fromColor&&fromColor!==color?load(fromColor):null]).then(([current,old])=>{if(!cancelled)setReady({key,...current,previous:old?[old.classic,old.care,old.item,old.grounded,old.slumber,old.gentle,old.drag]:null})}).catch(()=>{if(!cancelled)errorRef.current()});
    return () => { cancelled = true }
  }, [form, color, fromColor, key])
  // Warm the next likely interaction only after a resting body has appeared.
  // Failure is optional here; an actual drag will retry through the normal path.
  useEffect(()=>{
    if(!sheets||!canPreloadDrag(form)||!['idle','waiting'].includes(action)||sheets.drag)return;
    let live=true;
    const timer=setTimeout(()=>{void getTintedSheet(form,color,'drag').then(drag=>{if(live)setReady(previous=>previous?.key===key?{...previous,drag}:previous)}).catch(()=>{})},250);
    return()=>{live=false;clearTimeout(timer)};
  },[key,Boolean(sheets),form,color,action]);
  useEffect(() => {
    const canvas = canvasRef.current, context = canvas?.getContext('2d')
    if (!canvas || !context || !sheets) return
    const walking = action.includes('walk') || action.includes('running-')
    if(!walking)walkClock.current=0
    const soundClock=createPetSoundClock(itemMotion?itemSoundScore(itemMotion):socialSoundScore(action),()=>soundRef.current===true)
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let request = 0, elapsed = 0, last = 0, inView = true, ended = false, stopped = false, previous = '',began:number|undefined
    const paint = (now: number) => {
      if (stopped || !canvas.isConnected || !isPlaybackVisible() || !inView) { last = 0; return }
      const delta=last&&now-last<250?Math.max(0,now-last):0
      if(began===undefined)began=Math.max(startedAt,now)
      elapsed=['idle','waiting','still','drag'].includes(action)?elapsed+delta:Math.max(0,now-began)
      flightClock.current+=delta
      if(walking)walkClock.current+=delta
      eyePosition.current=media.matches?{x:0,y:0}:easeGaze(eyePosition.current,gazeRef.current?.current??{x:0,y:0},delta)
      last = now
      const reduced=media.matches&&!playsInReducedMotion(action)
      const pose = ['senior', 'super', 'water', 'wood', 'fire'].includes(form) ? sampleFlyingPose(action, elapsed, reduced, form, flightClock.current) : sampleRamPose(action, walking?walkClock.current:elapsed, reduced, form)
      if(!media.matches||action!=='focus')soundClock.tick(elapsed)
      paintItemCue(canvas, itemMotion, elapsed, media.matches)
      paintSocialCue(canvas, form === 'junior' ? 1 : form === 'middle' ? 2 : form === 'senior' ? 3 : 4, action, elapsed, reduced, ['super','water','wood','fire'].includes(form) ? form as Evolution : undefined)
      const mix=itemMotion?.gesture==='recolor'?colorBlend(elapsed,itemMotion.duration,media.matches):1
      const grounded = pose.sheet!=='slumber' && pose.sheet!=='yawn' && sheets.grounded && usesGroundedPose(form,action) ? groundedMotion(form,action,elapsed,flightClock.current,reduced,eyePosition.current) : null
      const root=canvas.closest<HTMLElement>('.ram-sprite');
      if(grounded&&!media.matches){
        if(form==='middle')grounded.leafAngle+=Number(root?.style.getPropertyValue('--pull-leaf')||0)
        // Only the desktop games set this cue. Reuse the atlas's half blink
        // and happy eyelids, leaving the normal idle clock untouched.
        const lids=root?.dataset.gameLids
        if(lids==='1'||lids==='2')grounded.frame=Number(lids)
      }
      const drag=isDragForm(form)&&sheets.drag&&(action==='drag'||['idle','waiting'].includes(action)&&root?.dataset.pullPhase==='release')?sampleDragPose(form,Number(root?.style.getPropertyValue('--drag-view')||0),Number(root?.style.getPropertyValue('--drag-distance')||0),media.matches):null;
      const gentle=Boolean(itemMotion),affection=action==='pet'&&(media.matches||elapsed>=180&&elapsed<2200);
      const sheet=drag?'drag':affection?'affection':gentle?'gentle':grounded?'grounded':pose.sheet??'classic', frame=drag?drag.frame:affection?affectionFrame(elapsed,media.matches):gentle?sampleGentleMouth(itemMotion!,elapsed,media.matches):grounded?.frame??pose.frame, row=drag?drag.row:affection||gentle||grounded?0:pose.row
      const layout=sheet==='drag'&&isDragForm(form)?dragSpec(form):null,drawWidth=layout?.cell[0]??CELL_WIDTH,drawHeight=layout?.cell[1]??CELL_HEIGHT,origin=layout?.origin??[0,0]
      const dragFit=layout&&isDragForm(form)?dragRegistration(form):null
      const registration=dragFit?{scaleX:dragFit.scale,scaleY:dragFit.scale,x:dragFit.x,y:dragFit.y}:bodyFrameRegistration(form,sheet,row)
      if(canvas.width!==drawWidth||canvas.height!==drawHeight){canvas.width=drawWidth;canvas.height=drawHeight;previous=''}
      if(origin[0]||origin[1]||drawWidth!==CELL_WIDTH||drawHeight!==CELL_HEIGHT||registration.scaleX!==1||registration.scaleY!==1){
        canvas.style.position='absolute';canvas.style.left=`${(origin[0]*registration.scaleX+registration.x)/CELL_WIDTH*100}%`;canvas.style.top=`${(origin[1]*registration.scaleY+registration.y)/CELL_HEIGHT*100}%`;canvas.style.width=`${drawWidth*registration.scaleX/CELL_WIDTH*100}%`;canvas.style.height=`${drawHeight*registration.scaleY/CELL_HEIGHT*100}%`
      }else for(const name of ['position','left','top','width','height'])canvas.style.removeProperty(name)
      canvas.style.objectFit=registration.scaleX===registration.scaleY?'':'fill';
      canvas.dataset.dragOriginX=String(origin[0]);canvas.dataset.dragOriginY=String(origin[1])
      canvas.dataset.registrationX=String(registration.scaleX);canvas.dataset.registrationY=String(registration.scaleY)
      const touch=grounded&&!media.matches&&root?activeTouches.get(root):undefined
      const signature = `${touch?.t??''}:${sheet}:${row}:${frame}:${Math.round(mix*255)}:${grounded?`${grounded.eyeX.toFixed(2)}:${grounded.eyeY.toFixed(2)}:${grounded.leafAngle.toFixed(2)}`:''}`
      if (signature !== previous) {
        context.clearRect(0, 0, drawWidth, drawHeight)
        const target=sheet==='drag'?sheets.drag!:sheet==='affection'?sheets.affection:sheet==='gentle'?sheets.gentle:sheet==='grounded'?sheets.grounded!:sheet==='yawn'?sheets.yawn:sheet==='slumber'?sheets.slumber:sheet==='care'?sheets.care:sheet==='item'?sheets.item:sheets.classic
        const old=sheets.previous?.[sheet==='drag'?6:sheet==='gentle'?5:sheet==='slumber'?4:sheet==='grounded'?3:sheet==='care'?1:sheet==='item'?2:0]
        const draw=(source:HTMLCanvasElement)=>{
          if(touch&&!drag&&!affection){paintGroundTouch(context,source,frame,touch);return}
          context.drawImage(source,frame*drawWidth,row*drawHeight,drawWidth,drawHeight,0,0,drawWidth,drawHeight)
          if(grounded&&!affection&&!drag){
            if(frame===0)context.drawImage(source,3*CELL_WIDTH,0,CELL_WIDTH,CELL_HEIGHT,grounded.eyeX,grounded.eyeY,CELL_WIDTH,CELL_HEIGHT)
            context.save();context.translate(96,110);context.rotate(grounded.leafAngle*Math.PI/180);context.translate(-96,-110)
            context.drawImage(source,4*CELL_WIDTH,0,CELL_WIDTH,CELL_HEIGHT,0,0,CELL_WIDTH,CELL_HEIGHT);context.restore()
          }
        }
        if(old&&mix<1){draw(old);context.globalAlpha=mix}
        draw(target);context.globalAlpha=1
        if(grounded){canvas.dataset.gazeX=grounded.eyeX.toFixed(2);canvas.dataset.gazeY=grounded.eyeY.toFixed(2)}
        canvas.dataset.row=String(row);canvas.dataset.frame=String(frame);canvas.dataset.sheet=sheet;canvas.dataset.loaded='true';canvas.dataset.loadedColor=color;previous=signature
      }

      if(drag){canvas.dataset.dragView=drag.direction;canvas.dataset.dragPhase=String(drag.phase)}else{delete canvas.dataset.dragView;delete canvas.dataset.dragPhase}
      if (pose.finished && !ended) { ended = true; endRef.current?.() }
      if (!ended && action !== 'still' && (!media.matches || getRamActionDuration(action) !== null)) request = requestAnimationFrame(paint)
    }
    const sprite=canvas.closest<HTMLElement>('.ram-sprite')
    const syncDrag=()=>{
      if(action!=='drag'&&!(['idle','waiting'].includes(action)&&sprite?.dataset.pullPhase==='release'))return
      cancelAnimationFrame(request);request=0;paint(performance.now())
    }
    sprite?.addEventListener('ram-drag-motion',syncDrag)
    const resume = () => { cancelAnimationFrame(request); last = 0; previous = ''; request = requestAnimationFrame(paint) }
    const observer = new IntersectionObserver(entries => { inView = entries.some(e => e.isIntersecting); resume() })
    observer.observe(canvas); resume()
    const stopWatching=onPlaybackVisibilityChange(resume)
    media.addEventListener('change', resume);canvas.addEventListener('ram-wardrobe-change',resume)
    return () => { soundClock.stop();stopped = true; cancelAnimationFrame(request); observer.disconnect(); stopWatching(); media.removeEventListener('change', resume);canvas.removeEventListener('ram-wardrobe-change',resume);sprite?.removeEventListener('ram-drag-motion',syncDrag) }
  }, [sheets, action, actionId, itemMotion, form, startedAt])
  return <canvas ref={canvasRef} className="ram-classic-frame" width={192} height={208} aria-hidden="true" data-form={form} data-color={color}/>
}
/** A single original source image includes both pet and ball. The larger
 * transparent canvas leaves the physical 100px pet/hit box unchanged. */
function FootballFrames({form,color,actionId,sound,startedAt,performanceClock,playInReducedMotion,onError,onActionEnd}:{form:Form;color:PetColor;actionId?:number|string;sound?:boolean;startedAt:number;performanceClock:RefObject<{began:number|undefined;lastAudioElapsed?:number}>;playInReducedMotion:boolean;onError:()=>void;onActionEnd?:()=>void}) {
  const ref=useRef<HTMLCanvasElement>(null),soundRef=useRef(sound),endRef=useRef(onActionEnd),errorRef=useRef(onError)
  soundRef.current=sound;endRef.current=onActionEnd;errorRef.current=onError
  usePaintReadiness(ref,`${form}:${color}:${actionId??0}`)
  const firstPaintReady=useDrawingSurface(ref,`${form}:${color}:${actionId??0}`)
  useEffect(()=>{
    let cancelled=false,request=0,ended=false,source:HTMLCanvasElement|null=null,previous=-1,elapsed=0,last:number|undefined
    const canvas=ref.current,context=canvas?.getContext('2d'),media=window.matchMedia('(prefers-reduced-motion: reduce)')
    if(!canvas||!context)return
    const score=socialSoundScore('play',form)
    score.cues=score.cues.filter(c=>c.at>(performanceClock.current.lastAudioElapsed??-1))
    const audio=createPetSoundClock(score,()=>soundRef.current===true)
    const paint=(now:number)=>{
      if(cancelled||!source||!canvas.isConnected||!isPlaybackVisible())return
      if(previous<0&&!firstPaintReady.current()){request=requestAnimationFrame(paint);return}
      if(last!==undefined)elapsed+=Math.min(now-last,1000/24);last=now
      const pose=footballPose(form,elapsed,media.matches&&!playInReducedMotion)
      if(!media.matches)audio.tick(elapsed)
      performanceClock.current.lastAudioElapsed=elapsed
      if(previous!==pose.frame){context.clearRect(0,0,160,192);context.drawImage(source,pose.frame%8*160,Math.floor(pose.frame/8)*192,160,192,0,0,160,192);previous=pose.frame}

      canvas.dataset.loaded='true';canvas.dataset.loadedColor=color;canvas.dataset.frame=String(pose.frame);canvas.dataset.sourceFrame=String(pose.sourceFrame);canvas.dataset.nearBall=String(pose.nearBall)
      if(pose.finished&&!ended){ended=true;endRef.current?.()}
      if(!ended)request=requestAnimationFrame(paint)
    }
    const resume=()=>{cancelAnimationFrame(request);last=undefined;previous=-1;if(source)request=requestAnimationFrame(paint)}
    getTintedSheet(form,color,'football').then(value=>{if(!cancelled){source=value;resume()}}).catch(()=>{if(!cancelled)errorRef.current()})
    const stopWatching=onPlaybackVisibilityChange(resume)
    media.addEventListener('change',resume);canvas.addEventListener('ram-wardrobe-change',resume)
    return()=>{cancelled=true;cancelAnimationFrame(request);audio.stop();stopWatching();media.removeEventListener('change',resume);canvas.removeEventListener('ram-wardrobe-change',resume)}
  },[form,color,actionId,startedAt,performanceClock,playInReducedMotion,firstPaintReady])
  return <canvas ref={ref} className="ram-classic-frame ram-football-frame" width={160} height={192} data-sheet="football" data-form={form} data-color={color} data-duration={footballDuration(form)} aria-hidden="true"/>
}
function EmotionFrames({form,color,action,actionId,performanceClock,onError,onActionEnd}:{form:Form;color:PetColor;action:string;actionId?:number|string;performanceClock:RefObject<{began:number|undefined}>;onError:()=>void;onActionEnd?:()=>void}) {
  const ref=useRef<HTMLCanvasElement>(null),endRef=useRef(onActionEnd),errorRef=useRef(onError);endRef.current=onActionEnd;errorRef.current=onError
  const emotion=action==='mood-joy'?'joy':'grumpy';
  const [left,top,width,height]=emotionViewport(form,emotion);
  const portraitFrames=useMemo(()=>emotionPortraitFrames(form,emotion),[form,emotion]);
  const portraitFit=useRef<PortraitFrameFit|undefined>(undefined);
  usePaintReadiness(ref,`${form}:${color}:${action}:${actionId??0}`)
  const firstPaintReady=useDrawingSurface(ref,`${form}:${action}:${actionId??0}`,undefined,true,portraitFit)
  useEffect(()=>{
    let cancelled=false,request=0,ended=false,source:HTMLCanvasElement|null=null,previous=-1,elapsed=0,last:number|undefined
    const canvas=ref.current,context=canvas?.getContext('2d'),media=window.matchMedia('(prefers-reduced-motion: reduce)')
    if(!canvas||!context)return
    const paint=(now:number)=>{
      if(cancelled||!source||!canvas.isConnected||!isPlaybackVisible())return
      if(previous<0&&!firstPaintReady.current()){request=requestAnimationFrame(paint);return}
      if(last!==undefined)elapsed+=Math.min(now-last,1000/24);last=now
      const pose=emotionPose(form,action,elapsed,media.matches&&!playsInReducedMotion(action))
      if(previous!==pose.frame){
        portraitFit.current=portraitFrames?.[pose.frame];
        if(portraitFit.current&&canvas.closest(RAM_PORTRAIT_SELECTOR))firstPaintReady.current();
        context.clearRect(0,0,width,height);
        context.drawImage(source,pose.frame%8*width,Math.floor(pose.frame/8)*height,width,height,0,0,width,height);
        previous=pose.frame;
      }

      canvas.dataset.loaded='true';canvas.dataset.loadedColor=color;canvas.dataset.frame=String(pose.frame);canvas.dataset.sourceFrame=String(pose.sourceFrame)
      if(pose.finished&&!ended){ended=true;endRef.current?.()}
      if(!ended)request=requestAnimationFrame(paint)
    }
    const resume=()=>{cancelAnimationFrame(request);last=undefined;previous=-1;if(source)request=requestAnimationFrame(paint)}
    getTintedSheet(form,color,action==='mood-joy'?'emotion-joy':'emotion-grumpy').then(value=>{if(!cancelled){source=value;resume()}}).catch(()=>{if(!cancelled)errorRef.current()})
    const stopWatching=onPlaybackVisibilityChange(resume)
    media.addEventListener('change',resume);canvas.addEventListener('ram-wardrobe-change',resume)
    return()=>{cancelled=true;cancelAnimationFrame(request);stopWatching();media.removeEventListener('change',resume);canvas.removeEventListener('ram-wardrobe-change',resume)}
  },[form,color,action,actionId,performanceClock,width,height,firstPaintReady,portraitFrames])
  return <canvas ref={ref} className="ram-classic-frame ram-emotion-frame" width={width} height={height}
    style={{position:'absolute',left:`${left/CELL_WIDTH*100}%`,top:`${top/CELL_HEIGHT*100}%`,width:`${width/CELL_WIDTH*100}%`,height:`${height/CELL_HEIGHT*100}%`}}
    data-sheet={action} data-form={form} data-color={color} data-duration={emotionDuration(action,form)} aria-hidden="true"/>
}
function SeedBody({ color, fromColor, action, actionId, itemMotion, sound, startedAt, onActionEnd }: { color: PetColor; fromColor?: PetColor; action: string; actionId?: string | number; itemMotion?: ItemMotion; sound?: boolean; startedAt:number; onActionEnd?: (completed?:boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const soundRef=useRef(sound);soundRef.current=sound
  const endRef = useRef(onActionEnd); endRef.current = onActionEnd
  usePaintReadiness(ref,`${color}:${fromColor??''}:${action}:${actionId??0}`)
  useEffect(() => {
    const canvas=ref.current;if(!canvas)return
    const soundClock=createPetSoundClock(itemMotion?itemSoundScore(itemMotion):socialSoundScore(action),()=>soundRef.current===true)
    let cancelled = false, request = 0, elapsed = 0, last = 0, previous = '', ended = false, began: number | undefined
    let source: HTMLCanvasElement | null = null, oldSource: HTMLCanvasElement | null = null, slumber:HTMLCanvasElement|null=null,yawn:HTMLCanvasElement|null=null,gentle:HTMLCanvasElement|null=null,oldGentle:HTMLCanvasElement|null=null
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const paint = (now: number) => {
      if (cancelled || !source || ref.current!==canvas || !canvas.isConnected || !isPlaybackVisible()) { last = 0; return }
      const delta=last&&now-last<250?now-last:0
      began??=Math.max(startedAt,now)
      elapsed=['idle','waiting','still','drag'].includes(action)?elapsed+delta:Math.max(0,now-began)
      last = now
      const isGentle=Boolean(itemMotion);
      const reduced=media.matches&&!playsInReducedMotion(action)
      const pose = isGentle?{...sampleSeedPose(action,elapsed,reduced),frame:sampleGentleMouth(itemMotion!,elapsed,media.matches)}:sampleSeedPose(action, elapsed, reduced)
      if(!media.matches||action!=='focus')soundClock.tick(elapsed)
      if (ref.current) { paintItemCue(ref.current, itemMotion, elapsed, media.matches); paintSocialCue(ref.current, 0, action, elapsed, reduced) }
      const sleepy=action==='sleep'||action==='wake'&&elapsed<240||action==='mood-dozy'&&('sheet' in pose && pose.sheet==='slumber');
      const yawning=action==='sleep'?sleepPose(elapsed,media.matches).sheet==='yawn':false;
      const activeSource=sleepy?(yawning?yawn!:slumber!):isGentle?gentle!:source,old=isGentle?oldGentle:oldSource;
      const mix=itemMotion?.gesture==='recolor'?colorBlend(elapsed,itemMotion.duration,media.matches):1;const signature=`${sleepy}:${yawning}:${pose.frame}:${Math.round(mix*255)}`;
      if (previous !== signature) {
        const c = ref.current?.getContext('2d')
        if(c){c.clearRect(0,0,96,99);if(old&&mix<1){c.drawImage(old,pose.frame%8*96,Math.floor(pose.frame/8)*99,96,99,0,0,96,99);c.globalAlpha=mix;}c.drawImage(activeSource,pose.frame%8*96,Math.floor(pose.frame/8)*99,96,99,0,0,96,99);c.globalAlpha=1;}
        if (ref.current) { ref.current.dataset.loaded = 'true'; ref.current.dataset.loadedColor=color; ref.current.dataset.frame = String(pose.frame);ref.current.dataset.sheet=sleepy?(yawning?'yawn':'slumber'):isGentle?'gentle':'seed' }
        previous = signature
      }

      if (pose.finished && !ended) { ended = true; endRef.current?.() }
      if (!ended && action !== 'still' && (!media.matches || getRamActionDuration(action) !== null)) request = requestAnimationFrame(paint)
    }
    const resume = () => { cancelAnimationFrame(request); last = 0; previous = ''; if (source) request = requestAnimationFrame(paint) }
    const needsSleep=['sleep','wake','mood-dozy'].includes(action)
    Promise.all([getTintedSheet('junior',color,'seed'),fromColor?getTintedSheet('junior',fromColor,'seed'):null,needsSleep?getTintedSheet('seed',color,'slumber'):null,needsSleep?getTintedSheet('seed',color,'yawn'):null,itemMotion?getTintedSheet('seed',color,'gentle'):null,itemMotion&&fromColor?getTintedSheet('seed',fromColor,'gentle'):null]).then(([loaded,old,sleep,yawnSheet,eat,oldEat])=>{if(!cancelled){source=loaded;oldSource=old;slumber=sleep;yawn=yawnSheet;gentle=eat;oldGentle=oldEat;resume()}}).catch(()=>{})
    const stopWatching=onPlaybackVisibilityChange(resume)
    media.addEventListener('change', resume);canvas.addEventListener('ram-wardrobe-change',resume)
    return () => { soundClock.stop();cancelled = true; cancelAnimationFrame(request); stopWatching(); media.removeEventListener('change', resume);canvas.removeEventListener('ram-wardrobe-change',resume) }
  }, [color, fromColor, action, actionId, itemMotion, startedAt])
  return <canvas ref={ref} width={96} height={99} className="seed-body-frame" aria-hidden="true" data-form="seed" data-color={color}/>
}
/** Only source pupils move; the eye whites, body and outfit keep one registration. */
function DizzyFrames({form,color,startedAt,onError,onActionEnd}:{form:Form;color:PetColor;startedAt:number;onError?:()=>void;onActionEnd?:(completed?:boolean)=>void}){
 const ref=useRef<HTMLCanvasElement>(null),end=useRef(onActionEnd),error=useRef(onError),w=form==='seed'?96:192,h=form==='seed'?99:208;end.current=onActionEnd;error.current=onError;
 usePaintReadiness(ref,`${form}:${color}:dizzy`)
 useEffect(()=>{
  let cancelled=false,request=0,finished=false,deadline:ReturnType<typeof setTimeout>|undefined;const canvas=ref.current,ctx=canvas?.getContext('2d'),media=matchMedia('(prefers-reduced-motion: reduce)');if(!canvas||!ctx)return
  let sheet:HTMLCanvasElement|null=null,began=startedAt;
  const finish=(completed=true)=>{if(!cancelled&&!finished){finished=true;end.current?.(completed)}};
  const paint=(now:number)=>{
   if(cancelled||!canvas.isConnected||!sheet||!isPlaybackVisible())return
   const elapsed=Math.max(0,now-began),pose=dizzyEyes(elapsed,media.matches,dizzySource.forms[form==='classic'?'super':form].orbit)
   const body=sheet;ctx.clearRect(0,0,w,h);ctx.drawImage(body,0,0,w,h,0,0,w,h);ctx.drawImage(body,w,0,w,h,pose.x,pose.y,w,h)

   canvas.dataset.loaded='true';canvas.dataset.loadedColor=color;canvas.dataset.sheet='dizzy';canvas.dataset.pupilX=pose.x.toFixed(3);canvas.dataset.pupilY=pose.y.toFixed(3)
   if(pose.finished)finish();else if(!media.matches)request=requestAnimationFrame(paint)
  }
  const resume=()=>{cancelAnimationFrame(request);request=requestAnimationFrame(paint)}
  getTintedSheet(form,color,'dizzy').then(source=>{if(!cancelled){sheet=source;began=Math.max(startedAt,performance.now());deadline=setTimeout(()=>finish(),3200);resume()}}).catch(()=>{if(!cancelled){error.current?.();finish(false)}})
  const stopWatching=onPlaybackVisibilityChange(resume)
  canvas.addEventListener('ram-wardrobe-change',resume);media.addEventListener('change',resume)
  return()=>{cancelled=true;cancelAnimationFrame(request);clearTimeout(deadline);canvas.removeEventListener('ram-wardrobe-change',resume);stopWatching();media.removeEventListener('change',resume)}
 },[form,color,startedAt,w,h,onError])
 return <canvas ref={ref} className={form==='seed'?'seed-body-frame':'ram-classic-frame'} width={w} height={h} data-form={form} data-color={color} aria-hidden="true"/>
}
type FlightForm='senior'|'classic'|'super';
const flightActions=new Set(['idle','waiting','still','drag','pet','focus','mood-content','watch-butterfly','look-around','waving','walk-left','walk-right','running-left','running-right']);
function hasFlightRig(form:string,action:string):form is FlightForm{return ['senior','classic','super'].includes(form)&&flightActions.has(action)}
/** Drag speed changes the senior loop's playback rate. Each selected frame
 * retains the source's body, leaf placements and perspective. */
function OriginalFlightFrames({form,color,action,actionId,startedAt,onError,onActionEnd,sound,rawDaily=false}:{sound?:boolean;rawDaily?:boolean;form:FlightForm;color:PetColor;action:string;actionId?:number|string;startedAt:number;onError:()=>void;onActionEnd?:()=>void}){
 const ref=useRef<HTMLCanvasElement>(null),phase=useRef(0),fan=useRef(createFanMotion());
 const voice=useRef(sound);voice.current=sound;
 const end=useRef(onActionEnd),error=useRef(onError);end.current=onActionEnd;error.current=onError;
 usePaintReadiness(ref,`${form}:${color}:${action}:${actionId??0}`);
 useEffect(()=>{
  const canvas=ref.current,context=canvas?.getContext('2d');if(!canvas||!context)return;
  let live=true,request=0,last=0,finished=false,source:HTMLCanvasElement|null=null,previous='',began:number|undefined;
  const audio=action==='pet'?createPetSoundClock(socialSoundScore(action),()=>voice.current===true):null;
  const media=matchMedia('(prefers-reduced-motion: reduce)'),spec=flight.forms[form];
  const drawCell=(sheet:HTMLCanvasElement,index:number)=>context.drawImage(sheet,index%8*192,Math.floor(index/8)*208,192,208,0,0,192,208);
  const paint=(now:number)=>{
   if(!live||!source||!canvas.isConnected||!isPlaybackVisible()){last=0;return}
   const delta=last?Math.min(100,Math.max(0,now-last)):0;last=now;
   const root=canvas.closest<HTMLElement>('.ram-sprite'),still=action==='still',reduced=still||media.matches&&!playsInReducedMotion(action);
   const direction=action.includes('left')?'left':action.includes('right')?'right':'down',clip=spec.clips[direction];
   const interactive=form==='senior'&&direction==='down';
   began??=Math.max(startedAt,now)
   const elapsed=Math.max(0,now-began),speed=parseFloat(root?.style.getPropertyValue('--drag-horizontal-speed')||'0');
   // Petting continues the original front loop at source fps. Only a drag
   // changes playback speed, and only the games apply their contact poses.
   const beat=reduced?1:Number(root?.dataset.gameBeat||1);
   if(interactive)stepFanMotion(fan.current,delta,speed,reduced);
   const dragRate=interactive&&!rawDaily&&action==='drag'?1+Math.max(0,fan.current.speed-.28)*.55:1;
   phase.current+=delta*beat*dragRate;
   const pose=sourceFlightPose(clip,reduced?0:phase.current,flight.fps);
   const touch=!reduced&&action!=='pet'&&direction==='down'&&root?activeTouches.get(root):undefined;
   const index=interactive&&root?.dataset.crownHidden==='true'?flight.forms.senior.bodyIndex:pose.index;
   const signature=index+':'+(touch?.t??'');
   if(signature!==previous){
    context.clearRect(0,0,192,208);
    if(touch)paintFlightTouch(context,source,index,touch);
    else drawCell(source,index);
    previous=signature;
   }
   audio?.tick(elapsed);
   paintSocialCue(canvas,form==='senior'?3:4,action,elapsed,reduced,form==='senior'?undefined:form);
   canvas.dataset.loaded='true';canvas.dataset.loadedColor=color;canvas.dataset.frame=String(index);canvas.dataset.sourceFrame=String(pose.sourceFrame);canvas.dataset.frameCount=String(clip.frames.length);canvas.dataset.row=String(Math.floor(index/8));canvas.dataset.direction=direction;
   if(interactive){canvas.dataset.fanSpeed=fan.current.speed.toFixed(3);canvas.dataset.fanBlades=String(flight.forms.senior.bladeCount);canvas.dataset.rotorFrame=String(pose.sourceFrame)}
   const duration=getRamActionDuration(action,form);
   if(duration!==null&&elapsed>=duration&&!finished){finished=true;end.current?.()}
   if(!still&&(!media.matches||duration!==null))request=requestAnimationFrame(paint);
  };
  const resume=()=>{cancelAnimationFrame(request);last=0;previous='';if(source)request=requestAnimationFrame(paint)};
  void getTintedSheet(form,color,'flight').then(sheet=>{if(live){source=sheet;resume()}}).catch(()=>{if(live)error.current()});
  const stopWatching=onPlaybackVisibilityChange(resume)
  canvas.addEventListener('ram-wardrobe-change',resume);media.addEventListener('change',resume);
  return()=>{live=false;audio?.stop();cancelAnimationFrame(request);canvas.removeEventListener('ram-wardrobe-change',resume);stopWatching();media.removeEventListener('change',resume)};
 },[form,color,action,actionId,startedAt,rawDaily]);
 return <canvas ref={ref} width={192} height={208} className="ram-classic-frame ram-original-flight" data-sheet="flight" data-form={form} data-color={color} aria-hidden="true"/>;
}

/** Keep classic's own golden crown/body for sleep and small-mouth care too. */
function ClassicGentleFrames({color,fromColor,action,actionId,startedAt,itemMotion,sound,onError,onActionEnd}:{color:PetColor;fromColor?:PetColor;action:string;actionId?:string|number;startedAt:number;itemMotion?:ItemMotion;sound?:boolean;onError:()=>void;onActionEnd?:()=>void}){
 const ref=useRef<HTMLCanvasElement>(null),end=useRef(onActionEnd),error=useRef(onError),voice=useRef(sound);end.current=onActionEnd;error.current=onError;voice.current=sound;
 usePaintReadiness(ref,`${color}:${fromColor??''}:${action}:${actionId??0}`);
 useEffect(()=>{
  const canvas=ref.current,ctx=canvas?.getContext('2d');if(!canvas||!ctx)return;
  let live=true,request=0,finished=false;const media=matchMedia('(prefers-reduced-motion: reduce)');
  const audio=createPetSoundClock(itemMotion?itemSoundScore(itemMotion):socialSoundScore(action),()=>voice.current===true);
  const load=(c:PetColor)=>Promise.all([getTintedSheet('classic',c,'gentle'),getTintedSheet('classic',c,'slumber')]);
  void Promise.all([load(color),fromColor&&fromColor!==color?load(fromColor):null]).then(([sheets,old])=>{
   if(!live)return;
   const began=Math.max(startedAt,performance.now());
   const paint=(now:number)=>{
    if(!live||!canvas.isConnected||!isPlaybackVisible())return;
    const elapsed=Math.max(0,now-began),closed=action==='sleep'||action==='wake'&&elapsed<240||action==='mood-dozy'&&elapsed>=450&&elapsed<3300;
    const index=closed?1:0,frame=closed?sleepPose(elapsed,media.matches&&!playsInReducedMotion(action)).frame:itemMotion?sampleGentleMouth(itemMotion,elapsed,media.matches):0;
    const mix=itemMotion?.gesture==='recolor'?colorBlend(elapsed,itemMotion.duration,media.matches):1;
    ctx.clearRect(0,0,192,208);
    if(old&&mix<1)ctx.drawImage(old[index],frame*192,0,192,208,0,0,192,208);
    ctx.globalAlpha=mix;ctx.drawImage(sheets[index],frame*192,0,192,208,0,0,192,208);ctx.globalAlpha=1;

    audio.tick(elapsed);canvas.dataset.loaded='true';canvas.dataset.loadedColor=color;canvas.dataset.frame=String(frame);canvas.dataset.sheet=closed?'slumber':'gentle';
    const duration=getRamActionDuration(action,'classic');if(duration!==null&&elapsed>=duration&&!finished){finished=true;end.current?.()}
    if(!media.matches||duration!==null)request=requestAnimationFrame(paint);
   };const resume=()=>{cancelAnimationFrame(request);request=requestAnimationFrame(paint)};
   const stopWatching=onPlaybackVisibilityChange(resume)
   canvas.addEventListener('ram-wardrobe-change',resume);media.addEventListener('change',resume);
   cleanup=()=>{canvas.removeEventListener('ram-wardrobe-change',resume);stopWatching();media.removeEventListener('change',resume)};resume();
  }).catch(()=>{if(live)error.current()});
  let cleanup=()=>{};
  return()=>{live=false;cancelAnimationFrame(request);audio.stop();cleanup()};
 },[color,fromColor,action,actionId,startedAt,itemMotion]);
 return <canvas ref={ref} width={192} height={208} className="ram-classic-frame" data-form="classic" data-color={color} aria-hidden="true"/>;
}

/** The classic three-leaf form uses its own original source action sheet. */
function ClassicSuperFrames({color,action,actionId,onActionEnd,onError}:{color:PetColor;action:string;actionId?:number|string;onActionEnd?:()=>void;onError:()=>void}){
 const ref=useRef<HTMLCanvasElement>(null),end=useRef(onActionEnd);end.current=onActionEnd;
 useEffect(()=>{
  let live=true,raf=0,done=false,began:number|undefined;const still=action==='still',media=window.matchMedia('(prefers-reduced-motion: reduce)');
  let redraw=()=>{};const canvas=ref.current;const wardrobeChanged=()=>{if(still)redraw()};canvas?.addEventListener('ram-wardrobe-change',wardrobeChanged);
  const resume=()=>{cancelAnimationFrame(raf);redraw()};
  const stopWatching=onPlaybackVisibilityChange(resume)
  media.addEventListener('change',resume);
  void getTintedSheet('classic',color,'classic').then(sheet=>{
   if(!live)return;
   const draw=()=>{if(!live||!ref.current||!isPlaybackVisible())return;const ctx=ref.current.getContext('2d');if(!ctx)return;
    const now=performance.now();began??=now;
    const elapsed=now-began,duration=getRamActionDuration(action,'classic');
    const row=action.includes('left')?2:action.includes('right')?1:action==='pet'||action==='waving'?3:action==='play'?4:['sleep','waiting'].includes(action)?6:action==='happy'||action==='reward'?8:0;
    const frame=still||media.matches&&!playsInReducedMotion(action)?0:Math.floor(elapsed/140)%6;
    const body=sheet;ctx.clearRect(0,0,192,208);ctx.drawImage(body,frame*192,row*208,192,208,0,0,192,208);ref.current.dataset.loaded='true';
    if(duration&&elapsed>=duration&&!done){done=true;end.current?.()}if(!still)raf=requestAnimationFrame(draw);
   };redraw=draw;draw();
  }).catch(()=>{if(live)onError()});
  return()=>{live=false;cancelAnimationFrame(raf);stopWatching();media.removeEventListener('change',resume);canvas?.removeEventListener('ram-wardrobe-change',wardrobeChanged)};
 },[color,action,actionId]);
 return <canvas ref={ref} width={192} height={208} className="ram-classic-frame" data-form="classic" data-color={color} aria-hidden="true"/>;
}

export default function RamVisual({ rawDaily: _rawDaily=false, color, companionId=0, stage:actualStage, evolution:actualEvolution, action:requestedAction = 'idle', sleeping = false, sleepIntro=false, peeking = false, peekSide = 'right', edgeEntry, fromColor, sound = false, gameSound=sound, soundVolume=.45, className = '', actionId, itemId, gaze, dragTilt = 0, dragging = false, shaking = false, paused=false, onActionPainted, onActionEnd, loopStudy, studyFallback }: RamProps&{studyFallback?:ReactNode}) {
  // Backpack and desktop football share the complete,
  // form-specific source timeline (including the divine/elemental forms).
  const action=effectiveRamAction({action:requestedAction,stage:actualStage,sleeping,dragging,shaking});
  const playInReducedMotion=playsInReducedMotion(action)||(action==='play'&&playsInReducedMotion(requestedAction));
  const reading=!_rawDaily&&!sleeping&&!dragging&&!shaking&&(action==='focus'||action==='read-alone');
  const stage=actualStage,evolution=actualEvolution;
  const clock=useRef({key:'',startedAt:0})
  const playClock=useRef<{key:string;began:number|undefined;lastAudioElapsed?:number}>({key:'',began:undefined})
  const eventKey=`${action}:${actionId??0}:${itemId??''}`
  if(clock.current.key!==eventKey)clock.current={key:eventKey,startedAt:performance.now()}
  if(playClock.current.key!==eventKey)playClock.current={key:eventKey,began:undefined}
  const form: Form = stage === 4 ? evolution ?? 'super' : stage <= 1 ? 'junior' : stage === 2 ? 'middle' : 'senior'
  const football=stage>0&&Boolean(footballSpec(form))&&playToolSource(action,itemId)==='180004'
  const daily=!_rawDaily&&!dragging&&!shaking&&action!=='sleep'?dailyFrameSpec(stage===0?'seed':form,action):undefined
  const uploaded=!sleeping&&!dragging&&!shaking&&!football?uploadedMotion(stage===0?'seed':form,action,itemId):undefined
  const lifeAction=!sleeping&&!dragging&&!shaking&&isPastime(action)?action:undefined
  const schoolAction=!sleeping&&!dragging&&!shaking&&isSchoolAction(action)?action:undefined
  const elementId=schoolAction?.startsWith('element-')?schoolAction.slice(8):undefined
  const elementClip=elementId?originalElementClip(elementId):undefined
  const magicAction=schoolAction==='skill-magic'||lifeAction==='spell'||Boolean(elementClip)
  const finishRef=useRef(onActionEnd);finishRef.current=onActionEnd
  useEffect(()=>{
    if(magicAction||uploaded||daily)return
    if(schoolAction){const clip=SCHOOL_CLIPS[schoolAction];if(!clip.loop){const end=setTimeout(()=>finishRef.current?.(),clip.frames/clip.fps*1000);return()=>clearTimeout(end)}return}
    if(!lifeAction)return
    const timers:ReturnType<typeof setTimeout>[]=[]
    if(lifeAction!=='play-alone')timers.push(setTimeout(()=>finishRef.current?.(),getRamActionDuration(lifeAction,stage===0?'seed':form)!))
    return()=>timers.forEach(clearTimeout)
  },[eventKey,lifeAction,schoolAction,form,stage,magicAction,uploaded,daily])
  const sourceEnd=schoolAction||lifeAction&&lifeAction!=='play-alone'?undefined:onActionEnd
  const itemRecipe = itemId ? getItemMotion(itemId) : getItemMotionByAction(action)
  const itemMotion = itemRecipe?.itemId && (getItemMotionByAction(action) || ['feed', 'eat', 'drink', 'wash', 'medical', 'use'].includes(action)) && !sleeping && action !== 'sleep' && !dragging ? itemRecipe : undefined
  const activeAction = schoolAction??itemMotion?.action??(football?'play':pastimeBody(action))
  const resting = activeAction === 'sleep', key = `${stage}:${form}:${color}:${eventKey}`
  const sourceMouth=slumberEmitter(stage===0?'seed':form),sleepFit=bodyFrameRegistration(stage===0?'seed':form,'slumber')
  const mouth=[sourceMouth[0]*sleepFit.scaleX+sleepFit.x/CELL_WIDTH*100,sourceMouth[1]*sleepFit.scaleY+sleepFit.y/CELL_HEIGHT*100]
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const [failedSleep,setFailedSleep]=useState<{key:string;index:number}>()
  const fallback = failedKey === key
  const onBodyError=()=>{if((football||isEmotionClip(action)||needGesture(action))&&onActionEnd)onActionEnd(false);else setFailedKey(key)}
  const usesSourceFlight=!fallback&&(form==='senior'||form==='classic')&&hasFlightRig(form,activeAction)
  const tilt = Math.max(-12, Math.min(12, dragTilt)) + (peeking && !resting && !dragging ? edgePeekTilt(peekSide) : 0)
  const seedPeek = stage === 0 && peeking && peekSide === 'top' && !dragging ? 'translateY(60%) ' : ''
  // At the bottom edge the original leaves reach the screen before the face.
  // Lift the artwork within its fixed hit box so a peek actually reveals eyes;
  // the native window offset and drag-out placement stay unchanged.
  const bottomPeek = peeking && peekSide === 'bottom' && !dragging ? stage === 1 ? -25 : -45 : 0
  const explicitOfficial=ambientOriginalClip(action)??playToolClip(ramForm(actualStage,actualEvolution),action,itemId)??(isOfficialAction(action)?originalActionClip(action):undefined)
  const itemOfficial=originalCareClip(ramForm(actualStage,actualEvolution),action,itemId,typeof actionId==='number'?actionId:0)??(itemMotion&&itemId?originalItemClip(itemId,stage===0?'seed':form,typeof actionId==='number'?actionId:0):undefined)
  const bodyForm=ramForm(actualStage,actualEvolution)
  useEffect(()=>{
    if(_rawDaily||action==='still'||paused)return;
    const timer=setTimeout(()=>void preloadRestFrames(bodyForm,color).catch(()=>{}),250);
    return()=>clearTimeout(timer);
  },[_rawDaily,bodyForm,color,action==='still',paused]);
  const studyForm=isOfficialAction(action)&&explicitOfficial&&originalStudyActivity(explicitOfficial)?playbackForm(explicitOfficial,bodyForm):undefined
  const studyFrames=studyForm&&explicitOfficial?originalStudyFrames(explicitOfficial)??uploaded:undefined
  if(explicitOfficial&&studyForm)return <span className={`ram-sprite ram-classic ram-official ram-study ${className}`} role="img"
    aria-label={`${petColorName(color)}拉姆 · ${explicitOfficial.name}`} data-stage={stage} data-growth-stage={actualStage}
    data-form={studyForm} data-color={color} data-action={action}>
    <StudyPlayback loop={loopStudy} key={`${companionId}:${bodyForm}:${color}`} shot={{id:eventKey,clip:explicitOfficial,form:studyFrames?bodyForm:studyForm,frames:studyFrames}}
      bodyForm={bodyForm} color={color} paused={paused} sound={sound} gameSound={gameSound} volume={soundVolume}
      fallback={studyFallback===undefined?<RamVisual color={color} stage={stage} evolution={evolution} action="still" sound={false}/>:studyFallback}
      onPainted={onActionPainted} onEnd={onActionEnd}/>
  </span>
  // Complete source frames already carry calibrated full-motion bounds. The
  // SWF path is only needed for clips without a corresponding frame export.
  const sourceClip=uploaded||football?undefined:explicitOfficial??itemOfficial
  const officialForm=sourceClip?playbackForm(sourceClip,stage===0?'seed':form):undefined
  if(!reading&&!magicAction&&explicitOfficial&&officialForm&&usesTransformationSmoke(explicitOfficial))return <span className="ram-sprite ram-classic ram-transform" role="img" aria-label={`拉姆变身：${explicitOfficial.name}`} data-action={action}>
    <OfficialTransformation key={eventKey} clip={explicitOfficial} form={officialForm} bodyForm={ramForm(actualStage,actualEvolution)} color={color} startedAt={clock.current.startedAt} sound={gameSound} volume={soundVolume} onEnd={onActionEnd}><RamVisual color={color} stage={actualStage} evolution={actualEvolution} action="still" sound={false}/></OfficialTransformation>
  </span>;
  if(!reading&&!magicAction&&sourceClip&&officialForm)return <span className={`ram-sprite ram-classic ram-official action-${activeAction} ${resting?'is-sleeping':''} ${dragging?'is-dragging':''} ${shaking?'is-shaking':''} ${className}`} role="img" aria-label={`${petColorName(color)}拉姆 · ${sourceClip.name}`} data-stage={stage} data-growth-stage={actualStage} data-form={officialForm} data-color={color} data-action={activeAction}>
    <OfficialRamClip key={eventKey} clip={sourceClip} form={officialForm} bodyForm={ramForm(actualStage,actualEvolution)} color={color} action={action} finite playInReducedMotion={playInReducedMotion} paused={paused} sound={gameSound} volume={soundVolume} onEnd={onActionEnd} fallback={<RamVisual color={color} stage={stage} evolution={evolution} action="still" sound={false}/>}/>
  </span>
  const label = `${petColorName(color)}${['种子期', '初级', '中级', '高级', '神力'][stage]}拉姆，${stage === 0 ? '花盆可以拖动，' : ''}${lifeAction?PASTIME_LABELS[lifeAction]:itemMotion?.label ?? needGesture(activeAction)?.label ?? ACTION_NAMES[activeAction] ?? ACTION_NAMES.idle}`
  if(resting){
    const sleepKey=JSON.stringify([companionId,bodyForm,color,actionId]);
    const index=failedSleep?.key===sleepKey?failedSleep.index:0;
    const sources=sleepSources(bodyForm);
    const source=sources[index];
    const still=<RamVisual color={color} stage={stage} evolution={evolution} action="still" sound={false}/>;
    if(!source)return still;
    const {clip,sourceForm}=source;
    return <span className={`ram-sprite ram-classic ram-official action-sleep is-sleeping ${className}`} role="img" aria-label={label}
      data-stage={stage} data-evolution={evolution} data-form={sourceForm} data-color={color} data-action="sleep"
      data-sleeping="true" data-sleep-source="official-classroom">
      <OfficialRamClip key={clip.id} clip={clip} form={sourceForm} bodyForm={bodyForm==='seed'?sourceForm:bodyForm}
        color={color} action="sleep" paused={paused} sound={false} fallback={still}
        onReady={()=>{if(sleepIntro)onActionEnd?.(true)}}
        onError={()=>{if(index+1<sources.length)setFailedSleep({key:sleepKey,index:index+1})}}/>
    </span>;
  }
  if(daily)return <span className={`ram-sprite ram-classic ram-daily${reading?' ram-reading':''}`} role="img" aria-label={label} data-stage={stage} data-evolution={evolution} data-action={activeAction} data-life-action={lifeAction} data-color={color} data-art-style="classic" data-daily-action={daily.id}>
    <FrameClipPlayer key={eventKey} spec={daily} form={stage===0?'seed':form} color={color} sound={sound} paused={paused} loop={action==='focus'} action={daily.id} playInReducedMotion={playInReducedMotion} onEnd={onActionEnd} fallback={<RamVisual color={color} companionId={companionId} stage={stage} evolution={evolution} action="still" sound={false}/>}/>
  </span>
  if(uploaded)return <span className="ram-sprite ram-classic ram-uploaded" role="img" aria-label={`${petColorName(color)}拉姆 · ${UPLOADED_TOYS.find(t=>t.id===uploaded.id)?.name??itemMotion?.label??'原版动作'}`} data-stage={stage} data-evolution={evolution} data-action={activeAction} data-color={color} data-sleeping="false" data-art-style="classic" data-uploaded-action={uploaded.id}>
    <FrameClipPlayer key={eventKey} spec={uploaded} form={form} color={color} fromColor={fromColor} itemMotion={itemMotion} sound={sound} paused={paused} playInReducedMotion={playInReducedMotion} onEnd={onActionEnd} fallback={<RamVisual color={fromColor??color} companionId={companionId} stage={stage} evolution={evolution} action="still" sound={false}/>}/>
  </span>
  if(magicAction)return <MagicPerformance key={eventKey} startedAt={clock.current.startedAt} form={stage===0?'seed':form} elementId={elementId} onEnd={onActionEnd}><RamVisual color={color} companionId={companionId} stage={stage} evolution={evolution} action="still" sound={false}/></MagicPerformance>
  return <span className={`ram-sprite ram-classic action-${activeAction} ${lifeAction?`life-${lifeAction}`:''} ${itemMotion?'is-gentle-eating':''} ${stage === 0 ? 'ram-seed' : stage <= 2 ? 'ram-grounded' : ''} ${resting ? 'is-sleeping' : ''} ${stage >= 3 && activeAction !== 'still' && !dragging && !usesSourceFlight ? 'is-flying' : ''} ${peeking ? 'is-peeking' : ''} ${edgeEntry ? 'is-edge-entering' : ''} ${dragging ? 'is-dragging' : ''} ${shaking ? 'is-shaking' : ''} ${className}`}
    role="img" aria-label={label}  data-life-action={lifeAction} data-art-style="classic" data-stage={stage} data-evolution={evolution} data-action={football?action:activeAction} data-color={color} data-sleeping={resting ? 'true' : 'false'} data-peek-side={peeking ? peekSide : undefined} data-edge-entry={edgeEntry} data-fallback={fallback || undefined}>
    <span className="ram-proportion-layer"><span className="ram-flight-layer">
    {stage === 0 ? <><img className="seed-pot-original" src="./assets/original/seed/pot.png" alt="" draggable={false}/><span className="seed-body-original" style={{ transform: `${seedPeek}rotate(${resting ? 0 : tilt}deg)` }}><span className="ram-elastic-layer"><span className="ram-pose-layer">{activeAction==='dizzy'?<DizzyFrames form="seed" color={color} startedAt={clock.current.startedAt} onActionEnd={sourceEnd}/>:<SeedBody startedAt={clock.current.startedAt} color={color} fromColor={fromColor} sound={sound} action={activeAction} actionId={actionId} itemMotion={itemMotion} onActionEnd={sourceEnd}/>}</span></span></span></>
      : <span className="ram-artwork" style={{ transform: `translateY(${bottomPeek}%) rotate(${dragging&&stage<=2?Math.max(-3,Math.min(3,tilt)):tilt}deg) translateY(${dragging&&stage>=3 ? '-2px' : '0'})` }}><span className="ram-elastic-layer"><span className="ram-pose-layer">
        {!fallback&&form==='classic'&&(Boolean(itemMotion)||['sleep','wake','mood-dozy'].includes(activeAction))?<ClassicGentleFrames color={color} fromColor={fromColor} action={activeAction} actionId={actionId} startedAt={clock.current.startedAt} itemMotion={itemMotion} sound={sound} onActionEnd={sourceEnd} onError={()=>setFailedKey(key)}/>:!fallback&&hasFlightRig(form,activeAction)?<OriginalFlightFrames sound={sound} rawDaily={_rawDaily} form={form} color={color} action={activeAction} actionId={actionId} startedAt={clock.current.startedAt} onActionEnd={sourceEnd} onError={onBodyError}/>:!fallback&&form==='classic'&&activeAction!=='play'&&activeAction!=='dizzy'&&!isEmotionClip(activeAction)?<ClassicSuperFrames color={color} action={activeAction} actionId={actionId} onActionEnd={sourceEnd} onError={()=>setFailedKey(key)}/>:fallback ? <img className="ram-original-static" src={`./assets/original/pets/${form}-${isCustomPetColor(color)?'red':color}-idle.png`} alt="" draggable={false}/> : activeAction==='dizzy'?<DizzyFrames form={form} color={color} startedAt={clock.current.startedAt} onActionEnd={sourceEnd} onError={()=>setFailedKey(key)}/>:isEmotionClip(activeAction)?<EmotionFrames form={form} color={color} action={activeAction} actionId={actionId} performanceClock={playClock} onActionEnd={sourceEnd} onError={onBodyError}/>:activeAction==='play'?<FootballFrames form={form} color={color} actionId={actionId} sound={sound} startedAt={clock.current.startedAt} performanceClock={playClock} playInReducedMotion={playInReducedMotion} onActionEnd={sourceEnd} onError={onBodyError}/>:<ClassicFrames gaze={gaze} startedAt={clock.current.startedAt} form={form} color={color} fromColor={fromColor} sound={sound} action={activeAction} actionId={actionId} itemMotion={itemMotion} onActionEnd={sourceEnd} onError={onBodyError}/>}
      </span></span></span>}
    <SocialCue key={`${activeAction}:${actionId ?? 0}`} action={schoolAction?'idle':activeAction} originalFootball={stage>0&&activeAction==='play'}/>
    <NeedActionCue action={activeAction}/>
    {schoolAction&&<RamSchool key={`school:${action}:${actionId??0}`} action={schoolAction} sound={sound} startedAt={clock.current.startedAt} stage={stage}/>}
    {resting && <span className="ram-sleep-particles" style={{left:`${mouth[0]}%`,top:`${mouth[1]}%`}} aria-hidden="true">{[0,1,2].map(i=><img key={i} src="./assets/original/slumber/z.png" alt="" draggable={false} style={{animationDelay:`${.6+i*6.4/3}s`}}/>)}</span>}
    {itemMotion && <CareAction key={`${itemMotion.itemId}:${actionId ?? ''}`} motion={itemMotion}/>}
    </span></span>
  </span>
}
