import {useRef,useState} from 'react'
import {useElasticDrag} from '../use-elastic-drag'
import type {GameState} from '../game'
import {getStage} from '../game'
import {ALL_OUTFITS as OUTFITS,costumePlayback} from '../wardrobe'
import {MAGIC_WAND_ID} from '../course-rewards'
import Ram from './Ram'
import OriginalClipNotice from './OriginalClipNotice'
import './Wardrobe.css'
import {preloadOriginalOutfit} from '../original-asset-preload'

const PAGE_SIZE=16;

export default function Wardrobe({pet,onBuy,onWear}:{pet:GameState;onBuy:(id:string)=>void;onWear:(id?:string)=>void}) {
  const mirror=useRef<HTMLDivElement>(null),[dragging,setDragging]=useState(false)
  const [selected,setSelected]=useState<string>(pet.wearing??'')
  const [page,setPage]=useState(()=>Math.floor((OUTFITS.findIndex(item=>item.id===pet.wearing)+1)/PAGE_SIZE)),[action,setAction]=useState('idle'),[actionId,setActionId]=useState(0)
  const look=costumePlayback(getStage(pet.growth,pet.evolution),pet.evolution,selected);
  const outfit=look.outfit,owned=outfit?pet.wardrobe?.includes(outfit.id)??false:true
  const reward=outfit?.id===MAGIC_WAND_ID
  const seed=getStage(pet.growth,pet.evolution)===0
  const clip=look.clip
  const suitable=!outfit||Boolean(clip)
  const onlyClassic=clip?.forms.length===1&&clip.forms[0]==='level101'
  const drag=useElasticDrag(mirror,look.appearance.stage,false,()=>{})
  const release=()=>{drag.release();setDragging(false)}
  const selectOutfit=(id:string)=>{release();setAction('idle');setActionId(n=>n+1);setSelected(id)}
  const warmOutfit=(id:string)=>{const clip=costumePlayback(getStage(pet.growth,pet.evolution),pet.evolution,id).clip;if(clip)void preloadOriginalOutfit(clip).catch(()=>{})}
  const pages=Math.ceil((OUTFITS.length+1)/PAGE_SIZE),cards=[null,...OUTFITS].slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)
  return <section className="wardrobe" aria-label="拉姆小衣橱">
    <div className="wardrobe-preview"><div ref={mirror} className="wardrobe-mirror" data-dragging={dragging} onPointerDown={event=>{if(event.button!==0)return;event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);const rect=event.currentTarget.getBoundingClientRect();setAction('idle');setDragging(true);drag.start({x:event.clientX,y:event.clientY,at:performance.now()},(event.clientX-rect.x)/rect.width*100,(event.clientY-rect.y)/rect.height*100)}} onPointerMove={event=>{if(dragging)drag.sample({x:event.clientX,y:event.clientY,at:performance.now()})}} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}><Ram dragging={dragging} companionId={pet.createdAt} color={pet.color} stage={getStage(pet.growth,pet.evolution)} evolution={pet.evolution} costume={outfit?.id} action={action} actionId={actionId} onActionEnd={()=>setAction('idle')}/></div><h3>{pet.name}的小衣橱</h3><span>{pet.coins} 摩尔豆</span>
      <nav className="wardrobe-actions" aria-label="试戴动作">{[['mood-joy','开心','icon-happy'],['mood-grumpy','不高兴','status-sick'],['eat-bear-biscuit','吃东西','icon-food'],['play','玩球','icon-clock'],['walk-left','左走','page-arrow'],['walk-right','右走','page-arrow'],['sleep','睡觉','status-sleep'],['pet','摸摸','icon-happy']].map(([id,label,icon])=><button key={id} data-action={id} title={label} aria-label={`预览${label}动作`} aria-pressed={action===id} onClick={()=>{setActionId(n=>n+1);setAction(id)}}><img src={id==='play'?'./assets/original/items/180004.png':`./assets/original/ui/${icon}.png`} alt=""/></button>)}</nav>
      <button className="game-button small" disabled={!pet.wearing} onClick={()=>{onWear();selectOutfit('')}}>收好装扮</button><OriginalClipNotice mirror={mirror}/></div>
    <div className="wardrobe-collection"><div className="wardrobe-grid" aria-label="装扮选择">{Array.from({length:PAGE_SIZE},(_,index)=>{const item=cards[index];return item===undefined?<span key={`empty-${index}`} className="wardrobe-empty" aria-hidden="true"/>:item?<button key={item.id} title={item.name} aria-label={`试戴${item.name}`} aria-pressed={outfit?.id===item.id} onPointerEnter={()=>warmOutfit(item.id)} onFocus={()=>warmOutfit(item.id)} onPointerDown={()=>warmOutfit(item.id)} onClick={()=>selectOutfit(item.id)}><img src={item.id.startsWith('original-')?(item.iconPath??'./assets/original/ui/icon-happy.png'):`./assets/original/wardrobe/${item.id}.png`} alt="" draggable={false}/><b>{item.name}</b><span>{!seed&&pet.wearing===item.id?'穿戴中':pet.wardrobe?.includes(item.id)?'已拥有':item.id===MAGIC_WAND_ID?'魔法课结业奖励':`${item.price} 豆`}</span></button>:<button key="plain" aria-label="试戴原来的样子" aria-pressed={!outfit} onClick={()=>selectOutfit('')}><img src="./assets/original/ui/icon-happy.png" alt=""/><b>原来的样子</b><span>{pet.wearing?'随时换回':'现在的我'}</span></button>})}</div>
      <nav className="wardrobe-pages" aria-label="衣橱翻页"><button aria-label="衣橱上一页" disabled={page===0} onClick={()=>setPage(v=>v-1)}>◀</button><label className="wardrobe-jump"><span>{page+1}/{pages} ▾</span>
        <select aria-label="跳转到衣橱页" value={page} onChange={e=>setPage(Number(e.target.value))}>
          {Array.from({length:pages},(_,i)=><option key={i} value={i}>第 {i+1} 页</option>)}
        </select>
      </label><button aria-label="衣橱下一页" disabled={page+1===pages} onClick={()=>setPage(v=>v+1)}>▶</button></nav>
      <div className="wardrobe-choice"><h3>{outfit?.name??'原来的样子'}</h3><button className="game-button" disabled={Boolean(outfit&&seed)||Boolean(outfit&&owned&&!suitable)||(outfit?owned?pet.wearing===outfit.id:reward||pet.coins<outfit.price:!pet.wearing)} onClick={()=>outfit&&!owned?(!reward&&onBuy(outfit.id)):onWear(outfit?.id)}>{seed&&outfit?'长大后才能穿戴':outfit&&owned&&!suitable?onlyClassic?'经典超级拉姆专用':'当前形态暂不适用':outfit?owned?pet.wearing===outfit.id?'已经戴好啦':'给拉姆戴上':reward?'魔法课结业获得':`买下 · ${outfit.price} 摩尔豆`:pet.wearing?'恢复原样':'就是现在的我'}</button>{seed&&outfit&&<p>种子期不能试穿，已有装扮会保留。</p>}</div>
    </div>
  </section>
}
