import {isPlaybackVisible,onPlaybackVisibilityChange} from '../../../../src/playback-visibility'
import {Scene,height,width,type Mode} from './scene'
import {bubble} from './effects'
import {drawFootball} from './football'

const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const canvas=get<HTMLCanvasElement>('stage')
const pen=canvas.getContext('2d',{alpha:false})!
pen.scale(canvas.width/width,canvas.height/height)
const modes=Array.from(document.querySelectorAll<HTMLButtonElement>('nav button'))
const auto=get<HTMLButtonElement>('auto'),restart=get<HTMLButtonElement>('restart'),pause=get<HTMLButtonElement>('pause')
const overlay=get('overlay'),result=get('result'),guide=get('guide')
const names={walk:'点点走',bubbles:'接泡泡',pass:'默契传球'}
const tips={walk:'点草地让拉姆跳过去，试试点那只蝴蝶',bubbles:'点破泡泡接星星，连点三颗会出现金泡泡',pass:'等球飞进黄圈，点击或按空格传回来'}
const modeHash=():Mode=>{
  const hash=location.hash.slice(1)
  return hash==='pass'||hash==='bubbles'?hash:'walk'
}
let scene=new Scene(modeHash())
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches
let frame=0,previous=0,accumulator=0,ready=false
// Cache the artwork at recording resolution, then move only the camera and rotor.
const bg=document.createElement('canvas'),wheel=document.createElement('canvas')
async function loadArt(surface:HTMLCanvasElement,src:string,w:number,h:number){
  const image=new Image()
  image.src=src
  await image.decode()
  surface.width=w;surface.height=h
  surface.getContext('2d')!.drawImage(image,0,0,w,h)
}
const icons=document.querySelectorAll<HTMLCanvasElement>('nav canvas')
bubble(icons[0].getContext('2d')!,{x:52,y:52,radius:45,gold:false,id:0,speed:0,origin:0},0,false)
drawFootball(icons[1].getContext('2d')!,52,52,46,.38,.38)

function setText(el:Element,text:string){if(el.textContent!==text)el.textContent=text}
function update(){
  canvas.dataset.phase=scene.phase
  canvas.dataset.score=String(scene.score)
  canvas.dataset.mode=scene.mode
  const stats=scene.mode==='bubbles'?(scene.demo?'':Math.ceil(scene.remaining)+' 秒   ·   ')+'★ '+scene.score:
    scene.mode==='pass'?'连续传球  '+scene.score:scene.demo?'':'到达  '+scene.score+' 次'
  setText(result,stats)
  setText(guide,scene.demo?tips[scene.mode]:scene.status)
  const show=paused||scene.done
  overlay.hidden=!show
  if(show){
    setText(overlay.querySelector('strong')!,paused?'休息一下':'接到了 '+scene.score+' 颗星星！')
    setText(get('resume'),paused?'继续':'再玩一局')
  }
}
function controls(){
  for(const b of modes)b.setAttribute('aria-pressed',String(scene.mode===b.dataset.mode))
  auto.setAttribute('aria-pressed',String(scene.demo))
  setText(auto.querySelector('span')!,scene.demo?'自动演示':'自己玩')
  pause.disabled=scene.done
  pause.title=paused?'继续播放':'暂停'
  pause.setAttribute('aria-label',pause.title)
  pause.querySelector('path')!.setAttribute('d',paused?'M7 5 18 12 7 19Z':'M8 5v14M16 5v14')
  canvas.setAttribute('aria-label',names[scene.mode])
  update()
}
function paint(){
  if(!ready)return
  scene.draw(pen,bg,wheel)
  update()
}
function tick(now:number){
  frame=0
  if(paused||!isPlaybackVisible()||!ready)return
  if(previous)accumulator+=Math.min(.1,(now-previous)/1000)
  previous=now
  const dt=1/120
  while(accumulator>=dt){scene.tick(dt);accumulator-=dt}
  paint()
  if(!scene.done)frame=requestAnimationFrame(tick)
  else controls()
}
function schedule(){
  cancelAnimationFrame(frame)
  previous=0;accumulator=0
  controls();paint()
  if(!paused&&!scene.done&&ready&&isPlaybackVisible())frame=requestAnimationFrame(tick)
}
function reset(mode:Mode,demo:boolean){
  scene=new Scene(mode);scene.demo=demo;paused=false
  schedule()
}
function togglePause(){
  if(scene.done)return
  paused=!paused;schedule()
}
function exit(){
  if(window.parent!==window)window.parent.postMessage('playground-close',location.origin)
  else location.assign('/?page=desktop&activity=play')
}
function input(pos?:{x:number;y:number}){
  if(paused||scene.done)return
  scene.press(pos);controls();paint()
}
function local(e:PointerEvent){
  const r=canvas.getBoundingClientRect()
  return {x:(e.clientX-r.left)*width/r.width,y:(e.clientY-r.top)*height/r.height}
}
canvas.addEventListener('pointermove',e=>scene.pointer=local(e))
canvas.addEventListener('pointerleave',()=>scene.pointer=undefined)
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return
  e.preventDefault();canvas.focus({preventScroll:true});input(local(e))
})
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();exit();return}
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.code==='KeyP')togglePause()
  if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();input()}
})
for(const b of modes)b.onclick=()=>{
  const mode=b.dataset.mode as Mode
  history.replaceState(null,'','#'+mode)
  reset(mode,true)
  canvas.focus({preventScroll:true})
}
window.addEventListener('hashchange',()=>reset(modeHash(),true))
get('exit').onclick=exit
get('resume').onclick=()=>{
  if(scene.done)reset(scene.mode,false)
  else togglePause()
  canvas.focus({preventScroll:true})
}
auto.onclick=()=>{
  reset(scene.mode,!scene.demo)
  canvas.focus({preventScroll:true})
}
pause.onclick=togglePause
restart.onclick=()=>reset(scene.mode,scene.demo)
onPlaybackVisibilityChange(schedule)
window.addEventListener('pageshow',schedule)
Promise.all([
  loadArt(bg,new URL('./meadow.svg',import.meta.url).href,1800,1000),
  loadArt(wheel,new URL('./wheel.svg',import.meta.url).href,176,176)
]).then(()=>{
  ready=true;schedule()
}).catch(()=>{guide.textContent='草地加载失败，请刷新页面。'})
