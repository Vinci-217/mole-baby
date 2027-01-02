const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

async function launch(legacyName, customProfile = false, platform = 'win32', options={}) {
  await require('./desktop-geometry.cjs').chatLayoutReady;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'mole-native-'));
  if (legacyName) fs.mkdirSync(path.join(profile, legacyName, 'Local Storage'), { recursive: true });
  const handles = new Map(); const listeners = new Map(); const windows = [];
  const stats = { quit: 0, dialogs: [] };
  const cursor={x:900,y:400};
  if(options.windowState){const dir=path.join(profile,customProfile?'isolated-cli':'mole-baby');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'window-state.json'),JSON.stringify(options.windowState));}
  if(options.key){fs.mkdirSync(path.join(profile,'mole-baby'),{recursive:true});fs.writeFileSync(path.join(profile,'mole-baby','companion-ai-key.json'),'retired-test-key');}
  const app = new EventEmitter();
  app.isPackaged = options.packaged !== false;
  app.commandLine = { getSwitchValue: () => customProfile ? path.join(profile, 'isolated-cli') : '',appendSwitch:name=>{(stats.switches??=[]).push(name)} };
  app.disableHardwareAcceleration=()=>{assert.equal(windows.length,0,'CPU rendering must be selected before creating a window');stats.hardwareAccelerationDisabled=true};
  app.getPath = key => key === 'appData' ? profile : app.userData || path.join(profile, '拉姆');
  app.setPath = (key, value) => { if (key === 'userData') app.userData = value; };
  app.setName = value => { app.name = value; };
  app.setAppUserModelId = value => {stats.appId=value};
  app.getLoginItemSettings = options => {
    stats.lastLoginLookup = options;
    return { openAtLogin: stats.loginItem?.openAtLogin === true, executableWillLaunchAtLogin: stats.startupApproved !== false };
  };
  app.setLoginItemSettings = options => { stats.loginItem = options; stats.startupApproved = true; };
  app.dock = { hide() { stats.dockHidden = true; } };
  app.requestSingleInstanceLock = () => true;
  app.whenReady = () => Promise.resolve();
  app.quit = () => { stats.quit++; app.emit('before-quit'); app.emit('will-quit'); };
  class FakeWindow extends EventEmitter {
    static getAllWindows() { return windows; }
    constructor(options) {
      super(); this.options = options; this.bounds = { x: options.x, y: options.y, width: options.width, height: options.height };
      this.visible = false; this.top = options.alwaysOnTop; this.skipTaskbar=options.skipTaskbar;
      this.webContents = new EventEmitter();
      this.webContents.mainFrame = { url: '' };
      this.webContents.send = () => {};
      this.webContents.getBackgroundThrottling = () => this.throttling ?? true;
      this.webContents.setBackgroundThrottling = allowed => { this.throttling = allowed; };
      this.webContents.setZoomFactor=value=>{this.zoom=value;};
      this.webContents.reloadIgnoringCache=()=>{stats.reloads=(stats.reloads??0)+1;this.webContents.emit('did-start-navigation',{},this.webContents.mainFrame.url,false,true)};
      this.webContents.setWindowOpenHandler = () => {};
      this.webContents.session = { setPermissionRequestHandler() {}, setPermissionCheckHandler() {} };
      windows.push(this);
    }
    loadFile(filename) { this.webContents.mainFrame.url = require('node:url').pathToFileURL(filename).href; return Promise.resolve(); }
    loadURL(url) { this.webContents.mainFrame.url = url; return Promise.resolve(); }
    isDestroyed() { return false; }
    isMinimized() { return Boolean(this.minimized); }
    isAlwaysOnTop() { return Boolean(this.top); }
    isVisible() { return this.visible; }
    isFullScreen() {return this.fullscreen===true}
    setFullScreen(value) {if(value){this.beforeFullscreen=this.getBounds();this.bounds={x:0,y:0,width:1920,height:1080}}else if(this.beforeFullscreen)this.bounds={...this.beforeFullscreen};this.fullscreen=value;this.emit(value?'enter-full-screen':'leave-full-screen');this.emit('resize')}
    getBounds() { return { ...this.bounds }; }
    getNormalBounds() { return this.getBounds(); }
    setBounds(bounds) {
      if(this.rejectNextBounds){this.rejectNextBounds=false;throw new TypeError('Error processing argument, conversion failure');}
      this.bounds = { ...bounds };if(options.clamp){this.bounds.x=Math.max(0,this.bounds.x);this.bounds.y=Math.max(0,this.bounds.y);}
      if(options.delayedMove&&bounds.width>160)setImmediate(()=>{this.bounds.x+=11;this.bounds.y+=7;this.emit('move')});
    }
    setPosition(x, y) { this.bounds.x = options.clamp?Math.max(0,x):x; this.bounds.y = options.clamp?Math.max(0,y):y; if(options.positionSizeDrift){this.bounds.width+=options.positionSizeDrift;this.bounds.height+=options.positionSizeDrift} }
    setAlwaysOnTop(value) { this.top = value; }
    setVisibleOnAllWorkspaces(value, options) { this.allSpaces = value; this.spaceOptions = options; }
    setTitle(value) { this.title = value; }
    setSkipTaskbar(value) { this.skipTaskbar=value; }
    setMinimumSize(w,h) {this.minimum=[w,h]} setMaximumSize(w,h) {this.maximum=[w,h]} setResizable(value) {this.resizeChanges??=[];this.resizeChanges.push(value)} setIgnoreMouseEvents() {} setMenu() {}
    show() { if (!this.visible) { this.visible = true; this.emit('show'); } }
    hide() { if (this.visible) { this.visible = false; this.emit('hide'); } }
    showInactive() { this.show(); }
    focus() { stats.focuses = (stats.focuses ?? 0) + 1; }
    minimize() { this.minimized=true; this.emit('minimize'); }
    restore() { this.minimized=false; this.emit('restore'); }
  }
  class FakeTray extends EventEmitter {
    constructor(image) { super(); this.image = image; FakeTray.instance = this; }
    isDestroyed() { return false; }
    setToolTip(text) { this.tooltip = text; }
    setContextMenu(menu) { this.menu = menu; }
    destroy() { this.destroyed = true; }
  }
  const screen = new EventEmitter();
  const display = { workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  screen.getCursorScreenPoint=()=>({...cursor});screen.getDisplayNearestPoint=()=>display;
  screen.getPrimaryDisplay = screen.getDisplayMatching = () => display;
  const imageFromPath = value => ({
    path: value, template: false, representations: [],
    setTemplateImage(flag) { this.template = flag; },
    getScaleFactors() { return [1, 2]; },
    resize({ width, height }) { return { ...this, size: { width, height }, representations: [] }; },
    toPNG() { return this; },
    addRepresentation(representation) { this.representations.push(representation); },
  });
  const electron = { app, shell:{openExternal:async url=>{(stats.openedExternal??=[]).push(url)}}, BrowserWindow: FakeWindow, screen, safeStorage: {}, Tray: FakeTray,
    protocol:{registerSchemesAsPrivileged:schemes=>{stats.protocolSchemes=schemes},registerBufferProtocol:scheme=>{stats.assetProtocol=scheme}},
    Menu: { buildFromTemplate: template => template, setApplicationMenu: menu => { stats.appMenu = menu; } }, nativeImage: { createFromPath: imageFromPath, createFromBuffer: value => value },
    ipcMain: { handle: (channel, fn) => handles.set(channel, fn), on: (channel, fn) => listeners.set(channel, fn) },
    Notification: { isSupported: () => false }, dialog:{showMessageBox:async(...args)=>{stats.dialogs.push({parent:args.length===2?args[0]:null,options:args.at(-1)});return{response:options.dialogAnswers?.shift()??1}}} };
  const localRequire = name => name === 'electron' ? electron : name==='../package.json'&&options.edition ? {...require('../package.json'),windowsEdition:options.edition} : name==='./updates.cjs'&&options.updateFactory ? {createUpdates:options.updateFactory} : name.startsWith('./') ? require(path.join(__dirname,name)) : require(name);
  const runtimeProcess = Object.create(process);
  Object.defineProperty(runtimeProcess, 'platform', { value: platform });
  // The simulated Windows app is x64 regardless of the host running tests
  // (including Apple Silicon); explicit ia32 fixtures override this default.
  Object.defineProperty(runtimeProcess,'arch',{value:options.arch??(platform==='win32'?'x64':process.arch)});
  if(options.execPath)Object.defineProperty(runtimeProcess,'execPath',{value:options.execPath});
  Object.defineProperty(runtimeProcess,'env',{value:{...process.env,MOLE_BABY_DISABLE_UPDATES:'1'}});
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8'), {
    require: localRequire, __dirname, console, URL, Date, process: runtimeProcess,
    setTimeout, clearTimeout, setInterval, clearInterval,
  }, { filename: 'main.cjs' });
  await new Promise(resolve => setImmediate(resolve));
  const window = windows[0]; const tray = FakeTray.instance;
  const event = { sender: window.webContents, senderFrame: window.webContents.mainFrame };
  return {
    app, window, tray, stats, handles, listeners, screen, display,cursor,
    send: (channel, ...args) => listeners.get(channel)(event, ...args),
    invoke: (channel, ...args) => handles.get(channel)(event, ...args),
    cleanup() { app.emit('before-quit'); app.emit('will-quit'); fs.rmSync(profile, { recursive: true, force: true }); },
  };
}

test('desktop games expand only the host, preserve scaled anchors and ignore competing geometry',async t=>{
  const run=await launch();t.after(()=>run.cleanup());
  const state=()=>run.invoke('desktop:get-state');
  const start=mode=>run.invoke('desktop:start-game',mode);
  const area={x:-1600,y:40,width:1600,height:920};
  run.display.workArea=area;
  assert.throws(()=>run.handles.get('desktop:start-game')({sender:{}},'walk'),/Untrusted/);
  assert.throws(()=>start('pass'),/Unknown desktop game/);
  assert.throws(()=>start('unknown'),/Unknown desktop game/);
  assert.equal(start('walk'),null);
  run.send('desktop:ready-to-show',true);
  run.invoke('desktop:set-pet-mode',true);
  run.invoke('desktop:set-pet-scale',1.5);
  run.invoke('desktop:move-pet',-427,-226);
  const base=run.window.getBounds();
  run.invoke('desktop:set-companion-panel',true);
  run.send('desktop:set-mouse-passthrough',true);
  assert.equal(state().mousePassthrough,true);
  const original={x:(base.x-area.x)/1.5,y:(base.y-area.y)/1.5};
  assert.deepEqual({...start('walk')},original);
  assert.equal(run.window.zoom,1.5);
  assert.equal(run.stats.focuses,1);
  assert.deepEqual({...run.window.bounds},area);
  assert.deepEqual({...state().petOffset},original);
  assert.equal(state().desktopGame,'walk');
  assert.equal(state().companionPanel,false);
  assert.equal(state().panelGeometry,null);
  assert.equal(start('butterfly'),null);
  assert.equal(run.invoke('desktop:move-pet',100,100),false);
  assert.equal(run.invoke('desktop:start-pet-drag'),false);
  assert.equal(run.invoke('desktop:prepare-pet-drag'),false);
  assert.throws(()=>run.invoke('desktop:set-pet-scale',1));
  run.send('desktop:set-mouse-passthrough',true);
  run.invoke('desktop:set-companion-panel',true);
  run.invoke('desktop:set-pet-effect-bounds',{x:-30,y:-50,width:320,height:330});
  run.invoke('desktop:set-pet-artwork-bounds',{x:-30,y:-50,width:320,height:330});
  assert.equal(state().mousePassthrough,false);
  assert.equal(state().companionPanel,false);
  assert.equal(state().effectExpanded,false);
  assert.deepEqual({...run.window.bounds},area);
  run.invoke('desktop:end-game',{x:123.6,y:242.8});
  const destination={x:area.x+185,y:area.y+364,width:240,height:360};
  assert.equal(state().desktopGame,null);
  assert.deepEqual({...run.window.bounds},destination);
  assert.deepEqual(run.window.maximum,[240,360]);
  run.invoke('desktop:end-game',{x:0,y:0});
  assert.deepEqual({...run.window.bounds},destination);
  run.send('desktop:hide-to-tray');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(run.app.userData,'window-state.json'))).petBounds,destination);
});

test('butterfly is a local click-through animation and keeps playing when another app takes focus',async t=>{
  const run=await launch();t.after(()=>run.cleanup());
  const state=()=>run.invoke('desktop:get-state');
  run.send('desktop:ready-to-show',true);
  run.invoke('desktop:set-pet-mode',true);
  run.invoke('desktop:set-pet-scale',1.5);
  run.invoke('desktop:move-pet',-400,-300);
  const base=run.window.getBounds();
  const focuses=run.stats.focuses;
  assert.ok(run.invoke('desktop:start-game','butterfly'));
  assert.equal(run.stats.focuses,focuses);
  assert.ok(run.window.getBounds().width<run.display.workArea.width);
  assert.ok(run.window.getBounds().height<run.display.workArea.height);
  run.send('desktop:set-mouse-passthrough',false);
  assert.equal(state().mousePassthrough,true);
  run.window.emit('blur');
  assert.equal(state().desktopGame,'butterfly');
  assert.equal(run.tray.menu.some(item=>item.label==='退出桌面游戏'),false);
  run.invoke('desktop:end-game',{x:0,y:0});
  assert.equal(state().mousePassthrough,false);
  assert.deepEqual(run.window.getBounds(),base);
});

test('desktop game interruptions restore the compact frame and the next action still works',async t=>{
  const run=await launch();t.after(()=>run.cleanup());
  const state=()=>run.invoke('desktop:get-state');
  run.send('desktop:ready-to-show',true);
  run.invoke('desktop:set-pet-mode',true);
  run.invoke('desktop:move-pet',-400,-300);
  const base=run.window.getBounds();
  run.invoke('desktop:set-pet-artwork-bounds',{x:-30,y:-20,width:270,height:300});
  const art=run.window.getBounds();
  const start=()=>assert.ok(run.invoke('desktop:start-game','bubbles'));
  const ended=()=>{
    assert.equal(state().desktopGame,null);
    assert.deepEqual(run.window.getBounds(),art);
    assert.equal(art.x+state().petOffset.x,base.x);
    assert.equal(art.y+state().petOffset.y,base.y);
  };
  start();run.invoke('desktop:end-game');ended();
  start();run.invoke('desktop:end-game',{x:NaN,y:Infinity});ended();
  start();run.window.emit('blur');ended();
  start();run.window.emit('unresponsive');ended();
  start();run.screen.emit('display-metrics-changed');ended();
  start();run.screen.emit('display-added');ended();
  start();run.screen.emit('display-removed');ended();
  start();run.tray.menu.find(item=>item.label==='退出桌面游戏').click();ended();
  start();run.invoke('desktop:set-mouse-through',true);ended();
  assert.equal(run.invoke('desktop:start-game','butterfly'),null);
  run.invoke('desktop:set-mouse-through',false);
  start();run.send('desktop:ready-to-show',false);ended();
  run.send('desktop:ready-to-show',true);
  start();run.send('desktop:hide-to-tray');ended();
  run.tray.emit('click');
  start();run.window.webContents.emit('did-start-navigation',{},'',false,true);ended();
  run.send('desktop:ready-to-show',true);
  start();run.window.webContents.emit('render-process-gone');ended();
  run.send('desktop:ready-to-show',true);
  start();run.invoke('desktop:set-pet-mode',false);
  assert.equal(state().desktopGame,null);assert.equal(run.window.zoom,1);
  run.invoke('desktop:set-pet-mode',true);ended();
  assert.equal(run.invoke('desktop:move-pet',10,10),true);
});

test('desktop games never persist the workspace or strand the overlay on a failed native transition',async t=>{
  const run=await launch();t.after(()=>run.cleanup());
  run.send('desktop:ready-to-show',true);
  run.invoke('desktop:set-pet-mode',true);
  const base=run.window.getBounds();
  run.window.rejectNextBounds=true;
  assert.equal(run.invoke('desktop:start-game','butterfly'),null);
  assert.deepEqual(run.window.getBounds(),base);
  assert.ok(run.invoke('desktop:start-game','butterfly'));
  run.window.rejectNextBounds=true;
  run.invoke('desktop:end-game',{x:250,y:250});
  assert.deepEqual(run.window.getBounds(),base);
  assert.ok(run.invoke('desktop:start-game','walk'));
  run.app.emit('before-quit');
  const prefs=JSON.parse(fs.readFileSync(path.join(run.app.userData,'window-state.json')));
  assert.deepEqual(prefs.petBounds,base);
  assert.equal('desktopGame' in prefs,false);
});

test('Windows keeps the visible pet ticking and throttles again in the room or tray',async t=>{
  const run=await launch(undefined,false,'win32',{edition:'legacy'});t.after(()=>run.cleanup());
  const throttles=()=>run.window.webContents.getBackgroundThrottling();
  assert.equal(throttles(),true);
  await run.invoke('desktop:set-pet-mode',true);
  assert.equal(throttles(),true);
  run.send('desktop:ready-to-show',true);
  assert.equal(run.invoke('desktop:get-state').windowVisible,true);
  assert.equal(throttles(),false);
  run.send('desktop:hide-to-tray');
  assert.equal(run.invoke('desktop:get-state').windowVisible,false);
  assert.equal(throttles(),true);
  run.tray.emit('click');
  assert.equal(throttles(),false);
  await run.invoke('desktop:set-pet-mode',false);
  assert.equal(throttles(),true);
});

test('dropping a stationary desktop pet clears the drag state sent to the renderer',async t=>{
  const run=await launch();t.after(()=>run.cleanup());
  run.invoke('desktop:set-pet-mode',true);
  run.send('desktop:ready-to-show',true);
  run.invoke('desktop:wander',false);
  run.invoke('desktop:set-edge-hiding',false);
  let state;
  run.window.webContents.send=(channel,next)=>{if(channel==='desktop:state-changed')state=next;};
  assert.equal(run.invoke('desktop:start-pet-drag',{x:0,y:0}),true);
  assert.ok(state.dragPoint);
  run.invoke('desktop:end-pet-drag');
  assert.equal(state.dragPoint,undefined);
});

test('Windows login switch reads real approval and uses a quoted path for both editions',async t=>{
  for(const edition of ['modern','legacy']){
    const execPath=`C:\\Program Files\\拉姆 ${edition}\\拉姆.exe`;
    const run=await launch(undefined,false,'win32',{edition,execPath});t.after(()=>run.cleanup());
    assert.equal(run.invoke('desktop:get-launch-at-login'),false);
    assert.equal(run.invoke('desktop:set-launch-at-login',true),true);
    assert.equal(run.stats.lastLoginLookup.path,`"${execPath}"`);
    assert.equal(run.stats.loginItem.path,`"${execPath}"`);
    run.stats.startupApproved=false;
    assert.equal(run.invoke('desktop:get-launch-at-login'),false);
    assert.equal(run.invoke('desktop:set-launch-at-login',false),false);
    assert.throws(()=>run.invoke('desktop:set-launch-at-login','true'),/boolean/);
    assert.throws(()=>run.handles.get('desktop:set-launch-at-login')({sender:{},senderFrame:{}},true),/Untrusted/);
  }
  const dev=await launch(undefined,false,'win32',{packaged:false});t.after(()=>dev.cleanup());
  assert.equal(dev.invoke('desktop:get-launch-at-login'),null);
  assert.equal(dev.invoke('desktop:set-launch-at-login',true),null);
  assert.equal(dev.stats.loginItem,undefined);
});

for(const platform of ['win32','darwin'])test(`${platform} tray hover-only details toggle publishes, persists and restores without touching pet data`,async t=>{
 const run=await launch(undefined,false,platform);t.after(()=>run.cleanup());
 const label='仅悬停时显示名字和状态',item=()=>run.tray.menu.find(item=>item.label===label);
 assert.equal(item().checked,false);assert.equal(run.invoke('desktop:get-state').petDetailsOnHover,false);
 const save=path.join(run.app.userData,'Local Storage','existing-pet');fs.mkdirSync(path.dirname(save),{recursive:true});fs.writeFileSync(save,'existing identity, colour and memories');
 const sent=[];run.window.webContents.send=(channel,state)=>{if(channel==='desktop:state-changed')sent.push(state)};
 item().click({checked:true});
 assert.equal(item().checked,true);assert.equal(sent.at(-1).petDetailsOnHover,true);
 const readPrefs=()=>JSON.parse(fs.readFileSync(path.join(run.app.userData,'window-state.json'),'utf8'));
 const prefs=readPrefs();assert.equal(prefs.petDetailsOnHover,true);
 const restored=await launch(undefined,false,platform,{windowState:prefs});t.after(()=>restored.cleanup());
 assert.equal(restored.invoke('desktop:get-state').petDetailsOnHover,true);assert.equal(restored.tray.menu.find(item=>item.label===label).checked,true);
 item().click({checked:false});assert.equal(item().checked,false);assert.equal(readPrefs().petDetailsOnHover,false);assert.equal(sent.at(-1).petDetailsOnHover,false);
 assert.equal(fs.readFileSync(save,'utf8'),'existing identity, colour and memories');
 const old=await launch(undefined,false,platform,{windowState:{wandering:false,edgeHiding:false}});t.after(()=>old.cleanup());assert.equal(old.invoke('desktop:get-state').petDetailsOnHover,false);
});

test('Mac movement avoids positional argument conversion and keeps its anchor after a native failure',async t=>{
 const run=await launch(undefined,false,'darwin');t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 run.window.setPosition=()=>{throw new TypeError('setPosition conversion failure at index 1')};
 const before=run.window.getBounds();
 run.invoke('desktop:move-pet',-25,-25);assert.equal(run.window.bounds.x,before.x-25);
 const valid=run.window.getBounds();run.window.rejectNextBounds=true;
 assert.doesNotThrow(()=>run.invoke('desktop:move-pet',-10,-10));
 assert.deepEqual(run.window.getBounds(),valid);
 run.invoke('desktop:move-pet',-10,-10);assert.equal(run.window.bounds.y,valid.y-10);
});

test('tray state refreshes while hidden, clears on farewell and rejects untrusted senders',async t=>{
 const run=await launch();t.after(()=>run.cleanup());
 const pet={name:'小叶',stage:2,sleeping:false,stats:{hunger:80,thirst:90,cleanliness:70,happiness:60,health:100,energy:30}};
 run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-status',pet);
 assert.match(run.tray.tooltip,/小叶/);assert.match(run.tray.tooltip,/精力 30/);
 run.send('desktop:hide-to-tray');run.invoke('desktop:set-pet-status',{...pet,sleeping:true,stats:{...pet.stats,energy:40}});
 assert.equal(run.window.isVisible(),false);assert.match(run.tray.tooltip,/睡觉中/);assert.match(run.tray.tooltip,/精力 40/);
 assert.throws(()=>run.handles.get('desktop:set-pet-status')({sender:{},senderFrame:{}},pet),/Untrusted/);
 run.send('desktop:ready-to-show',false);assert.equal(run.tray.tooltip,'拉姆 · 等待领养');
});

for(const platform of ['win32','darwin','linux'])test(`${platform}: expanded spell host preserves anchor, respects screen edges and restores after completion/interruption`,async t=>{
 const run=await launch(undefined,false,platform);t.after(()=>run.cleanup());
 assert.equal(run.stats.hardwareAccelerationDisabled,platform==='win32'?true:undefined);
 if(platform!=='win32')assert.equal(run.stats.switches,undefined,'Mac/Linux rendering flags must remain unchanged');
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 const base=run.window.getBounds(),effect={x:-400,y:-800,width:1000,height:1200};
 run.invoke('desktop:set-pet-effect-bounds',effect);
 const bounds=run.window.getBounds(),state=run.invoke('desktop:get-state');
 assert.equal(bounds.x+state.petOffset.x,base.x);assert.equal(bounds.y+state.petOffset.y,base.y);
 assert.ok(bounds.width>base.width&&bounds.height>base.height);
 assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=1920&&bounds.y+bounds.height<=1040);
 assert.equal(state.effectExpanded,true);assert.equal(run.invoke('desktop:prepare-pet-drag'),false);
 assert.equal(run.invoke('desktop:move-pet',40,40),false);
 run.invoke('desktop:set-pet-effect-bounds',null);assert.deepEqual(run.window.getBounds(),base);
 run.invoke('desktop:set-pet-effect-bounds',effect);run.invoke('desktop:set-companion-panel',true);
 assert.equal(run.invoke('desktop:get-state').effectExpanded,false);
 run.invoke('desktop:set-companion-panel',false);assert.deepEqual(run.window.getBounds(),base);
 run.invoke('desktop:set-pet-effect-bounds',effect);run.invoke('desktop:set-pet-mode',false);
 assert.equal(run.invoke('desktop:get-state').effectExpanded,false);
 run.invoke('desktop:set-pet-mode',true);assert.deepEqual(run.window.getBounds(),base);
 for(const bad of [{...effect,width:Infinity},{...effect,x:-5000},{...effect,height:0},[],true])assert.throws(()=>run.invoke('desktop:set-pet-effect-bounds',bad));
});

test('a top-right effect reserves its complete drawing surface inside the display',async t=>{
 const run=await launch(undefined,false,'win32');t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 run.invoke('desktop:set-edge-hiding',false);run.invoke('desktop:move-pet',1400,-1000);
 const base=run.window.getBounds(),effect={x:30,y:-200,width:320,height:410};
 run.invoke('desktop:set-pet-effect-bounds',effect);
 const bounds=run.window.getBounds(),state=run.invoke('desktop:get-state');
 assert.ok(bounds.width>=effect.width&&bounds.height>=effect.height);
 assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=1920&&bounds.y+bounds.height<=1040);
 assert.equal(bounds.x+state.petOffset.x,base.x);assert.equal(bounds.y+state.petOffset.y,base.y);
 run.invoke('desktop:set-pet-effect-bounds',null);assert.deepEqual(run.window.getBounds(),base);
});

test('finishing a performance at the screen edge leaves the pet available for the next action',async t=>{
 const run=await launch(undefined,false,'win32');t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 run.invoke('desktop:move-pet',5000,-240);
 const anchor=run.window.getBounds();
 assert.equal(run.invoke('desktop:get-state').edgeHiding,true);
 assert.equal(run.invoke('desktop:get-state').edgeSide,null);
 run.invoke('desktop:set-interacting',true);
 run.invoke('desktop:set-pet-artwork-bounds',{x:-65,y:-90,width:290,height:390});
 run.invoke('desktop:set-pet-artwork-bounds',null);
 run.invoke('desktop:set-interacting',false);
 assert.equal(run.invoke('desktop:get-state').edgeSide,null);
 assert.equal(run.invoke('desktop:get-state').edgePose,'visible');
 assert.deepEqual(run.window.getBounds(),anchor);
});

test('delayed Windows placement preserves the spell anchor and the position restored afterward',async t=>{
 const run=await launch(undefined,false,'win32',{delayedMove:true});t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 const base=run.window.getBounds();
 run.invoke('desktop:set-pet-effect-bounds',{x:-400,y:-600,width:900,height:900});
 const first=run.window.getBounds();await new Promise(resolve=>setImmediate(resolve));
 const actual=run.window.getBounds(),state=run.invoke('desktop:get-state');
 assert.equal(actual.x,first.x+11);assert.equal(actual.y,first.y+7);
 assert.equal(actual.x+state.petOffset.x,base.x);assert.equal(actual.y+state.petOffset.y,base.y);
 run.invoke('desktop:set-pet-effect-bounds',null);assert.deepEqual(run.window.getBounds(),base);
});

for(const platform of ['win32','darwin','linux'])test(`${platform}: wide native outfits retain their anchor and remain draggable through panels, spells and resizing`,async t=>{
 const run=await launch(undefined,false,platform);t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 run.invoke('desktop:move-pet',-700,-400);const base=run.window.getBounds(),art={x:-100,y:-80,width:360,height:420};
 const anchor=()=>{const state=run.invoke('desktop:get-state'),bounds=run.window.getBounds();return{x:bounds.x+(state.panelGeometry?.petX??state.petOffset.x)*state.petScale,y:bounds.y+(state.panelGeometry?.petY??state.petOffset.y)*state.petScale}};
 run.invoke('desktop:set-pet-artwork-bounds',art);assert.deepEqual(anchor(),{x:base.x,y:base.y});assert.ok(run.window.bounds.width>=360);assert.equal(run.invoke('desktop:get-state').effectExpanded,false);
 if(platform==='win32')assert.deepEqual(run.window.maximum,[run.window.bounds.width,run.window.bounds.height],'Windows fixed-frame limits must expand with the artwork');
 assert.equal(run.invoke('desktop:prepare-pet-drag'),true);assert.equal(run.invoke('desktop:start-pet-drag'),true);run.cursor.x+=30;run.cursor.y+=20;run.invoke('desktop:end-pet-drag');const moved={x:base.x+30,y:base.y+20};assert.deepEqual(anchor(),moved);assert.ok(run.window.bounds.width>=360);
 for(let i=0;i<3;i++){run.invoke('desktop:set-companion-panel',true);assert.deepEqual(anchor(),moved);assert.ok(run.window.bounds.x<=moved.x-100);run.invoke('desktop:set-companion-panel',false);assert.deepEqual(anchor(),moved);}
 run.invoke('desktop:set-pet-effect-bounds',{x:-200,y:-300,width:600,height:700});run.invoke('desktop:set-pet-effect-bounds',null);assert.deepEqual(anchor(),moved);assert.ok(run.window.bounds.width>=360);
 run.invoke('desktop:set-pet-scale',1.5);assert.equal(run.invoke('desktop:get-state').petScale,1.5);assert.ok(run.window.bounds.width>=540);const scaled=anchor();
 await run.invoke('desktop:open-size-editor');assert.equal(run.invoke('desktop:get-state').petResizing,true);assert.equal(run.window.bounds.width,240);run.invoke('desktop:finish-pet-resize',true);assert.deepEqual(anchor(),scaled);assert.ok(run.window.bounds.width>=540);
 run.invoke('desktop:set-pet-mode',false);run.invoke('desktop:set-pet-mode',true);assert.deepEqual(anchor(),scaled);assert.ok(run.window.bounds.width>=540);
 run.display.workArea={x:0,y:0,width:800,height:600};run.screen.emit('display-metrics-changed');const fit=require('./desktop-geometry.cjs').fitPetBounds(scaled,run.display.workArea,1.5);assert.deepEqual(anchor(),{x:fit.x,y:fit.y});
 const afterMonitor=anchor();run.invoke('desktop:set-pet-artwork-bounds',null);assert.deepEqual(anchor(),afterMonitor);assert.equal(run.window.bounds.width,240);assert.equal(run.window.bounds.height,360);
 if(platform==='win32')assert.deepEqual(run.window.maximum,[240,360]);
 for(const bad of [{...art,x:NaN},{...art,width:0},{...art,height:Infinity},true,[]])assert.throws(()=>run.invoke('desktop:set-pet-artwork-bounds',bad));
});

test('artwork at a work-area edge reserves inward space without moving the saved pet',async t=>{
 const run=await launch(undefined,false,'win32');t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 run.invoke('desktop:set-edge-hiding',false);run.invoke('desktop:move-pet',-4000,-4000);
 const base=run.window.getBounds();
 assert.equal(base.x,-30);assert.equal(base.y,-71);
 let state=run.invoke('desktop:get-state');
 assert.deepEqual({...state.petWorkArea},run.display.workArea);
 state=run.invoke('desktop:set-pet-artwork-bounds',{x:-28,y:-40,width:150,height:310});
 const frame=run.window.getBounds();
 assert.equal(frame.x,0);assert.equal(frame.y,0);
 assert.ok(frame.height>=310);
 assert.deepEqual({...state.petWorkArea},run.display.workArea);
 assert.equal(frame.x+state.petOffset.x,base.x);assert.equal(frame.y+state.petOffset.y,base.y);
 run.invoke('desktop:set-pet-artwork-bounds',null);
 assert.deepEqual(run.window.getBounds(),base);
});

test('delayed Windows movement does not drift the enlarged outfit body or saved anchor',async t=>{
 const run=await launch(undefined,false,'win32',{delayedMove:true});t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:move-pet',-700,-400);const base=run.window.getBounds();
 run.invoke('desktop:set-pet-artwork-bounds',{x:-100,y:-80,width:360,height:420});await new Promise(resolve=>setImmediate(resolve));
 let state=run.invoke('desktop:get-state'),actual=run.window.getBounds();assert.equal(actual.x+state.petOffset.x,base.x);assert.equal(actual.y+state.petOffset.y,base.y);
 run.invoke('desktop:move-pet',20,15);await new Promise(resolve=>setImmediate(resolve));state=run.invoke('desktop:get-state');actual=run.window.getBounds();assert.equal(actual.x+state.petOffset.x,base.x+20);assert.equal(actual.y+state.petOffset.y,base.y+15);
 run.invoke('desktop:set-pet-artwork-bounds',null);assert.equal(run.window.bounds.x,base.x+20);assert.equal(run.window.bounds.y,base.y+15);
});

test('room fullscreen restores its normal bounds and exits before returning to the compact pet',async t=>{
 const run=await launch();t.after(()=>run.cleanup());run.send('desktop:ready-to-show',true);
 const normal=run.window.getBounds();await run.invoke('desktop:set-room-fullscreen',true);
 assert.equal(run.invoke('desktop:get-state').roomFullscreen,true);
 await run.invoke('desktop:set-room-fullscreen',false);assert.deepEqual(run.window.getBounds(),normal);
 await run.invoke('desktop:set-room-fullscreen',true);await run.invoke('desktop:set-pet-mode',true);
 assert.equal(run.window.isFullScreen(),false);assert.equal(run.window.getBounds().width,160);assert.equal(run.window.getBounds().height,240);
 await assert.rejects(run.invoke('desktop:set-room-fullscreen',true),/小屋/);
 assert.throws(()=>run.handles.get('desktop:set-room-fullscreen')({sender:{},senderFrame:{}},true),/Untrusted/);
});
test('closing fullscreen leaves it before hiding to the tray',async t=>{
 const run=await launch();t.after(()=>run.cleanup());run.send('desktop:ready-to-show',true);
 await run.invoke('desktop:set-room-fullscreen',true);run.send('desktop:hide-to-tray');await new Promise(setImmediate);
 assert.equal(run.window.isFullScreen(),false);assert.equal(run.window.isVisible(),false);
});

test('tray close during a pending fullscreen entry waits, leaves and then hides',async t=>{
 const run=await launch();t.after(()=>run.cleanup());run.send('desktop:ready-to-show',true);
 const requests=[];run.window.setFullScreen=value=>requests.push(value);
 const entering=run.invoke('desktop:set-room-fullscreen',true);run.send('desktop:hide-to-tray');
 assert.deepEqual(requests,[true]);assert.equal(run.window.isVisible(),true);
 run.window.fullscreen=true;run.window.emit('enter-full-screen');await entering;await new Promise(setImmediate);
 assert.deepEqual(requests,[true,false]);assert.equal(run.window.isVisible(),true);
 run.window.fullscreen=false;run.window.emit('leave-full-screen');await new Promise(setImmediate);
 assert.equal(run.window.isVisible(),false);
});

test('Windows transparent windows exit fullscreen before returning to pet even with a false native flag',async t=>{
 const run=await launch();t.after(()=>run.cleanup());run.send('desktop:ready-to-show',true);
 run.window.isFullScreen=()=>false;
 const normal=run.window.getBounds();await run.invoke('desktop:set-room-fullscreen',true);
 assert.equal(run.invoke('desktop:get-state').roomFullscreen,true);
 await run.invoke('desktop:set-pet-mode',true);
 assert.equal(run.invoke('desktop:get-state').roomFullscreen,false);assert.equal(run.window.getBounds().width,160);
 await run.invoke('desktop:set-pet-mode',false);assert.deepEqual(run.window.getBounds(),normal);
 await run.invoke('desktop:set-room-fullscreen',true);run.send('desktop:hide-to-tray');await new Promise(setImmediate);
 assert.equal(run.invoke('desktop:get-state').roomFullscreen,false);assert.equal(run.window.isVisible(),false);
});

test('official manor and API key links use fixed HTTPS destinations and trusted renderer',async t=>{
 const run=await launch();t.after(()=>run.cleanup());
 for(const [channel,destination] of [['desktop:open-manor-site','https://mole.61.com/'],['desktop:open-deepseek-api-keys','https://platform.deepseek.com/api_keys']]){
  await run.invoke(channel,'https://untrusted.invalid');
  assert.equal(run.stats.openedExternal.at(-1),destination);
  assert.throws(()=>run.handles.get(channel)({sender:{},senderFrame:{}}),/Untrusted/);
 }
});

test('startup waits for the correctly painted mode, and keeps the old profile through rename', async t => {
  const run = await launch(); t.after(() => run.cleanup());
  assert.equal(run.app.name, '拉姆');
  assert.equal(run.stats.hardwareAccelerationDisabled,true);
  assert.deepEqual(run.stats.switches,['disable-gpu'],'Modern Windows keeps the GPU service sandbox and its software fallback');
  assert.equal(run.stats.appId,'com.molebaby.ramuhouse');
  assert.equal(path.basename(run.app.userData), 'mole-baby');
  assert.equal(run.window.options.title, '');
  assert.equal(run.window.options.resizable, false);
  let titlePrevented=false;
  run.window.webContents.emit('page-title-updated',{preventDefault(){titlePrevented=true}},'拉姆 · mole-baby');
  assert.equal(titlePrevented,true,'web page titles cannot restore a Windows caption');
  assert.equal(run.window.title,'');
  assert.equal(run.window.options.skipTaskbar, false);
  assert.equal(run.window.options.enableLargerThanScreen, false);
  run.window.emit('ready-to-show');
  assert.equal(run.window.isVisible(), false, 'Electron paint readiness must not flash the large room');
  run.invoke('desktop:set-pet-mode', true);
  assert.equal(run.window.skipTaskbar, true);
  run.send('desktop:ready-to-show', true);
  assert.equal(run.window.isVisible(), true);
  assert.deepEqual(run.window.getBounds(), { x: 1754, y: 792, width: 160, height: 240 });
  assert.equal(run.tray.tooltip, '拉姆 · 等待领养');
  assert.equal(run.tray.image.template, false);
  assert.equal(path.basename(run.tray.image.path), 'tray.png');
});

for(const arch of ['x64','ia32'])test(`legacy ${arch} reports an early renderer crash instead of leaving an invisible application`,async t=>{
 const run=await launch(undefined,false,'win32',{edition:'legacy',arch,dialogAnswers:[2]});t.after(()=>run.cleanup());
 const file=path.join(run.app.userData,'Local Storage','existing-pet');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,'retained pet record');
 assert.equal(run.window.isVisible(),false);
 run.window.webContents.emit('render-process-gone',{}, {reason:'crashed',exitCode:1});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(run.stats.dialogs.length,1,'A native failure prompt must work before the renderer can paint');
 assert.equal(run.stats.dialogs[0].parent,null,'A hidden or crashed renderer must not own the recovery prompt');
 assert.match(run.stats.dialogs[0].options.message,/未能正常打开/);
 const log=fs.readFileSync(path.join(run.app.userData,'logs','startup.log'),'utf8');
 assert.match(log,/renderer-gone/);assert.match(log,/crashed/);
 assert.equal(fs.readFileSync(file,'utf8'),'retained pet record');
 run.tray.emit('click');await new Promise(resolve=>setImmediate(resolve));
 assert.equal(run.stats.dialogs.length,2,'The tray can reopen recovery even before renderer readiness');
});

test('a missing renderer entry opens recovery before the startup timeout',async t=>{
 const run=await launch(undefined,false,'win32',{edition:'legacy',dialogAnswers:[2]});t.after(()=>run.cleanup());
 const report=run.listeners.get('desktop:renderer-entry-failed');
 report({sender:{},senderFrame:{}},'untrusted.js');
 assert.equal(run.stats.dialogs.length,0);
 run.send('desktop:renderer-entry-failed','./assets/missing-update-module.js');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(run.stats.dialogs.length,1);
 const log=fs.readFileSync(path.join(run.app.userData,'logs','startup.log'),'utf8');
 assert.match(log,/renderer-entry-failed.*missing-update-module/);
 assert.doesNotMatch(log,/untrusted\.js/);
 run.send('desktop:ready-to-show',true);
 run.send('desktop:renderer-entry-failed','./assets/late-module.js');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(run.stats.dialogs.length,1);
});

test('a loaded pet can recover from a renderer crash without losing its readiness handshake or tray lifecycle',async t=>{
 const run=await launch(undefined,false,'win32',{edition:'legacy',dialogAnswers:[0]});t.after(()=>run.cleanup());
 run.send('desktop:ready-to-show',true);run.send('desktop:hide-to-tray');
 run.window.webContents.emit('render-process-gone',{}, {reason:'oom',exitCode:134});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(run.stats.reloads,1);
 run.send('desktop:ready-to-show',true);
 assert.equal(run.window.isVisible(),true,'A recovered renderer must be able to reveal its hidden native window again');
 run.send('desktop:hide-to-tray');run.tray.emit('click');
 assert.equal(run.window.isVisible(),true);assert.equal(run.stats.dialogs.length,1);
});

test('existing legacy named profiles are reused without moving or deleting their save', async t => {
  const run = await launch('拉姆陪伴'); t.after(() => run.cleanup());
  assert.equal(path.basename(run.app.userData), '拉姆陪伴');
  assert.equal(fs.existsSync(path.join(run.app.userData, 'Local Storage')), true);
});

test('explicit test/user profiles take priority over migration and leave old data untouched', async t => {
  const run = await launch('mole-baby', true); t.after(() => run.cleanup());
  assert.equal(path.basename(run.app.userData), 'isolated-cli');
  assert.equal(fs.existsSync(path.join(path.dirname(run.app.userData), 'mole-baby', 'Local Storage')), true);
});

test('compact pet close and minimize hide to tray and can restore', async t => {
  const run = await launch(); t.after(() => run.cleanup());
  run.invoke('desktop:set-pet-mode', true); run.send('desktop:ready-to-show', true);
  let prevented = false;
  run.window.emit('close', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true); assert.equal(run.stats.quit, 0);
  assert.equal(run.window.isVisible(), false);
  assert.equal([...run.handles.keys()].some(key=>key.startsWith('companion-')),false);
  assert.equal(fs.existsSync(path.join(run.app.userData, 'window-state.json')), true);
  run.tray.emit('click'); assert.equal(run.window.isVisible(), true);
  run.window.emit('minimize', { preventDefault() {} });
  assert.equal(run.window.isVisible(), false); assert.equal(run.stats.quit, 0);
  run.send('desktop:ready-to-show', false);
  assert.equal(run.window.isVisible(), false, 'abandonment updates must not reopen a hidden adoption window');
  run.tray.emit('double-click');
  assert.equal(run.window.getBounds().width, 1180, 'an unadopted pet restores the full adoption form');
});

test('Windows shortcut reopens a minimized room in place while the app is running', async t => {
  const run = await launch(undefined, false, 'win32'); t.after(() => run.cleanup());
  run.send('desktop:ready-to-show', true);
  const roomBounds = run.window.getBounds();
  run.window.minimize();

  run.app.emit('second-instance');

  assert.equal(run.window.isMinimized(), false);
  assert.equal(run.window.isVisible(), true);
  assert.equal(run.stats.focuses, 1);
  assert.equal(run.invoke('desktop:get-state').petMode, false);
  assert.deepEqual(run.window.getBounds(), roomBounds);
});

test('Windows shortcut leaves a fullscreen room alone and reveals a hidden desktop pet', async t => {
  const run = await launch(undefined, false, 'win32'); t.after(() => run.cleanup());
  run.send('desktop:ready-to-show', true);
  await run.invoke('desktop:set-room-fullscreen', true);

  run.app.emit('second-instance');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(run.invoke('desktop:get-state').roomFullscreen, true);
  assert.equal(run.invoke('desktop:get-state').petMode, false);

  await run.invoke('desktop:set-room-fullscreen', false);
  run.invoke('desktop:set-pet-mode', true);
  run.send('desktop:hide-to-tray');
  assert.equal(run.window.isVisible(), false);
  run.app.emit('second-instance');
  assert.equal(run.window.isVisible(), true);
  assert.equal(run.invoke('desktop:get-state').petMode, true);
});

test('renderer close has no quit authority; only tray exit quits and destroys the tray', async t => {
  const run = await launch(); t.after(() => run.cleanup());
  run.send('desktop:ready-to-show', true);
  assert.equal(run.window.skipTaskbar,false);
  run.send('desktop:minimize');
  assert.equal(run.invoke('desktop:get-state').roomMinimized,true);
  assert.equal(run.window.skipTaskbar,false);
  run.window.restore();
  assert.equal(run.invoke('desktop:get-state').windowVisible,true);
  run.send('desktop:close');
  assert.equal(run.stats.quit, 0);
  assert.equal(run.window.isVisible(), true);
  assert.equal(run.invoke('desktop:get-state').petMode,true);
  assert.equal(run.window.skipTaskbar,true);
  assert.equal(run.handles.has('desktop:quit'), false); assert.equal(run.listeners.has('desktop:quit'), false);
  run.tray.menu.find(item => item.label === '退出拉姆').click();
  assert.equal(run.stats.quit, 1); assert.equal(run.tray.destroyed, true);
});

test('seed/sleep disables autonomous movement while manual dragging remains available', async t => {
  const run = await launch(); t.after(() => run.cleanup());
  run.invoke('desktop:set-pet-mode', true); run.send('desktop:ready-to-show', true);
  const initial = run.window.getBounds();
  run.invoke('desktop:set-pet-can-move', false);
  assert.equal(run.invoke('desktop:start-pet-drag'), true);
  assert.equal(run.invoke('desktop:move-pet', -100, 0), true);
  assert.equal(run.window.getBounds().x, initial.x - 100);
  run.invoke('desktop:end-pet-drag');
  assert.equal(run.invoke('desktop:get-state').edgePose, 'visible', 'a centrally placed seed stays visible');
  assert.equal(run.invoke('desktop:get-state').wandering, false);
  run.invoke('desktop:move-pet', 5000, -300);
  const edgeY=run.window.getBounds().y;
  run.invoke('desktop:end-pet-drag');
  assert.equal(run.invoke('desktop:get-state').edgeSide, 'right');
  assert.equal(run.window.getBounds().y, edgeY, 'seed edge placement preserves the selected vertical position');
  assert.equal(run.invoke('desktop:get-state').wandering, false, 'hiding never enables seed locomotion');
  run.invoke('desktop:reveal-pet');
  run.invoke('desktop:set-pet-can-move', true);
  assert.equal(run.invoke('desktop:get-state').wandering, true, 'waking up restores the existing walk preference');
  assert.equal(run.invoke('desktop:set-interacting', true), true);
  run.invoke('desktop:set-companion-panel', true);
  assert.equal(run.invoke('desktop:get-state').panelGeometry.panelHeight,216);
  assert.equal(run.invoke('desktop:get-state').edgePose, 'visible');
});

test('macOS is menu-bar resident, never flashes before readiness, and uses native editing shortcuts', async t => {
  const run = await launch(undefined, false, 'darwin'); t.after(() => run.cleanup());
  assert.equal(run.stats.dockHidden, true);
  assert.equal(run.window.options.enableLargerThanScreen, true, 'frameless Mac windows must be able to place their transparent top margin beyond the menu bar');
  assert.equal(run.tray.image.template, true, 'AppKit must tint the Mac menu-bar glyph');
  assert.equal(path.basename(run.tray.image.path), 'tray-mac.png');
  assert.deepEqual(run.tray.image.size,{width:20,height:20});
  assert.equal(run.tray.image.representations[0].scaleFactor,2);
  assert.deepEqual(run.tray.image.representations[0].buffer.size,{width:40,height:40});
  assert.ok(run.stats.appMenu.some(item => item.role === 'editMenu'));
  run.app.emit('activate');
  assert.equal(run.window.isVisible(), false, 'early macOS activation cannot flash the room');
  run.invoke('desktop:set-pet-mode', true); run.send('desktop:ready-to-show', true);
  assert.equal(run.window.allSpaces, true);
  assert.equal(run.window.spaceOptions.visibleOnFullScreen, true);
  run.send('desktop:close'); run.tray.emit('click');
  assert.equal(run.window.isVisible(), false, 'opening the status menu must not also restore the window');
  run.tray.menu.find(item => item.label === '显示拉姆').click();
  assert.equal(run.window.isVisible(), true);
  run.invoke('desktop:set-pet-mode', false);
  assert.equal(run.window.allSpaces, false, 'the room stays in its own desktop space');
  run.stats.appMenu[0].submenu.find(item => item.accelerator === 'Command+Q').click();
  assert.equal(run.stats.quit, 1);
});

test('docked pets only peek on hover, wait minutes between automatic peeks and require a drag to release',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1_800_000_000_000});
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-can-move',false);
 run.invoke('desktop:start-pet-drag');run.invoke('desktop:move-pet',5000,-200);run.invoke('desktop:end-pet-drag');
 assert.equal(run.invoke('desktop:get-state').edgePose,'tucking');
 t.mock.timers.tick(1799);assert.equal(run.invoke('desktop:get-state').edgePose,'tucking');
 t.mock.timers.tick(1);assert.equal(run.invoke('desktop:get-state').edgePose,'hidden');
 const due=run.invoke('desktop:get-state').edgeNextPeekAt;assert.ok(due-Date.now()>118000&&due-Date.now()<=300000);
 t.mock.timers.tick(118000);assert.equal(run.invoke('desktop:get-state').edgePose,'hidden');
 t.mock.timers.tick(due-Date.now()+1);assert.equal(run.invoke('desktop:get-state').edgePose,'peek');
 run.invoke('desktop:set-interacting',true);assert.equal(run.invoke('desktop:get-state').edgeSide,'right');run.invoke('desktop:set-interacting',false);
 run.invoke('desktop:set-edge-hovered',true);t.mock.timers.tick(600000);assert.equal(run.invoke('desktop:get-state').edgePose,'peek');assert.equal(run.invoke('desktop:get-state').edgeSide,'right');
 run.invoke('desktop:set-edge-hovered',false);assert.equal(run.invoke('desktop:get-state').edgePose,'hidden');
 run.invoke('desktop:start-pet-drag');run.invoke('desktop:move-pet',-200,0);run.invoke('desktop:end-pet-drag');assert.equal(run.invoke('desktop:get-state').edgeSide,null);
});

test('all four seed docks finish entering, only peek on hover, and release by dragging',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1_800_000_000_000});
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-can-move',false);
 for(const[side,delta,pull]of[['left',[-5000,0],[250,0]],['right',[5000,0],[-250,0]],['top',[0,-5000],[0,250]],['bottom',[0,5000],[0,-250]]]){
   const hidden=require('./desktop-geometry.cjs').edgeOffset(side,'hidden','seed'),peek=require('./desktop-geometry.cjs').edgeOffset(side,'peek','seed');
   run.invoke('desktop:move-pet',900-run.window.getBounds().x,400-run.window.getBounds().y);
   run.invoke('desktop:start-pet-drag');run.invoke('desktop:move-pet',...delta);run.invoke('desktop:set-interacting',true);run.invoke('desktop:end-pet-drag');
   assert.equal(run.invoke('desktop:get-state').edgeSide,side);
   assert.equal(run.invoke('desktop:get-state').edgePose,'tucking');
   assert.deepEqual({...run.invoke('desktop:get-state').edgeOffset},hidden);
   const anchor=run.window.getBounds();
   t.mock.timers.tick(1800);assert.equal(run.invoke('desktop:get-state').edgePose,'hidden');
   run.invoke('desktop:set-edge-hovered',true);
   assert.equal(run.invoke('desktop:get-state').edgePose,'peek');
   assert.deepEqual({...run.invoke('desktop:get-state').edgeOffset},peek);
   assert.deepEqual(run.window.getBounds(),anchor,'hover changes the renderer pose without releasing the native anchor');
   t.mock.timers.tick(600000);assert.equal(run.invoke('desktop:get-state').edgePose,'peek');
   run.invoke('desktop:start-pet-drag',peek);
   assert.equal(run.window.getBounds().x,anchor.x+Math.round(peek.x));assert.equal(run.window.getBounds().y,anchor.y+Math.round(peek.y));
   run.invoke('desktop:move-pet',...pull);run.invoke('desktop:end-pet-drag');
   assert.equal(run.invoke('desktop:get-state').edgeSide,null);assert.equal(run.invoke('desktop:get-state').edgePose,'visible');
   assert.deepEqual({...run.invoke('desktop:get-state').edgeOffset},{x:0,y:0});
   t.mock.timers.tick(500000);assert.equal(run.invoke('desktop:get-state').edgeSide,null,'old peek timers cannot redock a released pet');
 }
});

test('dragging during any entering animation uses the actual painted offset and cancels old timers',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1_800_000_000_000});
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-can-move',false);
 for (const [side,delta,painted,pull] of [
   ['left',[-5000,0],{x:-21,y:0},[200,0]],['right',[5000,0],{x:25,y:0},[-200,0]],
   ['top',[0,-5000],{x:0,y:-17},[0,200]],['bottom',[0,5000],{x:0,y:32},[0,-200]],
 ]) {
   run.invoke('desktop:move-pet',900-run.window.getBounds().x,400-run.window.getBounds().y);
   run.invoke('desktop:start-pet-drag');run.invoke('desktop:move-pet',...delta);run.invoke('desktop:set-interacting',true);run.invoke('desktop:end-pet-drag');
   assert.equal(run.invoke('desktop:get-state').edgeSide,side);assert.equal(run.invoke('desktop:get-state').edgePose,'tucking');
   t.mock.timers.tick(600);const before=run.window.getBounds();
   run.invoke('desktop:start-pet-drag',painted);
   assert.equal(run.window.getBounds().x,before.x+painted.x);assert.equal(run.window.getBounds().y,before.y+painted.y);
   run.invoke('desktop:move-pet',...pull);run.invoke('desktop:end-pet-drag');
   t.mock.timers.tick(2000);assert.equal(run.invoke('desktop:get-state').edgeSide,null);assert.equal(run.invoke('desktop:get-state').edgePose,'visible');
 }
});

test('hover and interaction during entry never restart or strand its finite deadline',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1_800_000_000_000});
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-can-move',false);
 run.invoke('desktop:move-pet',5000,-200);run.invoke('desktop:end-pet-drag');
 t.mock.timers.tick(1000);run.invoke('desktop:set-edge-hovered',true);run.invoke('desktop:set-interacting',true);
 run.invoke('desktop:set-interacting',false);t.mock.timers.tick(799);
 assert.equal(run.invoke('desktop:get-state').edgePose,'tucking');t.mock.timers.tick(1);
 assert.equal(run.invoke('desktop:get-state').edgePose,'peek');assert.equal(run.invoke('desktop:get-state').edgeSide,'right');
 run.invoke('desktop:set-edge-hovered',false);assert.equal(run.invoke('desktop:get-state').edgePose,'hidden');
 assert.ok(run.invoke('desktop:get-state').edgeNextPeekAt>Date.now()+118000);
});

test('invalid painted drag offsets fail before changing bounds or releasing a dock',async t=>{
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-can-move',false);
 run.invoke('desktop:move-pet',5000,-200);run.invoke('desktop:end-pet-drag');const before=run.window.getBounds();
 for(const bad of [null,{},[],{x:NaN,y:0},{x:0,y:Infinity},{x:83,y:0},{x:0,y:-93},{x:'0',y:0}]){
   assert.throws(()=>run.invoke('desktop:start-pet-drag',bad),/finite bounded/);
   assert.deepEqual(run.window.getBounds(),before);assert.equal(run.invoke('desktop:get-state').edgeSide,'right');
 }
 assert.equal(run.invoke('desktop:start-pet-drag'),true,'the original no-argument API remains available');
 run.invoke('desktop:move-pet',-250,0);run.invoke('desktop:end-pet-drag');
});

test('expanded panels and monitor recovery keep content visible after an edge placement',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1_800_000_000_000});
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-can-move',false);
 run.invoke('desktop:move-pet',-5000,-5000);run.invoke('desktop:end-pet-drag');
 run.invoke('desktop:set-companion-panel',true);let bounds=run.window.getBounds();
 const g=run.invoke('desktop:get-state').panelGeometry;assert.ok(bounds.x+g.panelX>=0&&bounds.y+g.panelY>=0&&bounds.x+g.panelX+g.panelWidth<=1920&&bounds.y+g.panelY+g.panelHeight<=1040);
 assert.equal(run.invoke('desktop:get-state').edgeSide,null);assert.equal(run.invoke('desktop:get-state').edgePose,'visible');
 run.invoke('desktop:set-companion-panel',false);run.invoke('desktop:move-pet',5000,5000);run.invoke('desktop:end-pet-drag');
 run.display.workArea={x:-1280,y:-200,width:1280,height:800};run.screen.emit('display-removed');bounds=run.window.getBounds();
 assert.ok(bounds.x+30>=-1280&&bounds.x+130<=0&&bounds.y+71>=-200&&bounds.y+179<=600);
 assert.equal(run.invoke('desktop:get-state').edgeSide,null);assert.deepEqual({...run.invoke('desktop:get-state').edgeOffset},{x:0,y:0});
 t.mock.timers.tick(2000);assert.equal(run.invoke('desktop:get-state').edgeSide,null,'display recovery cancels the old entering timer');
});


test('autonomous movement is larger in both axes but stays around the manually placed pet',async t=>{
 t.mock.timers.enable({apis:['setTimeout','setInterval','Date'],now:1_800_000_000_000});
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-edge-hiding',false);run.invoke('desktop:move-pet',-500,-350);run.invoke('desktop:wander',true);const home=run.window.getBounds(),ys=new Set();
 for(let n=0;n<30;n++){t.mock.timers.tick(20000);t.mock.timers.tick(2500);const p=run.window.getBounds();assert.ok(Math.abs(p.x-home.x)<=150&&Math.abs(p.y-home.y)<=100);ys.add(p.y);}assert.ok(ys.size>2);
});
test('Windows movement never accumulates the outward-rounded native size after a room return',async t=>{
 const run=await launch(undefined,false,'win32',{positionSizeDrift:1});t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-edge-hiding',false);run.invoke('desktop:wander',false);
 run.invoke('desktop:set-pet-mode',false);run.invoke('desktop:set-pet-mode',true);
 const start=run.window.getBounds();
 for(let n=0;n<120;n++){
  run.invoke('desktop:move-pet',n%2?3:-3,n%3?2:-4);
  const bounds=run.window.getBounds();
  assert.equal(bounds.width,160,'moving must preserve the intended logical width');assert.equal(bounds.height,240,'moving must preserve the intended logical height');
 }
 assert.equal(run.window.getBounds().x,start.x);assert.equal(run.window.getBounds().y,start.y);
});
test('opening and closing a small pocket repeatedly preserves every pet placement',async t=>{
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 for(const point of [{x:1754,y:792},{x:730,y:300},{x:-30,y:-71}]){run.window.setBounds({...point,width:160,height:240});for(let i=0;i<20;i++){const state=run.invoke('desktop:set-companion-panel',true),g=state.panelGeometry,b=run.window.getBounds();assert.equal(b.x+g.petX,point.x);assert.equal(b.y+g.petY,point.y);assert.equal(g.panelHeight,216);run.invoke('desktop:set-companion-panel',false);assert.deepEqual(run.window.getBounds(),{...point,width:160,height:240});}}
});
test('desktop chat preserves the painted pet and puts controls beside it when it reaches a screen edge',async t=>{
 const run=await launch();t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 const area=run.display.workArea;
 for(const [placement,point] of Object.entries({
  middle:{x:730,y:300},
  top:{x:-30,y:-71},
  bottom:{x:area.width-130,y:area.height-179},
 })){
  const base={...point,width:160,height:240};
  run.window.setBounds(base);
  const chat=run.invoke('desktop:set-companion-panel',true,'chat');
  const {panelX,panelY,panelWidth,panelHeight,petX,petY,chatReplyX,chatReplyBottom,chatReplyWidth,chatReplyHeight}=chat.panelGeometry;
  const host=run.window.getBounds();
  const input={x:host.x+panelX,y:host.y+panelY,width:panelWidth,height:panelHeight};
  const bubble={x:input.x+chatReplyX,y:input.y+chatReplyBottom-chatReplyHeight,width:chatReplyWidth,height:chatReplyHeight};
  assert.equal(chat.panelLayout,'chat');
  assert.equal(input.width,220);
  assert.equal(input.height,32);
  assert.deepEqual([host.x+petX,host.y+petY],[point.x,point.y]);
  if(placement==='bottom')assert.ok(input.x+input.width<point.x,'the input moves beside the pet at the bottom');
  else assert.equal(input.y+input.height/2,point.y+209,'the input is centered in the original status area');
  if(placement==='top')assert.ok(bubble.x>point.x+base.width,'the reply moves beside the pet at the top');
  else assert.equal(bubble.y+bubble.height,point.y+63,'the reply clears the head');
  for(const box of [input,bubble]){
   assert.ok(box.x>=area.x&&box.x+box.width<=area.x+area.width);
   assert.ok(box.y>=area.y&&box.y+box.height<=area.y+area.height);
  }
  const pocket=run.invoke('desktop:set-companion-panel',true,'compact');
  const compact=run.window.getBounds();
  assert.equal(pocket.panelGeometry.panelHeight,216);
  assert.deepEqual([compact.x+pocket.panelGeometry.petX,compact.y+pocket.panelGeometry.petY],[point.x,point.y]);
  run.invoke('desktop:set-companion-panel',false);
  assert.deepEqual(run.window.getBounds(),base);
  run.invoke('desktop:set-companion-panel',true,'chat');
  run.invoke('desktop:set-companion-panel',false);
  assert.deepEqual(run.window.getBounds(),base);
 }
});
test('a delayed native window move keeps the chat and the pet at their original screen coordinates',async t=>{
 const run=await launch(undefined,false,'win32',{delayedMove:true});t.after(()=>run.cleanup());
 run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 const base=run.window.getBounds();
 const screenPlacement=()=>{
  const {x,y}=run.window.getBounds(),{panelGeometry}=run.invoke('desktop:get-state');
  return {pet:{x:x+panelGeometry.petX,y:y+panelGeometry.petY},input:{x:x+panelGeometry.panelX,y:y+panelGeometry.panelY}};
 };
 run.invoke('desktop:set-companion-panel',true,'chat');
 const immediate=screenPlacement();
 assert.deepEqual(immediate.pet,{x:base.x,y:base.y});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(screenPlacement(),immediate);
 run.invoke('desktop:set-companion-panel',false);
 assert.deepEqual(run.window.getBounds(),base);
});
test('native cursor dragging has no cumulative downward drift, even with clamped Windows frames',async t=>{
 t.mock.timers.enable({apis:['setTimeout','setInterval','Date'],now:1_800_000_000_000});
 const run=await launch(undefined,false,'win32',{clamp:true});t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-edge-hiding',false);run.invoke('desktop:move-pet',-800,-300);
 const logical=()=>{const b=run.window.getBounds(),s=run.invoke('desktop:get-state');return {x:b.x+s.petOffset.x,y:b.y+s.petOffset.y}};
 const start=logical();run.invoke('desktop:prepare-pet-drag');run.invoke('desktop:start-pet-drag');
 for(let i=1;i<=100;i++){run.cursor.y=400-i*2;run.invoke('desktop:drag-pet-to-cursor');t.mock.timers.tick(32);assert.equal(logical().y,start.y-i*2);}
 run.cursor.y=400;run.invoke('desktop:drag-pet-to-cursor');assert.deepEqual(logical(),start);run.invoke('desktop:end-pet-drag');
 run.invoke('desktop:set-edge-hiding',true);
 for(const[side,dx,dy]of[['top',0,-5000],['left',-5000,0],['bottom',0,5000],['right',5000,0]]){run.invoke('desktop:move-pet',800-logical().x,400-logical().y);run.invoke('desktop:move-pet',dx,dy);run.invoke('desktop:end-pet-drag');assert.equal(run.invoke('desktop:get-state').edgeSide,side);t.mock.timers.tick(1800);assert.equal(run.invoke('desktop:get-state').edgePose,'hidden');}
});
test('tray pin and explicit mouse-through survive automatic hit tests and restart storage',async t=>{
 const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 assert.ok(run.tray.menu.some(i=>i.label==='拉姆置顶'));assert.ok(run.tray.menu.some(i=>i.label==='鼠标穿透'));
 run.invoke('desktop:toggle-always-on-top');assert.equal(run.window.isAlwaysOnTop(),false);run.invoke('desktop:set-pet-mode',false);run.invoke('desktop:set-pet-mode',true);assert.equal(run.window.isAlwaysOnTop(),false);
 run.invoke('desktop:set-pet-mode',false);run.tray.menu.find(i=>i.label==='拉姆置顶').click({checked:true});assert.equal(run.tray.menu.find(i=>i.label==='拉姆置顶').checked,true);run.invoke('desktop:set-pet-mode',true);assert.equal(run.window.isAlwaysOnTop(),true);
 run.invoke('desktop:set-mouse-through',true);run.send('desktop:set-mouse-passthrough',false);assert.equal(run.invoke('desktop:get-state').mouseThrough,true);assert.equal(run.invoke('desktop:prepare-pet-drag'),false);run.send('desktop:hide-to-tray');const prefs=JSON.parse(fs.readFileSync(path.join(run.app.userData,'window-state.json')));assert.equal(prefs.mouseThrough,true);assert.equal(prefs.petAlwaysOnTop,true);run.invoke('desktop:set-mouse-through',false);assert.equal(run.invoke('desktop:get-state').mouseThrough,false);
});
test('upgrade removes retired API credentials without registering AI or speech endpoints',async t=>{
 const run=await launch(undefined,false,'win32',{key:true});t.after(()=>run.cleanup());assert.equal(fs.existsSync(path.join(run.app.userData,'companion-ai-key.json')),false);assert.equal([...run.handles.keys()].some(k=>/companion-(ai|speech)/.test(k)),false);
});

test('Windows keeps its frameless resize style stable through room, pocket and pet changes',async t=>{const run=await launch();t.after(()=>run.cleanup());for(let i=0;i<8;i++){run.invoke('desktop:set-pet-mode',true);assert.deepEqual(run.window.minimum,[160,240]);assert.deepEqual(run.window.maximum,[160,240]);run.invoke('desktop:set-companion-panel',true);assert.deepEqual(run.window.maximum,[run.window.bounds.width,run.window.bounds.height]);run.invoke('desktop:set-companion-panel',false);run.invoke('desktop:set-pet-mode',false);assert.deepEqual(run.window.maximum,[0,0]);}assert.deepEqual(run.window.resizeChanges??[],[]);assert.equal(run.window.options.frame,false);assert.equal(run.window.options.thickFrame,false)})

test('every appearance uses its calibrated exposure on four native edge states',async t=>{const run=await launch();t.after(()=>run.cleanup());run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-can-move',false);for(const form of Object.keys(require('./edge-visibility.json').forms)){run.invoke('desktop:set-pet-appearance',form);for(const[side,dx,dy]of[['left',-5000,0],['right',5000,0],['top',0,-5000],['bottom',0,5000]]){run.invoke('desktop:reveal-pet');run.invoke('desktop:move-pet',900-run.window.bounds.x,400-run.window.bounds.y);run.invoke('desktop:start-pet-drag');run.invoke('desktop:move-pet',dx,dy);run.invoke('desktop:end-pet-drag');const state=run.invoke('desktop:get-state');assert.equal(state.edgeSide,side);assert.deepEqual({...state.edgeOffset},require('./desktop-geometry.cjs').edgeOffset(side,'hidden',form));}}assert.throws(()=>run.invoke('desktop:set-pet-appearance','unknown'),/Unknown pet appearance/)})


function consentFixture(){
 let state={status:'available',version:'1.1.0',automaticInstall:true,enabled:true},options;
 const calls={checks:[],downloads:[],installs:[]};
 const api={getState:()=>({...state}),start(){},wake(){},dispose(){},check:async manual=>{calls.checks.push(manual);return true},setEnabled:value=>{state.enabled=value;return{...state}},download:async confirmed=>{calls.downloads.push(confirmed);return true},install:async confirmed=>{calls.installs.push(confirmed);return true}};
 return{calls,factory:config=>{options=config;return api},state:patch=>{state={...state,...patch};options.onChange({...state})},available:()=>options.onAvailable({...state}),ready:()=>options.onReady({...state})};
}

test('actual update IPC and tray actions ask before granting download or install consent',async t=>{
 const updates=consentFixture(),answers=[1,0,1,0];
 const run=await launch(undefined,false,'win32',{updateFactory:updates.factory,dialogAnswers:answers});t.after(()=>run.cleanup());
 assert.equal(await run.invoke('updates:download'),false);assert.deepEqual(updates.calls.downloads,[]);
 assert.match(run.stats.dialogs[0].options.message,/1\.1\.0/);assert.equal(run.stats.dialogs[0].options.defaultId,1);assert.equal(run.stats.dialogs[0].options.cancelId,1);
 assert.equal(run.stats.dialogs[0].parent,null,'a tray-only pet uses a standalone visible native prompt');
 assert.equal(await run.invoke('updates:download'),true);assert.deepEqual(updates.calls.downloads,[true]);assert.deepEqual(updates.calls.installs,[]);
 updates.state({status:'ready'});run.invoke('desktop:set-pet-mode',true);run.send('desktop:ready-to-show',true);
 run.tray.menu.find(item=>item.label==='更新并重启拉姆').click();await new Promise(r=>setImmediate(r));assert.deepEqual(updates.calls.installs,[]);
 run.tray.menu.find(item=>item.label==='更新并重启拉姆').click();await new Promise(r=>setImmediate(r));assert.deepEqual(updates.calls.installs,[true]);
 assert.equal(run.stats.dialogs.at(-1).parent,run.window,'a visible pet owns its native prompt');
});

test('detected and downloaded release callbacks offer one native confirmation per version',async t=>{
 const updates=consentFixture(),answers=[1,1];
 const run=await launch(undefined,false,'win32',{updateFactory:updates.factory,dialogAnswers:answers});t.after(()=>run.cleanup());
 updates.available();updates.available();await new Promise(r=>setImmediate(r));assert.equal(run.stats.dialogs.length,1);assert.deepEqual(updates.calls.downloads,[]);
 updates.available();await new Promise(r=>setImmediate(r));assert.equal(run.stats.dialogs.length,1);
 updates.state({status:'ready'});updates.ready();updates.ready();await new Promise(r=>setImmediate(r));assert.equal(run.stats.dialogs.length,2);assert.deepEqual(updates.calls.installs,[]);
 assert.match(run.stats.dialogs[1].options.detail,/退出时也不会自动安装/);
 run.tray.menu.find(item=>item.label==='退出拉姆').click();assert.equal(run.stats.quit,1);assert.deepEqual(updates.calls.installs,[]);
});

test('the actual install IPC also requires a fresh native answer',async t=>{
 const updates=consentFixture(),answers=[1,0],run=await launch(undefined,false,'win32',{updateFactory:updates.factory,dialogAnswers:answers});t.after(()=>run.cleanup());updates.state({status:'ready'});
 assert.equal(await run.invoke('updates:install'),false);assert.deepEqual(updates.calls.installs,[]);
 assert.equal(await run.invoke('updates:install'),true);assert.deepEqual(updates.calls.installs,[true]);assert.deepEqual(updates.calls.downloads,[]);
});

test('the tray download action cannot bypass the same confirmation as settings',async t=>{
 const updates=consentFixture(),answers=[1,0],run=await launch(undefined,false,'win32',{updateFactory:updates.factory,dialogAnswers:answers});t.after(()=>run.cleanup());
 run.tray.menu.find(item=>item.label==='下载新版本').click();await new Promise(r=>setImmediate(r));assert.deepEqual(updates.calls.downloads,[]);
 run.tray.menu.find(item=>item.label==='下载新版本').click();await new Promise(r=>setImmediate(r));assert.deepEqual(updates.calls.downloads,[true]);assert.deepEqual(updates.calls.installs,[]);
});

test('legacy Windows isolates its Chromium profile and keeps architecture-specific update identity',async t=>{
 for(const arch of ['ia32','x64']){
  const run=await launch('mole-baby',false,'win32',{edition:'legacy',arch});t.after(()=>run.cleanup());
  assert.equal(run.app.name,'拉姆兼容版');assert.equal(path.basename(run.app.userData),'mole-baby-legacy');
  assert.equal(run.stats.hardwareAccelerationDisabled,true);
  assert.deepEqual(run.stats.switches,['disable-gpu','disable-gpu-sandbox']);
  assert.equal(run.window.options.webPreferences.sandbox,true);
  assert.equal(run.window.options.webPreferences.contextIsolation,true);
  assert.equal(run.stats.appId,'com.molebaby.ramuhouse.legacy');
  assert.notEqual(path.basename(run.app.userData),'mole-baby','an older Chromium must not open the modern profile');
 }
});

for(const platform of ['win32','darwin'])test(`${platform}: room resize is persisted, blocked for pet/fullscreen and keeps fixed Windows frame flags`,async t=>{
 const run=await launch(undefined,false,platform);t.after(()=>run.cleanup());run.send('desktop:ready-to-show',true);
 t.mock.timers.enable({apis:['setInterval']});const initial=run.window.getBounds(),cursor={...run.cursor};
 assert.equal(run.invoke('desktop:start-room-resize','se'),true);run.cursor.x+=70;run.cursor.y+=40;t.mock.timers.tick(16);run.invoke('desktop:end-room-resize');
 const resized=run.window.getBounds();assert.equal(resized.width,initial.width+70);assert.equal(resized.height,initial.height+40);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(run.app.userData,'window-state.json'))).normalBounds,resized);
 await run.invoke('desktop:set-pet-mode',true);assert.equal(run.window.getBounds().width,160);assert.equal(run.invoke('desktop:start-room-resize','se'),false);
 await run.invoke('desktop:set-pet-mode',false);assert.deepEqual(run.window.getBounds(),resized);
 await run.invoke('desktop:set-room-fullscreen',true);assert.equal(run.invoke('desktop:start-room-resize','se'),false);await run.invoke('desktop:set-room-fullscreen',false);assert.deepEqual(run.window.getBounds(),resized);
 assert.throws(()=>run.handles.get('desktop:start-room-resize')({sender:{},senderFrame:{}},'se'),/Untrusted/);assert.throws(()=>run.invoke('desktop:adjust-room-size',Infinity,1));
 if(platform==='win32'){assert.deepEqual(run.window.resizeChanges??[],[]);assert.equal(run.window.options.thickFrame,false)}
 Object.assign(run.cursor,cursor);
});

for(const platform of ['win32','darwin'])test(`${platform}: proportional desktop size preserves the pet anchor, panel coordinates and preferences`,async t=>{
 const run=await launch(undefined,false,platform);t.after(()=>run.cleanup());run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-mode',true);run.invoke('desktop:set-edge-hiding',false);
 for(const scale of [.5,1,1.25,2,3]){
  assert.equal(run.invoke('desktop:set-pet-scale',scale),scale);const b=run.window.getBounds();
  assert.equal(b.width,Math.round(160*scale));assert.equal(b.height,Math.round(240*scale));assert.equal(run.window.zoom,scale);
  const state=run.invoke('desktop:set-companion-panel',true),g=state.panelGeometry;
  assert.equal(g.panelWidth,212);assert.equal(g.panelHeight,216);assert.equal(state.petScale,scale);
  assert.ok(Number.isFinite(g.petX)&&Number.isFinite(g.petY));run.invoke('desktop:set-companion-panel',false);
  assert.equal(run.window.getBounds().width,Math.round(160*scale));
  run.invoke('desktop:set-pet-mode',false);assert.equal(run.window.zoom,1);run.invoke('desktop:set-pet-mode',true);assert.equal(run.window.zoom,scale);
  run.send('desktop:hide-to-tray');assert.equal(JSON.parse(fs.readFileSync(path.join(run.app.userData,'window-state.json'))).petScale,scale);run.send('desktop:ready-to-show',true);
 }
 for(const value of [NaN,Infinity,.49,3.01,'2'])assert.throws(()=>run.invoke('desktop:set-pet-scale',value));
 const before=run.window.getBounds();run.invoke('desktop:set-pet-effect-bounds',{x:-20,y:-30,width:200,height:200});assert.throws(()=>run.invoke('desktop:set-pet-scale',1));run.invoke('desktop:set-pet-effect-bounds',null);assert.deepEqual(run.window.getBounds(),before);
});

for(const platform of ['win32','darwin'])test(`${platform}: direct corner resizing previews, cancels and persists without a separate editor`,async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const run=await launch(undefined,false,platform);t.after(()=>run.cleanup());
 run.send('desktop:ready-to-show',true);run.invoke('desktop:set-pet-mode',true);run.invoke('desktop:set-edge-hiding',false);
 run.invoke('desktop:set-mouse-through',true);
 const original=run.window.getBounds();await run.invoke('desktop:open-size-editor');
 assert.equal(run.invoke('desktop:get-state').petResizing,true);
 run.send('desktop:set-mouse-passthrough',true);assert.equal(run.invoke('desktop:get-state').mousePassthrough,false,'Resize retains pointer capture outside the handles');
 assert.equal(run.invoke('desktop:start-pet-resize','se'),true);run.cursor.x+=55;run.cursor.y+=60;t.mock.timers.tick(16);
 assert.equal(run.invoke('desktop:get-state').petScale,1.5);assert.equal(run.window.getBounds().width,240);assert.equal(run.window.zoom,1.5);
 run.invoke('desktop:stop-pet-resize-drag');const paused=run.window.getBounds();run.cursor.x+=100;t.mock.timers.tick(100);assert.deepEqual(run.window.getBounds(),paused);
 run.invoke('desktop:finish-pet-resize',false);assert.equal(run.invoke('desktop:get-state').petScale,1);assert.deepEqual(run.window.getBounds(),original);assert.equal(run.invoke('desktop:get-state').mouseThrough,true,'Explicit passthrough is restored after resizing');
 await run.invoke('desktop:open-size-editor');run.invoke('desktop:start-pet-resize','nw');run.cursor.x-=55;run.cursor.y-=60;t.mock.timers.tick(16);run.invoke('desktop:finish-pet-resize',true);
 assert.equal(run.invoke('desktop:get-state').petScale,1.5);assert.equal(run.invoke('desktop:get-state').petResizing,false);
 assert.equal(JSON.parse(fs.readFileSync(path.join(run.app.userData,'window-state.json'))).petScale,1.5);
 assert.equal(run.invoke('desktop:start-pet-resize','se'),false);
});
