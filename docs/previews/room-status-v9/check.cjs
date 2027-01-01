const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');
const out=require('path').resolve(__dirname,'../../../artifacts/room-status-v9')+'/';
require('fs').mkdirSync(out,{recursive:true});
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});try{
await Promise.all([1140,390,320].map(async w=>{
const errors=[],p=await b.newPage({viewport:{width:w,height:w===1140?790:w===390?844:570},hasTouch:w<500,isMobile:w<500,offline:true});
p.setDefaultTimeout(30000);
p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
await p.setContent(require('fs').readFileSync(__dirname+'/tabs.html','utf8'));
const btn=name=>p.getByRole('button',{name,exact:true}),tap=async name=>{await btn(name).click();await p.mouse.move(2,2)},shot=async n=>{await p.waitForTimeout(135);await p.screenshot({path:out+w+'-'+n+'.png'})};
await shot('status');const rect=await p.locator('#panel').boundingBox();
await tap('低落');await shot('low');await tap('困倦');await expect(p.locator('.reply')).toContainText('眯一会儿');await tap('开心');await expect(p.locator('.stat b').nth(3)).toHaveText('94');await tap('日常');await tap('摸摸拉姆');await p.waitForSelector('canvas');await shot('pet');await tap('回应心情');await shot('joy');
await tap('背包');await shot('bag');await p.locator('[data-i="180025"]').click();await tap('喂食');await tap('状态');assert.deepEqual(await p.locator('.stat b').allTextContents(),['82','94','88','100','96','85']);
await tap('变化记录');await expect(p.locator('dialog')).toContainText('跳跳布丁');await tap('关闭详情');await tap('状态规则');await tap('关闭详情');
await tap('修改名字');await p.locator('#rename input').fill('糯米');await tap('保存');await expect(p.locator('.name')).toHaveText('糯米');
let sizes=[];for(let i=0;i<10;i++){
await p.locator('#tabs button').nth(i).click();assert.deepEqual(await p.locator('#panel').boundingBox(),rect);sizes.push(await p.locator('#page').evaluate(e=>[e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]));
}
await tap('回到小屋');await shot('room');await tap('背包');await tap('玩具');await tap('玩一会儿');await tap('商店');await tap('食物');await p.locator('[data-act=use]').click();await tap('重置模拟数据');
console.log(w,rect,sizes,errors);assert.equal(errors.length,0);await p.close()
}))
}finally{await b.close()}
})().catch(e=>{console.log(e);process.exitCode=1})
