const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const { mockNative } = require('./android/mock-native.cjs');

const origin = process.env.MOLE_REVIEW_URL || 'http://127.0.0.1:5173/';
const screenshots = process.env.MOLE_ITEM_SCREENSHOTS;
const saveKey = 'ramu-house-save-v1';
const itemId = 'biscuit';

function fixture() {
  const now = Date.now();
  return {
    [saveKey]: JSON.stringify({
      version: 1, name: '小蓝', color: 'blue', createdAt: now - 86400000, lastTick: now,
      growth: 180, naturalGrowth: 180, highestGrowth: 180, growthLocked: true,
      coins: 1000, inventory: { [itemId]: 3, '180001': 4, '180002': 3 }, sleeping: false,
      completedGames: 0, lastRewardAt: 0,
      stats: { hunger: 30, thirst: 60, happiness: 90, cleanliness: 65, health: 95, energy: 90 },
    }),
    'ramu-house-preferences-v2': JSON.stringify({ lively: false, roomWander: false, presence: false, outings: false, sound: false, gameSound: false }),
  };
}

async function size(locator) {
  const { width, height } = await locator.boundingBox();
  return [width, height].map(Math.round);
}

async function checkBackpackGrid(pocket, emptySlots) {
  const slots = pocket.locator('.pocket-slot');
  await expect(slots).toHaveCount(16);
  await expect(pocket.locator('.pocket-slot-blank')).toHaveCount(emptySlots);
  const layout = await slots.evaluateAll(cells => cells.map(cell => {
    const { width, height } = cell.getBoundingClientRect();
    return { x: cell.offsetLeft, y: cell.offsetTop, width, height };
  }));
  assert.equal(new Set(layout.map(cell => cell.x)).size, 4);
  assert.equal(new Set(layout.map(cell => cell.y)).size, 4);
  for (const [index, cell] of layout.entries()) {
    assert.equal(cell.x, layout[index % 4].x);
    assert.equal(cell.y, layout[index - index % 4].y);
    assert.ok(Math.abs(cell.width - cell.height) < 1, 'Every backpack slot is square');
  }
}

async function checkPhone(browser, viewport, native) {
  const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true });
  const label = `${native ? 'android' : 'web'}-${viewport.width}x${viewport.height}`;
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  const inventory = async () => (await read()).inventory[itemId];
  const open = name => page.locator('.room-dock').getByRole('button', { name, exact: true }).tap();
  const checkViewport = async () => {
    const dimensions = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth, visualViewport.scale]);
    assert.deepEqual(dimensions, [viewport.width, viewport.width, 1], label);
  };
  try {
    if (native) await page.addInitScript(mockNative, fixture());
    else await page.addInitScript(records => {
      for (const [key, value] of Object.entries(records)) localStorage.setItem(key, value);
    }, fixture());
    await page.goto(origin);
    await page.addStyleTag({ content: '.local-debug-switch{display:none}' });
    await open('进入商店');
    await page.locator('.book-product').filter({ hasText: '熊熊饼干' }).tap();
    const preview = page.locator('.book-item-portrait img');
    const buy = page.getByRole('button', { name: '购买熊熊饼干', exact: true });
    await expect(buy).toBeVisible();
    assert.deepEqual(await size(preview), [36, 36], `${label} purchase preview`);
    await buy.scrollIntoViewIfNeeded();
    const { x, y, width: buttonWidth, height } = await buy.boundingBox();
    assert.ok(height >= 44, `${label} purchase target`);
    const tapBuy = () => page.touchscreen.tap(x + buttonWidth / 2, y + height / 2);
    await tapBuy();
    await tapBuy();
    await expect.poll(inventory).toBe(5);
    assert.equal((await read()).coins, 970);
    assert.deepEqual(await size(preview), [36, 36]);
    await checkViewport();
    if (screenshots && native && viewport.width === 393) await page.screenshot({ path: path.join(screenshots, 'mobile-shop.png') });

    await page.getByRole('button', { name: '关闭面板', exact: true }).tap();
    await open('打开背包');
    const pocket = page.getByRole('region', { name: '拉姆用品背包', exact: true });
    await checkBackpackGrid(pocket, 14);
    await pocket.getByRole('tab', { name: '药水', exact: true }).tap();
    await checkBackpackGrid(pocket, 16);
    await pocket.getByRole('tab', { name: '食物', exact: true }).tap();
    const slot = pocket.getByRole('button',{name:/^使用熊熊饼干，剩余/});
    const icon = slot.locator('img');
    await expect(slot).toHaveAttribute('data-count', '5');
    const iconSize=await size(icon);
    assert.ok(iconSize[0]>=30 && iconSize[0]===iconSize[1], `${label} backpack icon`);
    await expect(slot).toHaveText('5');
    await expect(pocket.getByText('去商店')).toHaveCount(0);
    await slot.tap();
    await expect.poll(inventory).toBe(4);
    await expect(page.getByRole('dialog', { name: '拉姆的背包' })).toBeHidden();
    await checkViewport();
    await open('打开背包');
    await expect(slot).toHaveAttribute('data-count', '4');
    assert.deepEqual(await size(icon), iconSize);
    if (screenshots && native && viewport.width === 393) await page.screenshot({ path: path.join(screenshots, 'mobile-backpack.png') });
    console.log(`PASS ${label}: two purchases, one use, fixed 4×4 backpack with empty slots and stable thumbnails`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const viewports = [320, 393, 600].map(width => ({ width, height: 780 }));
    viewports.push({ width: 852, height: 393 });
    for (const viewport of viewports) {
      await checkPhone(browser, viewport, false);
      await checkPhone(browser, viewport, true);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
