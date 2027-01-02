const{expect}=require('@playwright/test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const{enterHome,toDesktop,openActions,roomTab}=require('./smoke-helpers.cjs');
const{dragNative,warpPointer}=require('./native-pointer.cjs');
async function verifyCompactCare(page,desktop){
 const save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ramu-house-save-v1'))),character=page.getByTestId('desktop-character');
 const nativeBounds=()=>desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getBounds());
 const screenPet=async()=>{const r=await character.boundingBox();if(!desktop)return r;const b=await nativeBounds();return{...r,x:r.x+b.x,y:r.y+b.y}};
 // Divine growth uses the complete classic-super original supply timelines.
 await page.evaluate(()=>{const p=JSON.parse(localStorage.getItem('ramu-house-save-v1'));Object.assign(p,{growth:840,evolution:'super',coins:500,sleeping:false,wardrobe:['wizard-cap'],wearing:undefined,lastTick:Date.now(),stats:{hunger:20,thirst:20,cleanliness:20,happiness:85,health:100,energy:90}});Object.assign(p.inventory,{biscuit:5,juice:5,'180003':1,'180024':1,'180004':1});localStorage.setItem('ramu-house-save-v1',JSON.stringify(p));localStorage.setItem('ramu-house-preferences-v2',JSON.stringify({sound:true,soundVolume:.45,lively:false,presence:false}));localStorage.setItem('ramu-companion-memory-v1:'+p.createdAt,JSON.stringify({version:1,petId:String(p.createdAt),events:[{kind:'feed',detail:'你用可可果照料了我。',at:Date.now()}],messages:[{role:'user',content:'retired private conversation',at:Date.now()}],facts:[]}))});
 // Cold packaged image decoding competes with CI's first window/compositor.
 // Wait for actual painted pixels; page's action timeout does not apply to expect.
 await require('./smoke-storage.cjs').reloadStoredFixture(page);await expect(character.locator('canvas:not(.ram-wear)')).toHaveAttribute('data-loaded','true',{timeout:15000});
 if(desktop){await page.evaluate(async()=>{await window.desktop.wander(false);await window.desktop.setEdgeHiding(false);await window.desktop.movePet(-500,-180)});}
 const base=await screenPet();await openActions(page);const tools=page.getByTestId('pet-actions');await expect(tools.getByRole('button')).toHaveCount(4);await expect(tools.getByRole('button',{name:'对话',exact:true})).toHaveCount(0);
 await tools.getByRole('button',{name:'状态',exact:true}).click();const panel=page.getByTestId('companion-panel'),pocket=panel.locator('.care-pocket');await expect(panel).toBeVisible();await expect(pocket.locator('.pocket-status progress')).toHaveCount(6);await require('./smoke-helpers.cjs').enterBackpack(page);await pocket.getByRole('tab',{name:'食物',exact:true}).click();
 const box=await panel.boundingBox();assert.ok(Math.abs(box.height-216)<1);assert.ok(box.height<base.height*2.05);await expect(pocket.locator('.pocket-slot')).toHaveCount(12);
 await expect(pocket.getByRole('tablist',{name:'物品分类',exact:true}).getByRole('tab')).toHaveText(['食物','饮品','清洁','药水','玩具']);
 await expect(panel.locator('.ram-sprite')).toHaveCount(0);
 for(const cell of await pocket.locator('.pocket-slot').all()){const b=await cell.boundingBox();assert.ok(Math.abs(b.width-b.height)<.5)}
 const before=await save();
 const openFood=async category=>{if(!await pocket.isVisible()){await openActions(page);await tools.getByRole('button',{name:'状态',exact:true}).click();await require('./smoke-helpers.cjs').enterBackpack(page)}await pocket.getByRole('tab',{name:category,exact:true}).click()};
 const useSupply=async(category,id,count,label)=>{
  await openFood(category);await pocket.locator(`[data-item-id="${id}"]`).click();
  await expect.poll(async()=>(await save()).inventory[id]).toBe(count);
  const original=character.locator('canvas[data-sheet=uploaded]');await expect(original).toHaveAttribute('data-loaded','true',{timeout:45000});await expect(original).toHaveAttribute('data-source-form','classic');
  await expect(page.getByTestId('care-gain')).toContainText(label,{timeout:45000});
  await expect(character.locator('canvas[data-sheet=uploaded]')).toHaveCount(0,{timeout:15000});
 };
 await useSupply('食物','biscuit',4,'饱食');assert.ok((await save()).stats.hunger>before.stats.hunger);
 await useSupply('食物','biscuit',3,'饱食');await useSupply('食物','biscuit',2,'饱食');await expect(page.locator('.pocket-use')).toHaveCount(0);
 await useSupply('饮品','juice',4,'水分');assert.ok((await save()).stats.thirst>before.stats.thirst);
 await useSupply('清洁','180003',0,'清洁');assert.ok((await save()).stats.cleanliness>before.stats.cleanliness);
 await openFood('清洁');await expect(pocket.locator('[data-item-id="180003"]')).toHaveCount(0);assert.equal((await save()).inventory['180003'],0);
 await panel.getByRole('button',{name:'关闭小窗',exact:true}).click();for(let i=0;i<8;i++){await openActions(page);await tools.getByRole('button',{name:'状态',exact:true}).click();await panel.getByRole('button',{name:'关闭小窗',exact:true}).click();const now=await screenPet();assert.ok(Math.abs(now.x-base.x)<1&&Math.abs(now.y-base.y)<1,'pocket resizing cannot move the pet');}
 await expect(character.locator('.ram-sprite').first()).toHaveAttribute('data-action','idle',{timeout:10000});
 if(desktop){await openActions(page);await tools.getByRole('button',{name:'状态',exact:true}).click();await page.waitForTimeout(220);await page.screenshot({path:path.resolve(__dirname,'../artifacts/v26-native-pocket.png'),omitBackground:true});await panel.getByRole('button',{name:'关闭小窗',exact:true}).click();}
 await openActions(page);
 await tools.getByRole('button',{name:'玩耍',exact:true}).click();
 await expect(panel.locator('.desktop-play>button')).toHaveCount(await page.evaluate(()=>window.desktop?.startDesktopGame?12:11));
 await expect(panel.getByRole('button',{name:'回应心情',exact:true})).toBeEnabled();
 await expect(panel.getByText(/翻牌|寻宝|接果子|拼图/)).toHaveCount(0);
 await panel.getByRole('button',{name:'一起玩球',exact:true}).click();
 const football=character.locator('canvas[data-sheet="football"]');
 await expect(football).toHaveAttribute('data-loaded','true',{timeout:45000});
 await expect(football).toHaveAttribute('data-form','super');
 await expect(character.locator('.ram-sprite').first()).toHaveAttribute('data-action','idle',{timeout:20000});
 await openActions(page);await tools.getByRole('button',{name:'开始计时',exact:true}).click();await expect(page.getByRole('timer')).toBeVisible();await tools.getByRole('button',{name:'取消计时',exact:true}).click();await expect(page.getByRole('timer')).toHaveCount(0);
 console.log('PASS: 216px compact care pocket, twelve squares, single-click immediate food/drink/wash and direct play without desktop games or dialogue');
 if(!desktop){const r=await character.boundingBox();await page.mouse.move(r.x+50,r.y+54);await page.mouse.down();await page.mouse.move(r.x+70,r.y+24,{steps:5});await page.mouse.up();const moved=await character.boundingBox();assert.ok(Math.abs(moved.x-r.x-20)<=2&&Math.abs(moved.y-r.y+30)<=2);}
 if(desktop){
  const areaBounds=await desktop.evaluate(({screen})=>screen.getPrimaryDisplay().workArea);
  const current=await nativeBounds();
  await page.evaluate(({x,y})=>window.desktop.movePet(x,y),{x:Math.round(areaBounds.x+areaBounds.width/2-current.x-80),y:Math.round(areaBounds.y+areaBounds.height/2-current.y-120)});
  const start=await screenPet(),from={x:start.x+50,y:start.y+54};await dragNative(page,desktop,from,{x:from.x+45,y:from.y-90});let moved=await screenPet();assert.ok(Math.abs(moved.x-start.x-45)<=3&&Math.abs(moved.y-start.y+90)<=3,'native upward dragging follows the physical cursor');
  const up={x:moved.x+50,y:moved.y+54};await dragNative(page,desktop,up,{x:up.x-45,y:up.y+90});moved=await screenPet();assert.ok(Math.abs(moved.x-start.x)<=3&&Math.abs(moved.y-start.y)<=3,'up/down drag has no cumulative drift');
  await page.evaluate(()=>window.desktop.setEdgeHiding(true));const area=await desktop.evaluate(({screen})=>screen.getPrimaryDisplay().workArea);
  for(const side of ['left','right','top','bottom']){
   await page.evaluate(async()=>{await window.desktop.revealPet();await window.desktop.setInteracting(false);});const state=await page.evaluate(()=>window.desktop.getState());
   const resetWindow=await nativeBounds(),resetState=await page.evaluate(()=>window.desktop.getState());await page.evaluate(async({area,resetWindow,resetState})=>{await window.desktop.setEdgeHiding(false);await window.desktop.movePet(area.x+(area.width-160)/2-resetWindow.x-(resetState.petOffset?.x??0),area.y+(area.height-240)/2-resetWindow.y-(resetState.petOffset?.y??0));await window.desktop.setEdgeHiding(true)},{area,resetWindow,resetState});
   const body=await screenPet(),a={x:body.x+50,y:body.y+54},b={...a};if(side==='left')b.x=area.x;if(side==='right')b.x=area.x+area.width-1;if(side==='top')b.y=area.y;if(side==='bottom')b.y=area.y+area.height-1;
   await dragNative(page,desktop,a,b,4);await warpPointer(desktop,{x:area.x+area.width/2,y:area.y+area.height/2});await page.mouse.move(-20,-20);await expect.poll(async()=>(await page.evaluate(()=>window.desktop.getState())).edgeSide).toBe(side);await expect.poll(async()=>(await page.evaluate(()=>window.desktop.getState())).edgePose).toBe('hidden');
   const win=await nativeBounds(),local=await page.evaluate(({win,area})=>{
    const button=document.querySelector('.desktop-character'),r=button.getBoundingClientRect(),hits=[];
    for(let x=Math.max(1,Math.ceil(r.left),Math.ceil(area.x-win.x));x<Math.min(innerWidth-1,r.right,area.x+area.width-win.x);x+=2)for(let y=Math.max(1,Math.ceil(r.top),Math.ceil(area.y-win.y));y<Math.min(innerHeight-1,r.bottom,area.y+area.height-win.y);y+=3)if(document.elementFromPoint(x,y)?.closest('.desktop-character'))hits.push({x,y});
    if(!hits.length)throw Error('Docked pet must expose a hover/drag strip');
    return{x:(Math.min(...hits.map(p=>p.x))+Math.max(...hits.map(p=>p.x)))/2,y:(Math.min(...hits.map(p=>p.y))+Math.max(...hits.map(p=>p.y)))/2};
   },{win,area});await warpPointer(desktop,{x:win.x+local.x,y:win.y+local.y});await page.mouse.move(local.x,local.y);await expect.poll(async()=>(await page.evaluate(()=>window.desktop.getState())).edgePose).toBe('peek');
   await page.evaluate(()=>window.desktop.revealPet());await page.waitForTimeout(650);console.log('PASS physical edge',side);
  }
  await page.evaluate(async()=>{await window.desktop.setEdgeHiding(false);await window.desktop.movePet(-300,-100)});
  const pinned=await page.evaluate(()=>window.desktop.toggleAlwaysOnTop());assert.equal(await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isAlwaysOnTop()),pinned);await page.evaluate(()=>window.desktop.toggleAlwaysOnTop());
  await openActions(page);await tools.getByRole('button',{name:'状态',exact:true}).click();await page.evaluate(async()=>{await window.desktop.setMouseThrough(true);window.desktop.setMousePassthrough(false)});await expect(panel).toHaveCount(0);assert.equal((await page.evaluate(()=>window.desktop.getState())).mouseThrough,true);if(process.platform==='win32'||process.platform==='darwin')assert.equal((await page.evaluate(()=>window.desktop.getState())).mousePassthrough,true);await page.evaluate(()=>window.desktop.setMouseThrough(false));
  console.log('PASS: real OS cursor dragging in both axes, no vertical drift, all four physical edge docks and peeks, tray pin and explicit mouse-through');
 }
 assert.equal(await page.evaluate(()=>Boolean(window.companionAI||window.companionSpeech)),false);
 await enterHome(page);await expect(page.getByRole('button',{name:'和拉姆说话',exact:true})).toHaveCount(0);await roomTab(page,'状态');await expect(page.locator('.room-pet-stats progress')).toHaveCount(6);await roomTab(page,'回忆');await expect(page.locator('.pet-diary[aria-label=照料回忆]')).toContainText('可可果');assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>v.includes('retired private conversation'))),false);
 await roomTab(page,'设置');await expect(page.getByText(/语音对话|听写设置/)).toHaveCount(0);await page.getByRole('button',{name:'聊天连接',exact:true}).click();await expect(page.getByLabel('API URL',{exact:true})).toBeVisible();await page.getByRole('button',{name:'音效与计时',exact:true}).click();await expect(page.getByRole('switch',{name:'互动音效',exact:true})).toHaveAttribute('aria-checked','true');await page.getByRole('switch',{name:'互动音效',exact:true}).click();await expect(page.getByRole('button',{name:'试听吃东西音效',exact:true})).toBeDisabled();await page.getByRole('switch',{name:'互动音效',exact:true}).click();await expect(page.getByRole('button',{name:'试听吃东西音效',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'关闭面板',exact:true}).click();await page.getByRole('button',{name:'拉姆小衣橱',exact:true}).click();await page.getByRole('button',{name:'试戴粉兔帽',exact:true}).click();await expect(page.locator('.wardrobe-mirror .official-ram-clip')).toHaveAttribute('data-loaded','true',{timeout:60000});await expect(page.locator('.wardrobe-mirror .official-ram-clip')).toHaveAttribute('data-source',/1200033\.swf$/);await page.getByRole('button',{name:'买下 · 80 摩尔豆',exact:true}).click();await page.getByRole('button',{name:'给拉姆戴上',exact:true}).click();await toDesktop(page);await page.reload();await expect(character.locator('.official-ram-clip')).toHaveAttribute('data-loaded','true',{timeout:60000});await expect(character.locator('.official-ram-clip')).toHaveAttribute('data-source',/1200033\.swf$/);assert.equal((await save()).wearing,'rabbit-hood');
 await enterHome(page);await roomTab(page,'游戏');await expect(page.getByRole('button',{name:'开始寻宝',exact:true})).toBeVisible();await page.getByRole('button',{name:'开始寻宝',exact:true}).click();await expect(page.locator('.treasure-dialog')).toBeVisible();await page.keyboard.press('Escape');await toDesktop(page);
 if(!desktop){await openActions(page);await tools.getByRole('button',{name:'状态',exact:true}).click();await require('./smoke-helpers.cjs').enterBackpack(page);await page.locator('[role=tab][data-category=food]').click();fs.mkdirSync(path.resolve(__dirname,'../artifacts'),{recursive:true});await page.waitForTimeout(220);await page.screenshot({path:path.resolve(__dirname,'../artifacts/v26-compact-pocket.png')});await panel.getByRole('button',{name:'关闭小窗',exact:true}).click();await enterHome(page);await roomTab(page,'状态');await page.screenshot({path:path.resolve(__dirname,'../artifacts/v26-room-profile.png')});await toDesktop(page);}
 console.log('PASS: room-only status, wardrobe, memories and games; retired chat/key UI and bridges absent; care memories migrate and effects switch works');
}
module.exports={verifyCompactCare};
