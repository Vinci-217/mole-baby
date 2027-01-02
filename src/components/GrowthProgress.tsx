import type {GameState} from '../game';
import {growthProgress,growthTimeLabel} from '../growth-progress';

export default function GrowthProgress({pet}:{pet:GameState}){
 const p=growthProgress(pet);
 const percent=Math.floor(p.percent);
 return <section className="growth-progress" aria-label="成长进度">
  <div><strong>{p.complete?'本阶段成长已完成':`成长为${p.next!.name}`}</strong><b>{percent}%</b></div>
  <progress aria-label="当前阶段成长进度" max={100} value={percent}/>
  {p.paused?<p role="status">{pet.growthLocked?'已固定形态，成长暂停':p.paused}</p>:
   !p.complete&&<p>还需约 {growthTimeLabel(p.remainingHours)} 健康清醒时间</p>}
 </section>;
}
