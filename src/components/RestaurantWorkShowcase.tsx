import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { GripHorizontal, Images, X } from 'lucide-react';
import type { GameState } from '../game';
import { restaurantWorkFrame, RESTAURANT_BACKGROUNDS, WORK_PHASE_LABELS, type WorkPhase } from '../restaurant-work';
import {loadRestaurantImage as loadImage, loadRestaurantWorkers, paintRestaurantWorker, RESTAURANT_ASSET as ASSET, GUEST_COLORS} from '../restaurant-painter';
import './RestaurantWorkShowcase.css';
import ActivityCountdown from './ActivityCountdown';
import WorkViewSize from './WorkViewSize';
import {useWorkViewMove} from './use-work-view-move';
import {WORK_SCALE_DEFAULT} from '../desktop-restaurant-work';

const BACKGROUND_KEY = 'ramu-restaurant-background-v1';

function initialBackground(pet: GameState) {
  let id = String(pet.restaurant?.interior ?? RESTAURANT_BACKGROUNDS[0]);
  try { id = localStorage.getItem(BACKGROUND_KEY) ?? id; } catch { /* A session can still switch backgrounds when storage is unavailable. */ }
  return RESTAURANT_BACKGROUNDS.includes(id) ? id : RESTAURANT_BACKGROUNDS[0];
}

export default function RestaurantWorkShowcase({pet,onClose,onStart,onStop,scale=WORK_SCALE_DEFAULT,onScale}:{pet:GameState;onClose:()=>void;onStart?:()=>void;onStop?:()=>void;scale?:number;onScale?:(scale:number)=>void}) {
  const working=pet.activity?.kind==='restaurant';
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const {offset,handle}=useWorkViewMove(root);
  const [roomId, setRoomId] = useState(() => initialBackground(pet));
  const [phase, setPhase] = useState<WorkPhase>('ready');
  const [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [online, setOnline] = useState(navigator.onLine !== false);
  const latest = useRef({ roomId, onClose }); latest.current = { roomId, onClose };

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); latest.current.onClose(); }
      if (e.key === 'Tab') {
        const controls = root.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)'); if (!controls?.length) return;
        const first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === root.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); if (previous?.isConnected) previous.focus(); };
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d'); if (!ctx) return;
    ctx.clearRect(0,0,960,560);setLoading(true);setPhase('ready');
    let raf = 0, disposed = false, elapsed = 0, last = 0, previousRoom = latest.current.roomId;
    let currentPhase: WorkPhase = 'ready', nativeVisible = true;
    const rooms = new Map<string, HTMLImageElement>();
    const neededRooms = new Set<string>();
    const loadRoom = (id: string) => {
      if (neededRooms.has(id)) return;
      neededRooms.add(id);
      void loadImage(`${ASSET}classic/rooms/${id}/0.webp`).then(img => {
        if (!disposed) { rooms.set(id, img); if (latest.current.roomId === id) setLoading(false); }
      }).catch(() => { if (!disposed) { neededRooms.delete(id); if (latest.current.roomId === id) { setLoading(false); setError(true); } } });
    };
    const connectivity = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', connectivity); window.addEventListener('offline', connectivity);
    const unsubscribe = window.desktop?.onStateChanged(state => { nativeVisible = state.windowVisible !== false && !state.petMode; });
    const load = async () => {
      const [workerImages, guests, walkingGuests, dishes, background] = await Promise.all([
        working ? loadRestaurantWorkers(pet.color) : null,
        working ? Promise.all(GUEST_COLORS.map(color => loadImage(`${ASSET}guests/${color}.webp`))) : [],
        working ? Promise.all(GUEST_COLORS.map(color => loadImage(`${ASSET}work-details/guest-${color}.webp`))) : [],
        working ? Promise.all([1340001, 1340002, 1340003].map(id => loadImage(`${ASSET}dishes/${id}.webp`))) : [],
        loadImage(`${ASSET}classic/rooms/${previousRoom}/0.webp`),
      ]);
      if (disposed) return;
      rooms.set(previousRoom, background); neededRooms.add(previousRoom); setLoading(false);
      const paint = (now: number) => {
        if (disposed) return;
        const id = latest.current.roomId;
        if (id !== previousRoom) { previousRoom = id; elapsed = 0; setError(false); setLoading(!rooms.has(id)); loadRoom(id); }
        const ready = rooms.has(id);
        const active = working && !document.hidden && nativeVisible && navigator.onLine !== false && ready;
        if (last && active) elapsed += Math.min(100, now - last);
        last = now;
        const frame = restaurantWorkFrame(id, elapsed);
        if (frame.phase !== currentPhase) { currentPhase = frame.phase; setPhase(frame.phase); }
        const element = canvas.current;
        if (element) { element.dataset.phase = working?frame.phase:'closed'; element.dataset.cycle = String(frame.cycle); element.dataset.background = id; element.dataset.paused = String(!active); element.dataset.loadedColor = pet.color; }
        ctx.clearRect(0, 0, 960, 560);
        const room = rooms.get(id);
        if (room) ctx.drawImage(room, 0, 0, 960, 560);
        if(!working||!workerImages){raf=requestAnimationFrame(paint);return;}
        const dish = dishes[frame.cycle % dishes.length];
        if (frame.dishVisible) {
          const width = 40, height = width * dish.height / dish.width;
          ctx.save(); ctx.globalAlpha = frame.dishOpacity;
          ctx.drawImage(dish, frame.table.x - width / 2, frame.table.y - height - 2, width, height); ctx.restore();
        }
        const actors: {y:number;paint:()=>void}[] = [{y:frame.worker.position.y,paint:()=>paintRestaurantWorker(ctx,workerImages,frame.worker,elapsed)}];
        if (frame.guest) {
          const guest = frame.guest;
          actors.push({y:guest.y,paint:()=>{
            ctx.save();ctx.translate(guest.x,guest.y);
            if(frame.eating){
              if(guest.x>frame.table.x)ctx.scale(-1,1);
              const cell=Math.floor((elapsed % 26000-14500)*24/1000)%16;
              ctx.drawImage(guests[frame.cycle%guests.length],cell*100,0,100,96,-42,-67,84,81);
            }else{
              const left=frame.guestDirection<0;
              const cell=(left?8:0)+(frame.guestMoving?Math.floor(elapsed*16/1000)%8:0);
              ctx.drawImage(walkingGuests[frame.cycle%walkingGuests.length],cell*100,0,100,112,-42,-67.2,84,94.08);
            }
            ctx.restore();
          }});
        }
        actors.sort((a,b)=>a.y-b.y).forEach(actor=>actor.paint());
        raf = requestAnimationFrame(paint);
      };
      raf = requestAnimationFrame(paint);
    };
    void load().catch(() => { if (!disposed) { setLoading(false); setError(true); } });
    return () => { disposed = true; cancelAnimationFrame(raf); window.removeEventListener('online', connectivity); window.removeEventListener('offline', connectivity); unsubscribe?.(); };
  }, [pet.color,working]);

  const changeBackground = () => {
    const next = RESTAURANT_BACKGROUNDS[(RESTAURANT_BACKGROUNDS.indexOf(roomId) + 1) % RESTAURANT_BACKGROUNDS.length];
    setRoomId(next); try { localStorage.setItem(BACKGROUND_KEY, next); } catch { /* Cosmetic choice only. */ }
  };

  return <div className="restaurant-work-overlay">
    <section ref={root} className={`restaurant-work-dialog${working?' is-working':''}`} role="dialog" aria-modal="true" aria-label="拉姆餐厅" tabIndex={-1}
      style={{'--restaurant-work-width':`${Math.round(scale*1040)}px`,'--restaurant-work-share':`${Math.round(scale*100)}%`,
        translate:working?`${offset.x}px ${offset.y}px`:undefined} as CSSProperties}>
      <header className="restaurant-work-header">
        <img src="./assets/original/restaurant/dock.png" alt="" />
        <div><h1>拉姆餐厅</h1><p>{working?`${pet.name}正在餐厅打工`:'今天的餐厅静悄悄'}</p></div>
        {working&&onScale&&<><button type="button" className="work-view-control work-view-move" aria-label="拖动打工画面"
          title="拖动位置" {...handle}><GripHorizontal size={16} aria-hidden="true"/></button><WorkViewSize value={scale} onChange={onScale}/></>}
        <button className="restaurant-work-close" type="button" onClick={onClose} aria-label="离开餐厅"><X size={20} /></button>
      </header>
      <div className="restaurant-work-stage">
        <canvas ref={canvas} width={960} height={560} role="img" aria-label={working?'拉姆取餐、端盘送餐，客人进店、用餐、离开的循环动画':'已打烊的空餐厅'} />
        {!working&&!loading&&!error&&<div className="restaurant-closed" role="status"><img src="./assets/original/restaurant/dock.png" alt=""/><strong>餐厅已经打烊了</strong><span>拉姆去餐厅打工后，再来看看吧。</span></div>}
        {(loading || error) && <div className="restaurant-work-loading" role="status">{error ? '餐厅素材暂时未能加载，请退出后重试。' : working?'拉姆正在系好围裙…':'正在打开餐厅…'}</div>}
        <aside className="restaurant-work-controls" aria-label="餐厅背景控制">
          <button type="button" onClick={changeBackground} aria-label="切换餐厅背景" title={`切换背景 · ${RESTAURANT_BACKGROUNDS.indexOf(roomId) + 1}/${RESTAURANT_BACKGROUNDS.length}`}>
            <Images size={26} aria-hidden="true" /><span>换背景</span>
          </button>
        </aside>
      </div>
      <p className="restaurant-work-status" role="status"><span aria-hidden="true" />{!working?'拉姆正在休息':online ? WORK_PHASE_LABELS[phase] : '网络已断开，打工暂停'}</p>
      <footer className="restaurant-work-session">{working&&pet.activity&&<ActivityCountdown activity={pet.activity}/>}<small>在线计薪 · 每2分钟180摩尔豆 · 可随时结束，按实际时长结算</small>{(working?onStop:onStart)&&<button className="game-button small" onClick={working?onStop:onStart}>{working?'结束打工':'开始打工'}</button>}</footer>
    </section>
  </div>;
}
