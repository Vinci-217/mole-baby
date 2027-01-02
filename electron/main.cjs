const { app, BrowserWindow, ipcMain, Notification, dialog, screen, Tray, Menu, nativeImage, shell, net, protocol, safeStorage, autoUpdater:nativeAutoUpdater } = require('electron');
const {registerOriginalAssets}=require('./original-assets.cjs');
const {createBookResources,requestBookPack}=require('./book-resources.cjs');
protocol.registerSchemesAsPrivileged([
  {scheme:'ram-original',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}},
  {scheme:'ram-book',privileges:{standard:true,secure:true}},
]);
const fs = require('node:fs');
const {nativePosition,movementProgress}=require('./native-position.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const geometry=require('./desktop-geometry.cjs');
const {canAnimateDesktop}=geometry;
const {resizeScale,resizeAnchor,anchoredPetBounds}=require('./pet-resize.cjs');
let petScale=1,PET_SIZE=geometry.PET_SIZE,PET_PADDING=geometry.PET_PADDING;
const fitPetBounds=(b,a)=>geometry.fitPetBounds(b,a,petScale);
const cornerSide=(b,a)=>geometry.cornerSide(b,a,petScale);
const cornerBounds=(b,a,s)=>geometry.cornerBounds(b,a,s,petScale);
const edgeOffset=(s,p,f)=>geometry.edgeOffset(s,p,f,petScale);
const nearbyWanderTarget=(b,a,h)=>geometry.nearbyWanderTarget(b,a,h,Math.random,petScale);
const compactPanelBounds=(b,a,layout)=>geometry.compactPanelBounds(b,a,petScale,layout);
const effectWindowBounds=(b,a,e,inward=false)=>geometry.effectWindowBounds(b,a,e,petScale,inward);
function applyPetMetrics(scale){petScale=scale;const metrics=geometry.scaledPetMetrics(scale);PET_SIZE=metrics.size;PET_PADDING=metrics.padding;}

const { edgeDelay } = require('./edge-timing.cjs');
const { createMacHelp } = require('./mac-settings.cjs');
const { createTrayIcon } = require('./tray-icon.cjs');
const {trayStatusText}=require('./tray-status.cjs');
const {createRoomFullscreen}=require('./room-fullscreen.cjs');
const {ROOM_MINIMUM,createRoomResizer}=require('./room-resize.cjs');
const {createMessageBoard}=require('./message-board.cjs');
const macHelp=createMacHelp({platform:process.platform,shell,guidePath:path.join(__dirname,'Mac 打开说明.html'),guideDirectory:()=>path.join(app.getPath('userData'),'help')});

const {createUpdates}=require('./updates.cjs');
const {createUpdatePrompts}=require('./update-prompts.cjs');
const {createStartupRecovery}=require('./startup-recovery.cjs');
const applicationMetadata=require('../package.json');
const {windowsRuntime}=require('./windows-runtime.cjs');
const windowsEdition=process.platform==='win32'?windowsRuntime(applicationMetadata,process.arch):null;
const supportsLaunchAtLogin=app.isPackaged&&(windowsEdition!==null||process.platform==='darwin');
// Electron 22 and 37 parse this Windows path as a command line when reading it.
const loginItemOptions=windowsEdition?{path:`"${process.execPath}"`}:{};
// This is a transparent Canvas2D desktop pet. Some Windows GPU/driver paths
// present its alpha surface as an opaque black rectangle even though the DOM
// and BrowserWindow backgrounds are transparent. Select software composition
// before app readiness for BOTH Windows editions; do not disable the software
// rasterizer, which is needed to preserve alpha. Mac/Linux keep their renderer.
if(process.platform==='win32'){
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
  // Keep the software renderer available for the legacy display compositor.
  // Chromium still starts a display/GPU service with acceleration disabled.
  // Its old GPU sandbox crashes on newer Windows virtual display drivers.
  // This switch affects that service only; renderer sandboxing stays enabled.
  if(windowsEdition.edition==='legacy')app.commandLine.appendSwitch('disable-gpu-sandbox');
}
let updates=null,updateRendererBusy=true,updateCheckpoint=null;
const updatePrompts=createUpdatePrompts({getUpdates:()=>updates,showMessageBox:options=>mainWindow&&!mainWindow.isDestroyed()&&mainWindow.isVisible()?dialog.showMessageBox(mainWindow,options):dialog.showMessageBox(options),onError:error=>console.error('Unable to show update confirmation:',error.message)});
const NORMAL_SIZE = { width: 1180, height: 820 };
const NORMAL_MINIMUM = ROOM_MINIMUM;
const DEVELOPMENT_URL = 'http://127.0.0.1:5173';
const INDEX_PATH = path.join(__dirname, '..', 'dist', 'index.html');
const BOOK_PACK_INDEX = path.join(path.dirname(INDEX_PATH), 'book-packs.json');
const deferredBooks = fs.existsSync(BOOK_PACK_INDEX);
let bookResources;

// Keep the complete old Chromium profile (save, memories and encrypted Key)
// when the visible product name changes. Development keeps its existing path.
const originalUserDataPath = app.getPath('userData');
const legacyProfiles = [
  path.join(app.getPath('appData'), 'mole-baby'),
  path.join(app.getPath('appData'), '拉姆陪伴'),
  originalUserDataPath,
];
const explicitProfile = app.commandLine?.getSwitchValue('user-data-dir');
const stableUserDataPath = require('./profile-location.cjs').selectProfile({appData:app.getPath('appData'),original:originalUserDataPath,packaged:app.isPackaged,explicit:explicitProfile,legacyName:windowsEdition?.edition==='legacy'?windowsEdition.userDataName:undefined});
app.setPath('userData', stableUserDataPath);
app.setName(windowsEdition?.productName??'拉姆');
const petStorage=require('./pet-storage.cjs').createPetStorage({directory:stableUserDataPath,profiles:legacyProfiles,version:applicationMetadata.version});
const {createRamChatConnection,requestRamChat}=require('./ram-chat-connection.cjs');
const ramChat=createRamChatConnection({directory:stableUserDataPath,safeStorage,request:(...args)=>requestRamChat(net,...args)});

let mainWindow = null;
let rendererURL = '';
let petMode = false;
let normalBounds = null;
let petBounds = null;
// During play the transparent host covers one work area. The saved pet
// rectangle remains its small logical anchor, never the temporary host.
let desktopGame = null;
let normalAlwaysOnTop = false;
let changingMode = false;
let saveTimer = null;
let wandering = false;
let dragging = false;
let wanderTimer = null;
let movementTimer = null;
let wanderAnchor = null;
let motion = 'idle';
let companionPanel = false;
let panelSide = 'right';
let panelLayout = 'compact';
let panelGeometry = null;
let panelPetAnchor = null;
// Compatibility IPC name: this controls autonomous motion only, never manual dragging.
let petCanMove = true;
let mousePassthrough = false;
let tray = null;
let quitting = false;
let rendererReady = false;
let startupRecovery=null;
let hasPet = false;
let wanderPreference = true;
let edgeHiding = true;
let petDetailsOnHover = false;
let edgeSide = null;
let petAppearance='seed';
let edgePose = 'visible';
let edgeTimer = null;
let edgeTuckUntil = null;
let interacting = false;
let edgeHovered = false;
let edgeNextPeekAt = null;
let draggingFromEdge = false;
let petOffset={x:0,y:0};
let petEffectBounds=null;
let petEffectAnchor=null;
let petArtworkBounds=null,petArtworkAnchor=null,petArtworkResetRequested=false;
let nativePetLimits=null;
let trayTooltip=trayStatusText(null);
let pointerPress=null,cursorDrag=null,dragPoll=null;
let petAlwaysOnTop=true,mouseThrough=false,trayMenuKey='';
const messageBoard=createMessageBoard({ipcMain,BrowserWindow,getMain:()=>mainWindow,isMain:event=>isOurSender(event),preload:path.join(__dirname,'preload.cjs'),indexPath:INDEX_PATH,getURL:()=>process.env.ELECTRON_DEV==='1'?DEVELOPMENT_URL:null});
const roomFullscreen=createRoomFullscreen({platform:process.platform,getWindow:()=>mainWindow,isPetMode:()=>petMode,beforeEnter:()=>rememberBounds(),afterLeave:()=>{
 if(normalBounds&&mainWindow&&!mainWindow.isDestroyed()&&!petMode)mainWindow.setBounds(clampBounds(normalBounds,NORMAL_SIZE));
},onChange:()=>{publishState();scheduleSave()}});
const roomResizer=createRoomResizer({getWindow:()=>mainWindow,screen,canResize:()=>Boolean(mainWindow&&!mainWindow.isDestroyed()&&mainWindow.isVisible()&&!mainWindow.isMinimized()&&hasPet&&!petMode&&!changingMode&&!roomFullscreen.isFullscreen()&&!roomFullscreen.isChanging()),onResize:()=>scheduleSave(),onEnd:()=>saveWindowState()});

function getDesktopState() {
  const petWorkArea=petMode&&mainWindow&&!mainWindow.isDestroyed()?screen.getDisplayMatching(currentPetBounds()).workArea:null;
  return {
    petMode,
    desktopGame: desktopGame?.mode ?? null,
    roomFullscreen:Boolean(mainWindow&&!mainWindow.isDestroyed()&&roomFullscreen.isFullscreen()),
    windowVisible: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()),
    roomMinimized: Boolean(!petMode && mainWindow && !mainWindow.isDestroyed() && mainWindow.isMinimized()),
    petScale,petResizing,petWorkArea,petOffset:{x:petOffset.x/petScale,y:petOffset.y/petScale},mouseThrough,mousePassthrough,effectExpanded:Boolean(petEffectBounds),trayTooltip,
    ...(dragging?{dragPoint:{...screen.getCursorScreenPoint(),at:Date.now()}}:{}),
    alwaysOnTop: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isAlwaysOnTop()),
    wandering,
    motion,
    companionPanel,
    panelSide,
    panelLayout,
    panelGeometry:panelGeometry?Object.fromEntries(Object.entries(panelGeometry).map(([key,value])=>[key,key==='scale'?1:value/petScale])):null,
    edgeSide,
    edgePose,
    edgeOffset: geometry.edgeOffset(edgeSide, edgePose,petAppearance),
    edgeHiding,
    petDetailsOnHover,
    edgeNextPeekAt,
  };
}

function publishState(includePetMode = false) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const state = getDesktopState();
  const contents = mainWindow.webContents;
  // Keep the Windows desktop pet drawing while other apps hold focus. Hidden
  // tray windows and the ordinary room use Chromium's regular throttling.
  if (windowsEdition) {
    const throttle = !state.petMode || !state.windowVisible;
    if (contents.getBackgroundThrottling() !== throttle) contents.setBackgroundThrottling(throttle);
  }
  contents.send('desktop:state-changed', state);
  if (includePetMode) mainWindow.webContents.send('desktop:pet-mode-changed', petMode);
  refreshTrayMenu();
}

function stopMovement() {
  clearTimeout(wanderTimer);
  clearInterval(movementTimer);
  wanderTimer = null;
  movementTimer = null;
  changeMotion('idle');
}

function changeMotion(next) {
  if (next === motion) return;
  motion = next;
  publishState();
}

function canWander() {
  return !petResizing && !petEffectBounds && canMoveOnDesktop() && wandering && edgeSide === null;
}

function canMoveOnDesktop() {
  return Boolean(!desktopGame && !petResizing && mainWindow && !mainWindow.isDestroyed() && canAnimateDesktop({
    visible: mainWindow.isVisible() && !mainWindow.isMinimized(), petMode,
    petCanMove, panel: companionPanel, dragging, interacting,
  }));
}

function canHideAtEdge() {
  return Boolean(!desktopGame && mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()
    && !mainWindow.isMinimized() && !petResizing && petMode && hasPet && !companionPanel && !petEffectBounds && !dragging && !interacting);
}

function revealPet() {
  clearTimeout(edgeTimer);
  edgeTimer = null;
  edgeTuckUntil = null;
  edgeHovered = false;edgeNextPeekAt=null;
  const changed = edgePose !== 'visible' || edgeSide !== null;
  edgePose = 'visible';
  edgeSide = null;
  if (changed) publishState();
  return getDesktopState();
}

function schedulePeek() {
  clearTimeout(edgeTimer);
  edgeTimer = null;
  edgeNextPeekAt=null;
  if (!edgeSide || !edgeHiding) return;
  // Hovering or briefly interacting must never restart or strand the enter pose.
  if (edgePose === 'tucking') {
    edgeTimer = setTimeout(() => {
      edgeTimer = null;
      if (!edgeSide || !edgeHiding || edgePose !== 'tucking') return;
      edgeTuckUntil = null;
      edgePose = edgeHovered ? 'peek' : 'hidden';
      schedulePeek();
      publishState();
    }, Math.max(0, (edgeTuckUntil ?? Date.now()) - Date.now()));
    return;
  }
  if (!edgeSide || !edgeHiding || edgeHovered || !canHideAtEdge()) return;
  const delay=edgeDelay(edgePose);
  if(edgePose==='hidden')edgeNextPeekAt=Date.now()+delay;
  edgeTimer = setTimeout(() => {
    edgeTimer = null;
    edgeNextPeekAt=null;
    if (!edgeSide || !edgeHiding || edgeHovered || !canHideAtEdge()) return;
    edgePose = edgePose === 'hidden' ? 'peek' : 'hidden';
    schedulePeek();
    publishState();
  }, delay);
}

function changeEdgeHovered(hovered) {
  if(typeof hovered!=='boolean')throw new TypeError('Edge hover must be a boolean');
  if(!edgeSide||!edgeHiding||!petMode||dragging||hovered===edgeHovered)return getDesktopState();
  edgeHovered=hovered;
  if (edgePose === 'tucking') return getDesktopState();
  clearTimeout(edgeTimer);edgeTimer=null;edgeNextPeekAt=null;
  edgePose=hovered?'peek':'hidden';
  if(!hovered)schedulePeek();
  publishState();
  return getDesktopState();
}

function tuckIntoCorner() {
  if (!edgeHiding || !canHideAtEdge()) return false;
  const bounds = currentPetBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  const side = cornerSide(bounds, area);
  if (!side) return false;
  stopMovement();
  const target = cornerBounds(bounds, area, side);
  placePetAt(target);
  edgeSide = side;
  edgePose = 'tucking';
  edgeTuckUntil = Date.now() + edgeDelay('tucking');
  publishState();
  scheduleSave();
  schedulePeek();
  return true;
}

function changeEdgeHiding(enabled) {
  if (typeof enabled !== 'boolean') throw new TypeError('Edge hiding must be a boolean');
  edgeHiding = enabled;
  if (!enabled) { revealPet(); scheduleWander(); }
  scheduleSave();
  publishState();
  return edgeHiding;
}

function changeInteracting(enabled) {
  if (typeof enabled !== 'boolean') throw new TypeError('Interaction state must be a boolean');
  if (enabled === interacting) return interacting;
  interacting = enabled;
  if (enabled) { stopMovement(); if(!edgeSide)revealPet(); }
  // Ending a performance or hover is independent of a drag release at the edge.
  else if(edgeSide)schedulePeek();else scheduleWander();
  return interacting;
}

function walkToCorner() {
  if (!canHideAtEdge()) return;
  revealPet();
  stopMovement();
  const start = currentPetBounds();
  const area = screen.getDisplayMatching(start).workArea;
  const side = 'right';
  const target = cornerBounds(start, area, side);
  const distance = Math.hypot(target.x - start.x, target.y - start.y);
  if (distance < 2) { tuckIntoCorner(); return; }
  const startedAt = Date.now();
  const duration = petCanMove ? Math.max(1600, Math.min(12000, distance / 85 * 1000)) : 850;
  changeMotion(target.x < start.x ? 'left' : 'right');
  movementTimer = setInterval(() => {
    if (!canHideAtEdge()) { stopMovement(); return; }
    const progress = movementProgress(startedAt,duration);
    if(progress===null){stopMovement();scheduleWander();return;}
    const eased = progress * progress * (3 - 2 * progress);
    placePetAt({...PET_SIZE,x:Math.round(start.x+(target.x-start.x)*eased),y:Math.round(start.y+(target.y-start.y)*eased)});
    if (progress === 1) { stopMovement(); tuckIntoCorner(); }
  }, 33);
}

function scheduleWander() {
  clearTimeout(wanderTimer);
  wanderTimer = null;
  if (!canWander() || movementTimer) return;
  wanderTimer = setTimeout(walkAlongDesktop, 12000 + Math.random() * 6000);
}

function walkAlongDesktop() {
  wanderTimer = null;
  if (!canWander()) return;
  const start = currentPetBounds();
  const area = screen.getDisplayMatching(start).workArea;
  if (!wanderAnchor) wanderAnchor = { ...start };
  const target = nearbyWanderTarget(start, area, wanderAnchor);
  const travel = Math.hypot(target.x - start.x, target.y - start.y);
  if (travel < 1) { scheduleWander(); return; }

  // Preserve the chosen height and ease only a short distance nearby.
  const duration = 1000 + travel * 15;
  const startedAt = Date.now();
  changeMotion(target.x < start.x ? 'left' : 'right');
  movementTimer = setInterval(() => {
    if (!canWander()) { stopMovement(); return; }
    const progress = movementProgress(startedAt,duration);
    if(progress===null){stopMovement();scheduleWander();return;}
    const eased = progress * progress * (3 - 2 * progress);
    const x = Math.round(start.x + (target.x - start.x) * eased);
    const y = Math.round(start.y + (target.y - start.y) * eased);
    const current = currentPetBounds();
    if (x !== current.x || y !== current.y) placePetAt({...PET_SIZE,x,y});
    if (progress === 1) {
      clearInterval(movementTimer);
      movementTimer = null;
      changeMotion('idle');
      scheduleSave();
      scheduleWander();
    }
  }, 33);
}

/** Keep a virtual pet anchor even if Windows clamps the transparent frame.
 * The renderer offsets the body by the actual OS displacement, so every edge
 * remains reachable without asking the OS to put a window above its bounds. */
function artworkWindowBounds(base){
 if(!petArtworkBounds||petResizing)return base;
 const physical=Object.fromEntries(Object.entries(petArtworkBounds).map(([key,value])=>[key,value*petScale]));
 return effectWindowBounds(base,screen.getDisplayMatching(base).workArea,physical,!edgeSide);
}
function placePetAt(target,force=false){
  if(desktopGame||!mainWindow||mainWindow.isDestroyed()||quitting)return;
  const point=nativePosition(target);
  if(!point){stopMovement();scheduleWander();return;}
  target={...target,...point};
  const previous=currentPetBounds();if(!force&&!companionPanel&&previous.x===Math.round(target.x)&&previous.y===Math.round(target.y))return;
  changingMode=true;
  const x=Math.round(target.x),y=Math.round(target.y);
  // setPosition reads the current native rectangle back before moving. On
  // fractional Windows DPI that enclosing rectangle rounds outwards, so every
  // drag/walking frame can enlarge a fixed transparent window by another pixel.
  // Keep the intended logical size instead of feeding rounded OS sizes back in.
  try{
    // Use one rectangle conversion on every platform. macOS setPosition can
    // reject a numeric argument after wake/display changes; setBounds also
    // preserves the fixed logical pet size and canonical integer coordinates.
    const frameBounds=artworkWindowBounds({...PET_SIZE,x,y});
    if(process.platform==='win32'&&(nativePetLimits?.width!==frameBounds.width||nativePetLimits?.height!==frameBounds.height))applyMinimum(frameBounds,true);
    mainWindow.setBounds(frameBounds,false);
  }catch(error){
    // A monitor/window may change while a movement timer is queued. Preserve
    // the last valid anchor and stop this walk instead of throwing in a timer.
    stopMovement();console.error('Unable to move pet window:',error);return;
  }finally{changingMode=false;}
  const actual=mainWindow.getBounds(),previousOffset=petOffset;petOffset={x:target.x-actual.x,y:target.y-actual.y};
  if(petArtworkBounds)petArtworkAnchor={x:target.x,y:target.y};
  petBounds={...PET_SIZE,x:target.x,y:target.y};
  if(previousOffset.x!==petOffset.x||previousOffset.y!==petOffset.y||screen.getDisplayMatching(previous).id!==screen.getDisplayMatching(petBounds).id)publishState();
  return true;
}

// Called by the same trusted renderer that owns the pet. There is no global
// mouse or keyboard hook. The renderer handles target clicks and Escape.
function startDesktopGame(mode){
  if(!['walk','bubbles','butterfly'].includes(mode))throw new TypeError('Unknown desktop game');
  if(desktopGame||!petMode||!hasPet||!rendererReady||changingMode||quitting||dragging||
    petResizing||petEffectBounds||mouseThrough||!mainWindow||mainWindow.isDestroyed()||
    !mainWindow.isVisible()||mainWindow.isMinimized())return null;
  const anchor=currentPetBounds();
  const area={...screen.getDisplayMatching(anchor).workArea};
  if(!validBounds(area))return null;
  stopMovement();
  revealPet();
  pointerPress=null;
  companionPanel=false;panelLayout='compact';panelGeometry=null;panelPetAnchor=null;
  desktopGame={mode,anchor,area};
  changingMode=true;
  try{
    // The butterfly is a short, noninteractive performance. Reserve only
    // the flight path near the pet and leave other applications clickable.
    const animation=mode==='butterfly';
    const bounds=animation?effectWindowBounds(anchor,area,{
      x:-240*petScale,y:-150*petScale,width:640*petScale,height:430*petScale
    },true):area;
    changeMousePassthrough(false);
    applyMinimum(bounds,true);
    mainWindow.setBounds(bounds,false);
    const actual=mainWindow.getBounds();
    petOffset={x:anchor.x-actual.x,y:anchor.y-actual.y};
    if(!animation)mainWindow.focus();
  }catch(error){
    console.warn('Unable to open desktop game:',error.message);
    endDesktopGame();
    return null;
  }finally{changingMode=false;}
  if(!desktopGame)return null;
  publishState();
  return {x:petOffset.x/petScale,y:petOffset.y/petScale};
}

function endDesktopGame(position){
  if(!desktopGame)return;
  const {anchor,area,mode}=desktopGame;
  desktopGame=null;
  if(!mainWindow||mainWindow.isDestroyed()||quitting)return;
  // The host and anchors are in display DIPs. The renderer supplies CSS
  // coordinates relative to the game, so convert them exactly once.
  const origin=mainWindow.getBounds();
  const target=mode!=='butterfly'&&nativePosition(position)
    ?fitPetBounds({x:origin.x+position.x*petScale,y:origin.y+position.y*petScale},area)
    :clampBounds(anchor,PET_SIZE);
  // Never leave a full-screen input surface behind if a display disappears
  // during the first setBounds call. Retry against the surviving display.
  if(!placePetAt(target,true)&&!placePetAt(clampBounds(anchor,PET_SIZE),true)){
    mainWindow.hide();
  }
  wanderAnchor={...currentPetBounds()};
  changeMousePassthrough(false);
  publishState();
  scheduleSave();
  scheduleWander();
}

function preparePetDrag(){
  if(desktopGame||!petMode||mouseThrough||petEffectBounds)return false;
  pointerPress={point:screen.getCursorScreenPoint(),base:currentPetBounds()};return true;
}
function startPetDrag(paintedOffset){
  if(paintedOffset!==undefined&&(!paintedOffset||Array.isArray(paintedOffset)||typeof paintedOffset.x!=='number'||typeof paintedOffset.y!=='number'||!Number.isFinite(paintedOffset.x)||!Number.isFinite(paintedOffset.y)||Math.abs(paintedOffset.x)>82||Math.abs(paintedOffset.y)>92))throw new TypeError('Painted pet offset must be a finite bounded screen-coordinate vector');
  if(desktopGame||!petMode||mouseThrough||petEffectBounds)return false;
  const offset=paintedOffset?{x:paintedOffset.x*petScale,y:paintedOffset.y*petScale}:(edgeSide?edgeOffset(edgeSide,edgePose,petAppearance):{x:0,y:0});draggingFromEdge=Boolean(edgeSide)||Boolean(offset.x||offset.y);
  if(companionPanel)changeCompanionPanel(false);
  const base=currentPetBounds();revealPet();dragging=true;stopMovement();
  const painted={...base,x:base.x+Math.round(offset.x),y:base.y+Math.round(offset.y)};placePetAt(painted);
  if(pointerPress){cursorDrag={point:pointerPress.point,base:painted};clearInterval(dragPoll);dragPoll=setInterval(dragPetToCursor,16);dragPetToCursor();}
  publishState();
  return true;
}
function dragPetToCursor(){
  if(!dragging||!cursorDrag||!mainWindow||mainWindow.isDestroyed())return false;
  const point=screen.getCursorScreenPoint(),desired={...PET_SIZE,x:cursorDrag.base.x+point.x-cursorDrag.point.x,y:cursorDrag.base.y+point.y-cursorDrag.point.y};
  const area=screen.getDisplayNearestPoint?screen.getDisplayNearestPoint(point).workArea:screen.getDisplayMatching(desired).workArea;
  const target=fitPetBounds(desired,area);
  if(draggingFromEdge){target.x=Math.max(area.x-PET_PADDING.left-82*petScale,Math.min(area.x+area.width-PET_SIZE.width+PET_PADDING.right+82*petScale,desired.x));target.y=Math.max(area.y-PET_PADDING.top-92*petScale,Math.min(area.y+area.height-PET_SIZE.height+PET_PADDING.bottom+92*petScale,desired.y));}
  placePetAt(target);return true;
}
function endPetDrag(){
  if(desktopGame)return false;
  const clickOnly=pointerPress&&!dragging;
  dragPetToCursor();clearInterval(dragPoll);dragPoll=null;pointerPress=null;cursorDrag=null;
  if(clickOnly)return true;
  dragging=false;
  if(petMode&&!companionPanel)placePetAt(clampBounds(currentPetBounds(),PET_SIZE));
  draggingFromEdge=false;interacting=false;wanderAnchor={...currentPetBounds()};scheduleSave();
  if(!tuckIntoCorner()){publishState();scheduleWander();}
  return true;
}

function movePet(dx, dy) {
  if (typeof dx !== 'number' || typeof dy !== 'number'
    || !Number.isFinite(dx) || !Number.isFinite(dy)
    || Math.abs(dx) > 10000 || Math.abs(dy) > 10000) {
    throw new TypeError('Pet movement must use finite screen-coordinate deltas');
  }
  if (desktopGame || !petMode || petEffectBounds) return false;
  revealPet();
  if (companionPanel) changeCompanionPanel(false);
  stopMovement();
  const current = currentPetBounds();
  const desired={...current,x:current.x+Math.round(dx),y:current.y+Math.round(dy)};
  const target = clampBounds(desired, PET_SIZE);
  if(dragging&&draggingFromEdge){
    const area=screen.getDisplayMatching(current).workArea;
    // Keep the painted body under the pointer while pulling it out of any edge.
    target.x=Math.max(area.x-PET_PADDING.left-82*petScale,Math.min(area.x+area.width-PET_SIZE.width+PET_PADDING.right+82*petScale,desired.x));
    target.y=Math.max(area.y-PET_PADDING.top-92*petScale,Math.min(area.y+area.height-PET_SIZE.height+PET_PADDING.bottom+92*petScale,desired.y));
  }
  placePetAt(target);
  wanderAnchor = { ...target };
  scheduleSave();
  // movePet also works without explicit drag lifecycle calls: movement delays
  // the next walk. start/end keep wandering paused during a stationary hold.
  if (!dragging) scheduleWander();
  return true;
}

function changeWandering(enabled) {
  if (typeof enabled !== 'boolean') throw new TypeError('Wandering must be a boolean');
  wanderPreference = enabled;
  wandering = wanderPreference && petCanMove;
  if (enabled) revealPet();
  stopMovement();
  scheduleWander();
  publishState();
  scheduleSave();
  return wandering;
}

function changePetCanMove(enabled) {
  if (typeof enabled !== 'boolean') throw new TypeError('Pet mobility must be a boolean');
  if (petCanMove === enabled) return petCanMove;
  petCanMove = enabled;
  if (!enabled) { stopMovement(); }
  wandering = wanderPreference && enabled;
  stopMovement();
  scheduleWander();
  publishState();
  return petCanMove;
}

function changeMousePassthrough(ignore) {
  if (typeof ignore !== 'boolean') throw new TypeError('Mouse passthrough must be a boolean');
  const enabled = petMode && !petResizing && (desktopGame ? desktopGame.mode==='butterfly' : mouseThrough||ignore);
  if (enabled === mousePassthrough) return;
  // Forward mouse movement so the renderer can make the pet interactive again
  // when the cursor returns from transparent pixels. X11 forwarding differs
  // across window managers, so cloud/Linux previews keep ordinary hit testing.
  if (process.platform === 'win32' || process.platform === 'darwin') {
    mainWindow.setIgnoreMouseEvents(enabled, { forward: true });
    mousePassthrough = enabled;
  }
}

function changeAlwaysOnTop(enabled,petOnly=false){
 if(typeof enabled!=='boolean')throw new TypeError('Always-on-top must be a boolean');
 if(petMode||petOnly)petAlwaysOnTop=enabled;else normalAlwaysOnTop=enabled;
 if(!petOnly||petMode)mainWindow.setAlwaysOnTop(enabled,'floating');refreshTrayMenu();scheduleSave();publishState();return enabled;
}
function changeMouseThrough(enabled){
 if(typeof enabled!=='boolean')throw new TypeError('Mouse through must be a boolean');
 if(enabled)endDesktopGame();
 mouseThrough=enabled;
 if(enabled&&companionPanel)changeCompanionPanel(false);
 if(enabled){clearInterval(dragPoll);dragPoll=null;cursorDrag=null;pointerPress=null;dragging=false;interacting=false;stopMovement();}
 changeMousePassthrough(false);refreshTrayMenu();scheduleSave();publishState();return enabled;
}
function changePetDetailsOnHover(enabled){
 if(typeof enabled!=='boolean')throw new TypeError('Pet details on hover must be a boolean');
 petDetailsOnHover=enabled;saveWindowState();publishState();
}
function currentPetBounds(){
 if(desktopGame)return {...desktopGame.anchor};
 if(petMode&&petEffectBounds&&petEffectAnchor)return {...PET_SIZE,...petEffectAnchor};
 if(petMode&&companionPanel&&panelPetAnchor)return {...PET_SIZE,...panelPetAnchor};
 if(petMode&&petArtworkBounds&&petArtworkAnchor&&!companionPanel)return {...PET_SIZE,...petArtworkAnchor};
 const b=mainWindow.getBounds();return {...PET_SIZE,x:b.x+petOffset.x,y:b.y+petOffset.y};
}
function alignCompanionPanel(actual){
 if(!panelPetAnchor||!panelGeometry)return false;
 const petX=panelPetAnchor.x-actual.x,petY=panelPetAnchor.y-actual.y;
 const dx=petX-panelGeometry.petX,dy=petY-panelGeometry.petY;
 if(!dx&&!dy)return false;
 panelGeometry={...panelGeometry,petX,petY,panelX:panelGeometry.panelX+dx,panelY:panelGeometry.panelY+dy};
 return true;
}
/** Old Windows can deliver its final placement after setBounds returns. Keep
 * the pet and its controls anchored when the window manager settles. */
function syncPetWindowAnchor(){
 if(changingMode||!petMode||!mainWindow||mainWindow.isDestroyed())return;
 if(companionPanel){
  if(alignCompanionPanel(mainWindow.getBounds()))publishState();
  return;
 }
 const anchor=desktopGame?.anchor??(petEffectBounds?petEffectAnchor:petArtworkBounds?petArtworkAnchor:null);
 if(!anchor)return;
 const actual=mainWindow.getBounds(),next={x:anchor.x-actual.x,y:anchor.y-actual.y};
 if(next.x===petOffset.x&&next.y===petOffset.y)return;
 petOffset=next;publishState();
}
function changePetEffectBounds(effect){
 if(effect!==null&&(!effect||Array.isArray(effect)||['x','y','width','height'].some(key=>typeof effect[key]!=='number'||!Number.isFinite(effect[key]))||Math.abs(effect.x)>4096||Math.abs(effect.y)>4096||effect.width<=0||effect.height<=0||effect.width>4096||effect.height>4096))throw new TypeError('Invalid pet effect bounds');
 if(desktopGame||!petMode||JSON.stringify(effect)===JSON.stringify(petEffectBounds))return getDesktopState();
 if(effect&&companionPanel)changeCompanionPanel(false);
 stopMovement();
 if(effect)revealPet();
 const base=currentPetBounds();
 const physicalEffect=effect?Object.fromEntries(Object.entries(effect).map(([key,value])=>[key,value*petScale])):null;
 const target=effect?effectWindowBounds(base,screen.getDisplayMatching(base).workArea,physicalEffect,true):artworkWindowBounds(clampBounds(base,PET_SIZE));
 petEffectBounds=effect?{x:effect.x,y:effect.y,width:effect.width,height:effect.height}:null;
 petEffectAnchor=effect?{x:base.x,y:base.y}:null;
 if(petArtworkBounds)petArtworkAnchor={x:base.x,y:base.y};
 changingMode=true;
 if(process.platform==='win32')applyMinimum(target,true);
 mainWindow.setBounds(target);
 const actual=mainWindow.getBounds();petOffset={x:base.x-actual.x,y:base.y-actual.y};
 changingMode=false;
 changeMousePassthrough(Boolean(effect));
 publishState();scheduleSave();scheduleWander();
 return getDesktopState();
}
/** Clothes expand only the drawing surface. Dragging, wandering, hit testing
 * and the saved logical pet anchor keep their normal behaviour. */
function changePetArtworkBounds(bounds){
 if(bounds!==null&&(!bounds||Array.isArray(bounds)||['x','y','width','height'].some(key=>typeof bounds[key]!=='number'||!Number.isFinite(bounds[key]))||Math.abs(bounds.x)>4096||Math.abs(bounds.y)>4096||bounds.width<=0||bounds.height<=0||bounds.width>4096||bounds.height>4096))throw new TypeError('Invalid pet artwork bounds');
 if(desktopGame)return getDesktopState();
 if(bounds===null)petArtworkResetRequested=true;else petArtworkResetRequested=false;
 if(JSON.stringify(bounds)===JSON.stringify(petArtworkBounds))return getDesktopState();
 const base=petMode?currentPetBounds():null;
 petArtworkBounds=bounds?{x:bounds.x,y:bounds.y,width:bounds.width,height:bounds.height}:null;
 petArtworkAnchor=bounds&&base?{x:base.x,y:base.y}:null;
 if(base&&!petEffectBounds&&!companionPanel)placePetAt(base,true);
 publishState();return getDesktopState();
}
function companionBounds(base){
 const result=compactPanelBounds(base,screen.getDisplayMatching(base).workArea,panelLayout),old=result.bounds;
 const art=artworkWindowBounds(base);
 const x=Math.min(old.x,art.x),y=Math.min(old.y,art.y);
 result.bounds={x,y,width:Math.max(old.x+old.width,art.x+art.width)-x,height:Math.max(old.y+old.height,art.y+art.height)-y};
 for(const key of ['petX','panelX'])result.geometry[key]+=old.x-x;
 for(const key of ['petY','panelY'])result.geometry[key]+=old.y-y;
 panelSide=result.panelSide;panelGeometry=result.geometry;panelPetAnchor={x:base.x,y:base.y};
 return result.bounds;
}
function changeCompanionPanel(open, layout = 'compact') {
  if (typeof open !== 'boolean') throw new TypeError('Companion panel visibility must be a boolean');
  if (!['compact', 'classic', 'profile','chat'].includes(layout)) throw new TypeError('Unknown companion layout');
  const nextLayout = open && layout === 'chat' ? 'chat' : 'compact';
  if (desktopGame || !petMode || (open === companionPanel && nextLayout === panelLayout)) return getDesktopState();
  if (open) { changePetEffectBounds(null);revealPet(); }
  stopMovement();
  const base = currentPetBounds();
  panelLayout = nextLayout;
  const target = open ? companionBounds(base) : artworkWindowBounds(clampBounds(base, PET_SIZE));
  if (!open) { panelGeometry = null; panelPetAnchor = null; }
  changingMode = true;
  companionPanel = open;
  if(!open&&petArtworkBounds)petArtworkAnchor={x:base.x,y:base.y};
  if(process.platform==='win32')applyMinimum(target,petMode);
  mainWindow.setBounds(target);
  const actual=mainWindow.getBounds();
  if(open){alignCompanionPanel(actual);}
  else petOffset={x:base.x-actual.x,y:base.y-actual.y};
  changingMode = false;
  rememberBounds();
  publishState();
  scheduleSave();
  scheduleWander();
  return getDesktopState();
}

function changePetScale(scale,anchor=null){
 if(typeof scale!=='number'||!Number.isFinite(scale)||scale<.5||scale>3)throw new TypeError('拉姆大小须在 0.5 到 3 倍之间');
 if(desktopGame||petEffectBounds||dragging)throw new Error('请等当前动作结束后再调整大小');
 const base=petMode?currentPetBounds():petBounds,oldSize=PET_SIZE,open=companionPanel,layout=panelLayout;
 if(open)changeCompanionPanel(false);
 stopMovement();revealPet();applyPetMetrics(Math.round(scale*100)/100);
 if(base)petBounds=fitPetBounds(anchor?anchoredPetBounds(anchor,petScale,PET_SIZE):{x:base.x+(oldSize.width-PET_SIZE.width)/2,y:base.y+oldSize.height-PET_SIZE.height},screen.getDisplayMatching(base).workArea);
 if(petMode){
  const baseTarget=clampBounds(petBounds,PET_SIZE),target=artworkWindowBounds(baseTarget);changingMode=true;
  try{applyMinimum(target,true);mainWindow.setBounds({...target,...nativePosition(target)});mainWindow.webContents.setZoomFactor?.(petScale);const actual=mainWindow.getBounds();petOffset={x:baseTarget.x-actual.x,y:baseTarget.y-actual.y};if(petArtworkBounds)petArtworkAnchor={x:baseTarget.x,y:baseTarget.y};}finally{changingMode=false;}
  if(open)changeCompanionPanel(true,layout);
 }
 wanderAnchor=null;if(!petResizing)saveWindowState();publishState();if(!petResizing)scheduleWander();return petScale;
}
let petResizing=false,petResizeTimer=null,petResizeOriginal=null;
async function openSizeEditor(){
 if(!mainWindow||mainWindow.isDestroyed()||quitting||!hasPet)return false;
 endDesktopGame();
 if(petEffectBounds||dragging)return false;
 if(!petMode)await changePetMode(true);
 changeCompanionPanel(false);revealPet();stopMovement();
 if(!petResizing)petResizeOriginal={scale:petScale,bounds:{...currentPetBounds()},mouseThrough};
 petResizing=true;placePetAt(currentPetBounds(),true);mouseThrough=false;changeMousePassthrough(false);mainWindow.setIgnoreMouseEvents(false);publishState();return true;
}
function stopPetResizeDrag(){clearInterval(petResizeTimer);petResizeTimer=null;}
function startPetResize(corner){
 if(!petResizing||!mainWindow||mainWindow.isDestroyed())return false;
 stopPetResizeDrag();const start=screen.getCursorScreenPoint(),scale=petScale,anchor=resizeAnchor(currentPetBounds(),scale,corner);
 petResizeTimer=setInterval(()=>{
  if(!mainWindow||mainWindow.isDestroyed()||!petMode){stopPetResizeDrag();return}
  const cursor=screen.getCursorScreenPoint();
  try{changePetScale(resizeScale(scale,corner,cursor.x-start.x,cursor.y-start.y),anchor)}catch(error){stopPetResizeDrag();console.warn('Unable to resize pet:',error.message)}
 },16);petResizeTimer.unref?.();return true;
}
function finishPetResize(commit=true){
 if(typeof commit!=='boolean')throw new TypeError('Invalid resize confirmation');
 stopPetResizeDrag();if(!petResizing)return false;
 const original=petResizeOriginal;
 if(!commit&&original){const anchor={x:original.bounds.x,y:original.bounds.y,local:{x:0,y:0}};changePetScale(original.scale,anchor)}
 petResizing=false;petResizeOriginal=null;placePetAt(currentPetBounds(),true);changeMouseThrough(original?.mouseThrough??false);saveWindowState();publishState();scheduleWander();return true;
}

function settingsPath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function validBounds(value) {
  return value && ['x', 'y', 'width', 'height'].every((key) =>
    Number.isInteger(value[key]) && Math.abs(value[key]) < 100000
  ) && value.width > 0 && value.height > 0;
}

function loadWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    if(typeof state.petScale==='number'&&Number.isFinite(state.petScale)&&state.petScale>=.5&&state.petScale<=3)applyPetMetrics(state.petScale);
    normalBounds = validBounds(state.normalBounds) ? state.normalBounds : null;
    petBounds = validBounds(state.petBounds) ? {
      // Older releases used a large transparent frame. Keep its bottom centre
      // while migrating its position, never its obsolete width or height.
      x: state.petBounds.x + Math.round((state.petBounds.width - PET_SIZE.width) / 2),
      y: state.petBounds.y + state.petBounds.height - PET_SIZE.height,
      ...PET_SIZE,
    } : null;
    normalAlwaysOnTop = state.normalAlwaysOnTop === true;petAlwaysOnTop=state.petAlwaysOnTop!==false;mouseThrough=state.mouseThrough===true;
    wanderPreference = state.wandering !== false;
    edgeHiding = state.edgeHiding !== false;
    petDetailsOnHover = state.petDetailsOnHover === true;
  } catch {
    // A missing or interrupted preferences file should never prevent startup.
  }
}

function rememberBounds() {
  if (!mainWindow || mainWindow.isDestroyed() || changingMode || roomFullscreen.isChanging() || mainWindow.isMinimized() || roomFullscreen.isFullscreen()) return;
  if (petMode) petBounds = currentPetBounds();
  else normalBounds = mainWindow.getNormalBounds();
}

function saveWindowState() {
  clearTimeout(saveTimer);
  saveTimer = null;
  rememberBounds();
  try {
    const filename = settingsPath();
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(`${filename}.tmp`, JSON.stringify({ petScale, normalBounds, petBounds, normalAlwaysOnTop,petAlwaysOnTop,mouseThrough, wandering: wanderPreference, edgeHiding, petDetailsOnHover }));
    fs.renameSync(`${filename}.tmp`, filename);
  } catch (error) {
    console.warn('Unable to save window position:', error.code || error.name);
  }
}

function scheduleSave() {
  rememberBounds();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveWindowState, 300);
}

function clampBounds(bounds, fallbackSize) {
  const display = validBounds(bounds) ? screen.getDisplayMatching(bounds) : screen.getPrimaryDisplay();
  const area = display.workArea;
  if (fallbackSize === PET_SIZE) return fitPetBounds(bounds, area);
  const minimum = fallbackSize === PET_SIZE ? PET_SIZE : NORMAL_MINIMUM;
  const width = fallbackSize === PET_SIZE ? PET_SIZE.width
    : Math.min(Math.max(minimum.width, Math.round(bounds?.width || fallbackSize.width)), area.width);
  const height = fallbackSize === PET_SIZE ? PET_SIZE.height
    : Math.min(Math.max(minimum.height, Math.round(bounds?.height || fallbackSize.height)), area.height);
  const x = bounds?.x ?? area.x + Math.round((area.width - width) / 2);
  const y = bounds?.y ?? area.y + Math.round((area.height - height) / 2);
  return {
    x: Math.round(Math.max(area.x, Math.min(x, area.x + area.width - width))),
    y: Math.round(Math.max(area.y, Math.min(y, area.y + area.height - height))),
    width,
    height,
  };
}

function applyMinimum(bounds, isPet) {
  const area = screen.getDisplayMatching(bounds).workArea;
  const size = isPet ? PET_SIZE : NORMAL_MINIMUM;
  if(process.platform==='win32'){
    // Keep the original frameless style for the lifetime of the HWND. Toggling
    // CanResize lets Chromium restore native caption bits on some Windows builds.
    mainWindow.setMaximumSize(0,0);
    const fixed=isPet?bounds:size;
    mainWindow.setMinimumSize(Math.min(fixed.width,area.width),Math.min(fixed.height,area.height));
    if(isPet)mainWindow.setMaximumSize(bounds.width,bounds.height);
    nativePetLimits=isPet?{width:bounds.width,height:bounds.height}:null;
  }else mainWindow.setMinimumSize(Math.min(size.width,area.width),Math.min(size.height,area.height));
}

function isOurURL(url) {
  try {
    const candidate = new URL(url);
    const expected = new URL(rendererURL);
    return candidate.protocol === expected.protocol && candidate.host === expected.host
      && (candidate.protocol !== 'file:' || candidate.pathname === expected.pathname);
  } catch {
    return false;
  }
}

function isOurSender(event) {
  return mainWindow && !mainWindow.isDestroyed()
    && event.sender === mainWindow.webContents
    && event.senderFrame === mainWindow.webContents.mainFrame
    && isOurURL(event.senderFrame.url);
}

function handle(channel, callback) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isOurSender(event)) throw new Error('Untrusted desktop request');
    return callback(...args);
  });
}

function listen(channel, callback) {
  ipcMain.on(channel, (event, ...args) => {
    if (isOurSender(event)) callback(...args);
  });
}

function settleNativeMode(value){
  // AppKit may deliver the final setBounds result after the IPC handler has
  // returned. Keep renderer transitions and native bounds observations in
  // step without adding delay to Windows/Linux or the local test harness.
  return process.platform==='darwin'?new Promise(resolve=>setTimeout(()=>resolve(value),120)):value;
}
function changePetMode(enabled) {
  if (typeof enabled !== 'boolean') throw new TypeError('Pet mode must be a boolean');
  if(!enabled)endDesktopGame();
  roomResizer.end();if(petResizing)finishPetResize(true);
  if(enabled&&(roomFullscreen.isFullscreen()||roomFullscreen.isChanging()))return roomFullscreen.set(false).then(()=>changePetMode(enabled));
  if (enabled === petMode) return settleNativeMode(petMode);
  changePetEffectBounds(null);

  stopMovement();
  revealPet();
  dragging = false;
  rememberBounds();
  changeMousePassthrough(false);
  changingMode = true;
  companionPanel = false;
  panelSide = 'right';
  panelLayout = 'compact';
  panelGeometry = null;
  panelPetAnchor = null;
  if (enabled) {
    // A renderer may have explicitly cleared a previous costume/effect while
    // the native window was still in room mode. Keep that reset authoritative
    // through the mode transition without discarding a genuine outfit request.
    if (petArtworkResetRequested) {
      petArtworkBounds = null;
      petArtworkAnchor = null;
      petArtworkResetRequested = false;
    }
    normalAlwaysOnTop = mainWindow.isAlwaysOnTop();
    const baseTarget = clampBounds(petBounds, PET_SIZE),target=artworkWindowBounds(baseTarget);
    mainWindow.webContents.setZoomFactor?.(petScale);
    petMode = true;
    applyMinimum(target, true);
    if(process.platform!=='win32')mainWindow.setResizable(false);
    mainWindow.setBounds(target);
    const actual=mainWindow.getBounds();petOffset={x:baseTarget.x-actual.x,y:baseTarget.y-actual.y};if(petArtworkBounds)petArtworkAnchor={x:baseTarget.x,y:baseTarget.y};
    mainWindow.setAlwaysOnTop(petAlwaysOnTop, 'floating');
    petBounds = baseTarget;
  } else {
    if (petArtworkResetRequested) {
      petArtworkBounds = null;
      petArtworkAnchor = null;
      petArtworkResetRequested = false;
    }
    mainWindow.webContents.setZoomFactor?.(1);
    petMode = false;petOffset={x:0,y:0};
    const target = clampBounds(normalBounds, NORMAL_SIZE);
    if(process.platform!=='win32')mainWindow.setResizable(true);
    applyMinimum(target, false);
    mainWindow.setBounds(target);
    mainWindow.setAlwaysOnTop(normalAlwaysOnTop, 'floating');
    normalBounds = target;
  }
  changingMode = false;
  mainWindow.setSkipTaskbar(petMode);
  if (process.platform === 'darwin') {
    mainWindow.setVisibleOnAllWorkspaces(enabled, { visibleOnFullScreen: enabled, skipTransformProcessType: true });
  }
  changeMousePassthrough(false);
  publishState(true);
  saveWindowState();
  scheduleWander();
  return settleNativeMode(petMode);
}

function iconPath(filename) {
  const built = path.join(__dirname, '..', 'dist', 'icons', filename);
  return fs.existsSync(built) ? built : path.join(__dirname, '..', 'public', 'icons', filename);
}

function hideToTray() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  endDesktopGame();
  roomResizer.end();
  if(roomFullscreen.isFullscreen()||roomFullscreen.isChanging()){void roomFullscreen.set(false).then(()=>hideToTray()).catch(error=>console.error(error.message));return;}
  dragging = false;clearInterval(dragPoll);dragPoll=null;pointerPress=null;cursorDrag=null;
  stopMovement();
  revealPet();
  changeMousePassthrough(false);
  saveWindowState();
  mainWindow.hide();
  publishState();
}

function minimizeWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (petMode) { hideToTray(); return; }
  roomResizer.end();
  mainWindow.minimize();
}

function closeWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!hasPet || petMode) { hideToTray(); return; }
  const window=mainWindow;
  void Promise.resolve(changePetMode(true)).then(()=>{
    if(window!==mainWindow||window.isDestroyed())return;
    if(window.isMinimized())window.restore();
    if(!window.isVisible())window.showInactive();
    publishState();
  }).catch(error=>console.error('Could not return to desktop:',error.message));
}

function showFromTray(home = false) {
  showWindow(home ? 'room' : 'desktop');
}

function showWindow(view) {
  if (quitting) return;
  if (!mainWindow || mainWindow.isDestroyed()) { createWindow(); return; }
  endDesktopGame();
  if (!rendererReady) { void startupRecovery?.show(); return; }
  if (view === 'desktop' && (roomFullscreen.isFullscreen() || roomFullscreen.isChanging())) {
    void roomFullscreen.set(false).then(() => showWindow(view)).catch(error => console.error(error.message));
    return;
  }
  revealPet();
  if (view !== 'current') changePetMode(hasPet && view === 'desktop');
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  updates?.wake();
  scheduleWander();
}

function markRendererReady(adopted) {
  if (typeof adopted !== 'boolean') return;
  hasPet = adopted;
  if(!adopted){endDesktopGame();updateTrayStatus(null);}
  refreshTrayMenu();
  // React calls this after painting its first correctly sized mode. It also
  // updates adoption state later, without reopening a window hidden to tray.
  if (rendererReady || !mainWindow || mainWindow.isDestroyed()) return;
  startupRecovery?.markReady();
  rendererReady = true;
  mainWindow.show();
  scheduleWander();
}

function refreshTrayMenu() {
  if (!tray || tray.isDestroyed() || !mainWindow || mainWindow.isDestroyed() || quitting) return;
  const movable = hasPet && petCanMove;
  const key=JSON.stringify([hasPet,petScale,petMode,desktopGame?.mode,petCanMove,wandering,edgeHiding,mouseThrough,petDetailsOnHover,petAlwaysOnTop,mainWindow.isAlwaysOnTop(),updates?.getState().status,Math.floor((updates?.getState().percent??0)/5),updates?.getState().enabled]);if(key===trayMenuKey)return;trayMenuKey=key;
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(desktopGame?[{label:desktopGame.mode==='butterfly'?'结束蝴蝶动画':'退出桌面游戏',click:()=>endDesktopGame()}]:[]),
    { label: hasPet ? '显示拉姆' : '领养拉姆', click: () => showFromTray() },
    { label: '进入小屋', enabled: hasPet, click: () => showFromTray(true) },
    { label: `大小变换（${Math.round(petScale*100)}%）`,enabled:hasPet,click:openSizeEditor },
    { type: 'separator' },
    { label: '拉姆置顶',type:'checkbox',checked:petMode?mainWindow.isAlwaysOnTop():petAlwaysOnTop,click:item=>changeAlwaysOnTop(item.checked,true)},
    { label: '鼠标穿透',type:'checkbox',checked:mouseThrough,click:item=>changeMouseThrough(item.checked)},
    { label: '仅悬停时显示名字和状态',type:'checkbox',checked:petDetailsOnHover,click:item=>changePetDetailsOnHover(item.checked)},
    { label: '散步', type: 'checkbox', checked: wandering, enabled: movable, click: item => {
      if (!mainWindow.isVisible()) showFromTray();
      changeWandering(item.checked);
    } },
    { label: '躲到角落', enabled: hasPet, click: () => {
      showFromTray();
      if (companionPanel) changeCompanionPanel(false);
      interacting = false; dragging = false;
      changeEdgeHiding(true);
      walkToCorner();
    } },
    { label: '暂停躲藏', type: 'checkbox', checked: !edgeHiding, click: item => changeEdgeHiding(!item.checked) },
    ...(process.platform==='darwin'?[{label:'Mac 使用帮助',submenu:[
      {label:'打开隐私与安全',click:()=>{void macHelp.openSettings('security').catch(()=>{});}},
      {label:'首次打开说明',click:()=>{void macHelp.openGuide().catch(()=>{});}},
    ]}]:[]),
    { type: 'separator' },
    ...(updates?[{label:updateMenuLabel(),enabled:!['disabled','checking','downloading','installing'].includes(updates.getState().status),click:()=>{const state=updates.getState();void(state.status==='ready'?updatePrompts.install():state.status==='available'?updatePrompts.download():updates.check(true))}}]:[]),
    { label: '退出拉姆', click: () => { quitting = true; app.quit(); } },
  ]));
}

function updateMenuLabel(){
 const u=updates.getState();return u.status==='checking'?'正在检查更新…':u.status==='downloading'?`正在下载更新 ${u.percent}%`:u.status==='installing'?'正在更新…':u.status==='ready'?(u.automaticInstall?'更新并重启拉姆':'打开更新安装包'):u.status==='available'?'下载新版本':'检查更新';
}
function prepareUpdateInstall(){
 if(!mainWindow||mainWindow.isDestroyed()||!rendererReady||updateCheckpoint)return Promise.resolve(false);
 return new Promise(resolve=>{const id=require('node:crypto').randomUUID();const timer=setTimeout(()=>{updateCheckpoint=null;resolve(false)},5000);updateCheckpoint={id,timer,resolve};mainWindow.webContents.send('updates:prepare',id)});
}
function startUpdates(){
 updates=createUpdates({
  version:applicationMetadata.version,platform:process.platform,arch:process.arch==='arm64'||app.runningUnderARM64Translation?'arm64':'x64',
  configFile:path.join(app.getPath('userData'),'updates.json'),cacheDirectory:path.join(app.getPath('userData'),'update-downloads'),
  disabled:!app.isPackaged||applicationMetadata.animationPreview===true||process.env.MOLE_BABY_DISABLE_UPDATES==='1',
  installed:process.platform==='win32'&&fs.existsSync(path.join(path.dirname(process.execPath),windowsEdition.uninstallerName)),
  macSigned:applicationMetadata.macUpdateSigned===true,
  fetch:(url,options)=>requestBookPack(net,url,options),openPath:file=>shell.openPath(file),
  engineFactory:()=>{const engine=require('electron-updater').autoUpdater;engine.setFeedURL(require('./update-source.cjs').productionUpdateSource(windowsEdition?.edition==='legacy'?windowsEdition.channel:undefined));return engine},
  prepareInstall:prepareUpdateInstall,isBusy:()=>messageBoard.isOpen()||Boolean(desktopGame)||petResizing||updateRendererBusy||!hasPet||!petMode||companionPanel||dragging||interacting,
  onChange:state=>{if(mainWindow&&!mainWindow.isDestroyed())mainWindow.webContents.send('updates:state',state);refreshTrayMenu()},
  onAvailable:()=>{void updatePrompts.offerDownload()},
  onReady:()=>{void updatePrompts.offerInstall()},
 });
 updates.start();refreshTrayMenu();
}
function createTray() {
  if (tray && !tray.isDestroyed()) return;
  const image = createTrayIcon(nativeImage, process.platform, iconPath);
  tray = new Tray(image);trayMenuKey='';
  tray.setToolTip(trayTooltip);
  // On macOS, either mouse button opens the native status menu. Restoring on
  // click as well would open the pet while the user is trying to select Exit.
  if (process.platform !== 'darwin') {
    tray.on('click', () => showFromTray());
    tray.on('double-click', () => showFromTray());
  }
  refreshTrayMenu();
}

function updateTrayStatus(status){
 const text=trayStatusText(status);if(text===trayTooltip)return;trayTooltip=text;
 if(tray&&!tray.isDestroyed())tray.setToolTip(text);
}

function readLaunchAtLogin() {
  if (!supportsLaunchAtLogin) return null;
  const item = app.getLoginItemSettings(loginItemOptions);
  return item.openAtLogin && (!windowsEdition || item.executableWillLaunchAtLogin);
}

function registerIPC() {
  if (bookResources) {
    handle('books:prepare', id => bookResources.prepareCached(id));
    handle('books:status', () => bookResources.getStatus());
    handle('books:download-all', () => bookResources.downloadAll());
    handle('books:pause-all', () => bookResources.pauseAll());
  }
  listen('desktop:renderer-entry-failed',source=>{
    if(!rendererReady&&typeof source==='string')void startupRecovery?.fail('renderer-entry-failed',{message:source.slice(0,500)});
  });
  handle('desktop:get-launch-at-login',readLaunchAtLogin);
  handle('desktop:set-launch-at-login',enabled=>{
    if(typeof enabled!=='boolean')throw new TypeError('Launch at login needs a boolean');
    if(!supportsLaunchAtLogin)return null;
    app.setLoginItemSettings({...loginItemOptions,openAtLogin:enabled});
    return readLaunchAtLogin();
  });
  handle('saves:inspect',()=>petStorage.inspect());
  handle('saves:checkpoint',(text,reason)=>petStorage.checkpoint(text,reason));
  handle('saves:read',profile=>petStorage.read(profile));
  handle('saves:open-folder',kind=>shell.openPath(petStorage.folder(kind)));
  handle('saves:forget',petId=>petStorage.forget(petId));
  handle('ram-chat:get-connection',ramChat.info);
  handle('ram-chat:save-connection',ramChat.save);
  handle('ram-chat:clear-connection',ramChat.clear);
  handle('ram-chat:test-connection',ramChat.test);
  handle('ram-chat:complete',ramChat.complete);
  listen('ram-chat:cancel',ramChat.cancel);
  handle('desktop:set-pet-status',updateTrayStatus);
  handle('desktop:flush-save',()=>{mainWindow.webContents.session.flushStorageData();return true});
  handle('desktop:open-board',snapshot=>messageBoard.open(snapshot));
  handle('desktop:board-snapshot',snapshot=>messageBoard.update(snapshot));
  handle('desktop:set-pet-scale',scale=>changePetScale(scale));
  handle('desktop:start-pet-resize',startPetResize);
  handle('desktop:stop-pet-resize-drag',stopPetResizeDrag);
  handle('desktop:finish-pet-resize',finishPetResize);
  handle('desktop:open-size-editor',openSizeEditor);
  handle('desktop:set-pet-effect-bounds',changePetEffectBounds);
  handle('desktop:set-pet-artwork-bounds',changePetArtworkBounds);
  handle('updates:open-release',()=>shell.openExternal('https://github.com/Vinci-217/mole-baby/releases/latest'));
  listen('desktop:minimize', minimizeWindow);
  listen('desktop:close', closeWindow);
  listen('desktop:hide-to-tray', hideToTray);
  listen('desktop:ready-to-show', markRendererReady);
  handle('updates:get-state',()=>updates?.getState()??null);
  handle('updates:check',()=>updates?.check(true)??false);
  handle('updates:download',()=>updatePrompts.download());
  handle('updates:install',()=>updatePrompts.install());
  handle('updates:set-enabled',enabled=>updates?.setEnabled(enabled)??null);
  handle('updates:set-download-policy',policy=>updates?.setDownloadPolicy(policy)??null);
  listen('updates:busy',busy=>{if(typeof busy!=='boolean')return;updateRendererBusy=busy});
  listen('updates:prepared',(id,ok)=>{const checkpoint=updateCheckpoint;if(!checkpoint||id!==checkpoint.id||typeof ok!=='boolean')return;clearTimeout(checkpoint.timer);updateCheckpoint=null;let saved=ok;try{if(ok){saveWindowState();mainWindow.webContents.session.flushStorageData()}}catch{saved=false}checkpoint.resolve(saved)});
  handle('desktop:toggle-always-on-top',()=>changeAlwaysOnTop(!mainWindow.isAlwaysOnTop()));
  handle('desktop:set-mouse-through',changeMouseThrough);
  handle('desktop:prepare-pet-drag',preparePetDrag);
  handle('desktop:drag-pet-to-cursor',dragPetToCursor);
  handle('desktop:set-pet-mode', changePetMode);
  handle('desktop:set-room-fullscreen',enabled=>{roomResizer.end();return roomFullscreen.set(enabled)});
  handle('desktop:start-room-resize',edge=>roomResizer.start(edge));
  handle('desktop:end-room-resize',()=>roomResizer.end());
  handle('desktop:adjust-room-size',(dx,dy)=>roomResizer.adjust(dx,dy));
  handle('desktop:open-manor-site',()=>shell.openExternal(require('./external-sites.json').manor));
  handle('desktop:open-deepseek-api-keys',()=>shell.openExternal(require('./external-sites.json').deepSeekApiKeys));
  handle('desktop:set-companion-panel', changeCompanionPanel);
  handle('desktop:set-pet-can-move', changePetCanMove);
  handle('desktop:set-pet-appearance',form=>{if(typeof form!=='string'||!Object.hasOwn(require('./edge-visibility.json').forms,form))throw new TypeError('Unknown pet appearance');petAppearance=form;publishState();return getDesktopState()});
  handle('desktop:set-edge-hiding', changeEdgeHiding);
  handle('desktop:set-edge-hovered', changeEdgeHovered);
  handle('desktop:open-mac-settings', kind=>macHelp.openSettings(kind));
  handle('desktop:open-mac-guide', ()=>macHelp.openGuide());
  handle('desktop:set-interacting', changeInteracting);
  handle('desktop:reveal-pet', revealPet);
  handle('desktop:get-state', getDesktopState);
  handle('desktop:start-game', startDesktopGame);
  handle('desktop:end-game', endDesktopGame);
  handle('desktop:move-pet', movePet);
  handle('desktop:start-pet-drag', startPetDrag);
  handle('desktop:end-pet-drag', endPetDrag);
  handle('desktop:wander', changeWandering);
  listen('desktop:set-mouse-passthrough', (ignore) => {
    if (typeof ignore === 'boolean') changeMousePassthrough(ignore);
  });
  listen('desktop:notify', (title, body) => {
    if (!Notification.isSupported() || typeof title !== 'string' || typeof body !== 'string') return;
    new Notification({ title: title.slice(0, 100), body: body.slice(0, 500), silent: true }).show();
  });
}

function createWindow() {
  desktopGame = null;
  petMode = false;
  wandering = wanderPreference;
  dragging = false;
  companionPanel = false;
  panelSide = 'right';
  panelLayout = 'compact';
  panelGeometry = null;
  panelPetAnchor = null;
  petCanMove = true;
  mousePassthrough = false;
  interacting = false;
  rendererReady = false;
  revealPet();
  const bounds = clampBounds(normalBounds, NORMAL_SIZE);
  const area = screen.getDisplayMatching(bounds).workArea;
  const useDevelopmentServer = !app.isPackaged
    && (process.env.ELECTRON_DEV === '1' || !fs.existsSync(INDEX_PATH));
  rendererURL = useDevelopmentServer ? DEVELOPMENT_URL : pathToFileURL(INDEX_PATH).href;

  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: Math.min(NORMAL_MINIMUM.width, area.width),
    minHeight: Math.min(NORMAL_MINIMUM.height, area.height),
    // Windows can expose a native caption/hover strip even on a transparent
    // HWND. Keep its title empty and its frameless style fixed for its lifetime.
    title: '',
    resizable: process.platform !== 'win32',
    icon: iconPath('ramu.png'),
    frame: false,
    // AppKit otherwise clamps the transparent top margin below its menu bar.
    // Our body-aware geometry keeps visible content inside the work area.
    enableLargerThanScreen: process.platform === 'darwin',
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    show: false,
    skipTaskbar: false,
    autoHideMenuBar: true,
    alwaysOnTop: normalAlwaysOnTop,
    ...(process.platform==='win32'?{backgroundMaterial:'none',roundedCorners:false}:{}),
    thickFrame: process.platform !== 'win32',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      ...(deferredBooks ? {additionalArguments:['--ramu-on-demand-books']} : {}),
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  const window = mainWindow;
  startupRecovery?.watch(window);
  window.webContents.on('page-title-updated', event => {
    event.preventDefault();
    if (!window.isDestroyed()) window.setTitle('');
  });
  window.setMenu(null);
  window.on('show',()=>publishState());
  window.on('hide',()=>{endDesktopGame();publishState()});
  window.on('move',()=>{syncPetWindowAnchor();scheduleSave()});
  window.on('resize',()=>{syncPetWindowAnchor();scheduleSave()});
  window.on('blur',()=>{if(desktopGame?.mode!=='butterfly')endDesktopGame();roomResizer.end();stopPetResizeDrag()});
  window.on('unresponsive',()=>endDesktopGame());
  window.on('hide',()=>{roomResizer.end();if(petResizing)finishPetResize(false)});
  window.on('enter-full-screen',()=>roomResizer.end());
  window.on('closed',()=>{roomResizer.end();stopPetResizeDrag()});
  window.on('always-on-top-changed', () => publishState());
  window.on('enter-full-screen',()=>publishState());
  window.on('leave-full-screen',()=>{publishState();scheduleSave()});
  window.on('minimize', () => { if(petMode)hideToTray();else{roomResizer.end();publishState();} });
  window.on('restore', () => { publishState(); scheduleWander(); });
  window.on('blur', () => { if (dragging) endPetDrag(); });
  window.on('close', event => {
    if (!quitting) { event.preventDefault(); closeWindow(); return; }
    saveWindowState();
  });
  window.on('closed', () => {
    desktopGame=null;
    clearInterval(dragPoll);pointerPress=null;cursorDrag=null;
    stopMovement();
    clearTimeout(edgeTimer);
    clearTimeout(saveTimer);
    mainWindow = null;
  });
  window.webContents.on('did-finish-load', () => {
    if (!window.isDestroyed()) publishState(true);
  });
  window.webContents.on('render-process-gone', () => { rendererReady=false;endDesktopGame(); });
  window.webContents.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
    if(isMainFrame&&!isInPlace)ramChat.cancelAll();
    if (isMainFrame && !isInPlace) {rendererReady=false;endDesktopGame();}
  });
  window.webContents.on('will-navigate', (event, target) => {
    if (!isOurURL(target)) event.preventDefault();
  });
  // External destinations use fixed, trusted IPC handlers. Renderer popups
  // and arbitrary protocol handlers remain blocked.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  window.webContents.session.setPermissionCheckHandler(() => false);

  const loading = useDevelopmentServer ? window.loadURL(rendererURL) : window.loadFile(INDEX_PATH);
  loading.catch((error) => {
    if (!window.isDestroyed()&&error.code!=='ERR_ABORTED') void startupRecovery?.fail('page-load-failed',error);
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showWindow(process.platform === 'win32' ? 'current' : 'desktop');
  });
  app.whenReady().then(async () => {
    await geometry.chatLayoutReady;
    startupRecovery=createStartupRecovery({directory:stableUserDataPath,
      details:{version:applicationMetadata.version,edition:windowsEdition?.edition??process.platform,platform:process.platform,arch:process.arch,os:require('node:os').release(),electron:process.versions.electron,node:process.versions.node,chrome:process.versions.chrome},
      showMessageBox:options=>dialog.showMessageBox(options),openPath:file=>shell.openPath(file),isQuitting:()=>quitting,
      retry:window=>{if(window&&!window.isDestroyed())window.webContents.reloadIgnoringCache();else{app.relaunch();app.quit();}},quit:()=>app.quit(),
    });
    registerOriginalAssets(protocol,path.join(__dirname,'..','dist','assets','original','official'));
    if (deferredBooks) {
      try {
        bookResources = createBookResources({
          manifest: JSON.parse(fs.readFileSync(BOOK_PACK_INDEX, 'utf8')),
          directory: path.join(stableUserDataPath, 'resource-packs', 'books'),
          request: (url, options) => requestBookPack(net, url, options),
          mirrors: applicationMetadata.animationPreview ? applicationMetadata.bookResourceMirrors : undefined,
          onStatus: status => {
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('books:status-changed', status);
          },
        });
        protocol.registerBufferProtocol('ram-book', (request, respond) => {
          bookResources.readPage(request.url).then(page => respond(page ?? {error:-6}), () => respond({error:-6}));
        });
      } catch (error) { console.warn('Unable to load book resource index:', error.message); }
    }
    if (process.platform === 'win32') app.setAppUserModelId(windowsEdition.appId);
    if (process.platform === 'darwin') {
      app.dock.hide();
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        { label: '拉姆', submenu: [
          { label: '显示拉姆', click: () => showFromTray() },
          { label: '进入小屋', click: () => showFromTray(true) },
          { type: 'separator' },
          { label: '退出拉姆', accelerator: 'Command+Q', click: () => { quitting = true; app.quit(); } },
        ] },
        { role: 'editMenu' },
        { role: 'windowMenu' },
      ]));
    }

    // This release removes chat and API storage. Leave pet saves untouched.
    for(const directory of new Set([...legacyProfiles,app.getPath('userData')])){
      try{fs.rmSync(path.join(directory,'companion-ai-key.json'),{force:true});}catch(error){console.warn('Unable to remove retired API key:',error.code||error.name);}
    }
    loadWindowState();
    startUpdates();
    registerIPC();
    createWindow();
    createTray();
    const keepWindowVisible = () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      endDesktopGame();
      stopMovement();
      revealPet();
      const base = petMode ? clampBounds(currentPetBounds(), PET_SIZE) : null;
      const bounds = petMode
        ? companionPanel ? companionBounds(base) : artworkWindowBounds(base)
        : clampBounds(mainWindow.getBounds(), NORMAL_SIZE);
      changingMode = true;
      applyMinimum(bounds, petMode);
      mainWindow.setBounds(bounds);
      if(petMode&&companionPanel)alignCompanionPanel(mainWindow.getBounds());
      if(petMode&&petArtworkBounds&&!companionPanel&&!petEffectBounds){
        petArtworkAnchor={x:base.x,y:base.y};const actual=mainWindow.getBounds();petOffset={x:base.x-actual.x,y:base.y-actual.y};
      }
      changingMode = false;
      scheduleSave();
      publishState();
      scheduleWander();
    };
    screen.on('display-removed', keepWindowVisible);
    screen.on('display-added', ()=>endDesktopGame());
    screen.on('display-metrics-changed', keepWindowVisible);
    app.on('activate', () => {
      showFromTray();
    });
  }).catch((error) => {
    if(startupRecovery)void startupRecovery.fail('main-startup-failed',error);
    else{dialog.showErrorBox('拉姆启动遇到问题','启动未能完成，请保留存档并重试。\n'+error.message);app.quit();}
  });
  nativeAutoUpdater?.on('before-quit-for-update',()=>{quitting=true;saveWindowState();try{mainWindow?.webContents.session.flushStorageData()}catch{}});
  app.on('before-quit', () => {
    startupRecovery?.dispose();
    roomResizer.end();stopPetResizeDrag();
    quitting = true;clearInterval(dragPoll);
    try{mainWindow?.webContents.session.flushStorageData()}catch{}
    stopMovement(); clearTimeout(edgeTimer); saveWindowState();
  });
  app.on('will-quit', () => { updatePrompts.dispose();updates?.dispose();if(updateCheckpoint){clearTimeout(updateCheckpoint.timer);updateCheckpoint.resolve(false);updateCheckpoint=null} if (tray && !tray.isDestroyed()) tray.destroy(); });
  app.on('window-all-closed', () => { if (quitting) app.quit(); });
}
