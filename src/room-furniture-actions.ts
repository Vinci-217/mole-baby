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
export const ROOM_MAGIC_MIRROR = 'original-160424';
const mirrorRemark = {label: '使用拉姆魔法镜'};

export function roomFurnitureAction(id:string):RoomFurnitureAction|undefined {
  return Object.hasOwn(motions,id)?motions[id]:undefined;
}
export const roomFurnitureRemark = (id: string) => id === ROOM_MAGIC_MIRROR ? mirrorRemark : undefined;
import {DIARY_ID} from './ram-diary';
export const isRamFurniture = (id: string) => id===DIARY_ID || roomFurnitureAction(id)?.includesPet === true || roomFurnitureRemark(id) !== undefined;
export function isFurnitureEffect(id: string) {
  return roomFurnitureAction(id)?.includesPet === false;
}
export const furnitureIdleImage = (spec: RoomFurnitureAction) =>
  spec.includesPet ? `${frameClipFolder(spec)}/idle.webp` : undefined;
