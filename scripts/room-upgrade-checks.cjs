const assert=require('node:assert/strict'),path=require('node:path'),{expect}=require('@playwright/test');
const{enterHome,roomTab,toDesktop,placeMusicBox}=require('./smoke-helpers.cjs');
/** Real controls, actual Audio transport and persisted single-course credit. */
async function verifyRoomUpgrade(page){
 const snapshot=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));let clock=false,failed=false;
 await page.addInitScript(()=>{const Base=window.Audio;window.__roomAudio=[];window.Audio=class extends Base{constructor(...args){super(...args);window.__roomAudio.push(this)}}});
 try{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>{
   const p=JSON.parse(localStorage.getItem('ramu-house-save-v1')),now=Date.now();
   Object.assign(p,{growth:180,growthLocked:true,evolution:undefined,sleeping:false,activity:undefined,outing:undefined,wearing:undefined,lastTick:now,education:{lessons:{language:1},graduated:{}}});
   p.stats={hunger:95,thirst:95,happiness:95,cleanliness:95,health:100,energy:95};
   p.room={owned:['original-160206'],placed:[{id:'original-160206',x:75,y:70}]};
   p.coins=Math.max(p.coins,80);
   localStorage.setItem('ramu-house-save-v1',JSON.stringify(p));localStorage.setItem('ramu-house-preferences-v2',JSON.stringify({lively:false,presence:false,outings:false,sound:false,roomWander:false}));
   localStorage.setItem('ramu-room-media-v1',JSON.stringify({musicEnabled:true,backgroundPlayback:false,musicId:'castle',volume:.1}));
  });
  await require('./smoke-storage.cjs').reloadStoredFixture(page);await page.getByTestId('desktop-character').waitFor();await enterHome(page);
  const walker=page.locator('.room-walker'),floor=page.getByRole('button',{name:'小屋地面，点击让拉姆走过去',exact:true}),position=page.locator('.room-pet-position');
  await expect(floor).toBeEnabled();
  // A native window first paints at compact dimensions. Until the first user
  // move, every resize must keep the pet centered in the actual room.
  await expect.poll(async()=>Math.abs(Number(await position.getAttribute('data-x'))-(await walker.boundingBox()).width/2)).toBeLessThan(1);
  // Native room restoration can still be resizing on Windows. Wait for the
  // actual target to settle, and dispatch relative to it instead of an old
  // client rectangle captured while the compact window was expanding.
  const floorSize=await floor.boundingBox();
  const firstTarget={x:Math.round(floorSize.width*.23),y:Math.round(floorSize.height*.40)};
  await floor.click({trial:true,position:firstTarget});
  await floor.evaluate(element=>element.addEventListener('pointerdown',e=>{window.__roomWalkClick={x:e.clientX,y:e.clientY}},{once:true}));
  const initial=Number(await position.getAttribute('data-x'));await floor.click({position:firstTarget});await expect(walker).toHaveAttribute('data-moving','true');
  const box=await floor.boundingBox(),destination=await page.evaluate(()=>window.__roomWalkClick),scene=await page.locator('.cottage-scene').boundingBox();
  await expect.poll(async()=>Number(await position.getAttribute('data-x'))).toBeLessThan(initial);
  const during=Number(await position.getAttribute('data-x'));assert.ok(during<initial&&during>destination.x-scene.x,'Travel must be visible before arrival');
  await page.screenshot({path:path.resolve(__dirname,'../artifacts/v303-room-moving.png')});
  await expect(walker).toHaveAttribute('data-moving','false',{timeout:10000});
  assert.ok(Math.abs(Number(await position.getAttribute('data-x'))-(destination.x-scene.x))<2);
  const feet=await page.locator('.scene-character canvas:not(.ram-wear)').evaluate(c=>{
   const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let bottom=0;
   for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(pixels[(y*c.width+x)*4+3]>80)bottom=y+1;
   const rect=c.getBoundingClientRect();return rect.top+bottom/c.height*rect.height;
  });assert.ok(Math.abs(feet-destination.y)<5,`Visible feet ${feet} must meet ground target ${destination.y}`);
  await page.mouse.click(scene.x+scene.width*.8,scene.y+scene.height*.3);
  await expect.poll(async()=>Number(await position.getAttribute('data-y'))).toBeLessThan(scene.height*.35);
  await expect(walker).toHaveAttribute('data-moving','false',{timeout:10000});
  await floor.focus();await page.keyboard.press('ArrowRight');await expect(walker).toHaveAttribute('data-moving','true');await expect(walker).toHaveAttribute('data-moving','false',{timeout:4000});
  await page.mouse.click(box.x+box.width*.45,box.y+box.height*.40);await expect(walker).toHaveAttribute('data-moving','true');
  const pet=await page.locator('.scene-character').boundingBox();await page.mouse.click(pet.x+pet.width/2,pet.y+pet.height/2);await expect(walker).toHaveAttribute('data-moving','false');await expect(floor).toBeDisabled();await expect(floor).toBeEnabled({timeout:5000});
  const settled=await position.getAttribute('data-x');
  await page.emulateMedia({reducedMotion:'reduce'});await page.mouse.click(box.x+box.width*.35,box.y+box.height*.44);await expect.poll(()=>position.getAttribute('data-x')).not.toBe(settled);await expect(walker).toHaveAttribute('data-moving','false');await page.emulateMedia({reducedMotion:'no-preference'});
  const swing=page.locator('.room-placed-item[data-furniture="original-160206"]');
  await swing.press('Enter');
  const swingFrame=swing.locator('canvas.room-furniture-frame');
  await expect(swingFrame).toHaveAttribute('data-loaded','true',{timeout:20000});
  await page.waitForTimeout(3650);
  await expect(swing).toHaveAttribute('aria-pressed','true');
  const sourceFrame=await swingFrame.getAttribute('data-source-frame');
  await expect.poll(()=>swingFrame.getAttribute('data-source-frame')).not.toBe(sourceFrame);
  await floor.press('ArrowLeft');
  await expect(swing).toHaveAttribute('aria-pressed','false');
  await expect(walker).toHaveAttribute('data-moving','true');
  await expect(walker).toHaveAttribute('data-moving','false');
  const audio=()=>page.evaluate(()=>window.__roomAudio.find(a=>a.src.includes('/audio/castle.mp3')&&a.getAttribute('src'))?.currentTime);
  const musicBox=await placeMusicBox(page);
  await expect.poll(()=>page.evaluate(()=>window.__roomAudio.some(a=>a.src.includes('/audio/castle.mp3')&&!a.paused))).toBe(true);
  await page.evaluate(()=>{window.__roomAudio.find(a=>a.src.includes('/audio/castle.mp3')&&!a.paused).currentTime=12});await toDesktop(page);
  await expect.poll(()=>page.evaluate(()=>window.__roomAudio.find(a=>a.src.includes('/audio/castle.mp3')&&a.getAttribute('src')).paused)).toBe(true);
  const pausedAt=await audio();await page.waitForTimeout(200);assert.equal(await audio(),pausedAt,'Disabled background playback must stay paused');
  await enterHome(page);await expect.poll(audio).toBeLessThan(2);
  // An explicit return with background playback off restarts the track.
  // Pausing in the room preserves the track position. Ordinary clicks
  // must not reset it either; background playback remains a separate setting.
  await musicBox.press('Enter');const music=page.getByRole('switch',{name:'播放背景音乐',exact:true});await music.press('ArrowLeft');await page.evaluate(()=>{window.__roomAudio.find(a=>a.src.includes('/audio/castle.mp3')&&a.getAttribute('src')).currentTime=18});await music.press('ArrowRight');await expect.poll(audio).toBeGreaterThanOrEqual(18);
  await page.evaluate(()=>{window.__roomAudio.find(a=>a.src.includes('/audio/castle.mp3')&&!a.paused).currentTime=8});await page.getByRole('heading',{name:'音乐盒',exact:true}).click();assert.ok(await audio()>=8,'A regular pointer unlock must not rewind playing music');
  const background=page.getByRole('switch',{name:'允许后台播放音乐',exact:true});await background.press('ArrowRight');await toDesktop(page);
  await page.evaluate(()=>{window.__roomAudio.find(a=>a.src.includes('/audio/castle.mp3')&&!a.paused).currentTime=14});await enterHome(page);await expect.poll(audio).toBeGreaterThanOrEqual(14);
  // A previous one-session save is already graduated, without another class.
  await roomTab(page,'学院');let language=page.locator('.school-course-grid article').filter({has:page.getByRole('heading',{name:'语言课',exact:true})});await expect(language.getByRole('button',{name:'展示本领',exact:true})).toBeEnabled();await expect(language.getByRole('button',{name:'上这一课',exact:true})).toHaveCount(0);
  await page.evaluate(()=>{const p=JSON.parse(localStorage.getItem('ramu-house-save-v1'));delete p.education;p.lastTick=Date.now();localStorage.setItem('ramu-house-save-v1',JSON.stringify(p))});
  // Earlier workflow checks may already have advanced this page's clock.
  // Reinstalling at wall time would make its saved lastTick look future-dated.
  await page.clock.install({time:new Date(await page.evaluate(()=>Date.now()))});clock=true;await require('./smoke-storage.cjs').reloadStoredFixture(page);await enterHome(page);await roomTab(page,'学院');await language.getByRole('button',{name:'上这一课',exact:true}).click();await page.clock.fastForward(180150);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ramu-house-save-v1')).education?.lessons.language)).toBe(1);
  await page.reload();await enterHome(page);await roomTab(page,'学院');await expect(language.getByRole('button',{name:'展示本领',exact:true})).toBeEnabled();await expect(language.getByRole('button',{name:'上这一课',exact:true})).toHaveCount(0);
  console.log('PASS room upgrade: smooth room travel, upper-room taps, keyboard, touch interruption, reduced motion; room re-entry restarts music, background playback stays continuous, ordinary clicks do not reset; one language lesson and old-save graduation persist');
 }catch(error){failed=true;console.error('Room upgrade error:',error);console.error('Room geometry:',await page.evaluate(()=>({width:innerWidth,height:innerHeight,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,click:window.__roomWalkClick,position:document.querySelector('.room-pet-position')?.dataset,floor:document.querySelector('.room-walk-surface')?.getBoundingClientRect().toJSON(),blocked:document.querySelector('.room-walk-surface')?.disabled})));throw error;}finally{
  console.log('Room upgrade: restoring native clock');if(clock){await page.clock.resume();await page.clock.setSystemTime(new Date())}console.log('Room upgrade: clock resumed');await page.emulateMedia({reducedMotion:'no-preference'});
  console.log('Room upgrade: restoring fixture');await page.evaluate(s=>{localStorage.clear();for(const[k,v]of Object.entries(s))localStorage.setItem(k,v)},snapshot);await require('./smoke-storage.cjs').reloadStoredFixture(page);await page.getByTestId('desktop-character').waitFor().catch(error=>{if(!failed)throw error});
 }
}
module.exports={verifyRoomUpgrade};
