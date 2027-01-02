const assert = require('node:assert/strict');
const {mkdir,rename,writeFile} = require('node:fs/promises');
const path = require('node:path');
const {chromium,expect} = require('@playwright/test');

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:5173/';
const output = path.resolve(__dirname,'../artifacts/room-layout-work-preview');
const saveKey = 'ramu-house-save-v1';
const prefsKey = 'ramu-house-preferences-v2';
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)),saveKey);
const prefs = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)),prefsKey);
const exact = (page,role,name) => page.getByRole(role,{name,exact:true});
const furnitureMotions=require('../public/assets/original/furniture-actions/index.json');
const originalActions=Object.keys(furnitureMotions).filter(id=>furnitureMotions[id].includesPet);
const effects=Object.keys(furnitureMotions).filter(id=>!furnitureMotions[id].includesPet);

async function seed(page,overrides={},now=Date.now()) {
  await page.addInitScript(({pet,saveKey,prefsKey}) => {
    if (!localStorage.getItem(saveKey)) localStorage.setItem(saveKey,JSON.stringify(pet));
    if (!localStorage.getItem(prefsKey)) localStorage.setItem(prefsKey,
      JSON.stringify({lively:false,presence:false,outings:false,sound:false,gameSound:false,roomWander:false}));
  },{saveKey,prefsKey,pet:{
    version:1,name:'小蓝',color:'blue',createdAt:now-86400000,lastTick:now,growth:180,naturalGrowth:180,
    highestGrowth:180,growthLocked:true,coins:5000,inventory:{},sleeping:false,completedGames:0,lastRewardAt:0,
    stats:{hunger:80,thirst:90,happiness:90,cleanliness:90,health:100,energy:90},
    room:{owned:[],placed:[]},...overrides,
  }});
  await page.goto(base);
  await expect(page.locator('.scene-character')).toBeVisible();
}

async function layoutAndShopping(page) {
  await seed(page,{room:{owned:['plant','cushion'],placed:[{id:'plant',x:23,y:67}]}});
  await exact(page,'button','布置小屋').click();
  await exact(page,'tab','小屋搭配').click();
  const rail = page.getByRole('list',{name:'小屋搭配'});
  const makeCard = async name => {
    await exact(rail,'button','保存当前搭配').click();
    const dialog = exact(page,'alertdialog','保存当前搭配');
    const input = exact(dialog,'textbox','搭配名称');
    await expect(input).toBeFocused();
    await expect(exact(dialog,'button','保存')).toBeDisabled();
    await input.fill(name);
    await input.press('Enter');
    await expect(exact(rail,'button',name)).toBeVisible();
  };
  await makeCard('窗边小花园');
  await exact(page,'tab','已拥有').click();
  await exact(page,'searchbox','查找家具').fill('浆果软垫');
  await exact(page.locator('[data-furniture-item=cushion]'),'button','放进小屋').click();
  await expect.poll(async()=> (await saved(page)).room.placed.length).toBe(2);
  await exact(page,'tab','小屋搭配').click();
  await makeCard('午后的客厅');
  assert.equal(await rail.locator('img').count(),0);
  const positions=await rail.locator('li').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().left));
  assert(positions[0]<positions[1]&&positions[1]<positions[2]);
  await exact(rail,'button','窗边小花园').click();
  const check = exact(page,'alertdialog','切换到「窗边小花园」？');
  await expect(check).toContainText('建议先保存当前搭配');
  assert.equal((await saved(page)).room.placed.length,2);
  await exact(check,'button','取消').click();
  assert.equal((await saved(page)).room.placed.length,2);
  await exact(rail,'button','窗边小花园').click();
  await exact(check,'button','确认切换').click();
  await expect.poll(async()=> (await saved(page)).room.placed.map(it=>it.id)).toEqual(['plant']);
  await exact(rail,'button','删除搭配 午后的客厅').click();
  await exact(page,'button','确认删除').click();
  assert.deepEqual((await saved(page)).room.layouts.map(layout=>layout.name),['窗边小花园']);
  await exact(page,'button','完成布置').click();

  const before = await saved(page);
  await exact(page,'button','进入商店').click();
  await exact(page,'button','批量购买').click();
  const biscuit=page.locator('.book-product[data-item-id=biscuit]');
  await biscuit.click();
  await biscuit.click();
  await exact(page,'button','翻开饮品商品书').click();
  const juice=page.locator('.book-product[data-item-id=juice]');
  await juice.click();
  const order=page.getByRole('list',{name:'已选用品'});
  await expect(order.getByRole('listitem')).toHaveCount(2);
  const cost=Number((await page.locator('.bookshop-batch-actions span').innerText()).match(/(\d+) 摩尔豆/)[1]);
  await exact(page,'button','确认购买').click();
  const after=await saved(page);
  assert.equal(after.coins,before.coins-cost);
  assert.equal(after.inventory.biscuit,(before.inventory.biscuit??0)+2);
  assert.equal(after.inventory.juice,(before.inventory.juice??0)+1);
  await exact(page,'button','关闭面板').click();
  return {textCards:true,cancelKeptRoom:true,confirmedSwitch:true,deletedCard:true,purchased:3,cost};
}

async function workView(page) {
  await exact(page,'button','进入拉姆餐厅').click();
  const view=exact(page,'dialog','拉姆餐厅');
  const before=await view.boundingBox();
  await exact(view,'button','开始打工').click();
  await expect(view.locator('canvas')).toHaveAttribute('data-loaded-color','blue',{timeout:25000});
  const initial=await view.boundingBox();
  assert(initial.width<before.width);
  const original=await view.locator('canvas').elementHandle();
  await exact(view,'button','调整打工画面大小').click();
  const scale=exact(view,'slider','打工画面大小');
  await scale.press('Home');
  await expect.poll(async()=> (await view.boundingBox()).width).toBeLessThan(initial.width-30);
  await expect.poll(async()=> (await prefs(page)).workScale).toBe(.5);
  await expect(exact(view,'button','拖动打工画面')).toHaveCount(0);
  const box=await view.locator('canvas').boundingBox();
  const previous=await view.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2+72,box.y+box.height/2+44,{steps:9});
  await page.mouse.up();
  const moved=await view.boundingBox();
  assert(moved.x>previous.x+50&&moved.y>previous.y+25);
  assert(await view.locator('canvas').evaluate((node,old)=>node===old,original));
  await exact(view,'button','结束打工').click();
  await expect(exact(view,'button','开始打工')).toBeVisible();
  assert.equal((await saved(page)).activity,undefined);
  return {defaultWidth:initial.width,resizedWidth:moved.width,moved:true};
}

async function offlineEnergy(browser) {
  const context=await browser.newContext({viewport:{width:1024,height:740}});
  const page=await context.newPage();
  const morning=new Date(2026,11,1,9,10,0).getTime();
  try{
    await page.clock.setFixedTime(morning);
    await seed(page,{stats:{hunger:90,thirst:90,happiness:90,cleanliness:90,health:100,energy:42}},morning);
    await expect(page.locator('.scene-bubble')).toContainText('早上好');
    await expect(page.locator('.scene-bubble')).toContainText('见到你好开心呀');
    await page.goto('about:blank');
    await page.clock.setFixedTime(morning+120000);
    // This auxiliary document exposes the save without starting the app.
    const reader=await context.newPage();
    await reader.goto(new URL('icons/ramu.png',base).href);
    assert.equal((await saved(reader)).closedAt,morning);
    assert.equal((await saved(reader)).stats.energy,42);
    await reader.close();
    await page.goto(base);
    await expect(page.locator('.scene-bubble')).toContainText('早上好');
    await expect(page.locator('.scene-bubble')).toContainText('bibo~');
    await expect(page.locator('.scene-bubble')).toContainText('恢复了一些精力');
    assert.equal((await saved(page)).stats.energy,62);
    assert.equal((await saved(page)).closedAt,undefined);
    await page.goto('about:blank');
    await page.clock.setFixedTime(morning+180000);
    await page.goto(base);
    await expect(page.locator('.scene-bubble')).toContainText('恢复了一些精力');
    await expect(page.locator('.scene-bubble')).not.toContainText(/\d/);
    assert.equal((await saved(page)).stats.energy,72);
    return {preciseCloseTime:true,amounts:[20,10],sameDayGreeting:true,ramuVoice:true};
  }finally{await context.close();}
}

async function roomWalking(browser) {
  const page=await browser.newPage({viewport:{width:1180,height:800}});
  const walker=page.locator('.room-walker');
  const floor=walker.locator('.room-walk-surface');
  const marker=walker.locator('.room-walk-target');
  const character=walker.locator('.scene-character');
  const position=()=>walker.locator('.room-pet-position').evaluate(node=>[node.dataset.x,node.dataset.y]);
  const openBackpack=()=>exact(page,'button','打开背包').click();
  const closePanel=()=>exact(page,'button','关闭面板').click();
  const backpack=exact(page,'dialog','拉姆的背包');
  const settings=exact(page,'dialog','小屋设置');
  const wander=exact(settings,'switch','小屋随机走动');
  try{
    await seed(page,{inventory:{'180097':2}});
    await expect(character.locator('canvas[data-loaded="true"]').first()).toBeVisible();
    await page.clock.install();
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+500)));
    const bounds=await floor.boundingBox();
    async function walkTo(x,y=.65){
      await page.mouse.click(bounds.x+bounds.width*x,bounds.y+bounds.height*y);
      const destination=await marker.evaluate(node=>[node.style.left,node.style.top].map(value=>parseFloat(value).toFixed(2)));
      await page.clock.runFor(220);
      await expect(walker).toHaveAttribute('data-moving','true');
      assert.notDeepEqual(await position(),destination);
      return destination;
    }
    async function expectArrival(destination){
      await expect(floor).toBeEnabled();
      await page.clock.runFor(8500);
      assert.deepEqual(await position(),destination);
      await expect(marker).toHaveCount(0);
    }

    const backpackDestination=await walkTo(.86);
    await openBackpack();
    await expect(backpack).toBeVisible();
    await expect(floor).toBeDisabled();
    await expect(marker).toHaveCount(0);
    const paused=await position();
    await page.clock.runFor(1000);
    assert.deepEqual(await position(),paused);
    await closePanel();
    await expectArrival(backpackDestination);

    const statusDestination=await walkTo(.24);
    await exact(page,'button','我的拉姆').click();
    const status=exact(page,'dialog','我的拉姆');
    await expect(status).toBeVisible();
    const inStatus=await position();
    await exact(status,'button','背包').click();
    await expect(backpack).toBeVisible();
    await page.clock.runFor(650);
    assert.deepEqual(await position(),inStatus);
    await page.keyboard.press('Escape');
    await expectArrival(statusDestination);

    await exact(page,'button','布置小屋').click();
    await expect(character).toHaveCount(0);
    await exact(page,'button','完成布置').click();
    assert.deepEqual(await position(),statusDestination);
    const decorDestination=await walkTo(.76);
    const beforeDecor=await position();
    await exact(page,'button','布置小屋').click();
    await page.clock.runFor(950);
    assert.deepEqual(await position(),beforeDecor);
    await page.keyboard.press('Escape');
    await expectArrival(decorDestination);

    const paintedRam=character.locator('canvas[data-loaded="true"]').first();
    await expect.poll(async()=>{
      await page.clock.runFor(48);
      return paintedRam.isVisible();
    },{timeout:15000}).toBe(true);
    const padding=await character.evaluate(node=>{
      const box=node.getBoundingClientRect();
      const x=box.left+5,y=box.top+5;
      return {x,y,hit:node.contains(document.elementFromPoint(x,y))};
    });
    assert.equal(padding.hit,true);
    await page.mouse.click(padding.x,padding.y,{button:'right'});
    await page.clock.runFor(700);
    assert.deepEqual(await position(),decorDestination);
    await expect(marker).toHaveCount(0);

    await walkTo(.19);
    await openBackpack();
    const beforeCare=await position();
    await backpack.getByRole('tab',{name:'玩具',exact:true}).click();
    await backpack.locator('[data-item-id="180097"]').click();
    await expect(backpack).toHaveCount(0);
    assert.equal((await saved(page)).inventory['180097'],1);
    await expect(floor).toBeDisabled();
    await page.clock.runFor(22000);
    await expect(floor).toBeEnabled();
    assert.deepEqual(await position(),beforeCare);

    await page.evaluate(()=>{Math.random=()=>0});
    await exact(page,'button','陪伴设置').click();
    await wander.click();
    await closePanel();
    await page.clock.runFor(10500);
    await expect(walker).toHaveAttribute('data-moving','true');
    await exact(page,'button','陪伴设置').click();
    const beforeTurningOff=await position();
    await wander.click();
    await closePanel();
    await page.clock.runFor(20000);
    assert.deepEqual(await position(),beforeTurningOff);
    return {backpackResumes:true,tabSwitchAndEscapeResume:true,decorationKeepsPosition:true,rightClickIgnored:true,careSupersedesWalk:true,disabledRoamingStaysOff:true};
  }finally{await page.context().close();}
}

async function furniture(browser) {
  const page=await browser.newPage({viewport:{width:1100,height:760}});
  const character=page.locator('.scene-character');
  const button=id=>page.locator(`.room-placed-item[data-furniture="${id}"]`);
  const position=()=>page.locator('.room-pet-position').evaluate(node=>[node.dataset.x,node.dataset.y]);
  const motion=id=>button(id).locator('canvas.room-furniture-frame');
  async function checkFrames(id){
    const canvas=motion(id);
    await expect(canvas).toHaveAttribute('data-loaded','true',{timeout:25000});
    const first=await canvas.evaluate(node=>node.toDataURL());
    await expect.poll(()=>canvas.evaluate(node=>node.toDataURL()),{timeout:6500}).not.toBe(first);
  }
  try{
    const placed=[...originalActions,...effects].map((id,i)=>({id,x:7+i%9*10.65,y:17+Math.floor(i/9)*10.4,scale:.46}));
    await seed(page,{room:{owned:placed.map(piece=>piece.id),placed}});
    await exact(page,'button','布置小屋').click();
    await exact(page,'tab','拉姆互动').click();
    const interactions=page.locator('.furnishing-catalogue article');
    await expect(interactions).toHaveCount(originalActions.length+2); // Magic mirror and diary are interactive without a pet motion.
    await expect(interactions.first()).toHaveAttribute('data-furniture-item','original-160410');
    await expect(interactions.first()).toContainText('拉姆日记');
    await expect(page.locator('[data-furniture-item="original-160206"]')).toContainText('拉姆小秋千');
    await expect(page.locator('[data-furniture-item="original-1220143"]')).toHaveCount(0);
    await expect(page.locator('[data-furniture-item="original-1220317"]')).toHaveCount(0);
    await expect(page.locator('[data-furniture-item="original-160424"]')).toContainText('拉姆魔法镜');
    await expect(page.locator('[data-furniture-item="pet-shop-slide"]')).toContainText('拉姆滑滑梯');
    await expect(page.locator('[data-furniture-item="pet-shop-wheel"]')).toContainText('拉姆滚轮');
    const effectsTab=exact(page,'tab','家具动效');
    await effectsTab.click();
    await expect(effectsTab).toHaveAttribute('aria-selected','true');
    const catalogue=page.locator('.furnishing-catalogue article');
    const pagePicker=exact(page,'combobox','跳到家具页');
    const pages=await pagePicker.locator('option').evaluateAll(options=>options.map(option=>option.value));
    const listed=new Set();
    for(const value of pages.length?pages:['0']){
      if(pages.length)await pagePicker.selectOption(value);
      for(const id of await catalogue.evaluateAll(cards=>cards.map(card=>card.dataset.furnitureItem)))listed.add(id);
    }
    assert.deepEqual([...listed].sort(),[...effects].sort());
    for(const[id,name]of [['original-160058','西瓜喷泉'],['original-1220143','拉姆摩天轮'],['original-1220394','月神秋千'],['original-1220317','拉姆野餐组合']]){
      await exact(page,'searchbox','查找家具').fill(name);
      await expect(page.locator(`[data-furniture-item="${id}"]`)).toContainText(name);
    }
    await exact(page,'searchbox','查找家具').fill('滚轮');
    await expect(catalogue).toHaveCount(0);
    await exact(page,'button','完成布置').click();
    const initial=await position();
    for(const id of effects){
      await button(id).press('Enter');
      await checkFrames(id);
      await expect(character).toBeVisible();
      assert.deepEqual(await position(),initial,`${id} must leave the companion in place`);
      await button(id).press('Enter');
      await expect(motion(id)).toHaveCount(0);
    }
    const swing='original-160206',fountain='original-160058';
    let releaseSwingAtlas;
    const swingAtlasDelay=new Promise(resolve=>{releaseSwingAtlas=resolve;});
    await page.route('**/assets/original/furniture-actions/160206/frame-0.webp',async route=>{
      await swingAtlasDelay;
      await route.continue();
    },{times:1});
    for(const id of originalActions){
      try{
        await button(id).press('Enter');
        if(id===swing){
          await expect(button(id).locator('.room-furniture-motion')).toHaveAttribute('data-painted','false');
          await expect(character).toBeVisible();
        }
      }finally{if(id===swing)releaseSwingAtlas();}
      await checkFrames(id);
      await expect(motion(id)).toHaveAttribute('data-loaded-color','blue',{timeout:25000});
      await expect(motion(id)).toHaveAttribute('data-source-frames',String(furnitureMotions[id].frames));
      await expect(character).toBeHidden();
      await button(id).press('Enter');
      await expect(character).toBeVisible();
    }
    const poster=button(fountain).locator('.room-furniture-poster img');
    await expect.poll(()=>poster.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
    const originalPoster=await poster.elementHandle();
    await button(swing).press('Enter');
    await expect(motion(swing)).toHaveAttribute('data-loaded','true');
    const mounted=await motion(swing).elementHandle();
    const seatedPosition=await position();
    await button(fountain).press('Enter');
    await checkFrames(fountain);
    assert(await motion(swing).evaluate((node,previous)=>node===previous,mounted));
    assert.deepEqual(await position(),seatedPosition);
    await page.locator('.room-walk-surface').press('ArrowLeft');
    await expect(character).toBeVisible();
    await expect(motion(fountain)).toHaveAttribute('data-loaded','true');
    await button(fountain).press('Enter');
    await expect(poster).toBeVisible();
    assert(await poster.evaluate((node,previous)=>node===previous&&node.complete,originalPoster));
    await expect(motion(fountain)).toHaveCount(0);
    const wheel='pet-shop-wheel';
    await button(fountain).press('Enter');
    await checkFrames(fountain);
    await button(wheel).press('Enter');
    await checkFrames(wheel);
    await expect(character).toBeHidden();
    await expect(character).toBeVisible({timeout:18000});
    await expect(motion(wheel)).toHaveCount(0);
    await expect(button(wheel)).toHaveAttribute('aria-pressed','false');
    await expect(motion(fountain)).toHaveAttribute('data-loaded','true');
    return {originalFurnitureUse:originalActions.length,stationaryEffects:effects.length,visibleUntilFirstFrame:true,independentPlayback:true,retainedPoster:true,originalShopFinishesOnce:true};
  }finally{await page.context().close();}
}

async function mirrorTransitions(browser) {
  const page=await browser.newPage({viewport:{width:1080,height:760}});
  const mirrorId='original-160424';
  const mirror=page.locator(`[data-furniture="${mirrorId}"]`);
  const walker=page.locator('.room-walker');
  const smoke=page.locator('.room-mirror-smoke');
  const position=()=>walker.locator('.room-pet-position').evaluate(node=>[node.dataset.x,node.dataset.y]);
  const resize=exact(page,'button','调整小屋拉姆大小');
  const handle=exact(page,'button','调整小屋拉姆大小 se');
  const scale=()=>walker.getAttribute('data-pet-scale');
  try{
    await seed(page,{room:{owned:[mirrorId],placed:[{id:mirrorId,x:26,y:60,scale:1}]}});
    const feet=await position();
    await mirror.click();
    await expect(smoke).toBeVisible();
    await expect.poll(scale).toBe('1.65');
    assert.deepEqual(await position(),feet,'The mirror changes size around the existing feet');
    await expect(walker).toHaveAttribute('data-moving','true');

    await resize.click();
    await expect(walker).toHaveAttribute('data-pet-scale','1.65');
    await handle.press('ArrowUp');
    await expect.poll(scale).toBe('1.7');
    await exact(page,'button','取消').click();
    await expect(walker).toHaveAttribute('data-pet-scale','1.65');

    await resize.click();
    await handle.press('ArrowUp');
    await exact(page,'button','完成').click();
    await expect(walker).toHaveAttribute('data-pet-scale','1.7');
    await expect.poll(async()=> (await prefs(page)).roomPetScale).toBe(1.03);
    await mirror.click();
    await expect(smoke).toBeVisible();
    await expect(smoke).toHaveCount(0);
    await expect.poll(scale).toBe('1.03');

    await mirror.click();
    await expect(smoke).toBeVisible();
    await exact(page,'button','布置小屋').click();
    await exact(page,'button','完成布置').click();
    await expect(smoke).toHaveCount(0);
    await expect(walker.locator('.scene-character')).toHaveAttribute('aria-disabled','false');
    return {feetStayPut:true,editorUsesDisplayedScale:true,temporaryScaleNotSaved:true,decorationStopsSmoke:true};
  }finally{await page.context().close();}
}

async function roomPolish(browser) {
  const page=await browser.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true});
  try{
    await page.goto(base);
    const adoption=page.locator('.adoption-panel');
    await expect(adoption).toBeVisible();
    await expect(adoption).not.toContainText('从一颗种子慢慢养大');
    await exact(adoption,'button','给它起名').click();
    await expect(adoption.locator('#pet-name')).toBeVisible();
    await expect(adoption).not.toContainText('赠送 1000 摩尔豆');
  }finally{await page.context().close();}

  const editor=await browser.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true});
  try{
    await seed(editor,{room:{owned:['plant','cushion'],placed:[{id:'plant',x:75,y:73},{id:'cushion',x:80,y:75}]}});
    await exact(editor,'button','布置小屋').click();
    await expect(editor.locator('.furnishing-dock-actions')).toBeVisible();
    await editor.locator('.room-placed-item[data-furniture=plant]').focus();
    const actions=editor.locator('.furniture-quick-actions > button');
    await expect(actions).toHaveCount(4);
    await expect(actions.locator('svg')).toHaveCount(4);
    assert((await actions.allTextContents()).every(label=>label.trim()===''));
    const sizes=await actions.evaluateAll(buttons=>buttons.map(button=>{
      const {width,height}=button.getBoundingClientRect();return {width,height};
    }));
    assert(sizes.every(({width,height})=>width===30&&height===30));
    await expect.poll(()=>actions.evaluateAll(buttons=>buttons.every(button=>{
      const {x,y,width,height}=button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(x+width/2,y+height/2));
    }))).toBe(true);
    await exact(editor,'button','上移一层').click();
    await expect(exact(editor,'button','下移一层')).toBeEnabled();
    await exact(editor,'button','下移一层').click();
    return {adoptionTextRemoved:true,iconOnlyFurnitureButtons:sizes.length,mobileButtonSize:30};
  }finally{await editor.context().close();}
}

async function main() {
  await mkdir(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage']});
  try{
    const viewport={width:1040,height:760};
    const page=await browser.newPage({viewport,...(process.argv.includes('--record')?{recordVideo:{dir:output,size:viewport}}:{})});
    let result;
    try{result={layout:await layoutAndShopping(page),work:await workView(page)};}
    finally{
      const video=page.video();
      await page.context().close();
      if(video)await rename(await video.path(),path.join(output,'小屋搭配与打工画面.webm'));
    }
    result.return=await offlineEnergy(browser);
    result.walking=await roomWalking(browser);
    result.furniture=await furniture(browser);
    result.mirror=await mirrorTransitions(browser);
    result.roomPolish=await roomPolish(browser);
    await writeFile(path.join(output,'browser-checks.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
