import {useState} from 'react';
import {Scaling} from 'lucide-react';
import {WORK_SCALE_MAX,WORK_SCALE_MIN} from '../desktop-restaurant-work';
import './WorkViewSize.css';

export default function WorkViewSize({value,onChange}:{value:number;onChange:(scale:number)=>void}) {
  const [open,setOpen]=useState(false);
  return <div className="work-view-size">
    <button type="button" className="work-view-control" aria-label="调整打工画面大小" title="调整大小" aria-expanded={open}
      onClick={()=>setOpen(value=>!value)}><Scaling size={16} aria-hidden="true"/></button>
    {open&&<label className="work-view-size-slider">画面大小 <output>{Math.round(value*100)}%</output>
      <input type="range" min={WORK_SCALE_MIN} max={WORK_SCALE_MAX} step={.01} aria-label="打工画面大小"
        value={value} onChange={event=>onChange(Number(event.currentTarget.value))}/>
    </label>}
  </div>;
}
