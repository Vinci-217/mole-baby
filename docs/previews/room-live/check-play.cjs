const {chromium,expect}=require('@playwright/test')
const url='http://127.0.0.1:11997'
const root=url+'/docs/previews/room-live/play-ideas.html'

async function test(browser){
  const page=await browser.newPage({viewport:{width:774,height:632}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('response',res=>{if(res.status()>=400)errors.push(res.url())})
  page.setDefaultTimeout(5000)
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.goto(root)
  const canvas=page.locator('#stage')
  const click=async(x,y)=>{
    const r=await canvas.boundingBox()
    await page.mouse.click(r.x+x*r.width/900,r.y+y*r.height/500)
  }
  await expect(canvas).toHaveAttribute('data-mode','walk')
  await click(543,386)
  await expect(button('自己玩')).toBeVisible()
  await expect(canvas).toHaveAttribute('data-score','1')
  await expect(canvas).toHaveAttribute('data-phase','perched')
  await button('暂停').click()
  await expect(button('继续')).toBeVisible()
  const frame=()=>canvas.evaluate(c=>c.toDataURL('image/webp',.4).slice(-4500))
  const still=await frame()
  await page.waitForTimeout(160)
  expect(await frame()).toBe(still)
  await button('继续').click()
  await expect.poll(frame).not.toBe(still)
  await button('接泡泡').click()
  await button('自动演示').click()
  await click(366,137)
  await expect(canvas).toHaveAttribute('data-score','1')
  await page.keyboard.press('Space')
  await page.keyboard.press('Space')
  await expect(canvas).toHaveAttribute('data-score','3')
  await page.keyboard.press('Space')
  await expect(canvas).toHaveAttribute('data-score','8')
  await button('默契传球').click()
  await button('自动演示').click()
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.phase==='ready')
  await click(718,366)
  await expect(canvas).toHaveAttribute('data-score','1')
  await expect(canvas).toHaveAttribute('data-phase','back')
  await expect(canvas).toHaveAttribute('data-phase','miss')
  await expect(canvas).toHaveAttribute('data-score','0')
  await button('重新开始').click()
  await expect(canvas).toHaveAttribute('data-phase','out')
  await button('自己玩').click()
  await expect(canvas).toHaveAttribute('data-score','1')

  // Fast-forward the real simulation, sampling every single fixed substep.
  const report=await page.evaluate(async()=>{
    const {Scene}=await import('./play/scene.ts')
    const walk=new Scene('walk'),bubbles=new Scene('bubbles'),pass=new Scene('pass')
    let jump=0,lastX=0,lastY=0,air=0,gold=false
    for(let i=0;i<4200;i++){
      if(i===1)walk.press({x:880,y:490})
      if(i===43)walk.press({x:106,y:195})
      if(i<5)bubbles.press({...bubbles.orbs[i%3]})
      if(i===5){gold=bubbles.orbs.some(b=>b.gold);bubbles.press()}
      for(const s of [walk,bubbles,pass])s.tick(1/120)
      if(i)jump=Math.max(jump,Math.hypot(walk.pet.x-lastX,walk.pet.y-lastY))
      lastX=walk.pet.x;lastY=walk.pet.y
      air=Math.max(air,bubbles.pet.lift)
    }
    return {jump,lastX,lastY,air,gold,done:bubbles.done,score:bubbles.score,passes:pass.score}
  })
  expect(report).toMatchObject({lastX:106,lastY:195,gold:true,done:true,score:10})
  expect(report.jump).toBeLessThan(5)
  expect(report.air).toBeGreaterThan(70)
  expect(report.passes).toBeGreaterThan(10)
  for(const [width,height] of [[1440,900],[360,740],[740,360]]){
    await page.setViewportSize({width,height})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)
    await expect(button('默契传球')).toBeInViewport()
  }
  await page.setViewportSize({width:774,height:632})
  await button('回到桌面').click()
  await expect(page.locator('iframe[title="草地游乐场"]')).toHaveCount(0)
  await expect(button('桌面游戏')).toHaveCount(0)
  expect(errors).toEqual([])
  console.log('PASS manual, auto, motion continuity, hidden controls, keyboard, mobile, standalone concept only',report)
}
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
  try{await test(browser)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
