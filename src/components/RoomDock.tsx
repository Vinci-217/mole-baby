import type {KeyboardEvent} from 'react';
import memories from '../assets/room-nav/memories.png';
import './RoomDock.css';

const destinations = [
  {id:'status', label:'状态', name:'我的拉姆', image:'./assets/original/ui/status-health.png'},
  {id:'food', label:'背包', name:'打开背包', image:null},
  {id:'shop', label:'商店', name:'进入商店', image:null},
  {id:'wardrobe', label:'衣橱', name:'拉姆小衣橱', image:'./assets/original/ui/icon-cap.png'},
  {id:'games', label:'游戏', name:'游乐时光', image:'./assets/original/items/180004.png'},
  {id:'restaurant', label:'餐厅', name:'进入拉姆餐厅', image:'./assets/original/restaurant/dock.png'},
  {id:'growth', label:'成长', name:'成长手册', image:'./assets/original/ui/sprout.png'},
  {id:'school', label:'学院', name:'进入拉姆学院', image:null},
  {id:'chat', label:'聊天', name:'和拉姆聊天', image:null},
  {id:'memories', label:'回忆', name:'照料回忆', image:memories},
  {id:'settings', label:'设置', name:'陪伴设置', image:'./assets/original/room-icons/settings.png'},
] as const;

type Destination = typeof destinations[number]['id'];
type Page = Exclude<Destination,'restaurant'>;
type Props = {panel?:undefined;onSelect:(id:Destination)=>void}
  | {panel:string;onSelect:(id:Page)=>void};

function navigate(event:KeyboardEvent<HTMLElement>,switchPage:boolean){
  if(event.altKey || event.ctrlKey || event.metaKey) return;
  const buttons=Array.from(event.currentTarget.querySelectorAll('button'));
  const index=buttons.findIndex(b=>b===event.target);
  if(index<0)return;
  const next:Record<string,number>={
    ArrowLeft:(index+buttons.length-1)%buttons.length,ArrowRight:(index+1)%buttons.length,
    Home:0,End:buttons.length-1,
  };
  const button=buttons[next[event.key]];
  if(!button)return;
  event.preventDefault();
  button.focus({preventScroll:true});
  if(switchPage)button.click();
}

export default function RoomDock(props:Props){
  const inPanel=props.panel!==undefined;
  return <nav className={inPanel?'paper-tabs room-nav':'classic-dock room-dock room-nav'}
    aria-label={inPanel?'小屋页面':'小屋功能'} onKeyDown={e=>navigate(e,inPanel)}>
    {destinations.map(({id,label,name,image})=>{
      if(inPanel && id==='restaurant')return null;
      return <button key={id} type="button" aria-label={inPanel?label:name} data-label={label}
        aria-current={props.panel===id?'page':undefined} className={props.panel===id?'active':undefined}
        onClick={()=>{
          if(props.panel===undefined)props.onSelect(id);
          else if(id!=='restaurant')props.onSelect(id);
        }}>
        <span className={'room-nav-icon nav-'+id} aria-hidden="true">
          {image&&<img src={image} alt="" draggable={false}/>}
        </span>
      </button>;
    })}
  </nav>;
}
