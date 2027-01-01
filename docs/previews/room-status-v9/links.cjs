const {chromium,expect}=require('@playwright/test');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});try{
 const p=await b.newPage({viewport:{width:1100,height:780}});
 const url=process.env.ROOM_DESIGN_URL||'http://127.0.0.1:3000/tabs.html';
 await p.goto(url+'#bag');await expect(p.locator('#title')).toHaveText('拉姆的背包');
 await p.goto(url+'#low');await expect(p.locator('.reply')).toContainText('闷闷');
 await p.goto(url+'#home');await expect(p.locator('#home .portrait')).toBeVisible();
 await p.locator('#home .portrait').click();await expect(p.locator('#title')).toHaveText('我的拉姆');
 await p.getByRole('button',{name:'重置模拟数据'}).click();await p.getByRole('button',{name:'摸摸拉姆'}).click();await p.waitForSelector('canvas');
 await expect(p.locator('.gain')).toHaveText('+6');
 console.log('Direct links and return from home passed')
 }finally{await b.close()}
})().catch(e=>{console.log(e);process.exitCode=1})
