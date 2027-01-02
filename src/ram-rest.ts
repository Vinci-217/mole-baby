import {dailyFrameSpec} from './daily-frames';
import {prepareFrameAtlases} from './frame-atlases';
import {loadFrameClip} from './frame-clips';
import type {RamForm} from './original-actions';
import type {PetColor} from './pet-color';

/** Sleep plays directly from the classroom SWF. Only wake uses a daily atlas. */
export async function preloadRestFrames(form:RamForm,color:PetColor) {
  const spec=dailyFrameSpec(form,'wake');
  if(spec)await prepareFrameAtlases((await loadFrameClip(spec)).pages,color,window.mobile ? .5 : 1);
}
