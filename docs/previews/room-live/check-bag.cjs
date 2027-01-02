const {chromium,expect}=require('@playwright/test');
const path=require('node:path'),fs=require('node:fs');
const out=path.resolve(__dirname,'../../../artifacts/room-live');
fs.mkdirSync(out,{recursive:true});
async function check(browser,width,height) {
 const touch=width<=500;
 const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
 page.setDefaultTimeout(7000);
 try {
  await page.goto('http://127.0.0.1:11997/?page=bag');
  const pocket=page.getByRole('region',{name:'拉姆用品背包'});
  const item=name=>pocket.getByRole('button',{name:new RegExp('使用'+name)});
  const hint=pocket.getByRole('tooltip');
  await expect(pocket.locator('.pocket-slot')).toHaveCount(16);
  await expect(pocket.getByText('去商店')).toHaveCount(0);
  await expect(item('跳跳布丁')).toHaveText('2');
  await expect(pocket.getByRole('tab',{name:'玩具'}).locator('img')).toHaveAttribute('src',/180004.png$/);
  const shot=name=>page.screenshot({path:path.join(out,'bag-'+width+'-'+name+'.png')});
  const metrics=await pocket.evaluate(el=>{
    const paper=el.closest('.panel-paper'),r=sel=>el.querySelector(sel).getBoundingClientRect();
    return {grid:r('.pocket-items').width,rail:r('.pocket-categories')[innerWidth<=500?'width':'height'],slot:r('.pocket-slot').width,overflow:paper.scrollWidth-paper.clientWidth,scroll:paper.scrollHeight-paper.clientHeight};
  });
  console.log(width,metrics);
  await shot('open');
  expect(metrics.overflow).toBeLessThanOrEqual(1);
  expect(Math.abs(metrics.grid-metrics.rail)).toBeLessThan(1);
  if(touch){
   const b=await item('跳跳布丁').boundingBox();
   const input=await page.context().newCDPSession(page);
   await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
   await expect(hint).toBeVisible();
   await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await input.detach();
  }else await item('跳跳布丁').hover();
  await expect(hint).toContainText('跳跳布丁');
  await expect(hint.locator('.pocket-effects>span')).toHaveText(['饱食 +20','水分 +20','心情 +20']);
  await shot('hint');
  const bounds=await hint.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(width);
  if(!touch){
   await item('水晶蛋糕').hover();
   await expect(hint).toContainText('饱食 +80');
   await expect(hint).toContainText('长大一点再用');
   await page.mouse.move(1,1);
   await expect(hint).toHaveCount(0);
   await item('摩香汉堡').focus();
   await expect(hint).toContainText('饱食 +40');
   await pocket.getByRole('tab',{name:'玩具'}).click();
   await item('运动足球').hover();
   await expect(hint).toContainText('心情 +15');
   await shot('toy');
   await pocket.getByRole('tab',{name:'食物'}).click();
  }
  await expect(item('跳跳布丁')).toHaveAttribute('data-count','2');
  if(touch)await item('跳跳布丁').tap();else await item('跳跳布丁').click();
  await expect(pocket).toBeHidden();
  await page.getByRole('button',{name:'打开背包',exact:true}).click();
  await expect(item('跳跳布丁')).toHaveAttribute('data-count','1');
  console.log('PASS',width);
 } finally {await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const results=await Promise.allSettled([[774,632],[1180,820],[390,844],[320,570]].map(args=>check(browser,...args)));
  for(const result of results)if(result.status==='rejected'){console.error(result.reason);process.exitCode=1}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
