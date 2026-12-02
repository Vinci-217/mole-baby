import {dailyFrameSpec} from './daily-frames';
import {prepareFrameAtlases} from './frame-atlases';
import {loadFrameClip} from './frame-clips';
import type {RamForm} from './original-actions';
import type {PetColor} from './pet-color';

/** Only prepare the current form at its current colour. Sleep and wake use
 * matching body registration and can hand over on the same painted canvas. */
export async function preloadRestFrames(form:RamForm,color:PetColor) {
  for(const action of ['sleep','wake']){
    const spec=dailyFrameSpec(form,action);
    if(spec)await prepareFrameAtlases((await loadFrameClip(spec)).pages,color,window.mobile ? .5 : 1);
  }
}
