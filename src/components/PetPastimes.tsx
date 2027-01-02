import {canStartSleep} from '../game';
import type {GameState} from '../game'
import {getStage} from '../game'
import {learned} from '../pet-school'
import {PASTIMES,PASTIME_LABELS,mayPlay,playBlockReason} from '../pet-pastimes'
import type {Pastime} from '../pet-pastimes'

export default function PetPastimes({pet,busy,onPlay,onOuting,onRecall,onSleep}:{pet:GameState;busy:boolean;onPlay:(kind:Pastime)=>void;onOuting:()=>void;onRecall:()=>void;onSleep:()=>void}) {
  const icons=['./assets/generated/v9-study-book.png','./assets/original/items/180004.png','./assets/original/wardrobe/star-wand.png','./assets/original/wardrobe/magic-book.png']
  return <section className="pet-pastimes" aria-label="拉姆的小日常"><header><h3>陪我一会儿</h3><span>玩一会儿，随时回来</span></header>{playBlockReason(pet)&&<p role="status">{playBlockReason(pet)}</p>}<div>{PASTIMES.map((kind,i)=><button className="pastime-card" key={kind} disabled={busy||!mayPlay(pet)||(kind==='spell'&&!learned(pet,'magic'))} onClick={()=>onPlay(kind)} aria-label={`一起${PASTIME_LABELS[kind]}`}><img src={icons[i]} alt=""/><b>{PASTIME_LABELS[kind]}</b></button>)}<button className="pastime-card" disabled={!pet.outing&&(busy||!mayPlay(pet)||getStage(pet.growth,pet.evolution)===0)} onClick={pet.outing?onRecall:onOuting}><img src="./assets/original/ui/toolbar-home-normal.png" alt=""/><b>{pet.outing?'叫拉姆回来':'出门逛逛'}</b></button><button className="pastime-card" disabled={!pet.sleeping&&!canStartSleep(pet)} onClick={onSleep}><img src="./assets/original/ui/status-sleep.png" alt=""/><b>{pet.sleeping?'轻轻叫醒':'睡一会儿'}</b></button></div>{pet.outing&&<p role="status">去了{pet.outing.place} · {new Date(pet.outing.returnsAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})} 回来</p>}</section>
}
