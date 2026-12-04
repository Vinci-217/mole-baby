export const ROOM_PET_BASE={width:150,height:163,nameOffset:20} as const;
export const ROOM_PET_MIN_SCALE=.5;
export const ROOM_PET_MAX_SCALE=3;
export function roomPetScale(value:unknown):number{
 return typeof value==='number'&&Number.isFinite(value)?Math.round(Math.max(ROOM_PET_MIN_SCALE,Math.min(ROOM_PET_MAX_SCALE,value))*100)/100:1;
}
export function roomPetMaxScale(width:number):number{
 return Math.max(ROOM_PET_MIN_SCALE,Math.min(ROOM_PET_MAX_SCALE,Math.floor((width-32)/ROOM_PET_BASE.width*100)/100));
}
/** Project pointer travel onto one diagonal; both dimensions use one factor. */
export function draggedRoomPetScale(scale:number,dx:number,dy:number,corner:string,max=ROOM_PET_MAX_SCALE,min=ROOM_PET_MIN_SCALE):number{
 const x=ROOM_PET_BASE.width*(corner.includes('e')?1:-1),y=ROOM_PET_BASE.height*(corner.includes('s')?1:-1);
 return Math.min(max,Math.max(min,roomPetScale(scale+(dx*x+dy*y)/(x*x+y*y))));
}
