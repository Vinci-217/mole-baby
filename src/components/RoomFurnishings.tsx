import {Fragment,memo,useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowDown, ArrowUp, ChevronDown, ChevronUp, Copy, Move, Trash2, X} from 'lucide-react';
import type {CSSProperties,PointerEvent,ReactNode} from 'react';
import type {GameState,PetColor} from '../game';
import type {RoomMediaController} from '../room-media';
import {COURSES,learned} from '../pet-school';
import {canOwn,placementKey,furnitureScale,furnitureLayer,furnitureStack,MAX_PLACED_FURNITURE,MAX_ROOM_LAYOUTS,
 ROOM_LAYOUT_NAME_LENGTH,isRoomInteractiveFurniture,MUSIC_BOX_ID,MUSIC_BOX_HOME_POSITION,type Placement,type RoomLayout} from '../room-furnishings';
import {FURNITURE,furnitureById,furnitureImage,furniturePixelWidth} from '../furniture-catalog';
import {READING_SHELF_ID,SHELF_PAGE_COUNT,normalizeShelfPage,shelfBooks,type RamBookId} from '../reading-books';
import {ReadingShelfArt,ReadingShelfSpines} from './ReadingShelf';
import RoomSettings from './RoomSettings';
import {furnitureArt,furnitureHit} from '../furniture-art';
import {DIARY_ID} from '../ram-diary';
import {isFurnitureEffect,isRamFurniture,roomFurnitureAction,roomFurnitureRemark,type RoomFurniturePlayback} from '../room-furniture-actions';
import type {RamForm} from '../original-actions';
import FrameClipPlayer from './FrameClipPlayer';
import ConfirmDialog from './ConfirmDialog';
import './RoomFurnishings.css';

type Place=(id:string,x:number,y:number,instanceId?:string,scale?:number,order?:number)=>void;
const clamp=(n:number,min=0,max=100)=>Math.max(min,Math.min(max,n));
interface PieceDrag{kind:'move'|'resize';pointer:number;piece:Placement;latest:Placement;start:{x:number;y:number};rect:DOMRect;root:DOMRect;corner?:string}
const FurnitureImage=memo(function FurnitureImage({id,shelfPage=0,interactiveShelf=false}:{id:string;shelfPage?:number;interactiveShelf?:boolean}){
 if(id===READING_SHELF_ID)return <ReadingShelfArt page={shelfPage} showBooks={!interactiveShelf}/>;
 const a=furnitureArt(id);
 return <span className="furniture-art-crop"><img src={furnitureImage(id)} alt="" draggable={false} style={{position:'absolute',left:`${-a.left/a.width*100}%`,top:`${-a.top/a.height*100}%`,width:`${a.imageWidth/a.width*100}%`,height:`${a.imageHeight/a.height*100}%`}}/>{id.startsWith('certificate-')&&<span>{furnitureById(id)!.name.replace('结业证书','')}</span>}</span>;
});
const FURNITURE_FADE_MS=120;
interface FurnitureArtworkProps {
 color:PetColor;
 form:RamForm;
 idleArt:ReactNode;
 motion:NonNullable<ReturnType<typeof roomFurnitureAction>>;
 playing?:RoomFurniturePlayback;
 paused:boolean;
 onMotionReady?:(serial:number)=>void;
 onMotionEnd?:(serial:number,success?:boolean)=>void;
}

function FurnitureArtwork({color,form,idleArt,motion,playing,paused,onMotionReady,onMotionEnd}:FurnitureArtworkProps){
 const [lastEffect,setLastEffect]=useState<RoomFurniturePlayback|null>(null);
 useLayoutEffect(()=>{
  if(playing){
   setLastEffect(!motion.includesPet&&playing.ready?playing:null);
   return;
  }
  if(!lastEffect)return;
  const timer=setTimeout(()=>setLastEffect(null),FURNITURE_FADE_MS);
  return()=>clearTimeout(timer);
 },[playing,lastEffect,motion.includesPet]);
 // Keep frame one decoded while the animation plays. A pure furniture
 // effect can briefly fade over that frame while the original pet swaps once.
 const display=playing??lastEffect;
 const painted=Boolean(playing?.ready);
 return <>
  <span className="room-furniture-poster" data-covered={painted} aria-hidden="true">{idleArt}</span>
  {display&&<span className="room-furniture-motion" data-painted={painted} data-effect={!motion.includesPet}>
   <FrameClipPlayer key={display.serial} spec={motion} form={form} color={motion.includesPet?color:'pink'} sound={false}
    placement={motion.placement} paused={paused||!playing} loop={!motion.playOnce} playInReducedMotion
    onFirstPaint={()=>onMotionReady?.(display.serial)} onEnd={success=>onMotionEnd?.(display.serial,success)}/>
  </span>}
 </>;
}

export function RoomFurnishingLayer({pet,form,edit=false,bookShelfAvailable=true,onPlace,onDuplicate,onRemove,onLayer,onActivate,onReadBook,onShelfPage,playback,animation,paused=false,onMotionReady,onMotionEnd}:{
 pet:GameState;form:RamForm;edit?:boolean;hasWall?:boolean;bookShelfAvailable?:boolean;onPlace?:Place;onRemove?:(key:string)=>void;
 onDuplicate?:(key:string)=>string|undefined;
 onLayer?:(key:string,direction:-1|1)=>void;
 onActivate?:(piece:Placement)=>void;onReadBook?:(id:RamBookId)=>void;onShelfPage?:(key:string,page:number)=>void;
 playback?:RoomFurniturePlayback|null;animation?:RoomFurniturePlayback|null;paused?:boolean;
 onMotionReady?:(serial:number)=>void;onMotionEnd?:(serial:number,success?:boolean)=>void;
}){
 const root=useRef<HTMLDivElement>(null),drag=useRef<PieceDrag|null>(null),[moving,setMoving]=useState<Placement|null>(null),[selected,setSelected]=useState<string|null>(null),[roomSize,setRoomSize]=useState({width:760,height:480,scale:1,header:0,dock:480});
 const focusCopy=useRef<string|undefined>(undefined);
 const pieces=(pet.room?.placed??[]).filter(p=>canOwn(pet,p.id)),chosen=pieces.find(p=>placementKey(p)===selected);
 const stack=edit?furnitureStack(pieces):[];
 const selectedLayer=chosen?stack.indexOf(chosen):-1;
 useEffect(()=>{if(!edit){setSelected(null);setMoving(null);drag.current=null}else if(selected&&!chosen)setSelected(null)},[edit,selected,chosen]);
 useLayoutEffect(()=>{
  const layer=root.current,scene=layer?.parentElement;if(!layer||!scene)return;
  const header=edit?scene.querySelector('.cottage-top'):null;
  let dock:HTMLElement|null=null,dockActions:HTMLElement|null=null;
  const update=()=>{
   const r=layer.getBoundingClientRect();
   setRoomSize({width:r.width,height:r.height,scale:Math.min(1,Math.max(.75,r.width/760)),
    header:header?header.getBoundingClientRect().bottom-r.top:0,dock:(dock?.offsetTop??r.height)-(dockActions?.offsetHeight??0)});
  };
  const observer=new ResizeObserver(update);
  observer.observe(layer);
  if(header)observer.observe(header);
  const observeDock=()=>{
   dock=scene.querySelector('.room-decoration-dock');
   if(!dock)return false;
   dockActions=dock.querySelector('.furnishing-dock-actions');
   observer.observe(dock);
   if(dockActions)observer.observe(dockActions);
   update();
   return true;
  };
  const mountObserver=new MutationObserver(()=>{if(observeDock())mountObserver.disconnect()});
  // The catalogue can mount after the furniture layer when the editor opens.
  if(edit&&!observeDock())mountObserver.observe(scene,{childList:true});
  update();
  return()=>{observer.disconnect();mountObserver.disconnect()};
 },[edit]);
 useLayoutEffect(()=>{
  if(!selected||focusCopy.current!==selected)return;
  focusCopy.current=undefined;
  root.current?.querySelector<HTMLButtonElement>(`.room-placed-item[data-instance="${CSS.escape(selected)}"]`)?.focus({preventScroll:true});
 },[selected]);
 const commit=(p:Placement)=>onPlace?.(p.id,p.x,p.y,placementKey(p),p.scale,p.order);
 function start(e:PointerEvent<HTMLElement>,piece:Placement,rect:DOMRect,kind:PieceDrag['kind'],corner?:string){
  const area=root.current?.getBoundingClientRect();if(!area||e.button!==0||!e.isPrimary||drag.current)return;
  e.preventDefault();setSelected(placementKey(piece));root.current!.setPointerCapture(e.pointerId);drag.current={kind,pointer:e.pointerId,piece,latest:piece,start:{x:e.clientX,y:e.clientY},rect,root:area,corner};setMoving(piece);
 }
 function down(e:PointerEvent<HTMLDivElement>){
  if(!edit||e.button!==0||!e.isPrimary||(e.target as Element).closest('.furniture-quick-actions,.furniture-handle'))return;
  // A transparent hit must not let the browser focus the top rectangular
  // button afterward and undo the alpha-based selection below.
  e.preventDefault();
  // Pick by original alpha, from front to back, including overlapped copies.
  const buttons=[...root.current!.querySelectorAll<HTMLButtonElement>('.room-placed-item')].reverse().sort((a,b)=>Number(b.parentElement!.style.zIndex)-Number(a.parentElement!.style.zIndex));
  const placements=new Map(pieces.map(piece=>[placementKey(piece),piece]));
  for(const button of buttons){const rect=button.getBoundingClientRect(),piece=placements.get(button.dataset.instance??'');if(piece&&furnitureHit(piece.id,(e.clientX-rect.x)/rect.width,(e.clientY-rect.y)/rect.height)){start(e,piece,rect,'move');return}}
  // A finger can land just beside an open or narrow part of the sprite.
  // Prefer the actual artwork first, then use the touched item's hit box.
  if(e.pointerType==='touch'){
   const hit=(e.target as Element).closest<HTMLButtonElement>('.room-placed-item');
   const piece=hit&&placements.get(hit.dataset.instance??'');
   if(piece&&hit){start(e,piece,hit.getBoundingClientRect(),'move');return;}
  }
  setSelected(null);
 }
 function move(e:PointerEvent<HTMLDivElement>){
  const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
  const dx=e.clientX-d.start.x,dy=e.clientY-d.start.y;
  let next:Placement;
  if(d.kind==='move')next={...d.piece,x:clamp((d.rect.x+d.rect.width/2+dx-d.root.x)/d.root.width*100),y:clamp((d.rect.bottom+dy-d.root.y)/d.root.height*100)};
  else{
   const sx=d.corner!.includes('e')?1:-1,sy=d.corner!.includes('s')?1:-1;
   const scale=clamp(furnitureScale(d.piece)*(1+(dx*sx*d.rect.width+dy*sy*d.rect.height)/(d.rect.width**2+d.rect.height**2)),.25,3),factor=scale/furnitureScale(d.piece),width=d.rect.width*factor,height=d.rect.height*factor;
   const left=(sx===1?d.rect.left:d.rect.right)-(sx===1?0:width),top=(sy===1?d.rect.top:d.rect.bottom)-(sy===1?0:height);
   next={...d.piece,scale:Math.round(scale*100)/100,x:clamp((left+width/2-d.root.x)/d.root.width*100),y:clamp((top+height-d.root.y)/d.root.height*100)};
  }
  d.latest=next;setMoving(next);
 }
 function up(e:PointerEvent<HTMLDivElement>){
  if(e.type==='lostpointercapture'&&e.target!==e.currentTarget)return;
  const d=drag.current;if(!d||d.pointer!==e.pointerId)return;drag.current=null;
  if(e.type==='pointerup')commit(d.latest);setMoving(null);
  if(root.current?.hasPointerCapture(e.pointerId))root.current.releasePointerCapture(e.pointerId);
 }
 function drop(e:React.DragEvent<HTMLDivElement>){
  if(!edit)return;e.preventDefault();const id=e.dataTransfer.getData('text/furniture'),r=root.current?.getBoundingClientRect();if(!r||!furnitureById(id)||!canOwn(pet,id))return;
  onPlace?.(id,clamp((e.clientX-r.x)/r.width*100),clamp((e.clientY-r.y)/r.height*100));
 }
 function key(e:React.KeyboardEvent<HTMLButtonElement>,p:Placement){
  if(!edit)return;const step=e.shiftKey?3:.6;
  const delta:Record<string,[number,number]>={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
  if(e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();onLayer?.(placementKey(p),e.key==='ArrowUp'?1:-1);}
  else if(e.key==='+'||e.key==='='||e.key==='-'||e.key==='0'){
   e.preventDefault();
   const change=e.key==='-'?-.05:.05;
   const scale=e.key==='0'?1:clamp(Math.round((furnitureScale(p)+change)*100)/100,.25,3);
   commit({...p,scale});
  }
  else if(delta[e.key]){e.preventDefault();commit({...p,x:clamp(p.x+delta[e.key][0]),y:clamp(p.y+delta[e.key][1])})}
  else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();onRemove?.(placementKey(p))}
 }
 const labelled=new Set<string>();
 return <div ref={root} className={`room-furnishing-layer ${edit?'is-editing':''}`} aria-label={edit?'拖动或缩放家具，可在小屋任意位置摆放':'小屋摆设'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onDragOver={e=>{if(edit)e.preventDefault()}} onDrop={drop}>
  {pieces.map((saved,index)=>{
   const p=moving&&placementKey(moving)===placementKey(saved)?moving:saved,f=furnitureById(p.id)!,a=furnitureArt(p.id),width=Math.min(furniturePixelWidth(p.id)*roomSize.scale*furnitureScale(p),roomSize.width-8,(roomSize.height-8)*a.width/a.height),height=width*a.height/a.width,selectedPiece=edit&&selected===placementKey(p),shelfPage=normalizeShelfPage(p.shelfPage);
   const books=p.id===READING_SHELF_ID?shelfBooks(shelfPage):null;
   const interactiveShelf=!edit&&books!==null&&Boolean(onReadBook);
   const motion=roomFurnitureAction(p.id),remark=roomFurnitureRemark(p.id);
   const interaction=motion?.includesPet?motion.label:undefined;
   const effect=Boolean(motion&&!interaction),run=interaction?playback:animation;
   const playing=!edit&&run?.key===placementKey(p)?run:undefined;
   const interactive=isRoomInteractiveFurniture(p.id);
   const idleArt=<FurnitureImage id={p.id} shelfPage={shelfPage} interactiveShelf={interactiveShelf}/>;
   const label=labelled.has(p.id)?`${f.name} ${index+1}`:f.name;
   labelled.add(p.id);
   const center=clamp(p.x/100*roomSize.width,width/2+4,roomSize.width-width/2-4);
   const bottom=clamp(p.y/100*roomSize.height,height+4,roomSize.height-4),top=bottom-height;
   const geometry={left:center,top:bottom,width,height};
   const toolsSize=matchMedia('(pointer: coarse)').matches?30:24,gap=3;
   const pieceLeft=center-width/2,pieceRight=center+width/2;
   const header=roomSize.header+6,dock=roomSize.dock-6;
   const topWidth=onDuplicate&&onRemove?toolsSize*2+gap:toolsSize;
   const sideHeight=toolsSize*2+gap;
   const topTools={left:clamp(pieceRight-topWidth,6,roomSize.width-topWidth-6)-pieceLeft,
    top:clamp(top-toolsSize-12,header,Math.max(header,dock-toolsSize))-top};
   const sideTools={left:clamp(pieceRight+12,6,roomSize.width-toolsSize-6)-pieceLeft,
    top:clamp(top+(height-sideHeight)/2,header,Math.max(header,dock-sideHeight))-top};
   return <Fragment key={placementKey(p)}><div className={`room-piece ${selectedPiece?'is-selected':''}`} style={{...geometry,zIndex:furnitureLayer(p),...(p.id===READING_SHELF_ID?{'--spine-font-size':`${width/36}px`}:{})} as CSSProperties}>
    <button className="room-placed-item" data-furniture={p.id} data-room-interactive={!edit&&interactive?'true':undefined} data-instance={placementKey(p)} data-surface={f.surface}
     data-ram-furniture={interaction?'true':undefined} data-furniture-effect={effect?'true':undefined} aria-label={label}
     title={!edit&&interactive?(interaction?(playing?'结束互动':`让拉姆${interaction}`):effect?(playing?'停止家具动效':'播放家具动效'):remark?.label??f.name):undefined}
     aria-pressed={edit?selectedPiece:interaction||effect?Boolean(playing):undefined} tabIndex={edit||interactive?0:-1}
     onFocus={()=>{if(edit)setSelected(placementKey(p))}} onKeyDown={e=>key(e,p)} onClick={()=>{if(!edit){if(books&&onReadBook)onReadBook((books.find(book=>book.id===pet.reading?.lastBook)??books[0]).id);else onActivate?.(p)}}}>
     {motion?<FurnitureArtwork color={pet.color} form={form} idleArt={idleArt} motion={motion} playing={playing} paused={edit||paused}
      onMotionReady={onMotionReady} onMotionEnd={onMotionEnd}/>:idleArt}
    </button>
    {interactiveShelf&&books&&<>
     <ReadingShelfSpines books={books} onRead={onReadBook}/>
     {SHELF_PAGE_COUNT>1&&<div className="room-shelf-pages" data-room-interactive="true" aria-label={`书架第 ${shelfPage+1} 页，共 ${SHELF_PAGE_COUNT} 页`}>
      <button type="button" data-room-interactive="true" aria-label="书架上一页" disabled={shelfPage===0} onClick={()=>onShelfPage?.(placementKey(p),shelfPage-1)}>‹</button>
      <select aria-label="跳到书架页" value={shelfPage} onChange={event=>onShelfPage?.(placementKey(p),Number(event.currentTarget.value))}>
       {Array.from({length:SHELF_PAGE_COUNT},(_,index)=><option key={index} value={index}>{index+1}/{SHELF_PAGE_COUNT}</option>)}
      </select>
      <button type="button" data-room-interactive="true" aria-label="书架下一页" disabled={shelfPage===SHELF_PAGE_COUNT-1} onClick={()=>onShelfPage?.(placementKey(p),shelfPage+1)}>›</button>
     </div>}
    </>}
   </div>
   {selectedPiece&&<div className="room-piece-controls" style={geometry}>
    {(['nw','ne','sw','se'] as const).map(corner=><button type="button" key={corner} className={`furniture-handle handle-${corner}`} aria-label={`缩放${f.name} ${corner}`} onPointerDown={e=>{e.stopPropagation();start(e,p,e.currentTarget.parentElement!.getBoundingClientRect(),'resize',corner)}}/>)}
    {!moving&&<div className="furniture-quick-actions" role="group" aria-label={`${f.name}的摆放操作`} style={{'--furniture-tool-size':`${toolsSize}px`} as CSSProperties}>
     {onLayer&&<div className="furniture-piece-actions layer-actions" style={sideTools}>
      <button type="button" aria-label="上移一层" title="上移一层" disabled={selectedLayer>=stack.length-1} onClick={()=>onLayer(placementKey(p),1)}><ArrowUp aria-hidden="true"/></button>
      <button type="button" aria-label="下移一层" title="下移一层" disabled={selectedLayer<=0} onClick={()=>onLayer(placementKey(p),-1)}><ArrowDown aria-hidden="true"/></button>
     </div>}
     {(onDuplicate||onRemove)&&<div className="furniture-piece-actions" style={topTools}>
      {onDuplicate&&<button type="button" aria-label="复制一件" title="复制一件" disabled={(pet.room?.placed.length??0)>=MAX_PLACED_FURNITURE||p.id===READING_SHELF_ID&&!bookShelfAvailable}
       onClick={event=>{const key=onDuplicate(placementKey(p));if(key){if(event.detail===0)focusCopy.current=key;setSelected(key);}}}><Copy aria-hidden="true"/></button>}
      {onRemove&&<button type="button" className="furniture-remove" aria-label="收回仓库" title="收回仓库" onClick={()=>{setSelected(null);onRemove(placementKey(p));}}><X aria-hidden="true"/></button>}
     </div>}
    </div>}
   </div>}
   </Fragment>;
  })}
 </div>;
}

const decorationTabs = [
  {id: 'all', label: '全部家具', text: '全部'},
  {id: 'ram', label: '拉姆互动', text: '拉姆互动'},
  {id: 'effects', label: '家具动效', text: '家具动效'},
  {id: 'owned', label: '已拥有', text: '已拥有'},
  {id: 'floor', label: '地面', text: '地面'},
  {id: 'wall', label: '墙饰', text: '墙饰'},
  {id: 'garden', label: '家园家具', text: '家园'},
  {id: 'scenery', label: '小屋风景', text: '风景'},
  {id: 'layouts', label: '小屋搭配', text: '小屋搭配'},
] as const;
type DecorationTab = typeof decorationTabs[number]['id'];
const FURNITURE_PAGE_SIZE = 36;

interface WarehouseDrag {
  id: string;
  pointer: number;
  x: number;
  y: number;
  moved: boolean;
}

export function RoomFurnishingEditor({pet, media, onBuy, onPlace, onSaveLayout, onApplyLayout, onDeleteLayout, onClear, bookShelfAvailable=true, onDownloadBooks}: {
  pet: GameState;
  media: RoomMediaController;
  onBuy: (id: string) => string | undefined;
  onPlace: Place;
  onSaveLayout: (name: string) => boolean;
  onApplyLayout: (id: string) => boolean;
  onDeleteLayout: (id: string) => boolean;
  onClear: () => boolean;
  bookShelfAvailable?:boolean;
  onDownloadBooks?:()=>void;
}) {
  const tabId = useId();
  const rail = useRef<HTMLDivElement>(null);
  const returnToEnd = useRef(false);
  const [hint,setHint] = useState<{name:string;x:number;y:number}|null>(null);
  function showName(node:HTMLElement,name:string) {
    const box=node.getBoundingClientRect();
    setHint({name,x:clamp(box.x+box.width/2,84,innerWidth-84),y:box.top-8});
  }
  const drag = useRef<WarehouseDrag | null>(null);
  const [preview, setPreview] = useState<{id: string; x: number; y: number} | null>(null);
  const [category, setCategory] = useState<DecorationTab>('all');
  const [query, setQuery] = useState('');
  const [cataloguePage, setCataloguePage] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [layoutName, setLayoutName] = useState('');
  const [namingLayout, setNamingLayout] = useState(false);
  const [confirmation, setConfirmation] = useState<{kind:'clear'}|{kind:'delete'|'apply';layout:RoomLayout}|null>(null);
  const [layoutFeedback, setLayoutFeedback] = useState('');
  const [purchaseError, setPurchaseError] = useState<string>();
  const [scroll, setScroll] = useState({previous: false, next: false});

  const placed = pet.room?.placed ?? [];
  const layouts = pet.room?.layouts ?? [];
  const layoutLimit = layouts.length >= MAX_ROOM_LAYOUTS;
  const showCatalogue = category !== 'scenery' && category !== 'layouts';
  const full = placed.length >= MAX_PLACED_FURNITURE;
  const search = query.trim().toLowerCase();
  const room=pet.room,education=pet.education;
  const matches = useMemo(() => {
    if(!showCatalogue)return [];
    const ownership={room,education};
    const certificates=COURSES.filter(course=>learned(ownership,course.id)).map(course=>furnitureById(`certificate-${course.id}`)!);
    const results=[...FURNITURE,...certificates].filter(item=>
      (item.name.toLowerCase().includes(search)||item.sourceId?.includes(search))&&(
        category==='all'||category===item.surface||category==='owned'&&canOwn(ownership,item.id)||
        category==='ram'&&isRamFurniture(item.id)||category==='effects'&&isFurnitureEffect(item.id)||category==='garden'&&item.originalArea==='garden'
      ));
    if(category==='ram'){
      const index=results.findIndex(item=>item.id===DIARY_ID);
      if(index>0)results.unshift(...results.splice(index,1));
    }
    return results;
  },[category,search,room,education,showCatalogue]);
  const pageCount = Math.max(1, Math.ceil(matches.length / FURNITURE_PAGE_SIZE));
  const activePage = Math.min(cataloguePage, pageCount - 1);
  const items = matches.slice(activePage * FURNITURE_PAGE_SIZE, (activePage + 1) * FURNITURE_PAGE_SIZE);

  function chooseCategory(next: DecorationTab) {
    setCategory(next);
    setCataloguePage(0);
    setPurchaseError(undefined);
  }

  useLayoutEffect(() => {
    const list = rail.current;
    if (!list) return;
    list.scrollLeft = returnToEnd.current ? list.scrollWidth : 0;
    returnToEnd.current=false;
    setHint(null);
    const update = () => {
      const previous=list.scrollLeft>1,next=list.scrollLeft+list.clientWidth<list.scrollWidth-1;
      setScroll(current=>current.previous===previous&&current.next===next?current:{previous,next});
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || list.scrollWidth <= list.clientWidth) return;
      event.preventDefault();
      list.scrollLeft += event.deltaY * (event.deltaMode ? 24 : 1);
    };
    update();
    const observer = new ResizeObserver(()=>{setHint(null);update();});
    observer.observe(list);
    list.addEventListener('scroll', update, {passive: true});
    list.addEventListener('wheel', wheel, {passive: false});
    return () => {
      observer.disconnect();
      list.removeEventListener('scroll', update);
      list.removeEventListener('wheel', wheel);
    };
  }, [activePage, category, collapsed, items.length, query]);

  function beginDrag(event: PointerEvent<HTMLElement>, id: string) {
    if(id===READING_SHELF_ID&&!bookShelfAvailable)return;
    if (!event.isPrimary || event.button !== 0 || drag.current || full || !canOwn(pet, id) || (event.target as Element).closest('button')) return;
    if (event.pointerType === 'touch' && !(event.target as Element).closest('.furnishing-tile-art,.furnishing-drag-mark')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {id, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false};
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const current = drag.current;
    if (current?.pointer !== event.pointerId) return;
    current.moved ||= Math.hypot(event.clientX - current.x, event.clientY - current.y) > 6;
    if (current.moved) setPreview({id: current.id, x: event.clientX, y: event.clientY});
  }

  function finishDrag(event: PointerEvent<HTMLElement>) {
    if (event.type === 'lostpointercapture' && event.target !== event.currentTarget) return;
    const current = drag.current;
    if (current?.pointer !== event.pointerId) return;
    drag.current = null;
    setPreview(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!current.moved || event.type !== 'pointerup') return;
    const layer = document.elementFromPoint(event.clientX, event.clientY)?.closest('.room-furnishing-layer.is-editing');
    const room = layer?.getBoundingClientRect();
    if (room) {
      onPlace(current.id, clamp((event.clientX - room.x) / room.width * 100), clamp((event.clientY - room.y) / room.height * 100));
    }
  }

  function put(id: string) {
    if (id === MUSIC_BOX_ID && !placed.some(piece => piece.id === id)) {
      onPlace(id, MUSIC_BOX_HOME_POSITION.x, MUSIC_BOX_HOME_POSITION.y);
      return;
    }
    const count = placed.length;
    onPlace(id, 38 + count % 4 * 8, 58 + Math.floor(count / 4) % 3 * 6);
  }

  function scrollItems(direction: -1 | 1) {
    const list = rail.current;
    if (!list)return;
    setHint(null);
    if (direction<0 ? !scroll.previous : !scroll.next) {
      returnToEnd.current = direction<0;
      setCataloguePage(activePage + direction);
      setPurchaseError(undefined);
      return;
    }
    const step=list.children.length>1?list.children[1].getBoundingClientRect().left-list.children[0].getBoundingClientRect().left:list.clientWidth;
    const count=Math.max(1,Math.round(list.clientWidth/step));
    list.scrollBy({left:direction * count * step,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  }

  const toggleDock = () => setCollapsed(value => !value);
  const previewArt = preview && furnitureArt(preview.id);
  return <aside className={`room-decoration-dock${collapsed ? ' is-collapsed' : ''}`} aria-label="小屋布置工具">
    {!collapsed&&showCatalogue && <div className="furnishing-lookup">
      <input type="search" aria-label="查找家具" placeholder="查找家具"
        value={query} onChange={event => { setQuery(event.target.value); setCataloguePage(0); setPurchaseError(undefined); }}/>
      {pageCount > 1 && <select className="furnishing-page" aria-label="跳到家具页" value={activePage}
        onChange={event => { setCataloguePage(Number(event.target.value)); setPurchaseError(undefined); }}>
        {Array.from({length: pageCount}, (_, index) => <option key={index} value={index}>{index + 1}/{pageCount}</option>)}
      </select>}
    </div>}
    <div className="furnishing-dock-actions">
    <button type="button" className="furnishing-dock-toggle furnishing-clear" disabled={!placed.length} onClick={()=>setConfirmation({kind:'clear'})}>
      <Trash2 aria-hidden="true"/>清空小屋
    </button>
    <button type="button" className="furnishing-dock-toggle" aria-expanded={!collapsed} aria-controls={`${tabId}-content`}
      onPointerDown={event => {
        if (event.isPrimary && event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={event => {
        const button = event.currentTarget;
        if (button.hasPointerCapture(event.pointerId) && button.contains(document.elementFromPoint(event.clientX, event.clientY))) toggleDock();
      }}
      onClick={event => { if (event.detail === 0) toggleDock(); }}>
      {collapsed ? <ChevronUp aria-hidden="true"/> : <ChevronDown aria-hidden="true"/>}
      {collapsed ? '展开家具栏' : '收起家具栏'}
    </button>
    </div>
    <div id={`${tabId}-content`} className="furnishing-content" inert={collapsed} aria-hidden={collapsed || undefined}>
      <div className="furnishing-toolbar">
        <div className="furnishing-tabs" role="tablist" aria-label="布置分类" onKeyDown={event => {
          const index = decorationTabs.findIndex(tab => tab.id === category);
          const last = decorationTabs.length - 1;
          const keys: Record<string, number> = {ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last};
          const next = keys[event.key];
          if (next === undefined) return;
          event.preventDefault();
          chooseCategory(decorationTabs[next].id);
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
        }}>
          {decorationTabs.map(tab => <button key={tab.id} type="button" role="tab" id={`${tabId}-${tab.id}`} aria-label={tab.label}
            aria-selected={category === tab.id} aria-controls={`${tabId}-panel`} tabIndex={category === tab.id ? 0 : -1}
            onClick={() => chooseCategory(tab.id)}>{tab.text}</button>)}
        </div>
      </div>
      <div id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${category}`}>
        {category === 'scenery' ? <RoomSettings media={media}/> : category === 'layouts' ? <div className="furnishing-layouts">
          <ul className="furnishing-layout-rail" aria-label="小屋搭配">
            <li><button type="button" className="layout-save-card" disabled={layoutLimit} onClick={()=>{setLayoutName('');setNamingLayout(true);}}>
              <span aria-hidden="true">＋</span>保存当前搭配
            </button></li>
            {layouts.map(layout=><li key={layout.id} className="layout-card">
              <button type="button" className="layout-card-name" title={layout.name}
                onClick={()=>setConfirmation({kind:'apply',layout})}>{layout.name}</button>
              <button type="button" className="layout-card-delete" aria-label={`删除搭配 ${layout.name}`}
                onClick={()=>setConfirmation({kind:'delete',layout})}><Trash2 aria-hidden="true"/></button>
            </li>)}
          </ul>
          {layoutLimit&&<p className="furnishing-feedback">我已经收好 {MAX_ROOM_LAYOUTS} 套搭配啦！删掉一套旧的，就能存新的哦。</p>}
          {layoutFeedback&&<p className="furnishing-feedback" role="status">{layoutFeedback}</p>}
        </div> : <>
          {items.length > 0 ? <div className="furnishing-browse">
            <button type="button" className="furnishing-scroll" aria-label="向左浏览家具" disabled={!scroll.previous&&activePage===0}
              onClick={() => scrollItems(-1)}/>
            <div ref={rail} className="furnishing-catalogue" aria-label="家具仓库" onScroll={()=>setHint(null)}>
              {items.map(item => {
                const owned = canOwn(pet, item.id);
                const locked=item.id===READING_SHELF_ID&&!bookShelfAvailable;
                const draggable = !locked&&owned&&!full;
                return <article key={item.id} className={item.dragOnly ? 'warehouse-drag-card' : undefined}
                  data-furniture-item={item.id} data-can-drag={draggable} aria-label={item.name}
                  onPointerEnter={e=>showName(e.currentTarget,item.name)} onPointerLeave={()=>setHint(null)}
                  onFocus={e=>showName(e.currentTarget,item.name)} onBlur={()=>setHint(null)}
                  onPointerDown={event => beginDrag(event, item.id)} onPointerMove={moveDrag}
                  onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}>
                  <div className="furnishing-tile-art">
                    {item.id === READING_SHELF_ID ? <div className="warehouse-reading-art"><ReadingShelfArt/></div>
                      : <img alt="" draggable={false} loading="lazy" decoding="async" src={furnitureImage(item.id)}/>}
                  </div>
                  <strong>{item.name}</strong>
                  {locked ? <button className="furnishing-item-action" type="button" onClick={onDownloadBooks} aria-label="下载图书素材">下载图书</button>
                  : item.dragOnly ? <span className="furnishing-drag-mark" role="img" aria-label="拖入小屋" title="拖入小屋"><Move aria-hidden="true"/></span> : <button
                    className="furnishing-item-action" type="button" aria-label={owned ? '放进小屋' : '购买'}
                    aria-description={owned ? item.name : `${item.name} · ${item.price} 摩尔豆`}
                    disabled={owned ? full : pet.coins < item.price}
                    onClick={() => owned ? put(item.id) : setPurchaseError(onBuy(item.id))}>
                    {owned ? '放置' : <><img src="./assets/original/room-icons/mole-bean.png" alt="" draggable={false}/>{item.price.toLocaleString()}</>}
                  </button>}
                </article>;
              })}
            </div>
            <button type="button" className="furnishing-scroll" aria-label="向右浏览家具" disabled={!scroll.next&&activePage===pageCount-1}
              onClick={() => scrollItems(1)}/>
          </div> : <p className="furnishing-empty">{search ? '我还没找到这件家具呢，换个词试试看呀。' : '这里还是空空的，等你来布置呀！'}</p>}
          {full && <p className="furnishing-feedback" role="status">哎呀，小屋放满啦！收回一件，就能继续摆哦。</p>}
          {purchaseError && <p className="furnishing-feedback" role="alert">{purchaseError}</p>}
        </>}
      </div>
    </div>
    {namingLayout&&<ConfirmDialog title="保存当前搭配" confirmLabel="保存" confirmDisabled={!layoutName.trim()||layoutLimit}
      onCancel={()=>setNamingLayout(false)} onConfirm={()=>{
        if(onSaveLayout(layoutName)){setNamingLayout(false);setLayoutFeedback(`我把「${layoutName.trim()}」收好啦！`);}
      }}>
      <label className="layout-name-field">搭配名称
        <input value={layoutName} maxLength={ROOM_LAYOUT_NAME_LENGTH} onChange={event=>setLayoutName(event.target.value)} required/>
      </label>
    </ConfirmDialog>}
    {confirmation&&<ConfirmDialog title={confirmation.kind==='clear'?'清空小屋':confirmation.kind==='apply'?`切换到「${confirmation.layout.name}」？`:`删除「${confirmation.layout.name}」`}
      confirmLabel={confirmation.kind==='clear'?'确认清空':confirmation.kind==='apply'?'确认切换':'确认删除'} onCancel={()=>setConfirmation(null)} onConfirm={()=>{
        if(confirmation.kind==='clear'){if(onClear())setLayoutFeedback('家具都回到仓库啦！');}
        else if(confirmation.kind==='apply'){if(onApplyLayout(confirmation.layout.id))setLayoutFeedback(`bibo~ 小屋换成「${confirmation.layout.name}」啦！`);}
        else if(onDeleteLayout(confirmation.layout.id))setLayoutFeedback(`我把「${confirmation.layout.name}」从搭配里删掉啦。`);
        setConfirmation(null);
      }}>
      <p>{confirmation.kind==='clear'?'我会把摆出来的家具都收回仓库。建议先保存当前搭配，再清空哦。':
        confirmation.kind==='apply'?'换过去以后，家具摆放和风景都会变。建议先保存当前搭配，再切换呀。':'删掉后，我的搭配栏里就没有这一套啦。'}</p>
    </ConfirmDialog>}
    {hint&&!preview&&!collapsed&&showCatalogue&&createPortal(<span className="warehouse-name" role="tooltip"
      style={{left:hint.x,top:hint.y}}>{hint.name}</span>,document.body)}
    {preview && previewArt && createPortal(<div className="warehouse-drag-preview"
      style={{left: preview.x, top: preview.y, aspectRatio: previewArt.width / previewArt.height, width: Math.min(110, furniturePixelWidth(preview.id))}}>
      <FurnitureImage id={preview.id}/>
    </div>, document.body)}
  </aside>;
}
