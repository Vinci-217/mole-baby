import {useEffect,useState} from 'react';
import {EVOLUTIONS,SELECTABLE_EVOLUTIONS,getStage,STAGES,type GrowthSelection,type GameState,type Stage} from '../game';
import {LockKeyhole,Sprout} from 'lucide-react';
import Ram from './Ram';
import GrowthProgress from './GrowthProgress';
import './SettingsPanel.css';

const selectionOf=(pet:GameState):GrowthSelection=>({mode:pet.growthLocked?'fixed':'auto',stage:getStage(pet.growth,pet.evolution),evolution:pet.evolution});
export default function StageSettings({pet,onChange}:{pet:GameState;onChange:(selection:GrowthSelection)=>void}){
 const current=selectionOf(pet),[draft,setDraft]=useState<GrowthSelection>(()=>selectionOf(pet));
 const changed=draft.mode!==current.mode||draft.stage!==current.stage||(draft.stage===4&&draft.evolution!==current.evolution);
 useEffect(()=>{setDraft(selectionOf(pet))},[pet.createdAt,pet.growthLocked,current.stage,pet.evolution]);
 const stageName=draft.stage===4?EVOLUTIONS.find(f=>f.id===draft.evolution)?.name:STAGES[draft.stage].name;
 return <section className="stage-settings settings-section" aria-label="当前成长阶段">
  <div className="stage-choices" role="group" aria-label="选择当前阶段">
   {STAGES.map((s,i)=><button key={s.name} type="button" title={s.name} aria-label={`切换到${s.name}`} aria-pressed={draft.stage===i} onClick={()=>setDraft(d=>({...d,mode:'fixed',stage:i as Stage,evolution:i===4?(d.evolution??'classic'):undefined}))}>
    <span className="stage-portrait"><Ram color={pet.color} stage={i as Stage} evolution={i===4?draft.evolution??'classic':undefined} action="still"/></span><b>{s.name}</b>
   </button>)}
  </div>
  {draft.stage===4&&<div className="stage-evolutions" role="group" aria-label="选择神力形态">
   {SELECTABLE_EVOLUTIONS.map(form=><button key={form.id} type="button" aria-label={`切换为${form.name}`} aria-pressed={draft.evolution===form.id} title={form.name} onClick={()=>setDraft(d=>({...d,mode:'fixed',evolution:form.id}))}>
    <span className="stage-portrait"><Ram color={pet.color} stage={4} evolution={form.id} action="still"/></span><b>{form.name}</b>
   </button>)}
  </div>}
  <GrowthProgress pet={pet}/>
  <div className="growth-toolbar">
   <div className="growth-mode-choices" role="group" aria-label="选择成长模式">
    <button type="button" aria-label="自动成长" title="自动成长，继续积累健康清醒时间" aria-pressed={draft.mode==='auto'} onClick={()=>setDraft({...selectionOf(pet),mode:'auto'})}><Sprout aria-hidden="true"/>自动成长</button>
    <button type="button" aria-label="固定形态" title="固定形态，暂停成长" aria-pressed={draft.mode==='fixed'} onClick={()=>setDraft(d=>({...d,mode:'fixed'}))}><LockKeyhole aria-hidden="true"/>固定形态</button>
   </div>
  </div>
  {changed&&<div className="growth-question" role="group" aria-label="确认切换成长设置">
   <span aria-live="polite">{draft.mode==='auto'?'恢复自动成长？':`将「${stageName}」设为固定形态？`}
   {draft.stage!==current.stage&&(pet.activity||pet.outing)&&<strong>切换会结束当前课程、工作或外出。</strong>}</span>
   <button type="button" onClick={()=>setDraft(current)}>取消</button>
   <button type="button" onClick={()=>onChange(draft)}>确认切换</button>
  </div>}
 </section>;
}
