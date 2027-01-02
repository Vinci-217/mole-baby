const {chromium,expect}=require('@playwright/test');
const path=require('node:path');
const out=path.resolve(__dirname,'../../../artifacts/room-live');
async function verify(browser){
 const page=await browser.newPage({viewport:{width:774,height:632}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(5500);
 const btn=name=>page.getByRole('button',{name,exact:true});
 const pet=page.getByTestId('desktop-character'),panel=page.getByTestId('companion-panel');
 const shot=async name=>{await page.waitForTimeout(240);await page.screenshot({path:path.join(out,name+'.png')})};
 const desktop=async()=>{await page.goto('http://127.0.0.1:11997/?page=desktop');await pet.hover()};
 const play=async()=>{await pet.hover();await btn('玩耍').click();await expect(panel).toBeVisible()};
 const grid=async selector=>{
   const info=await panel.locator(selector).evaluate(el=>{
    const bounds=el.getBoundingClientRect();
    const cells=Array.from(el.children).map(button=>button.getBoundingClientRect());
    return {columns:cells.filter(c=>c.y===cells[0].y).length,
      visible:cells.filter(c=>c.top>=bounds.top-1&&c.bottom<=bounds.bottom+1).length,
      count:cells.length,fullWidth:el.scrollWidth<=el.clientWidth+1};
   });
   expect(info.columns).toBe(4);expect(info.fullWidth).toBe(true);
   expect(info.visible).toBe(Math.min(info.count,12));
 };
 async function drag(target,check,name){
  const before=await target.boundingBox(),x=before.x+before.width*.5,y=before.y+before.height*.65;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+90,y-84,{steps:12});
  await check();await shot(name+'-held');
  await page.mouse.up();await check();await shot(name+'-after');
  const after=await target.boundingBox();
  console.log(name,after.x-before.x,after.y-before.y);
  expect(Math.abs(after.x-before.x-90)).toBeLessThan(3);
  expect(Math.abs(after.y-before.y+84)).toBeLessThan(3);
 }
 try{
  for(const width of [774,390,320]){
   await page.setViewportSize({width,height:632});await page.goto('http://127.0.0.1:11997/?page=home');
   await page.locator('.room-coins-frame .room-check-in').waitFor();await expect(page.locator('.room-coins-frame .room-balance')).toBeVisible();await expect(page.locator('.room-actions-frame button')).toHaveCount(2);await shot('frames-'+width);
   console.log(width,await page.locator('.cottage-top .classic-logo,.room-coins-frame,.room-actions-frame,.desktop-return-action').evaluateAll(els=>els.map(el=>[el.offsetWidth,el.getBoundingClientRect().x,el.getBoundingClientRect().right])));
  }
  await page.setViewportSize({width:774,height:632});
  await desktop();await btn('打开拉姆背包').click();await expect(panel.locator('.pocket-slot')).toHaveCount(12);
  await grid('.pocket-items');await shot('pocket-12');await btn('关闭小窗').click();
  await play();await grid('.desktop-play');await shot('actions');
  await panel.getByRole('tab',{name:'魔法'}).click();await grid('.official-clip-grid');
  await panel.locator('.official-clip-grid button').last().scrollIntoViewIfNeeded();
  await expect(panel.locator('.official-clip-grid button').last()).toBeInViewport();
  await panel.getByRole('tab',{name:'道具'}).click();await grid('.official-clip-grid');
  for(const n of ['一','二','三','四']){
    const draw=btn('播放涂鸦'+n);await expect(draw).toBeEnabled();await expect(draw.locator('svg')).toHaveCount(0);
    await draw.click();await expect(page.locator('.compact-bubble')).toContainText('涂鸦课');
  }
  await shot('drawing-hint');
  await panel.getByRole('tab',{name:'活动'}).click();
  await expect(btn('摸摸拉姆')).toHaveCount(0);
  await btn('学院').click();await grid('.school-course-grid');await shot('quick-school');
  await expect(panel.locator('.school-course-grid article')).toHaveCount(7);
  await panel.locator('.school-course-grid article').first().getByRole('button').click();
  await expect(page.locator('.school-desktop-status')).toContainText('语言课');
  const courseFrame=pet.locator('[data-study-visible=true][data-source$="pet3Movie/14.swf"] canvas[data-source-frame]');
  await expect(courseFrame).toBeVisible();
  const courseId=await page.locator('.school-desktop-status .activity-countdown').getAttribute('data-activity-id');
  await drag(pet,async()=>{
   await expect(courseFrame).toBeVisible();
   await expect(page.locator('.school-desktop-status .activity-countdown')).toHaveAttribute('data-activity-id',courseId);
  },'course');
  await expect.poll(async()=>Number(await courseFrame.getAttribute('data-source-frame')),{timeout:6500}).toBeGreaterThan(80);
  await expect.poll(async()=>Number(await courseFrame.getAttribute('data-source-frame')),{timeout:3000}).toBeLessThan(40);
  await play();await btn('学院').click();await shot('quick-course');
  await btn('结束这一节').click();await expect(page.locator('.school-desktop-status')).toHaveCount(0);
  await desktop();await play();await btn('回应心情').click();await shot('respond');
  await expect(pet.locator('.ram-sprite').first()).toHaveAttribute('data-action','pet');
  await desktop();await play();await btn('睡一会儿').click();await btn('关闭小窗').click();
  await expect(btn('叫醒拉姆')).toBeVisible();
  await drag(pet,async()=>{await expect(btn('叫醒拉姆')).toBeVisible();await expect(pet.locator('.ram-sprite').first()).toHaveAttribute('data-action','sleep')},'sleep');
  await desktop();await btn('开始计时').click();await page.locator('.pet-focus-time').waitFor();
  await page.waitForTimeout(1200);
  const reading=await pet.locator('.ram-sprite').first().getAttribute('data-action');
  console.log('reading',reading);
  await drag(pet,async()=>{await expect(page.locator('.pet-focus-time')).toBeVisible();await expect(pet.locator('.ram-sprite').first()).toHaveAttribute('data-action',reading)},'focus');
  await desktop();await play();await btn('去餐厅打工').click();
  const work=page.locator('.desktop-work-view');
  await work.locator('canvas[data-loaded=true]').waitFor();
  const activity=page.locator('.desktop-restaurant-work [data-activity-id]'),id=await activity.getAttribute('data-activity-id');
  await drag(work,async()=>{await expect(activity).toHaveAttribute('data-activity-id',id);await expect(work).toBeVisible()},'work');
  await work.click();await expect(work).toHaveCount(0);
  expect(errors).toEqual([]);console.log('PASS desktop');
 }finally{await page.close()}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});try{await verify(b)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
