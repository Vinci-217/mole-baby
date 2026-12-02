import index from '../public/assets/original/furniture-actions/index.json';
import {frameClipFolder,type FrameClipSpec} from './frame-clip-spec';

export interface FurnitureFramePlacement {
  left: number;
  top: number;
  width: number;
}

interface RoomFurnitureAction extends FrameClipSpec {
  label: string;
  placement: FurnitureFramePlacement;
  includesPet: boolean;
  playOnce?: boolean;
}

export interface RoomFurniturePlayback {
  key: string;
  serial: number;
  petId: number;
  ready: boolean;
}

const motions: Record<string, RoomFurnitureAction> = index;
const mirrorRemark = {label: '照照魔法镜', line: '咦，镜子里也有一只拉姆！bibo~ 它也在看我呢！'};

export const roomFurnitureAction = (id: string): RoomFurnitureAction | undefined =>
  Object.hasOwn(motions, id) ? motions[id] : undefined;
export const roomFurnitureRemark = (id: string) => id === 'original-160424' ? mirrorRemark : undefined;
export const isRamFurniture = (id: string) => roomFurnitureAction(id)?.includesPet === true || roomFurnitureRemark(id) !== undefined;
export function isFurnitureEffect(id: string) {
  return roomFurnitureAction(id)?.includesPet === false;
}
export const furnitureIdleImage = (spec: RoomFurnitureAction) =>
  spec.includesPet ? `${frameClipFolder(spec)}/idle.webp` : undefined;
