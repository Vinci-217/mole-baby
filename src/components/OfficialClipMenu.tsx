import {gestureNames,leafGestures,type LeafGesture} from '../leaf-gesture';
import {useId,useState} from 'react';
import type {ReactNode} from 'react';
import type {GameState} from '../game';
import {getStage} from '../game';
import {petActionAppearance} from '../wardrobe';
import {originalPlayTools} from '../pet-original-actions';
import {ELEMENT_SKILLS,learnedElementSkill} from '../element-skills';
import {learned} from '../pet-school';
import {preloadMagicBox} from './SharedMagicBox';
import {uploadedMotion} from '../uploaded-actions';
import {loadFrameClip} from '../frame-clips';
import {itemEffectLine} from './CarePocket';
import './OfficialClipMenu.css';
const tabs=[['activities','活动'],['toys','道具'],['magic','魔法']] as const;
export default function OfficialClipMenu({pet,busy,onGesture,onUseItem,onElementSkill,onMagic,onStop,playing,activities}:{pet:GameState;busy:boolean;onGesture:(action:LeafGesture)=>void;onUseItem:(id:string)=>void;onElementSkill:(id:string)=>void;onMagic:()=>void;onStop:()=>void;playing:boolean;activities:ReactNode}){
 const [tab,setTab]=useState<typeof tabs[number][0]>('activities'),id=useId(),form=petActionAppearance(pet,'play').form;
 const rows=tab==='toys'?originalPlayTools(form):[];
 const warmMagic=()=>{void preloadMagicBox().catch(()=>{})};
 const warmTool=(sourceId:string)=>{const spec=uploadedMotion(form,'use',sourceId);if(spec)void loadFrameClip(spec).catch(()=>{})};
 const blocked=busy||pet.sleeping||Boolean(pet.activity)||Boolean(pet.outing)||getStage(pet.growth,pet.evolution)===0;
 return <section className="official-clip-menu" aria-label="原版互动与自然动作">
  <div className="original-menu-heading"><nav role="tablist" aria-label="一起玩耍分类">{tabs.map(([value,label],index)=><button type="button" role="tab" id={`${id}-${value}`} aria-controls={`${id}-panel`} key={value} aria-selected={tab===value} tabIndex={tab===value?0:-1} onClick={()=>setTab(value)} onKeyDown={event=>{
   const next=event.key==='ArrowRight'?(index+1)%tabs.length:event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:undefined;
   if(next===undefined)return;event.preventDefault();setTab(tabs[next][0]);event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#${CSS.escape(id+'-'+tabs[next][0])}`)?.focus();
  }}>{label}</button>)}</nav>{playing&&<button type="button" className="original-stop" onClick={onStop}>停止</button>}</div>
  <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className={tab==='activities'?'original-activity-panel':'official-clip-grid'}>
   {tab==='activities'?<>
    <div className="leaf-shortcuts">{gestureNames.map(name=><button className="game-button small" type="button" key={name} disabled={blocked} onClick={()=>onGesture(name)}>{leafGestures[name].label}</button>)}</div>
    {activities}
   </>:tab==='magic'?<>
    {ELEMENT_SKILLS.map(skill=><button type="button" key={skill.id} disabled={blocked||!learnedElementSkill(pet,skill.id)} onPointerEnter={warmMagic} onFocus={warmMagic} onClick={()=>onElementSkill(skill.id)} aria-label={`播放${skill.name}`} title={learnedElementSkill(pet,skill.id)?skill.name:'完成对应三系课程后使用'}><img src={`./assets/original/element-skills/icons/${skill.type}.png`} alt="" draggable={false}/><span>{skill.name}</span></button>)}
    <button type="button" disabled={blocked||!learned(pet,'magic')} onPointerEnter={warmMagic} onFocus={warmMagic} onClick={onMagic} aria-label="播放变盒子" title={learned(pet,'magic')?'变盒子':'完成魔法课程后使用'}><img src="./assets/generated/magic-box/box/01.png" alt="" draggable={false}/><span>变盒子</span></button>
   </>:rows.map(({id,name,item,sourceId})=>{
    const available=item.freeToUse||pet.inventory[item.id]>0;
    const effect=item.reusable&&!item.careCategory?`心情 +${item.happiness}，精力和饱食各消耗 1 点`:itemEffectLine(item);
    const description=available?effect:'先到小屋商店购买，购买一次后可反复使用';
    const warm=()=>{if(available&&!blocked)warmTool(sourceId);};
    return <button type="button" key={id} disabled={blocked} onPointerEnter={warm} onFocus={warm} onPointerDown={warm} onClick={()=>onUseItem(sourceId)} aria-label={`播放${name}`} aria-description={description} title={description}><img src={item.image} alt="" draggable={false}/><span>{name}</span></button>;
   })}
  </div>
 </section>;
}
