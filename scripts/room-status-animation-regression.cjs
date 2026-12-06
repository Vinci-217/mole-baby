/** Room/status transitions and furniture interactions in independent browser profiles. */
const assert = require('node:assert/strict');
const {mkdir, rename, writeFile} = require('node:fs/promises');
const path = require('node:path');
const {chromium, expect} = require('@playwright/test');
const {reloadWithStorage} = require('./smoke-storage.cjs');

const output = path.resolve(__dirname, '../artifacts/room-status-furniture-preview');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:5173/';
const storageKey = 'ramu-house-save-v1';
const classicOutfit = 'original-1200038';
const room = page => page.locator('.scene-character');
const portrait = page => page.locator('.room-pet-portrait');
const outfit = surface => surface.locator('.ram-outfit-source .official-ram-clip');
const openStatus = page => page.getByRole('button', {name:'我的拉姆', exact:true}).click();
const closeStatus = page => page.getByRole('button', {name:'关闭面板', exact:true}).click();
const sourceFrame = async canvas => Number(await canvas.getAttribute('data-source-frame'));
const pixels = canvas => canvas.evaluate(node => node.toDataURL());
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);

async function seed(page, overrides = {}) {
  const now = Date.now();
  const pet = {
    version:1, name:'小蓝', color:'blue', createdAt:now-86400000, lastTick:now, growth:180,
    highestGrowth:180, growthLocked:true, coins:4500, sleeping:false, completedGames:0, lastRewardAt:0,
    stats:{hunger:65, thirst:90, happiness:95, cleanliness:90, health:100, energy:98},
    inventory:{'180097':2}, room:{owned:[], placed:[]}, ...overrides,
  };
  const day = [new Date(now).getFullYear(), new Date(now).getMonth()+1, new Date(now).getDate()]
    .map((n,i) => i ? String(n).padStart(2,'0') : n).join('-');
  await page.goto(base);
  await reloadWithStorage(page,{
    [storageKey]:JSON.stringify(pet),
    'ramu-house-preferences-v2':JSON.stringify({lively:false,presence:false,outings:false,sound:false,roomWander:false}),
    ['ramu-daily-greeting:'+pet.createdAt]:day,
  });
  await expect(room(page)).toBeVisible();
}

async function meal(browser, mobile = false) {
  const viewport = mobile ? {width:390,height:760} : {width:960,height:704};
  const page = await browser.newPage({viewport, ...(mobile ? {hasTouch:true,isMobile:true} : process.argv.includes('--record') ? {
    recordVideo:{dir:output,size:viewport},
  } : {})});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await seed(page);
    await page.getByRole('button',{name:'打开背包',exact:true}).click();
    await page.getByRole('tab',{name:'玩具',exact:true}).click();
    await page.locator('[data-item-id="180097"]').click();
    const gum = '[data-uploaded-id="180097"][data-loaded="true"]';
    const inRoom = room(page).locator(gum), inPortrait = portrait(page).locator(gum);
    await expect(inRoom).toBeVisible({timeout:30000});
    await expect.poll(() => sourceFrame(inRoom)).toBeGreaterThan(82);
    const initial = await sourceFrame(inRoom), canvas = await inRoom.elementHandle();
    await openStatus(page);
    await expect(inPortrait).toBeVisible();
    assert(await inPortrait.evaluate((node,before) => node === before,canvas));
    const inside = await sourceFrame(inPortrait);
    assert(inside >= initial, 'Opening the card keeps the current source frame');
    await expect.poll(() => sourceFrame(inPortrait)).toBeGreaterThan(inside);
    const fit = await inPortrait.evaluate(node => {
      const art = node.getBoundingClientRect(), surface = node.closest('.room-pet-portrait').getBoundingClientRect();
      return art.width > 0 && art.left >= surface.left - 1 && art.top >= surface.top - 1 &&
        art.right <= surface.right + 1 && art.bottom <= surface.bottom + 1;
    });
    assert(fit, 'The action fits inside the status portrait');
    await page.screenshot({path:path.join(output,mobile?'手机状态动画.png':'状态页泡泡糖.png')});
    await closeStatus(page);
    assert(await inRoom.evaluate((node,before) => node === before,canvas));
    const resumed = await sourceFrame(inRoom);
    assert(resumed >= inside);
    await expect.poll(() => sourceFrame(inRoom)).toBeGreaterThan(resumed);
    await expect(room(page).locator('.ram-sprite')).toHaveAttribute('data-action','idle',{timeout:20000});
    assert.equal((await saved(page)).inventory['180097'],1);
    assert.equal((await saved(page)).color,'blue');

    if (!mobile) {
      await openStatus(page);
      await page.getByRole('button',{name:'回应心情',exact:true}).click();
      await expect(portrait(page).locator('.ram-sprite')).toHaveAttribute('data-action','mood-joy');
      await expect(page.locator('.room-pet-mood-reply')).not.toBeEmpty();
      await closeStatus(page);
      await expect(room(page).locator('.ram-sprite')).toHaveAttribute('data-action','mood-joy');
    }
    assert.deepEqual(errors,[]);
    return {mobile,initial,inside,resumed,sameCanvas:true,finishedOnce:true};
  } finally {
    const video = page.video();
    await page.context().close();
    if (video) await rename(await video.path(),path.join(output,'小屋状态动画.webm'));
  }
}

async function clothed(browser, legacy = false) {
  const page = await browser.newPage({serviceWorkers:'block'});
  try {
    if (legacy) await page.addInitScript(() => {Element.prototype.moveBefore=undefined});
    await seed(page,{growth:840,highestGrowth:840,evolution:'super',wardrobe:[classicOutfit],wearing:classicOutfit});
    const playing = outfit(room(page));
    await expect(playing).toHaveAttribute('data-loaded','true',{timeout:45000});
    const original = await playing.locator('iframe').elementHandle();
    const runtime = await original.contentFrame();
    const started = await runtime.evaluate(() => {
      window.__statusTestAVM = window.player;
      return performance.timeOrigin;
    });
    if (legacy) {
      await expect.poll(() => page.evaluate(() => new Promise(resolve => {
        const request = indexedDB.open('ramu-original-frame-cache-v1',1);
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('frames')) {db.close();resolve(false);return;}
          const keys = db.transaction('frames').objectStore('frames').getAllKeys();
          keys.onsuccess = () => {db.close();resolve(keys.result.some(key => String(key).startsWith('v12:')))};
        };
      })),{timeout:15000}).toBe(true);
      await page.route(/\/runtime\.html\?/, async route => {
        await new Promise(resolve => setTimeout(resolve,800));
        await route.continue();
      });
    }
    for (let round=0;round<2;round++) {
      await openStatus(page);
      const card = outfit(portrait(page));
      if (legacy) await expect(card.locator('[data-cached-original=true]')).toBeVisible();
      await expect(card).toHaveAttribute('data-loaded','true',{timeout:45000});
      if (!legacy) {
        assert(await card.locator('iframe').evaluate((node,before) => node===before,original));
        assert.equal(await runtime.evaluate(() => performance.timeOrigin),started);
        assert(await runtime.evaluate(() => window.__statusTestAVM===window.player));
      }
      await closeStatus(page);
      await expect(playing).toHaveAttribute('data-loaded','true',{timeout:45000});
      if (!legacy) {
        assert(await playing.locator('iframe').evaluate((node,before) => node===before,original));
        assert.equal(await runtime.evaluate(() => performance.timeOrigin),started);
      }
    }
    assert.equal((await saved(page)).wearing,classicOutfit);
    return {legacy,roundTrips:2,sameAVM:!legacy,cachedFallback:legacy};
  } finally { await page.context().close(); }
}

async function furniture(browser) {
  const page = await browser.newPage({viewport:{width:1070,height:770}});
  const pieces = [
    [160371,24,60], [160373,79,59], [160723,14,39], [161209,43,74], [161431,66,71],
    [160206,38,41], [160424,78,40],
  ].map(([id,x,y]) => ({id:'original-'+id,x,y,scale:1.2}));
  const button = id => page.locator(`.room-placed-item[data-furniture="original-${id}"]`);
  const motion = id => button(id).locator('.room-furniture-frame');
  const position=()=>page.locator('.room-pet-position').evaluate(node=>[node.dataset.x,node.dataset.y]);
  const verified = [];
  try {
    await seed(page,{room:{owned:pieces.map(piece => piece.id),placed:pieces}});
    await page.getByRole('button',{name:'布置小屋',exact:true}).click();
    await page.getByRole('tab',{name:'家具动效',exact:true}).click();
    await page.getByRole('searchbox',{name:'查找家具',exact:true}).fill('161431');
    await expect(page.getByText('拉姆泡泡机',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'完成布置',exact:true}).click();
    for (const id of [160371,160373,160723,161209,161431,160206]) {
      const embedded = id===160206, canvas = motion(id);
      const before=await position();
      await button(id).click();
      await expect(button(id)).toHaveAttribute('aria-pressed','true');
      await expect(canvas).toHaveAttribute('data-loaded','true',{timeout:25000});
      const first = await pixels(canvas);
      await expect.poll(() => pixels(canvas),{timeout:6000}).not.toBe(first);
      if (embedded) {
        await expect(room(page)).toBeHidden();
      } else {
        await expect(room(page)).toBeVisible();
        assert.deepEqual(await position(),before,'Playing the effect leaves the companion in place');
      }
      if(id===161431) {
        await expect.poll(() => sourceFrame(canvas),{timeout:6000}).toBeGreaterThan(60);
        await page.screenshot({path:path.join(output,'拉姆与泡泡机.png')});
      }
      await page.keyboard.press('Escape');
      await expect(canvas).toHaveCount(0);
      await expect(room(page)).toBeVisible();
      verified.push({id,embedded,sourcePixelsChanged:true});
    }
    const beforeMirror=await position();
    const walker=page.locator('.room-walker');
    const initialScale=Number(await walker.getAttribute('data-pet-scale'));
    await button(160424).click();
    await expect(page.locator('.room-mirror-smoke')).toBeVisible();
    await expect.poll(async()=>Number(await walker.getAttribute('data-pet-scale'))).toBeGreaterThan(initialScale);
    assert.deepEqual(await position(),beforeMirror);
    await expect.poll(position).not.toEqual(beforeMirror);
    return {verified,mirrorTransformation:true,ownedFurnitureIntact:(await saved(page)).room.placed.length===pieces.length};
  } finally { await page.context().close(); }
}

async function main() {
  await mkdir(output,{recursive:true});
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),
    args:['--disable-dev-shm-usage'],
  });
  try {
    const result = {
      status:[await meal(browser),await meal(browser,true)],
      outfit:[await clothed(browser),await clothed(browser,true)],
      furniture:await furniture(browser),
    };
    await writeFile(path.join(output,'browser-checks.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result));
  } finally { await browser.close(); }
}
main().catch(error => {console.error(error);process.exitCode=1});
