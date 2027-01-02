import {useState,type ReactNode} from 'react';
import './SettingsPanel.css';

export function SettingsSection({title,children,action}:{title:string;children:ReactNode;action?:ReactNode}){
 return <section className="settings-section" aria-label={title}>
  {action?<div className="settings-section-heading"><h3>{title}</h3>{action}</div>:<h3>{title}</h3>}
  {children}
 </section>;
}
interface SettingGroup {id:string;title:string;icon:string;body:ReactNode}
export default function SettingsPanel({initial,sections}:{initial:string;sections:SettingGroup[]}){
 const [active,setActive]=useState(initial);
 return <div className="settings-panel room-preferences" aria-label="拉姆设置">
  <nav aria-label="设置分类">{sections.map(({id,title,icon})=>
   <button type="button" key={id} aria-pressed={active===id} aria-controls={'preference-'+id}
    onClick={()=>setActive(id)}><img src={icon} alt=""/>{title}</button>
  )}</nav>
  {sections.map(({id,title,body})=>
   <div key={id} id={'preference-'+id} role="region" aria-label={title} className="preference-group" hidden={active!==id}>{body}</div>
  )}
 </div>;
}
