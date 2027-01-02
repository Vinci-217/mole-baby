import {useEffect, useId, useRef, useState, type Ref} from 'react';
import {CalendarHeart,Pencil} from 'lucide-react';
import rulesIcon from '../assets/room-nav/rules.png';
import historyIcon from '../assets/room-nav/history.png';
import {STAGES,getStage,getPetCondition} from '../game';
import type {GameState} from '../game';
import {StatusRules,StatusEntries} from './PetStatus';
import {STATUS_FIELDS,statusPoints} from '../pet-status';
import './RoomPetPanel.css';

const statusIcons: Record<keyof GameState['stats'], string> = {
  hunger: './assets/original/ui/icon-food.png',
  thirst: './assets/original/ui/icon-water.png',
  cleanliness: './assets/original/ui/icon-clean.png',
  happiness: './assets/original/ui/icon-happy.png',
  health: './assets/original/ui/status-health.png',
  energy: './assets/original/ui/icon-clock.png',
};

interface Props {
  pet: GameState;
  onPet: () => number | undefined;
  portraitRef: Ref<HTMLDivElement>;
  onRename: (name: string) => void;
  onWake: () => void;
  onMood: () => string | undefined;
  moodBusy: boolean;
}

export default function RoomPetPanel({pet,onPet,portraitRef,onRename,onWake,onMood,moodBusy}: Props) {
  const [draft,setDraft] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  function closeEditor() {
    setDraft(null);
    requestAnimationFrame(()=>editButton.current?.focus({preventScroll:true}));
  }
  const [open,setOpen] = useState<'rules'|'history'|null>(null);
  const details = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(()=>{
    if(open)details.current?.showModal();
  },[open]);
  const [reply,setReply] = useState('');
  const replyId = useId();
  const [gain,setGain] = useState<number|null>(null);
  useEffect(()=>{
    if(!reply && gain===null)return;
    const timer=window.setTimeout(()=>{setReply('');setGain(null)},reply?6500:2400);
    return ()=>clearTimeout(timer);
  },[reply,gain]);
  function touch(){
    const points=onPet();
    if(points===undefined)return;
    setReply('');
    setGain(points);
  }
  function respond(){
    if(reply){setReply('');return}
    const next=onMood();
    if(!next)return;
    setGain(null);
    setReply(next);
  }
  const date = new Date(pet.createdAt);
  const adopted = [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')];
  const stage = getStage(pet.growth,pet.evolution);
  const condition = getPetCondition(pet);

  return <section className="room-pet-profile">
    <div className="room-pet-card">
      <div id={replyId} role="status" className="room-pet-mood-reply">{reply}</div>
      <div className="room-pet-portrait" ref={portraitRef}>
        <button type="button" className="room-touch" aria-label="摸摸拉姆" disabled={moodBusy||draft!==null} onClick={touch}/>
        <span className="room-pet-gain" role="status">{gain===null?'':gain?'+'+gain:'已满'}</span>
      </div>
      {draft===null ? <>
        <div className="room-pet-summary">
          <button type="button" className="room-pet-name" ref={editButton}
            aria-label={`修改名字：${pet.name}`} onClick={()=>{setReply('');setDraft(pet.name)}}>
            {pet.name}<Pencil size={15} aria-hidden="true"/>
          </button>
          <p>{STAGES[stage].name} · {condition.label}</p>
          <span className="room-adopted">
            <CalendarHeart aria-hidden="true"/>相识于<time dateTime={adopted.join('-')}>{adopted.join('.')}</time>
          </span>
        </div>
        <div className="room-pet-mood-action">
          {pet.sleeping
            ? <button type="button" className="game-button small" onClick={onWake}>叫醒拉姆</button>
            : <button type="button" className="room-icon-action" disabled={moodBusy&&!reply}
                aria-label="回应心情" data-label="回应心情" aria-controls={replyId} aria-expanded={Boolean(reply)} onClick={respond}>
                <img src={statusIcons.happiness} alt=""/>
              </button>}
        </div>
      </> : <form className="room-pet-editor" onSubmit={e=>{
        e.preventDefault();
        if (!draft.trim()) return;
        onRename(draft.trim());
        closeEditor();
      }} onKeyDown={e=>{
        if(e.key==='Escape'&&!e.nativeEvent.isComposing){
          e.stopPropagation();
          closeEditor();
        }
      }}>
        <input aria-label="拉姆的新名字" value={draft} maxLength={16} autoFocus
          onFocus={e=>e.currentTarget.select()} onChange={e=>setDraft(e.target.value)}/>
        <div>
          <button type="submit" className="game-button small" disabled={!draft.trim()}>保存</button>
          <button type="button" className="room-pet-cancel" onClick={closeEditor}>取消</button>
        </div>
      </form>}
    </div>
    <div className="room-pet-stats">
      {STATUS_FIELDS.map(([key,label])=>{
        const points=statusPoints(pet.stats[key]);
        return <label key={key}>
          <img src={statusIcons[key]} alt=""/>
          <span>{label}</span>
          <progress aria-label={label} max={100} value={points}/>
          <b>{points}</b>
        </label>;
      })}
    </div>
    <div className="room-status-buttons">
      {([['rules','状态规则',rulesIcon],['history','变化记录',historyIcon]] as const).map(([id,label,icon])=>
        <button key={id} type="button" className="room-icon-action" data-label={label} aria-label={label}
          aria-expanded={open===id} aria-haspopup="dialog" onClick={()=>{
            setReply('');setOpen(id);
          }}>
          <img className={'status-'+id+'-icon'} src={icon} alt=""/>
        </button>
      )}
    </div>
    {open&&<dialog className="room-status-help" ref={details} role="dialog" aria-labelledby={titleId}
      onClose={()=>setOpen(null)} onClick={event=>{
        if(event.target===event.currentTarget)details.current?.close();
      }}>
      <div>
        <button type="button" className="room-help-close" aria-label="关闭详情" onClick={()=>details.current?.close()}>×</button>
        <h3 id={titleId}>{open==='rules'?'状态规则':'变化记录'}</h3>
        {open==='rules'&&<StatusRules compact/>}
        {open==='history'&&<div className="status-history" tabIndex={0} aria-label="最近三天的变化"><StatusEntries pet={pet} empty="最近三天暂无变化"/></div>}
      </div>
    </dialog>}
  </section>;
}
