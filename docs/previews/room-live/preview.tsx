// Install the in-memory demo save before loading application components.
import './fixture';
import UpdateDemo,{demoBridge} from './UpdateDemo';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from '../../../src/App';
import '../../../src/styles.css';
import '../../../src/original-theme.css';
import '../../../src/components/DesktopCompanion.css';
import '../../../src/android.css';
import '../../../src/improvements.css';

const resize=()=>document.documentElement.style.setProperty('--app-height',window.innerHeight+'px');
resize();
window.addEventListener('resize',resize);

const root=document.getElementById('root')!;
const destinations=new Map([
  ['notes','查看本次更新'], ['games','游乐时光'], ['chat','和拉姆聊天'], ['memories','照料回忆'], ['settings','陪伴设置'],
  ['shop','进入商店'], ['bag','打开背包'], ['status','我的拉姆'],
  ['wardrobe','拉姆小衣橱'], ['growth','成长手册'], ['school','进入拉姆学院'],
]);
const params=new URLSearchParams(location.search);
const page=params.get('page') ?? 'home';
const destination=destinations.get(page);
// Sleeping and working are entered via the controls after offline settlement.
const activity=params.get('activity');
if(page==='warehouse'){
  let stage=0;
  const observer=new MutationObserver(()=>{
    const selector=stage?'[role=tab][aria-label="拉姆互动"]':'.room-decoration-action';
    const button=root.querySelector<HTMLButtonElement>(selector);
    if(!button)return;
    if(stage++)observer.disconnect();
    button.click();
  });
  observer.observe(root,{childList:true,subtree:true});
}
if(page==='diary'){
  const view=params.get('view');
  const steps=['[data-furniture="original-160410"]'];
  if(view==='home'||view==='contents'||view==='write'||view==='story')steps.push('[aria-label="打开拉姆日记"]');
  if(view==='write')steps.push('.journal-write');
  if(view==='contents'||view==='story')steps.push('.journal-read');
  if(view==='story')steps.push('.journal-catalogue button');
  const observer=new MutationObserver(()=>{
    const button=root.querySelector<HTMLButtonElement>(steps[0]);
    if(!button)return;
    steps.shift();
    if(!steps.length)observer.disconnect();
    button.click();
  });
  observer.observe(root,{childList:true,subtree:true});
}
if(page==='desktop'&&activity&&['school','sleep','work','focus','play','toys','magic'].includes(activity)){
  const steps=activity==='play'?['玩耍']:activity==='toys'?['玩耍','道具']:activity==='magic'?['玩耍','魔法']:activity==='focus'?['开始计时']:['玩耍',...(activity==='sleep'?['睡一会儿','关闭小窗']:[activity==='work'?'去餐厅打工':'学院'])];
  const observer=new MutationObserver(()=>{
    const button=Array.from(root.querySelectorAll<HTMLButtonElement>('.pet-actions button,.companion-panel button'))
      .find(b=>(b.getAttribute('aria-label')||b.textContent?.trim())===steps[0]);
    if(!button){
      root.querySelector('.desktop-character')?.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
      return;
    }
    if(button.disabled)return;
    steps.shift();
    if(!steps.length)observer.disconnect();
    button.click();
  });
  observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','class']});
}
if(destination){
  // Use the actual navigation path, including all of its side effects.
  let opened=false;
  const secondary=page==='wardrobe'&&params.get('action')==='sleep'?'预览睡觉动作':
    page==='shop'&&params.get('sheet')==='2'?'商店下一页':
    page==='status'&&params.has('history')?'变化记录':
    page==='settings'&&params.get('section')==='chat'?'聊天连接':
    page==='chat'&&params.has('harness')?'小本子':null;
  const observer=new MutationObserver(()=>{
    const button=root.querySelector<HTMLButtonElement>(opened?(page==='settings'?'button[aria-controls="preference-chat"]':'button[aria-label="'+secondary+'"]'):(page==='notes'?'':'.room-dock ')+'button[aria-label="'+destination+'"]');
    if(!button)return;
    if(opened||!secondary)observer.disconnect();
    opened=true;
    button.click();
  });
  observer.observe(root,{childList:true,subtree:true});
}
if(page==='update')demoBridge();
createRoot(root).render(<StrictMode>{page==='update'?<UpdateDemo/>:<App startInRoom={page!=='desktop'}/>}</StrictMode>);
