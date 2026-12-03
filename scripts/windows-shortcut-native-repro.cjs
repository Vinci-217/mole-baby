const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const phase = process.argv[2];
assert.ok(['published', 'patched'].includes(phase));
const patched = phase === 'patched';
const expectedPid = Number(process.env.MOLE_PID);
assert.ok(Number.isInteger(expectedPid) && expectedPid > 0);
const reportPath = path.join('artifacts', 'shortcut-' + phase + '.json');
const result = { phase, pid: expectedPid, transitions: [] };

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

const installedShortcut = () => execFileSync('powershell.exe', [
  '-NoProfile', '-NonInteractive', '-Command',
  '$ErrorActionPreference="Stop"; Start-Process -FilePath $env:MOLE_SHORTCUT -WorkingDirectory $env:WINDIR',
], { timeout: 12000, windowsHide: true });

async function run() {
  const target = await waitFor('Electron main inspector', async () => {
    const response = await fetch('http://127.0.0.1:19291/json/list', { signal: AbortSignal.timeout(2000) });
    return (await response.json())[0]?.webSocketDebuggerUrl;
  }, Boolean);
  const cdp = await connect(target);
  try {
    const evaluate = cdp.evaluate;
    const init = await waitFor('application startup', () => evaluate(`(() => {
      const electron = process.mainModule.require('electron');
      const win = electron.BrowserWindow.getAllWindows()[0];
      return win && win.isVisible() ? { pid: process.pid, version: electron.app.getVersion(),
        exe: process.execPath, appPath: electron.app.getAppPath() } : null;
    })()`), Boolean, 75000);
    assert.equal(init.pid, expectedPid);
    assert.equal(init.version, '0.35.1');
    assert.equal(path.normalize(init.exe).toLowerCase(), path.normalize(process.env.MOLE_EXE).toLowerCase());
    assert.equal(path.basename(init.appPath), patched ? 'app' : 'app.asar');
    result.binary = init;

    await evaluate(`(() => {
      const { app, BrowserWindow } = process.mainModule.require('electron');
      const win = BrowserWindow.getAllWindows()[0];
      globalThis.shortcutProbe = { win, instances: 0 };
      app.on('second-instance', () => globalThis.shortcutProbe.instances++);
    })()`);
    const renderer = expression => evaluate('shortcutProbe.win.webContents.executeJavaScript(' + JSON.stringify(expression) + ')');
    const state = async () => {
      const native = await evaluate(`(() => {
        const { win, instances } = shortcutProbe;
        return { instances, pid: process.pid, visible: win.isVisible(),
          minimized: win.isMinimized(), focused: win.isFocused(), bounds: win.getBounds() };
      })()`);
      const view = await renderer(`desktop.getState().then(s => ({ petMode: s.petMode,
        fullscreen: s.roomFullscreen, visible: s.windowVisible, minimized: s.roomMinimized }))`);
      return { ...native, view };
    };
    const now = Date.now();
    const pet = { version: 1, name: '快捷方式测试', color: 'blue', createdAt: now - 86400000, lastTick: now,
      growth: 180, growthLocked: true, inventory: { biscuit: 2 }, coins: 800, sleeping: false,
      completedGames: 0, lastRewardAt: 0,
      stats: { hunger: 80, thirst: 85, cleanliness: 90, happiness: 90, energy: 80, health: 100 } };
    const save = key => renderer(`JSON.parse(localStorage.getItem(${JSON.stringify(key)}))`);
    const key = 'ramu-house-save-v1';
    {
      await renderer(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(pet))})`);
      await evaluate('shortcutProbe.win.webContents.reloadIgnoringCache(); true');
    }
    await waitFor('loaded pet', state, s => s.view.petMode === true && s.view.visible, 75000);
    assert.equal((await save(key)).name, pet.name);

    async function activate(label, before, expected) {
      const initial = await waitFor(label + ' initial state', state, before);
      installedShortcut();
      const observed = await waitFor(label + ' shortcut activation', state, s => s.instances > initial.instances);
      let after;
      try {
        after = await waitFor(label, state, s => s.instances > initial.instances && expected(s), 7000);
      } finally {
        const transition = { label, before: initial, after: after ?? await state(), received: observed.instances };
        result.transitions.push(transition);
        console.log(JSON.stringify(transition));
        fs.writeFileSync(reportPath, JSON.stringify(result, null, 2));
      }
      assert.equal(after.pid, initial.pid, 'Shortcut must be handled by the already running process');
      assert.equal(after.instances - initial.instances, 1, 'One .lnk activation must yield one event');
    }

    await renderer('desktop.setPetMode(false)');
    await waitFor('room before minimize', state, s => !s.view.petMode && s.view.visible);
    await renderer('desktop.minimize(); true');
    await activate('minimized room', s => s.view.minimized && s.minimized, s =>
      s.view.visible && !s.minimized && s.view.petMode === !patched);

    await renderer('desktop.setPetMode(false)');
    await renderer('desktop.setRoomFullscreen(true)');
    await activate('fullscreen room', s => s.view.fullscreen && !s.view.petMode, s =>
      s.view.visible && s.view.fullscreen === patched && s.view.petMode === !patched);

    await renderer('desktop.setRoomFullscreen(false)');
    await renderer('desktop.setPetMode(true)');
    await renderer('desktop.hideToTray(); true');
    await activate('hidden desktop pet', s => !s.view.visible && s.view.petMode, s => s.view.visible && s.view.petMode);
    const finalSave = await save(key);
    assert.equal(finalSave.name, pet.name);
    assert.equal(finalSave.coins, pet.coins);
    assert.equal(finalSave.inventory.biscuit, pet.inventory.biscuit);
    result.passed = true;
  } finally {
    cdp.close();
  }
}

run().catch(error => {
  result.error = error.stack;
  console.error(error);
  process.exitCode = 1;
}).finally(() => fs.writeFileSync(reportPath, JSON.stringify(result, null, 2)));
