const {chromium,expect}=require('@playwright/test');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:774,height:632}});
  const btn=name=>page.getByRole('button',{name,exact:true});
  const now=+new Date(2026,6,2,12);
  const requests=[],errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.clock.setFixedTime(now);
  await page.route('**/chat/completions',route=>{
   requests.push(route.request().postDataJSON());
   const replies=[
    {text:'今天能告诉我该怎么称呼你吗？'},
    {text:'小芽，很高兴认识你。',memories:[{kind:'name',text:'小芽'}]},
    {text:'那片叶子一定很漂亮。',memories:[{kind:'story',text:'我今天第一次捡到红枫叶',important:true}],reflection:'我想把那片枫叶夹在我们的小本子里。'},
   ];
   const content=JSON.stringify(replies[requests.length-1]);
   return route.fulfill({json:{choices:[{message:{content}}]}});
  });
  const nickname=page.getByLabel('我的昵称',{exact:true});
  const chat='http://127.0.0.1:11997/?page=chat';
  await page.goto('http://127.0.0.1:11997/?page=desktop&desktopChat=1&speaking=1');
  await page.getByTestId('desktop-character').hover();
  const input=page.getByLabel('和拉姆说句话',{exact:true});
  await btn('聊天').click();
  await expect(btn('前往设置')).toBeVisible();
  await expect(input).toBeDisabled();
  await expect(btn('发送')).toBeDisabled();
  await expect(nickname).toHaveCount(0);
  await page.goto(chat);
  await expect(page.locator('.language-notice')).toBeVisible();
  await page.goto(chat+'&speaking=1&presence=1');
  await expect(btn('前往设置')).toBeVisible();
  await expect(input).toBeDisabled();
  await page.waitForTimeout(3200);
  await expect(page.locator('.is-ram')).toHaveCount(0);
  await expect(nickname).toHaveCount(0);
  expect(requests).toHaveLength(0);
  await page.goto('http://127.0.0.1:11997/?page=settings&section=chat&speaking=1&book=1&presence=1');
  await page.getByLabel('API URL',{exact:true}).fill('http://127.0.0.1:11997/mock');
  await btn('保存设置').click();
  await expect(page.getByText('聊天设置已保存。')).toBeVisible();
  await btn('关闭面板').click();
  await btn('和拉姆聊天').click();
  await expect(page.getByText('今天能告诉我该怎么称呼你吗？')).toBeVisible({timeout:10000});
  expect(JSON.parse(requests[0].messages.at(-1).content).askName).toBe(true);
  await input.fill('叫我小芽');
  await btn('发送').click();
  await expect(page.getByText('小芽，很高兴认识你。')).toBeVisible();
  await btn('小本子').click();
  await expect(page.getByRole('list',{name:'长期记忆'})).toContainText('称呼 · 小芽');
  await btn('关闭小本子').click();
  await input.fill('我今天第一次捡到红枫叶');
  await btn('发送').click();
  await expect(page.getByText('那片叶子一定很漂亮。')).toBeVisible();
  await btn('关闭面板').click();
  await page.clock.setFixedTime(now+3600000);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  const open=async()=>{
   await page.locator('[data-furniture="original-160410"]').click();
   await btn('打开拉姆日记').click();await btn('读日记').click();
   const entries=page.locator('.journal-catalogue button');
   await expect(entries).toHaveCount(1);
   await entries.first().click();
  };
  await open();
  await expect(page.locator('.journal-lines')).toContainText('小芽，');
  await expect(page.locator('.journal-lines')).toContainText('红枫叶');
  expect(JSON.parse(requests[2].messages.at(-1).content).importantMemories).toContainEqual(expect.objectContaining({kind:'name',text:'小芽'}));
  await expect(page.locator('.journal-lines')).toContainText('我想把那片枫叶夹在我们的小本子里。');
  await btn('关闭面板').click();
  await page.clock.setFixedTime(now+4*3600000);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await open();
  expect(requests).toHaveLength(3);
  expect(errors).toEqual([]);
  console.log('PASS no API blocks both views, API asks name -> remembered story -> private diary, one page only');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
