import {useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import './ReleaseLogo.css';

declare const __RAMU_RELEASE__:{version:string;title:string;changes:string[]};
export function ChangeList({changes}:{changes:string[]}){
 return <ul className="release-changes">{changes.map((line,i)=>{
  const end=line.indexOf('。');
  return <li key={i}>{end>0&&end<=18?<><strong>{line.slice(0,end+1)}</strong>{line.slice(end+1)}</>:line}</li>;
 })}</ul>;
}

export default function ReleaseLogo(){
 const dialog=useRef<HTMLDialogElement>(null);
 const {version,title,changes}=__RAMU_RELEASE__;
 return <>
  <button type="button" className="classic-logo release-logo" aria-label="查看本次更新" title={'查看本次更新 · v'+version}
   onClick={()=>{dialog.current?.showModal();dialog.current?.querySelector('section')?.scrollTo(0,0)}}>
   <img src="./icons/ramu.png" alt="拉姆"/>
  </button>
  {createPortal(<dialog className="release-dialog" ref={dialog} aria-labelledby="release-heading"
   onClick={event=>{if(event.target===event.currentTarget)dialog.current?.close()}}>
   <header><img src="./icons/ramu.png" alt=""/><h2 id="release-heading">本次更新</h2><b>v{version}</b>
    <button type="button" aria-label="关闭更新说明" onClick={()=>dialog.current?.close()}><X size={18}/></button>
   </header>
   <section tabIndex={0}>{title&&<h3>{title}</h3>}<ChangeList changes={changes}/></section>
  </dialog>,document.body)}
 </>;
}
