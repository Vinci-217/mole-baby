const {chromium,expect}=require('@playwright/test');
const path=require('node:path');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
const page=await browser.newPage({viewport:{width:774,height:632}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(4200);
const goto=async mode=>{await page.goto('http://127.0.0.1:11997/?page='+mode);await page.waitForTimeout(550)};
const btn=name=>page.getByRole('button',{name,exact:true});
const snap=async name=>{await page.waitForTimeout(250);await page.screenshot({path:path.resolve('artifacts/room-live/'+name+'.png')})};
try{
 await goto('diary');await snap('diary');
 const book=page.getByRole('dialog',{name:'拉姆日记'});
 const entries=book.locator('.journal-catalogue button');
 const expectNoAuthorControls=async()=>{
   await expect(book.locator('select')).toHaveCount(0);
   await expect(book.getByText('请拉姆写')).toHaveCount(0);
 };
 await btn('打开拉姆日记').click();await expectNoAuthorControls();await snap('diary-home');
 await btn('翻到读日记').click();await expect(entries).toHaveCount(1);
 await expect(btn('返回')).toHaveCount(0);await expect(btn('写日记')).toHaveCount(0);
 await expect(btn('目录下一页')).toBeDisabled();await snap('catalogue');await entries.first().click();
 await expect(book.locator('.journal-lines')).toContainText('骑自行车');
 await expect(book.locator('.journal-lines')).toContainText('涂鸦课');
 await snap('harness-story');
 await expect(btn('编辑')).toBeDisabled();await expect(book.locator('.journal-signature')).toContainText('拉姆');await expectNoAuthorControls();
 await btn('返回').click();await btn('返回日记首页').click();await btn('写日记').click();await expectNoAuthorControls();
 await page.getByLabel('日记题目').fill('小屋的灯');await page.getByLabel('悄悄告诉你').fill('早安');
 await page.getByRole('textbox',{name:'日记正文'}).fill('今天在小屋里给你留了一盏灯。');
 const mood=async i=>{
   const button=btn('今天的心情 · '+['开心','生气','难过','满足'][i]);
   const img=button.locator('img');
   await expect(button).toHaveCSS('opacity','1');
   await expect(img).toHaveAttribute('src','./assets/original/ram-diary/mood-'+i+'.webp');
   await img.evaluate(el=>el.decode());
   return button;
 };
 for(const [i,tone] of ['粉色','绿色','蓝色','黄色'].entries()){
   await btn(tone).click();
   await book.locator('.journal-paper').evaluate(el=>el.decode());
   const button=await mood(i);
   await snap('diary-mood-'+i);
   await button.click();
 }
 await btn('蓝色').click();await (await mood(0)).click();
 await snap('diary-write');await btn('保存日记').click();await expect(entries).toHaveCount(2);
 await entries.first().click();await expect(book.locator('.journal-signature')).toHaveText('小摩尔');
 await expect(await mood(1)).toBeDisabled();
 await expect(page.locator('.journal-lines')).toHaveText('今天在小屋里给你留了一盏灯。');
 await expect(page.getByLabel('悄悄告诉你')).toHaveValue('早安');await expect(book.locator('.journal-fields')).toHaveAttribute('data-tone','blue');
 await btn('锁住这篇日记').click();await expect(btn('编辑')).toBeDisabled();await expect(btn('删除')).toBeDisabled();
 await btn('解除单篇保护').click();await btn('编辑').click();await page.getByLabel('日记题目').fill('一盏灯');
 await btn('清空').click();await btn('取消').click();await btn('保存日记').click();
 await btn('关闭面板').click();await page.locator('[data-furniture="original-160410"]').click();await btn('打开拉姆日记').click();
 await btn('锁住整本日记').click();await btn('写日记').click();await expect(book.getByRole('alert')).toContainText('保护');
 await btn('解除整本保护').click();await btn('读日记').click();await entries.first().click();
 await expect(page.getByLabel('日记题目')).toHaveValue('一盏灯');
 await expect(await mood(1)).toBeDisabled();
 await snap('diary-written');
 await page.setViewportSize({width:360,height:632});await snap('diary-mobile');
 await btn('删除').click();await btn('确定').click();await expect(entries).toHaveCount(1);
 await btn('返回日记首页').click();await btn('写日记').click();await page.getByLabel('日记正文').fill('保留我的草稿');await page.keyboard.press('Escape');
 await btn('取消').click();await expect(page.getByLabel('日记正文')).toHaveValue('保留我的草稿');
 await btn('关闭面板').click();await btn('确定').click();await expect(book).toHaveCount(0);
 await page.setViewportSize({width:774,height:632});await goto('home');await btn('布置小屋').click();await page.getByText('拉姆互动',{exact:true}).click();await snap('diary-decor');
 const first=page.locator('[data-furniture-item]').first();await expect(first).toHaveAttribute('data-furniture-item','original-160410');
 await first.getByRole('button',{name:'放进小屋'}).click();await btn('完成布置').click();await page.locator('[data-furniture="original-160410"]').click();await expect(btn('打开拉姆日记')).toBeVisible();
 await goto('diary&view=home&pages=2');
 await btn('翻到读日记').click();await expect(entries).toHaveCount(12);await snap('catalogue-full');
 await btn('目录下一页').click();await expect(entries).toHaveCount(1);await expect(entries.first()).toContainText('搬进小屋');
 await btn('目录上一页').click();await expect(entries).toHaveCount(12);
 await btn('返回日记首页').click();await expect(btn('写日记')).toBeVisible();
 console.log('PASS diary');
 await goto('desktop&activity=play&energy=95');await expect(btn('睡一会儿')).toBeDisabled();
 await goto('desktop&activity=sleep');await expect(btn('叫醒拉姆')).toBeVisible();
 await expect(page.locator('.compact-pet-name')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await page.waitForTimeout(2100);await snap('sleep-clean');
 await goto('desktop&activity=play');
 const buttons=page.locator('.desktop-play button');
 const rows=await buttons.evaluateAll(buttons=>buttons.map(b=>[b.offsetWidth,b.offsetTop]));
 expect(new Set(rows.map(r=>r[0])).size).toBeLessThanOrEqual(2);
 expect(rows.filter(r=>r[1]===rows[0][1])).toHaveLength(4);
 await goto('settings');await expect(page.getByLabel('拉姆写日记频率')).toBeHidden();
 await btn('聊天连接').click();await expect(page.getByLabel('拉姆写日记频率')).toHaveCount(0);
 await expect(page.locator('.settings-section-heading .settings-chat-key-link')).toBeVisible();
 await snap('harness-settings');
 await goto('settings&section=chat');await expect(page.getByLabel('拉姆写日记频率')).toHaveCount(0);
 await page.setViewportSize({width:360,height:632});await snap('harness-mobile');
 await page.setViewportSize({width:774,height:632});await goto('chat&harness=1');
 await expect(page.getByRole('list',{name:'长期记忆'})).toContainText('小满');
 await expect(page.getByRole('list',{name:'近期记忆'})).toContainText('面试');
 await snap('harness-memory');
 await btn('忘掉向日葵').click();
 await expect(page.getByRole('list',{name:'长期记忆'})).not.toContainText('向日葵');
 await expect(page.getByRole('list',{name:'长期记忆'})).toContainText('小满');
 await goto('diary&view=story');await expect(book.locator('.journal-lines')).toContainText('向日葵');
 await goto('desktop&activity=magic');await snap('magic-first');await expect(page.locator('.official-clip-grid button').first()).toHaveText('变盒子');
 for(const [spell,lesson] of [['变盒子','魔法入门课'],['小火苗','火系变身课'],['小水滴','水系变身课']]){
   await btn('播放'+spell).click();await expect(page.locator('.compact-bubble')).toContainText(lesson);
 }
 await btn('魔法下一页').click();await expect(btn('播放上天入地')).toBeInViewport();
 await btn('播放上天入地').click();await expect(page.locator('.compact-bubble')).toContainText('木系变身课');await snap('magic-next');
 await btn('魔法上一页').click();await expect(btn('播放变盒子')).toBeInViewport();
 await goto('desktop&activity=magic&spells=1');await btn('播放小火苗').click();await expect(page.locator('.compact-bubble')).toContainText('神力拉姆');
 await goto('desktop&activity=toys');await snap('unlearned-paint');
 await btn('播放涂鸦四').hover();await page.mouse.down();
 for(const selector of ['.panel-play','.official-clip-grid']){
   expect(await page.locator(selector).evaluate(el=>el.scrollHeight<=el.clientHeight)).toBe(true);
 }
 await page.mouse.up();
 for(const n of ['一','二','三','四']){await btn('播放涂鸦'+n).click();await expect(page.locator('.compact-bubble')).toContainText('涂鸦课')}
 await goto('desktop&activity=toys&drawing=1');for(const n of ['一','二','三','四'])await expect(btn('播放涂鸦'+n)).toBeEnabled();
 await btn('播放涂鸦二').click();await expect(page.locator('.panel-play')).toHaveCount(0);
 await goto('school');await snap('school-paint');await page.locator('.school-course-grid article').filter({hasText:'涂鸦课'}).getByRole('button').click();
 await expect(page.locator('.school-activity').first()).toContainText('涂鸦课');
 console.log('PASS play, magic, school, sleep, paint');
 expect(errors).toEqual([]);
}finally{console.log(errors);await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
