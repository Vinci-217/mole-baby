const {chromium,expect}=require('@playwright/test');
const path=require('node:path'),fs=require('node:fs');
const out=path.resolve(__dirname,'../../../artifacts/room-live');
fs.mkdirSync(out,{recursive:true});
async function check(browser,width,height){
 const p=await browser.newPage({viewport:{width,height},isMobile:width<550,hasTouch:width<550});
 p.setDefaultTimeout(9000);
 const errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 const btn=(name,area=p)=>area.getByRole('button',{name,exact:true});
 const nav=name=>btn(name,p.locator('.paper-tabs')).click();
 const shot=async name=>{
  await p.evaluate(()=>Promise.all([...document.images].filter(i=>i.getClientRects().length>0).map(i=>i.decode().catch(()=>{}))));
  await p.screenshot({path:path.join(out,width+'-'+name+'.png')});
  const metrics=await p.evaluate(()=>[...document.querySelectorAll('.panel-paper,.scene-top-scroll,.bookshop-shelf,.preference-group')].filter(el=>el.clientWidth>0).map(el=>[el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]));
  if(metrics.some(([,x,y])=>x>1||y>1))console.log(width,name,metrics);
 };
 try {
  await p.goto('http://127.0.0.1:11997/?page=home');
  await btn('拉姆小衣橱').waitFor();
  await shot('home');
  await btn('查看本次更新').click();await expect(p.locator('.release-dialog')).toContainText('v'+require('../../../package.json').version);await shot('notes');await btn('关闭更新说明').click();
  await btn('拉姆小衣橱').click();
  await expect(p.locator('.wardrobe-grid button')).toHaveCount(16);
  await shot('wardrobe');
  const jump=p.getByRole('combobox',{name:'跳转到衣橱页'});
  await jump.selectOption('1');await expect(btn('衣橱上一页')).toBeEnabled();
  await btn('衣橱上一页').click();
  await btn('试戴粉兔帽').click();
  await expect(btn('导出动画日志')).toHaveCount(0);
  await expect(p.locator('.wardrobe')).not.toContainText('没有当前形态的原片');
  await shot('try');
  await nav('商店');await expect(p.locator('.book-products>button')).toHaveCount(16);
  await shot('shop');
  await btn('商店下一页').click();await expect(p.locator('.book-products>button')).toHaveCount(15);await shot('food');
  expect(await p.locator('.book-products img').evaluateAll(imgs=>imgs.every(i=>i.naturalWidth>0&&!i.src.includes('icon-food.png')))).toBe(true);
  await expect(p.locator('.book-products img')).toHaveCount(12);
  for(const name of ['虫虫谷特色布丁','熊博士口嚼糖','健达奇趣蛋']){
   await p.locator('.book-product').filter({hasText:name}).click();await expect(btn('购买'+name)).toBeEnabled();
   await expect(p.locator('.book-item-portrait')).toHaveCount(0);
  }
  await btn('商店上一页').click();
  await btn('批量购买').click();
  await p.locator('.book-product[data-item-id=berry]').click();
  await btn('翻开玩具商品书').click();
  await p.locator('.book-product[data-item-id="180023"]').click();
  await shot('batch');await btn('确认购买').click();
  await expect(p.locator('.book-balance')).toContainText('855 摩尔豆');
  await nav('游戏');await expect(p.locator('.room-game-grid article')).toHaveCount(7);
  await expect(p.locator('.official-clip-menu')).toHaveCount(0);await shot('games');
  await nav('学院');await expect(p.locator('.course-abc')).toBeVisible();await shot('school');
  const bounds=await p.locator('.game-panel.room-pages').boundingBox();
  await nav('成长');await shot('growth');expect(await p.locator('.game-panel.room-pages').boundingBox()).toEqual(bounds);
  await p.locator('.stage-choices button').last().click();
  await btn('切换为霹雳火系拉姆').click();await shot('forms');
  await expect(btn('确认切换')).toBeVisible();await btn('取消').click();await expect(btn('确认切换')).toHaveCount(0);
  await btn('切换到高级拉姆').click();await btn('确认切换').click();await expect(btn('固定形态')).toHaveAttribute('aria-pressed','true');await expect(btn('确认切换')).toHaveCount(0);
  await btn('自动成长').click();await btn('确认切换').click();await expect(btn('自动成长')).toHaveAttribute('aria-pressed','true');
  await nav('聊天');await expect(btn('前往设置')).toHaveCount(0);
  await expect(p.locator('.language-notice')).toBeVisible();await shot('chat');
  await btn('安静陪伴').click();await expect(btn('只回复你')).toBeVisible();
  await btn('小本子').click();await expect(btn('关闭小本子')).toBeVisible();await shot('notebook');await p.keyboard.press('Escape');
  await expect(btn('小本子')).toBeVisible();
  await p.goto('http://127.0.0.1:11997/?page=chat&speaking=1');
  await btn('前往设置').waitFor();await shot('speaking');
  await btn('前往设置').click();await expect(p.locator('.settings-chat-provider')).toBeVisible();await shot('api');
  for(const [label,name] of [['存档管理','saves'],['音效与计时','sound'],['资源与帮助','resources'],['拉姆与陪伴','settings']]){
   await btn(label).click();await shot(name);
  }
  await nav('回忆');await p.locator('.diary-sections').waitFor();await shot('memories');
  await p.getByRole('button',{name:/计时记录/}).click();
  await expect(p.locator('.timer-history')).toBeVisible();
  await nav('状态');await expect(btn('回应心情')).toBeVisible();
  await nav('背包');await expect(p.locator('.pocket-slot')).toHaveCount(16);
  await p.goto('http://127.0.0.1:11997/?page=status&history=1');
  await p.locator('.status-history').waitFor();await shot('history');
  const rows=p.locator('.status-history li');
  expect(await rows.count()).toBeGreaterThan(14);expect(await rows.count()).toBeLessThan(26);
  expect(await p.locator('.status-history').evaluate(e=>e.scrollHeight>e.clientHeight)).toBe(true);
  await p.goto('http://127.0.0.1:11997/?page=update');
  await btn('检查更新').click();await btn('确认下载更新').waitFor();
  const notes=await p.locator('.update-settings li').allTextContents();
  expect(notes).toEqual(require('../../../scripts/release-copy.cjs').readReleaseCopy().changes);await shot('update');
  await btn('确认下载更新').click();await btn('确认更新并重启').click();
  await p.locator('dialog.release-dialog[open]').waitFor();
  expect(await p.locator('.release-dialog li').allTextContents()).toEqual(notes);
  await p.keyboard.press('Escape');await expect(p.locator('dialog.release-dialog')).toBeHidden();
  if(width>=774){
   await p.goto('http://127.0.0.1:11997/?page=desktop');
   await p.getByTestId('desktop-character').hover();
   const book='./assets/original/ui/icon-book.png';
   const timer=p.locator('.timer-tool img');
   await expect(timer).toHaveAttribute('src',book);await expect(timer).toBeVisible();
   await shot('desktop-book');
   await btn('开始计时').click();
   await expect(p.locator('.pet-focus-time img')).toHaveAttribute('src',book);
   await expect(timer).toBeVisible();await shot('desktop-timer');
   await btn('取消计时').click();await expect(btn('开始计时')).toBeVisible();
  }
  expect(errors).toEqual([]);console.log('PASS',width);
 }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const results=await Promise.allSettled([[774,632],[390,844],[320,570],[1180,820]].map(args=>check(browser,...args)));
  for(const result of results)if(result.status==='rejected'){console.error(result.reason);process.exitCode=1}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
