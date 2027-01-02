import {ChevronLeft,ChevronRight} from 'lucide-react';
import {useId,useState,useRef} from 'react';
import type {ReactNode} from 'react';
import type {GameState} from '../game';
import {getStage} from '../game';
import {petActionAppearance} from '../wardrobe';
import {originalPlayTools} from '../pet-original-actions';
import {ELEMENT_SKILLS,learnedElementSkill} from '../element-skills';
import {courseById,learned,type CourseId} from '../pet-school';
import {preloadMagicBox} from './SharedMagicBox';
import {uploadedMotion} from '../uploaded-actions';
import {loadFrameClip} from '../frame-clips';
import {itemEffectLine} from './CarePocket';
import './OfficialClipMenu.css';
const tabs=[['activities','活动'],['toys','道具'],['magic','魔法']] as const;
export default function OfficialClipMenu({pet,busy,onUseItem,onLessonHint,onElementSkill,onMagic,onStop,playing,activities}:{pet:GameState;busy:boolean;onUseItem:(id:string)=>void;onLessonHint:(text:string)=>void;onElementSkill:(id:string)=>void;onMagic:()=>void;onStop:()=>void;playing:boolean;activities:ReactNode}){
 const [tab,setTab]=useState<typeof tabs[number][0]>('activities'),id=useId(),form=petActionAppearance(pet,'play').form;
 const rows=tab==='toys'?originalPlayTools(form):[];
 const warmMagic=()=>{void preloadMagicBox().catch(()=>{})};
 const warmTool=(sourceId:string)=>{const spec=uploadedMotion(form,'use',sourceId);if(spec)void loadFrameClip(spec).catch(()=>{})};
 const blocked=busy||pet.sleeping||Boolean(pet.activity)||Boolean(pet.outing)||getStage(pet.growth,pet.evolution)===0;
 const grid=useRef<HTMLDivElement>(null);
 const [secondPage,setSecondPage]=useState(false);
 function actionProps(course:CourseId|undefined,title:string,run:()=>void,preload:()=>void,ready=true){
  const hint=course&&!learned(pet,course)
   ?'上完'+courseById(course)!.name+(course==='drawing'?'，我就能画啦！':'，我就能用这个魔法啦！')
   :!ready?'变回神力拉姆，我就能用这个魔法啦！':'';
  const warm=()=>{if(!blocked&&!hint)preload()};
  return {disabled:blocked,className:hint?'needs-lesson':undefined,title:hint||title,'aria-description':hint||title,
   onPointerEnter:warm,onFocus:warm,onPointerDown:warm,onClick:hint?()=>onLessonHint(hint):run};
 }
 return <section className="official-clip-menu" aria-label="原版互动与自然动作">
  <div className="original-menu-heading"><nav role="tablist" aria-label="一起玩耍分类">{tabs.map(([value,label],index)=><button type="button" role="tab" id={`${id}-${value}`} aria-controls={`${id}-panel`} key={value} aria-selected={tab===value} tabIndex={tab===value?0:-1} onClick={()=>{setTab(value);if(value!==tab)setSecondPage(false)}} onKeyDown={event=>{
   const next=event.key==='ArrowRight'?(index+1)%tabs.length:event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:undefined;
   if(next===undefined)return;event.preventDefault();if(tabs[next][0]!==tab)setSecondPage(false);setTab(tabs[next][0]);event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#${CSS.escape(id+'-'+tabs[next][0])}`)?.focus();
  }}>{label}</button>)}</nav>{tab==='magic'&&<button type="button" className="magic-turn" aria-label={secondPage?'魔法上一页':'魔法下一页'}
   onClick={()=>grid.current?.scrollTo({top:secondPage?0:grid.current.scrollHeight})}>
   {secondPage?<ChevronLeft size={15}/>:<ChevronRight size={15}/>}
  </button>}{playing&&<button type="button" className="original-stop" onClick={onStop}>停止</button>}</div>
  <div key={tab} ref={grid} data-category={tab}
   onScroll={e=>{const el=e.currentTarget;if(tab==='magic')setSecondPage(el.scrollTop>el.clientHeight/2)}}
   id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className={tab==='activities'?'original-activity-panel':'official-clip-grid'}>
   {tab==='activities'?<>
    {activities}
   </>:tab==='magic'?<>
    <button type="button" {...actionProps('magic','变盒子',onMagic,warmMagic)} aria-label="播放变盒子"><img src="./assets/generated/magic-box/box/01.png" alt="" draggable={false}/><span>变盒子</span></button>
    {ELEMENT_SKILLS.map(skill=><button type="button" key={skill.id} {...actionProps(`element-${skill.type}`,skill.name,()=>onElementSkill(skill.id),warmMagic,learnedElementSkill(pet,skill.id))} aria-label={`播放${skill.name}`}><img src={`./assets/original/element-skills/icons/${skill.type}.png`} alt="" draggable={false}/><span>{skill.name}</span></button>)}
   </>:rows.map(({id,name,item,sourceId})=>{
    const available=item.freeToUse||pet.inventory[item.id]>0;
    const effect=item.reusable&&!item.careCategory?`心情 +${item.happiness}，精力和饱食各消耗 1 点`:itemEffectLine(item);
    const description=available?effect:'先到小屋商店购买，购买一次后可反复使用';
    return <button type="button" key={id} {...actionProps(item.id==='drawing-kit'?'drawing':undefined,description,()=>onUseItem(sourceId),()=>{if(available)warmTool(sourceId)})} aria-label={`播放${name}`}><img src={item.image} alt="" draggable={false}/><span>{name}</span></button>;
   })}
  </div>
 </section>;
}
