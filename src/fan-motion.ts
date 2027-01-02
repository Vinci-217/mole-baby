export interface FanMotion{speed:number}
export const createFanMotion=():FanMotion=>({speed:.28});
interface FlightPose { index:number; sourceFrame:number }
export function sourceFlightPose(clip:{sourceFrameCount:number;frames:readonly FlightPose[]}, elapsed:number, fps:number):FlightPose {
 const sourceFrame=1+Math.floor(Math.max(0,elapsed)*fps/1000)%clip.sourceFrameCount;
 // Control-only frames hold the last visible pose.
 let pose=clip.frames[0];
 for(const next of clip.frames){if(next.sourceFrame>sourceFrame)break;pose=next;}
 return pose;
}
// Horizontal drag changes only the playback rate of the original frame sequence.
export function stepFanMotion(state:FanMotion,elapsed:number,horizontalSpeed:number,reduced=false){
 if(reduced){state.speed=0;return state}
 const dt=Math.max(0,Math.min(100,Number.isFinite(elapsed)?elapsed:0))/1000;
 const drag=Math.max(0,Math.min(3000,Number.isFinite(horizontalSpeed)?horizontalSpeed:0));
 const target=Math.min(3.2,.28+drag/330);
 state.speed+=(target-state.speed)*(1-Math.exp(-dt*6));
 return state;
}
