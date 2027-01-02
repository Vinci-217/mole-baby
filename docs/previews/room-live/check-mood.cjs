const {chromium,expect}=require('@playwright/test');
const path=require('node:path');
const fs=require('node:fs');
const out=path.resolve(__dirname,'../../../artifacts/room-live');
fs.mkdirSync(out,{recursive:true});

async function check(browser,width,height,mood) {
  const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
  try {
    await page.goto('http://127.0.0.1:11997/?page=status&mood='+mood);
    const card=page.locator('.room-pet-card');
    const heart=card.getByRole('button',{name:'回应心情'});
    const reply=card.locator('.room-pet-mood-reply');
    await expect(heart).toBeEnabled({timeout:15000});
    await heart.click();
    await expect(reply).not.toBeEmpty();
    await expect(page.locator('.room-pet-profile > .room-pet-mood-reply')).toHaveCount(0);
    await reply.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    const rect=await reply.boundingBox();
    const portrait=await card.locator('.room-pet-portrait').boundingBox();
    const name=await card.locator('.room-pet-name').boundingBox();
    const tabs=await page.locator('.paper-tabs').boundingBox();
    await page.screenshot({path:path.join(out,'mood-'+width+'.png')});
    const tail=await reply.evaluate(el=>parseFloat(getComputedStyle(el,'::after').left)+6);
    console.log(width,await reply.innerText(),{rect,portrait,name});
    expect(Math.abs(rect.x+tail-portrait.x-portrait.width/2)).toBeLessThan(2);
    expect(rect.y).toBeGreaterThanOrEqual(tabs.y+tabs.height);
    expect(rect.y+rect.height).toBeLessThanOrEqual(name.y+1);
    expect(rect.x+rect.width).toBeLessThanOrEqual(width);
    expect(rect.y+rect.height+7).toBeLessThanOrEqual(portrait.y);
    if (width===1180) await expect(reply).toBeEmpty({timeout:8000});
    else {
      await heart.click();
      await expect(reply).toBeEmpty();
    }
    await card.locator('.room-pet-name').click();
    await expect(card.getByRole('textbox')).toBeVisible();
    expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  } finally { await page.close(); }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const results=await Promise.allSettled([[1180,820,'happy'],[774,632,'low'],[390,844,'tired'],[320,570,'low']].map(args=>check(browser,...args)));
    for(const result of results) if(result.status==='rejected'){console.error(result.reason);process.exitCode=1}
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
