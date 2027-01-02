import UpdateSettings from '../../../src/components/UpdateSettings';

declare const __RAMU_RELEASE__:{version:string;changes:string[]};
// This entry mounts only the real update controls, with a memory-only bridge.
// No network, file download, host updater or persistent changes.
export default function UpdateDemo(){
 return <main style={{height:'100vh',fontFamily:'Microsoft YaHei, sans-serif',overflow:'auto',background:'#fbf2da',padding:14,color:'#754418'}}>
  <div style={{maxWidth:520,margin:'5vh auto'}}>
   <h2 style={{fontSize:18}}>更新流程演示</h2>
   <p style={{marginTop:8,fontSize:14}}>模拟旧版升级至当前版本，不会下载或安装软件。</p>
   <UpdateSettings/>
   <a href="/?page=home" style={{color:'inherit'}}>返回小屋</a>
  </div>
 </main>;
}
export function demoBridge(){
 let state:UpdateState={status:'idle',currentVersion:'0.36.1',version:null,percent:0,enabled:true,automaticInstall:true,checkedAt:null,message:'点击「检查更新」查看示例。'};
 const listeners=new Set<(value:UpdateState)=>void>();
 function patch(next:Partial<UpdateState>){
  state={...state,...next};
  listeners.forEach(listener=>listener(state));
  return state;
 }
 const updates:NonNullable<Window['desktop']>['updates']={
  getState:async()=>state,
  onStateChanged(fn){listeners.add(fn);return ()=>{listeners.delete(fn)}},
  setEnabled:async enabled=>patch({enabled}),setDownloadPolicy:async downloadPolicy=>patch({downloadPolicy}),
  check:async()=>{
   patch({status:'checking',message:'正在检查更新…',releaseNotes:null,version:null});
   await new Promise(resolve=>setTimeout(resolve,350));
   patch({status:'available',version:__RAMU_RELEASE__.version,releaseNotes:__RAMU_RELEASE__.changes.join('\n'),message:'发现新版本，请确认是否下载更新。'});
   return true;
  },
  download:async()=>{patch({status:'ready',percent:100,message:'模拟下载完成，确认后回到小屋查看本次更新。'});return true},
  install:async()=>{location.assign('/?page=notes');return true},
  setBusy:()=>{},onPrepare:()=>()=>{},openRelease:async()=>{},
 };
 Object.defineProperty(window,'desktop',{value:{updates},configurable:true});
}
