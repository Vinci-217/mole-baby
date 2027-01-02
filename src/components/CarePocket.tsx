import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {getStage,getItem} from '../game';
import type {Action,GameState,ItemCategory,PetItem} from '../game';
import './CarePocket.css';
import {inventoryItems,hasItemPortrait} from '../catalog';
import {STATUS_FIELDS} from '../pet-status';
import {petColorName} from '../pet-color';
import {ramForm} from '../original-actions';
import {uploadedMotion} from '../uploaded-actions';
import {loadFrameClip} from '../frame-clips';
export type PocketCategory=ItemCategory;
export function itemEffectLine(item:PetItem){if(item.changesColor)return `变为${petColorName(item.changesColor)}`;if(item.reusable)return '可反复玩 · 不消耗数量';return statGains(item).join(' · ')}
function statGains(item:PetItem){
 return STATUS_FIELDS.filter(([key])=>(item[key]??0)>0).map(([key,label])=>`${label} +${item[key]}`);
}
function pocketEffects(item:PetItem){
 if(item.changesColor)return [itemEffectLine(item)];
 const gains=statGains(item);
 if(item.reusable&&!item.careCategory)gains.push('饱食 −1','精力 −1');
 return gains;
}
export interface CarePocketProps{pet:GameState;initialCategory?:PocketCategory;visit?:number;onCare:(action:Action,id?:string)=>void;onVisitShop?:(category:PocketCategory)=>void;busy?:boolean;busyItemId?:string;compact?:boolean;onClose?:()=>void}
const pocketCategories=[['food','食物'],['drink','饮品'],['clean','清洁'],['medicine','药水'],['toy','玩具']] as const;
const categoryIcons:Record<PocketCategory,string>={food:'ui/icon-food',drink:'ui/icon-water',clean:'ui/icon-clean',medicine:'ui/icon-bottle',toy:'items/180004'};
export default function CarePocket({pet,initialCategory='food',visit,onCare,onVisitShop,busy: _busy=false,busyItemId,compact=false,onClose}:CarePocketProps){
 const[category,setCategory]=useState(initialCategory),[page,setPage]=useState(0);
 const categories=pocketCategories;
 const [narrow,setNarrow]=useState(()=>typeof matchMedia==='function'&&matchMedia('(max-width:500px)').matches);
 useEffect(()=>{
   if(typeof matchMedia!=='function')return;
   const media=matchMedia('(max-width:500px)');
   const update=()=>setNarrow(media.matches);
   media.addEventListener('change',update);
   return ()=>media.removeEventListener('change',update);
 },[]);
 const hintId=useId(),[hovered,setHovered]=useState<string|null>(null),[focused,setFocused]=useState<string|null>(null);
 const clearHint=()=>{setHovered(null);setFocused(null)};
 // Keep consumed slots in place during this visit, but change the category and
 // its contents together. A passive-effect refresh briefly showed an empty tab.
 const slots=useMemo(()=>inventoryItems(pet.inventory).filter(item=>item.category===category&&(pet.inventory[item.id]??0)>0).map(item=>item.id),[category,visit,pet.createdAt]);
 useEffect(()=>{setCategory(initialCategory);setPage(0)},[initialCategory,visit]);
 const owned=slots.map(id=>getItem(id)!).filter(item=>item&&item.category===category);
 const pageSize=compact?12:16;
 const pages=Math.max(1,Math.ceil(owned.length/pageSize)),currentPage=Math.min(page,pages-1);
 const firstSlot=currentPage*pageSize;
 const visible=owned.slice(firstSlot,firstSlot+pageSize),stage=getStage(pet.growth,pet.evolution);
 const reasonFor=(item:PetItem)=>!(pet.inventory[item.id]??0)?'已经用完':pet.sleeping&&!['180006','energy-drink'].includes(item.id)?'先叫醒拉姆':stage<item.minStage?'长大一点再用':item.changesColor===pet.color?'已经是这个颜色':undefined;
 const holdTimer=useRef<number|undefined>(undefined);
 const held=useRef<string|null>(null);
 const cancelHold=()=>window.clearTimeout(holdTimer.current);
 useEffect(()=>()=>window.clearTimeout(holdTimer.current),[category,page,visit,compact]);
 const describe=(item:PetItem)=>compact
   ? `${item.name} ×${pet.inventory[item.id]??0} · ${reasonFor(item)??itemEffectLine(item)}`
   : [...pocketEffects(item),item.reusable&&'可反复使用',reasonFor(item)].filter(Boolean).join(' · ');
 const warm=(item:PetItem)=>{if(reasonFor(item))return;const spec=uploadedMotion(ramForm(stage,pet.evolution),'use',item.id);if(spec)void loadFrameClip(spec).catch(()=>{})};
 const hintItem=visible.find(item=>item.id===(hovered??focused));
 useEffect(clearHint,[category,currentPage,visit,pet.createdAt,compact,pet.inventory]);
 useEffect(()=>{
   if(!hintItem||compact)return;
   function dismiss(e:PointerEvent){
     if(!(e.target instanceof Element)||!e.target.closest('button.pocket-slot'))clearHint();
   }
   document.addEventListener('pointerdown',dismiss);
   return ()=>document.removeEventListener('pointerdown',dismiss);
 },[hintItem,compact]);
 return <section className={`care-pocket care-inventory ${compact?'pocket-compact':''}`} aria-label="拉姆用品背包" aria-busy={Boolean(busyItemId)}>
  {compact&&<header className="pocket-heading"><b>背包</b><span className="pocket-heading-actions">{onClose&&<button className="pocket-close" aria-label="关闭小窗" onClick={onClose}>×</button>}</span></header>}
  <div className="pocket-categories" role="tablist" aria-label="物品分类" aria-orientation={narrow&&!compact?'horizontal':'vertical'}>{categories.map(([id,label],index)=><button type="button" key={id} role="tab" id={`${hintId}-${id}`} data-category={id} aria-label={label} aria-controls={`${hintId}-items`} aria-selected={category===id} tabIndex={category===id?0:-1} onClick={()=>{setCategory(id);setPage(0)}} onKeyDown={e=>{const next=(e.key==='ArrowDown'||e.key==='ArrowRight')?(index+1)%categories.length:(e.key==='ArrowUp'||e.key==='ArrowLeft')?(index+categories.length-1)%categories.length:e.key==='Home'?0:e.key==='End'?categories.length-1:null;if(next===null)return;e.preventDefault();setCategory(categories[next][0]);setPage(0);e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-category="${categories[next][0]}"]`)?.focus()}}><img src={`./assets/original/${categoryIcons[id]}.png`} alt="" draggable={false}/><span className="pocket-category-label" aria-hidden="true">{label}</span></button>)}</div>
  <div className="pocket-items" id={`${hintId}-items`} role="tabpanel" aria-labelledby={`${hintId}-${category}`} aria-description={visible.length===0?'这里还没有物品':undefined}>
   {Array.from({length:pageSize},(_,index)=>{const item=visible[index];if(!item)return <div key={`empty-${index}`} className="pocket-slot pocket-slot-blank" aria-hidden="true"/>;
   const count=pet.inventory[item.id]??0,reason=reasonFor(item);
   const showHint=hintItem?.id===item.id;
   return <button type="button" className="pocket-slot" key={item.id} data-item-id={item.id} data-count={count}
     disabled={Boolean(reason)} aria-label={`使用${item.name}，剩余${count}份`} aria-description={describe(item)}
     aria-describedby={showHint?hintId:undefined}
     onPointerEnter={e=>{if(e.pointerType!=='touch'){setHovered(item.id);warm(item)}}}
     onPointerDown={e=>{
       warm(item);
       cancelHold();
       held.current=null;
       if(compact||e.pointerType!=='touch')return;
       clearHint();
       holdTimer.current=window.setTimeout(()=>{held.current=item.id;setHovered(item.id)},420);
     }}
     onPointerUp={cancelHold} onPointerCancel={()=>{cancelHold();clearHint()}}
     onContextMenu={e=>{if(!compact)e.preventDefault()}}
     onPointerLeave={e=>{if(e.pointerType!=='touch')setHovered(id=>id===item.id?null:id)}}
     onFocus={()=>{setFocused(item.id);warm(item)}} onBlur={()=>setFocused(null)}
     onClick={e=>{
       if(held.current===item.id&&e.detail>0){held.current=null;return}
       clearHint();
       onCare(item.category==='food'?'feed':item.category==='drink'?'drink':item.category==='clean'?'wash':'use',item.id);
     }}>
     {hasItemPortrait(item)?<img src={item.image} alt="" draggable={false}/>:<b className="pocket-item-name">{item.name.endsWith('布丁')?'布丁':item.name.slice(-3)}</b>}
     {item.changesColor&&<i className="potion-colour-dot" style={{background:item.changesColor.startsWith('#')?item.changesColor:undefined}} aria-hidden="true"/>}
     <span className="pocket-slot-count">{count}</span>
     {item.id===busyItemId&&<i className="pocket-using" aria-label="正在使用"/>}
     {!compact&&showHint&&<span id={hintId} className="pocket-item-hint" role="tooltip">
       <strong>{item.name}</strong>
       <span className="pocket-effects">{pocketEffects(item).map(gain=>
         <span className={gain.includes('−')?'pocket-cost':undefined} key={gain}>{gain}</span>)}</span>
       {item.reusable&&<small>可反复使用</small>}
       {reason&&<small>{reason}</small>}
     </span>}
   </button>})}</div>
  {compact&&hintItem&&<div id={hintId} className="pocket-item-hint" role="tooltip">{describe(hintItem)}</div>}
  <footer className="pocket-pages">{(compact||pages>1)&&<><button aria-label="背包上一页" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>‹</button><span>{currentPage+1}/{pages}</span><button aria-label="背包下一页" disabled={currentPage+1>=pages} onClick={()=>setPage(currentPage+1)}>›</button></>}{pet.sleeping?<button className="pocket-link" onClick={()=>onCare('sleep')}>叫醒</button>:compact&&onVisitShop&&<button className="pocket-link" onClick={()=>onVisitShop(category)}>{owned.length?'去补充':'小屋买用品'}</button>}</footer>
 </section>
}
