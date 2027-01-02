import data from '../public/assets/original/daily-frames/index.json'
import type {FrameClipSpec} from './frame-clip-spec'
const clips:Record<string,FrameClipSpec>=data
export const DAILY_FRAME_ACTIONS=['pet','focus','sleep','watch-butterfly','look-around','wake','dizzy']as const
/** Focus and autonomous reading use archived classroom timelines in Ram. */
// The old senior-pet composite contains a separately rotated crown.
// Keep the original sprite 1777 flight frames playing under the hand cue.
export const dailyFrameSpec=(form:string,action:string)=>action==='focus'||(form==='senior'&&action==='pet')?undefined:clips[`${form}-${action}`]
