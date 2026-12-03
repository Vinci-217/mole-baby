const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

async function waitFor(description, sample, matches, timeout = 30000) {
  const deadline = Date.now() + timeout;
  let last;
  do {
    try {
      last = await sample();
      if (matches(last)) return last;
    } catch (err) {
      last = err.message;
    }
    await delay(150);
  } while (Date.now() < deadline);
  throw new Error(description + ' did not settle: ' + JSON.stringify(last));
}

async function connect(address) {
  const socket = new WebSocket(address);
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    pending.get(message.id)?.(message);
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Inspector WebSocket connection timed out')), 10000);
    socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Inspector connection failed')); }, { once: true });
  });
  return {
    close: () => socket.close(),
    evaluate: expression => new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Inspector evaluation timed out'));
      }, 10000);
      pending.set(id, message => {
        pending.delete(id);
        clearTimeout(timer);
        const problem = message.error?.message || message.result?.exceptionDetails?.exception?.description;
        if (problem || message.result?.exceptionDetails) reject(new Error(problem || 'Inspector evaluation failed'));
        else resolve(message.result.result.value);
      });
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    }),
  };
}


const phase = process.argv[2];
const version = process.argv[3];
const key = 'ramu-house-save-v1';
const now = Date.now();
const sample = {
  version: 1, name: '升级中断验证', color: 'blue', createdAt: now - 86400000, lastTick: now,
  growth: 180, growthLocked: true, inventory: { biscuit: 2 }, coins: 800, sleeping: false,
  completedGames: 0, lastRewardAt: 0,
  stats: { hunger: 80, thirst: 85, cleanliness: 90, happiness: 90, energy: 80, health: 100 },
};
const quote = JSON.stringify;

async function run() {
  const target = await waitFor('local Electron inspector', async () => {
    const response = await fetch('http://127.0.0.1:19294/json/list', { signal: AbortSignal.timeout(1500) });
    return (await response.json())[0]?.webSocketDebuggerUrl;
  }, Boolean);
  const cdp = await connect(target);
  try {
    const evaluate = cdp.evaluate;
    const e = "process.mainModule.require('electron')";
    const app = e + '.app';
    const contents = e + '.BrowserWindow.getAllWindows()[0].webContents';
    const render = expression => evaluate(contents + '.executeJavaScript(' + quote(expression) + ')');
    await waitFor('native application window', () => evaluate(e + '.BrowserWindow.getAllWindows()[0]?.isVisible()'), Boolean);
    assert.equal(await evaluate(app + '.getVersion()'), version);
    if (phase === 'seed') {
      await render(`localStorage.setItem(${quote(key)},${quote(quote(sample))})`);
      await evaluate(contents + '.reloadIgnoringCache(); true');
      await waitFor('adopted fixture', () => render('desktop.getState()'), state => state.petMode && state.windowVisible);
    }
    const pet = await render(`JSON.parse(localStorage.getItem(${quote(key)}))`);
    assert.equal(pet.name, sample.name);
    assert.equal(pet.coins, sample.coins);
    assert.equal(pet.inventory.biscuit, sample.inventory.biscuit);
    assert.equal(pet.growth, sample.growth);
    const checkpoint = await render(`desktop.localSaves.checkpoint(localStorage.getItem(${quote(key)}), 'before-update')`);
    console.log(JSON.stringify({ phase, version, saved: pet.name, coins: pet.coins, biscuit: pet.inventory.biscuit, checkpoint }));
    await evaluate(contents + '.session.flushStorageData(); setTimeout(() => ' + app + '.quit(), 300); true');
  } finally {
    cdp.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
