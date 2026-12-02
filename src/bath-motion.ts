import careFrames from '../public/assets/original/care-frames/index.json';
import type {FrameClipSpec} from './frame-clip-spec';
import type {RamForm} from './original-actions';

const bathFrames:Partial<Record<RamForm,FrameClipSpec>>=careFrames['ram-bath'];

export function bathMotion(form:RamForm,action:string,itemId?:string):FrameClipSpec|undefined {
 return itemId==='ram-bath'&&(action==='wash'||action==='use'||action==='original-use-ram-bath')?bathFrames[form]:undefined;
}
