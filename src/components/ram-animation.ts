import {gestureNames,isLeafGesture,leafGestures} from '../leaf-gesture';
import {isUploadedAction,uploadedSpec} from '../uploaded-actions';
import originalElementClips from '../../public/assets/original/element-skills/clips.json'
import {ELEMENT_SKILLS} from '../element-skills'
import {transformationTimeline} from '../magic-box'
import {isSchoolAction,schoolBody} from '../pet-school'
import { SOCIAL_DURATIONS, isSocialAction } from '../social-motion'
import { getItemMotionByAction, sampleItemMotion } from '../item-motion'
import {footballDuration,footballPose,sleepPose,dozyPose} from '../original-actions'
import {emotionDuration,isMoodAction,isEmotionClip} from '../mood-motion'
import {isPastime,pastimeBody} from '../pet-pastimes'
import flightRuntime from '../../public/assets/original/flight/runtime.json'
import seedSource from '../../public/assets/original/seed/source.json'
import {needGesture,NEED_GESTURE_DURATION} from '../need-gesture'

// The archived Super Ram timeline has 21 control frames; the final control
// frame is intentionally empty, leaving 20 painted poses in the normal loop.
export const SUPER_FLIGHT_FRAME_COUNT = flightRuntime.forms.super.clips.down.frames.length
export const SEED_IDLE_FRAME_COUNT = seedSource.body.originalFrames
export const SEED_IDLE_FPS = seedSource.body.sourceTimelineFps

export interface Pose { row: number; frame: number; finished: boolean; sheet?: 'care' | 'item' | 'slumber' | 'yawn' | 'football' | 'grounded' }
export const CARE_COLUMNS = 16
export const CARE_ROWS = 7
/** Each care row comes from the matching named animation in lamubone.swf. */
const CARE_ACTIONS: Record<string, { row: number; duration: number }> = {
  eat: { row: 0, duration: 1200 }, feed: { row: 0, duration: 1200 },
  drink: { row: 1, duration: 1200 }, wash: { row: 2, duration: 1500 },
  use: { row: 3, duration: 900 }, medical: { row: 3, duration: 900 },
}
const CONDITIONS: Record<string, number> = { thirsty: 4, hungry: 5, sick: 6, tired: 6, dirty: 6 }
const ONCE: Record<string, { row: number; frames: number[]; step: number }> = {
  pet: { row: 3, frames: [0, 1, 2, 3, 2, 1, 0], step: 95 },
  waving: { row: 3, frames: [0, 1, 2, 3, 2, 1, 0], step: 300 },
  catch: { row: 0, frames: [0, 1, 0], step: 83 },
  failed: { row: 5, frames: [0, 1, 2, 3, 4, 5, 6, 7], step: 100 },
  play: { row: 8, frames: [0, 1, 2, 3, 4, 5], step: 100 },
  reward: { row: 8, frames: [0, 1, 2, 3, 4, 5], step: 100 },
  happy: { row: 8, frames: [0, 1, 2, 3, 4, 5], step: 300 },
  wake: { row: 0, frames: [0, 1, 2, 1, 0], step: 100 },
}
/** Public renderer vocabulary; the README catalogue checks every entry. */
export const RAM_ACTIONS=[...new Set([...ELEMENT_SKILLS.map(skill=>`element-${skill.id}`),...Object.keys(CARE_ACTIONS),...Object.keys(CONDITIONS),...Object.keys(ONCE),...gestureNames,'idle','waiting','still','drag','walk-left','walk-right','running-left','running-right','running','focus','dizzy','watch-butterfly','look-around','sleep','peek','hide','review','mood-joy','mood-grumpy','mood-content','mood-dozy','read-alone','play-alone','spell','school-language','school-english','school-magic','restaurant','skill-language','skill-english','skill-magic','skill-wind','skill-fire','skill-ice','skill-meteor'])]
export function getRamActionDuration(action: string,form='junior'): number | null {
  if(isLeafGesture(action))return leafGestures[action].duration;
  if(needGesture(action))return NEED_GESTURE_DURATION;
  if(isUploadedAction(action))return uploadedSpec(form,action.slice(9))?.durationMs??900;
  if(action==='play-alone'){const clip=uploadedSpec(form,'180004');if(clip)return clip.durationMs}
  if(action.startsWith('element-')){const clip=originalElementClips[action.slice(8) as keyof typeof originalElementClips];if(clip)return transformationTimeline(clip.durationMs).reduce((total,entry)=>total+entry.ms,0)}
  if(action==='skill-magic'||action==='spell')return 4280
  if(isSchoolAction(action))return action.startsWith('skill-')?action==='skill-language'||action==='skill-english'?2000:3000:null
  if(isPastime(action))return action==='read-alone'?8000:action==='spell'?7200:form==='seed'?SOCIAL_DURATIONS.play:footballDuration(form)??4200
  if(isMoodAction(action))return emotionDuration(action,form)??3600
  if(action==='play'&&form!=='seed')return footballDuration(form)??SOCIAL_DURATIONS.play
  if (isSocialAction(action) && action !== 'focus') return SOCIAL_DURATIONS[action]
  const item = getItemMotionByAction(action)
  if (item) return item.duration
  const care = CARE_ACTIONS[action]
  if (care) return care.duration
  const once = ONCE[action]
  return once ? once.frames.length * once.step : null
}
/** Sample an event clock, never a React render count. Sleep closes the eyes
 * on the same grounded body instead of using another action's silhouette. */
export function sampleRamPose(action: string, elapsed: number, reduced = false,form='junior'): Pose {
  const need=needGesture(action)
  if(need)return {...sampleRamPose(need.condition,elapsed,reduced,form),finished:elapsed>=NEED_GESTURE_DURATION}
  if(isSchoolAction(action)){const body=schoolBody(action,elapsed);return {...sampleRamPose(body.action,body.elapsed,reduced,form),finished:(action.startsWith('skill-')||action.startsWith('element-'))&&elapsed>=(getRamActionDuration(action)??0)}}
  if(isPastime(action))return {...sampleRamPose(pastimeBody(action),elapsed,reduced,form),finished:elapsed>=(getRamActionDuration(action,form)??0)}
  if (action === 'sleep') return sleepPose(elapsed,reduced)
  if(action==='wake'&&elapsed<240)return {sheet:'slumber',row:0,frame:0,finished:false}
  if(isEmotionClip(action))return {row:0,frame:0,finished:elapsed>=(emotionDuration(action,form)??0)}
  if(action==='play'){const p=footballPose(form,elapsed,reduced);return {sheet:'football',row:Math.floor(p.frame/8),frame:p.frame%8,finished:p.finished}}
  if(action==='mood-dozy')return dozyPose(elapsed,reduced,form)
  if(action==='mood-content')return {row:0,frame:reduced?0:elapsed>850&&elapsed<1550?1:0,finished:elapsed>=3600}
  if (action === 'focus') return { row: 0, frame: reduced?1:[1,2,3,2][Math.floor(elapsed/1600)%4], finished: false }
  if (isSocialAction(action)) {
    const duration=SOCIAL_DURATIONS[action as Exclude<keyof typeof SOCIAL_DURATIONS,'focus'>];
    if (elapsed>=duration) return {row:0,frame:0,finished:true};
    if (reduced) return {row:0,frame:0,finished:false};
    if(action==='watch-butterfly'||action==='look-around')return {row:0,frame:[0,1,2,3,2,1][Math.floor(elapsed/650)%6],finished:false};
    return {row:0,frame:action==='dizzy'?0:Math.floor(elapsed/220)%6,finished:false};
  }
  if (action === 'still' || action === 'drag') return { row: 0, frame: 0, finished: false }
  const item = getItemMotionByAction(action)
  if (item) {
    const pose = sampleItemMotion(item, elapsed, reduced)
    if (pose.finished) return { row: 0, frame: 0, finished: true }
    return { sheet: 'item', row: item.body === 'eat' ? 0 : item.body === 'drink' ? 1 : item.body === 'wash' ? 2 : 3, frame: pose.bodyFrame, finished: false }
  }
  const care = CARE_ACTIONS[action]
  if (care) {
    if (elapsed >= care.duration) return { row: 0, frame: 0, finished: true }
    return { sheet: 'care', row: care.row, frame: reduced ? 0 : Math.min(15, Math.floor(elapsed / care.duration * 16)), finished: false }
  }
  const condition = CONDITIONS[action]
  if (condition !== undefined) {
    const phase = elapsed % 8000
    return { sheet: 'care', row: condition, frame: reduced || phase >= 1600 ? 0 : Math.min(15, Math.floor(phase / 100)), finished: false }
  }
  if (action === 'sad') {
    const phase = elapsed % 8000
    return { row: 5, frame: reduced || phase >= 800 ? 1 : Math.min(7, Math.floor(phase / 100)), finished: false }
  }
  const once = ONCE[action]
  if (once) {
    const n = Math.floor(elapsed / once.step)
    if (n >= once.frames.length) return { row: 0, frame: 0, finished: true }
    return reduced ? { row: 0, frame: 0, finished: false } : { row: once.row, frame: once.frames[n], finished: false }
  }
  if (action.includes('walk') || action.includes('running-')) {
    // Match the sampled cells to their original 24fps timestamps. Evenly
    // advancing eight cells sped up the middle hop and cut its landing hold.
    const starts = form === 'middle' ? [1,3,5,7,8,10,12,14] : [1,3,4,6,8,10,11,13]
    const phase = Math.floor(Math.max(0, elapsed) * 24 / 1000) % (form === 'middle' ? 16 : 15) + 1
    return { row: action.endsWith('left') ? 2 : 1, frame: reduced ? 0 : starts.filter(start => start <= phase).length - 1, finished: false }
  }
  if (reduced) return { row: 0, frame: 0, finished: false }
  if (action === 'peek' || action === 'hide') {
    const phase = elapsed % 5000
    return { row: 0, frame: phase < 4200 ? 0 : Math.min(4, Math.floor((phase - 4200) / 170)), finished: false }
  }
  const phase = elapsed % 7000
  return { row: 0, frame: phase < 6000 ? 0 : Math.min(5, Math.floor((phase - 6000) / 170)), finished: false }
}
/** Original seed timeline has closed eyes in frames 4 and 5, and large eyes in
 * frame 0. Pot is an independent, completely static original image. */
export function sampleSeedPose(action: string, elapsed: number, reduced = false): { frame: number; finished: boolean } {
  const need=needGesture(action)
  if(need){
    // Animate only the seed body on its original stationary pot.
    const frames=need.condition==='hungry'?[0,2,3,2,3,0]:[0,1,4,1,4,0]
    const finished=elapsed>=NEED_GESTURE_DURATION
    return {frame:finished?0:reduced?frames[2]:frames[Math.min(frames.length-1,Math.floor(elapsed/600))],finished}
  }
  if(isSchoolAction(action)){const body=schoolBody(action,elapsed);return {...sampleSeedPose(body.action,body.elapsed,reduced),finished:(action.startsWith('skill-')||action.startsWith('element-'))&&elapsed>=(getRamActionDuration(action)??0)}}
  if(isPastime(action))return {...sampleSeedPose(pastimeBody(action),elapsed,reduced),finished:elapsed>=(getRamActionDuration(action,'seed')??0)}
  if (action === 'sleep') return sleepPose(elapsed,reduced)
  if (action === 'still' || action === 'drag') return { frame: 0, finished: false }
  if (action === 'pet' || action === 'play' || action === 'wake') return {frame:0,finished:elapsed>=SOCIAL_DURATIONS[action]}
  if(action==='mood-dozy')return dozyPose(elapsed,reduced,'seed')
  if(isMoodAction(action)){const duration=emotionDuration(action,'seed')!;return {frame:reduced||elapsed>=duration?0:action==='mood-joy'?[0,1,2,1,0][Math.min(4,Math.floor(elapsed/duration*5))]:action==='mood-grumpy'?(elapsed>600&&elapsed<2000?2:0):(elapsed>900&&elapsed<1250||elapsed>1700&&elapsed<2050?4:0),finished:elapsed>=duration}}
  if (action === 'focus') return { frame: reduced?1:[0,1,2,1][Math.floor(elapsed/1600)%4], finished:false }
  if (action === 'watch-butterfly' || action === 'look-around') return {frame:reduced?0:[0,1,2,1][Math.floor(elapsed/700)%4],finished:elapsed>=SOCIAL_DURATIONS[action]}
  if (action === 'dizzy') return {frame:elapsed>=SOCIAL_DURATIONS.dizzy?0:2,finished:elapsed>=SOCIAL_DURATIONS.dizzy}
  const duration = getRamActionDuration(action,'seed')
  if (duration !== null && elapsed >= duration) return { frame: 0, finished: true }
  if (reduced) return { frame: 0, finished: false }
  // A small original body-only sway; the independent pot never moves. Avoid
  // racing through the large squash sequence for these spontaneous gestures.
  if (action === 'happy' || action === 'waving') return {frame:[0,1,2,1,0][Math.min(4,Math.floor(elapsed/duration!*5))],finished:false}
  const item = getItemMotionByAction(action)
  if (item) {
    // Only the original body moves. The independently rendered pot is static.
    const pose = sampleItemMotion(item, elapsed)
    return { frame: Math.min(24, Math.round(pose.bodyFrame * 1.5)), finished: false }
  }
  if (action === 'hungry' || action === 'thirsty' || action === 'sick' || action === 'tired' || action === 'sad') return { frame: elapsed % 8000 < 1000 ? 2 : 3, finished: false }
  if (action !== 'idle' && action !== 'waiting') {
    // A short portion of the original body squash/sway, once per interaction.
    return { frame: Math.min(24, Math.floor(elapsed / 42)), finished: false }
  }
  // Restore the complete original blink/squash/hop loop. The appended closed-eye
  // atlas cell belongs to sleep; the pot remains a separate stationary layer.
  return { frame: Math.floor(Math.max(0,elapsed)*SEED_IDLE_FPS/1000)%SEED_IDLE_FRAME_COUNT, finished: false }
}

/** Elemental atlases retain their own body/crown during every interaction.
 * Closed eyes use their own front rig, without changing its registration. During care their own
 * original flight cycle stays registered while the corresponding item moves. */
export function sampleEvolvedPose(action: string, elapsed: number, reduced = false): Pose {
  return sampleFlyingPose(action, elapsed, reduced, 'super');
}

/** Original front and side cycles: senior/elemental 11 frames, super 21, at 24 fps.
 * Keep one source registration during affection instead of jumping to happy's
 * differently scaled, upright-leaf sequence. flightTime survives action changes. */
export function sampleFlyingPose(action: string, elapsed: number, reduced = false, form = 'senior', flightTime = elapsed): Pose {
  if(form==='senior'&&needGesture(action))return sampleRamPose(action,elapsed,reduced,form);
  if(isSchoolAction(action)){const body=schoolBody(action,elapsed);return {...sampleFlyingPose(body.action,body.elapsed,reduced,form,flightTime),finished:(action.startsWith('skill-')||action.startsWith('element-'))&&elapsed>=(getRamActionDuration(action)??0)}}
  if(isPastime(action))return {...sampleFlyingPose(pastimeBody(action),elapsed,reduced,form,flightTime),finished:elapsed>=(getRamActionDuration(action,form)??0)};
  if (action === 'sleep') return sleepPose(elapsed,reduced);
  if(action==='wake'&&elapsed<240)return {sheet:'slumber',row:0,frame:0,finished:false};
  if(action==='mood-dozy')return sampleRamPose(action,elapsed,reduced,form);
  if(action==='mood-content'&&elapsed>950&&elapsed<1500&&!reduced)return {sheet:'slumber',row:0,frame:0,finished:false};
  if(isEmotionClip(action))return {row:0,frame:0,finished:elapsed>=(emotionDuration(action,form)??0)};
  if(action==='play')return sampleRamPose(action,elapsed,reduced,form);
  const direction = action === 'walk-left' || action === 'running-left' ? 2 : action === 'walk-right' || action === 'running-right' ? 1 : 0;
  // Side rows have eight sampled source poses, with different holds from the
  // six front poses. Keep the shared flight clock when changing direction.
  if (direction && reduced) return { row: direction, frame: 0, finished: false };
  if (action === 'still' || reduced) {
    const duration = getRamActionDuration(action);
    const finished=duration !== null && elapsed >= duration;
    return { row: 0, frame: 0, finished };
  }
  const sourceFrames = direction
    ? form === 'super' ? [1,4,6,9,11,14,16,19] : form === 'senior' ? [1,2,3,4,5,6,7,8] : [1,2,3,4,6,7,8,9]
    : form === 'super' ? [1,5,8,12,15,19] : form === 'senior' ? [1,3,4,6,7,8] : [1,3,4,6,7,9];
  // The super source timeline has 21 control frames, but its last control
  // frame is empty. The painted atlas contains 20 real idle poses. Cycling
  // over 21 made the last pose hold for an extra tick and looked like a
  // missing frame in the normal Super Ram animation.
  const count = form === 'super' ? SUPER_FLIGHT_FRAME_COUNT : 11;
  const phase = Math.floor(Math.max(0,flightTime) / (1000/24)) % count + 1;
  let frame = 0;
  for (let i = 1; i < sourceFrames.length; i++) if (phase >= sourceFrames[i]) frame = i;
  if (direction) return { row: direction, frame, finished: false };
  const duration = getRamActionDuration(action);
  const finished = duration !== null && elapsed >= duration;
  if (form === 'senior' && !['idle','waiting','drag','pet','play','focus','dizzy','wake','watch-butterfly','look-around','happy','waving','mood-content'].includes(action) && getItemMotionByAction(action)?.gesture !== 'recolor') {
    return sampleRamPose(action,elapsed,reduced);
  }
  return { row: 0, frame, finished };
}
