import {useEffect,useState,type RefObject} from 'react';

function visibleClip(root:HTMLElement|null){
 return root&&[...root.querySelectorAll<HTMLElement>('.official-ram-clip')].find(node=>
  !node.closest('.ram-outfit-source[aria-hidden=true]')&&node.getClientRects().length>0);
}

/** Load feedback belongs beside the mirror, outside the character hit area. */
export default function OriginalClipNotice({mirror}:{mirror:RefObject<HTMLElement|null>}){
 const [status,setStatus]=useState('');
 useEffect(()=>{
  const root=mirror.current;if(!root)return;
  const read=()=>{const clip=visibleClip(root);setStatus(!clip||clip.classList.contains('is-ready')?'':clip.classList.contains('is-failed')?'failed':clip.querySelector('[data-cached-original=true]')?'':'loading')};
  const observer=new MutationObserver(read);observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden','aria-hidden']});read();return()=>observer.disconnect();
 },[mirror]);
 if(!status)return null;
 return <div className="wardrobe-load-notice"><span role="status">{status==='loading'?'正在加载原版动画，首次打开可能稍慢。':status==='failed'?'原版动画尚未加载完成。':null}</span><div className="wardrobe-load-actions">{status==='failed'&&<button type="button" onClick={()=>visibleClip(mirror.current)?.dispatchEvent(new Event('ram-original-retry'))}>重新加载</button>}</div></div>;
}
