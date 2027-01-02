const { contextBridge, ipcRenderer } = require('electron');

// An entry module may be missing or fail to load even though index.html did
// load. Report it from the preload before the app's renderer can acknowledge.
window.addEventListener('error', event => {
  const script = event.target;
  if (script instanceof HTMLScriptElement && script.type === 'module') {
    ipcRenderer.send('desktop:renderer-entry-failed', script.getAttribute('src') ?? '');
  }
}, true);

function subscribeToState(channel, callback, selectInitial) {
  if (typeof callback !== 'function') throw new TypeError('A callback is required');
  let active = true;
  let receivedEvent = false;
  const listener = (_event, value) => {
    receivedEvent = true;
    if (active) callback(value);
  };
  ipcRenderer.on(channel, listener);
  ipcRenderer.invoke('desktop:get-state').then((state) => {
    if (active && !receivedEvent) callback(selectInitial(state));
  }).catch(() => {});
  return () => {
    active = false;
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('desktop', Object.freeze({
  isElectron: true,
  ...(process.argv.includes('--ramu-on-demand-books') ? {
    prepareBookPages: id => ipcRenderer.invoke('books:prepare', id),
    bookDownloads: Object.freeze({
      getStatus: () => ipcRenderer.invoke('books:status'),
      downloadAll: () => ipcRenderer.invoke('books:download-all'),
      pauseAll: () => ipcRenderer.invoke('books:pause-all'),
      onStatus: callback => {
        const listener = (_event, status) => callback(status);
        ipcRenderer.on('books:status-changed', listener);
        return () => ipcRenderer.removeListener('books:status-changed', listener);
      },
    }),
  } : {}),
  updates:Object.freeze({
    openRelease:()=>ipcRenderer.invoke('updates:open-release'),
    getState:()=>ipcRenderer.invoke('updates:get-state'),check:()=>ipcRenderer.invoke('updates:check'),download:()=>ipcRenderer.invoke('updates:download'),install:()=>ipcRenderer.invoke('updates:install'),setEnabled:enabled=>ipcRenderer.invoke('updates:set-enabled',enabled),
    setDownloadPolicy:policy=>ipcRenderer.invoke('updates:set-download-policy',policy),
    setBusy:busy=>{if(typeof busy==='boolean')ipcRenderer.send('updates:busy',busy)},
    onStateChanged:callback=>{const listener=(_event,state)=>callback(state);ipcRenderer.on('updates:state',listener);return()=>ipcRenderer.removeListener('updates:state',listener)},
    onPrepare:callback=>{const listener=(_event,id)=>{if(typeof id!=='string')return;Promise.resolve().then(callback).then(ok=>ipcRenderer.send('updates:prepared',id,ok===true)).catch(()=>ipcRenderer.send('updates:prepared',id,false))};ipcRenderer.on('updates:prepare',listener);return()=>ipcRenderer.removeListener('updates:prepare',listener)},
  }),
  platform: process.platform,
  getLaunchAtLogin:()=>ipcRenderer.invoke('desktop:get-launch-at-login'),
  setLaunchAtLogin:enabled=>ipcRenderer.invoke('desktop:set-launch-at-login',enabled),
  flushSave:()=>ipcRenderer.invoke('desktop:flush-save'),
  ramChat:Object.freeze({
    getConnection:()=>ipcRenderer.invoke('ram-chat:get-connection'),
    saveConnection:draft=>ipcRenderer.invoke('ram-chat:save-connection',draft),
    clearConnection:()=>ipcRenderer.invoke('ram-chat:clear-connection'),
    testConnection:()=>ipcRenderer.invoke('ram-chat:test-connection'),
    complete:(id,messages,searchText)=>ipcRenderer.invoke('ram-chat:complete',id,messages,searchText),
    cancel:id=>ipcRenderer.send('ram-chat:cancel',id),
  }),
  localSaves:Object.freeze({
    inspect:()=>ipcRenderer.invoke('saves:inspect'),
    checkpoint:(text,reason='automatic')=>ipcRenderer.invoke('saves:checkpoint',text,reason),
    read:profile=>ipcRenderer.invoke('saves:read',profile),
    openFolder:kind=>ipcRenderer.invoke('saves:open-folder',kind),
    forget:petId=>ipcRenderer.invoke('saves:forget',petId),
  }),
  messageBoard:Object.freeze({
    open:snapshot=>ipcRenderer.invoke('desktop:open-board',snapshot),
    publish:snapshot=>ipcRenderer.invoke('desktop:board-snapshot',snapshot),
    get:()=>ipcRenderer.invoke('board:get'),
    change:change=>ipcRenderer.invoke('board:change',change),
    close:()=>ipcRenderer.invoke('board:close'),
    onSnapshot:callback=>{const listener=(_event,value)=>callback(value);ipcRenderer.on('board:snapshot',listener);return()=>ipcRenderer.removeListener('board:snapshot',listener)},
    onPatch:callback=>{const listener=(_event,request)=>{Promise.resolve().then(()=>callback(request)).then(result=>ipcRenderer.send('board:reply',request.id,result)).catch(()=>ipcRenderer.send('board:reply',request.id,{ok:false}))};ipcRenderer.on('board:patch',listener);return()=>ipcRenderer.removeListener('board:patch',listener)},
  }),
  openMacSettings: kind=>ipcRenderer.invoke('desktop:open-mac-settings',kind),
  openMacGuide: ()=>ipcRenderer.invoke('desktop:open-mac-guide'),
  getState: () => ipcRenderer.invoke('desktop:get-state'),
  startDesktopGame:mode=>ipcRenderer.invoke('desktop:start-game',mode),
  endDesktopGame:position=>ipcRenderer.invoke('desktop:end-game',position),
  openSizeEditor:()=>ipcRenderer.invoke('desktop:open-size-editor'),
  startPetResize:corner=>ipcRenderer.invoke('desktop:start-pet-resize',corner),
  stopPetResizeDrag:()=>ipcRenderer.invoke('desktop:stop-pet-resize-drag'),
  finishPetResize:commit=>ipcRenderer.invoke('desktop:finish-pet-resize',commit),
  setPetScale:scale=>ipcRenderer.invoke('desktop:set-pet-scale',scale),
  minimize: () => ipcRenderer.send('desktop:minimize'),
  close: () => ipcRenderer.send('desktop:close'),
  hideToTray: () => ipcRenderer.send('desktop:hide-to-tray'),
  readyToShow: (hasPet) => {
    if (typeof hasPet !== 'boolean') throw new TypeError('Adoption state must be a boolean');
    ipcRenderer.send('desktop:ready-to-show', hasPet);
  },
  preparePetDrag:()=>ipcRenderer.invoke('desktop:prepare-pet-drag'),
  dragPetToCursor:()=>ipcRenderer.invoke('desktop:drag-pet-to-cursor'),
  setMouseThrough:enabled=>ipcRenderer.invoke('desktop:set-mouse-through',enabled),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('desktop:toggle-always-on-top'),
  setPetMode: (enabled) => {
    if (typeof enabled !== 'boolean') return Promise.reject(new TypeError('Pet mode must be a boolean'));
    return ipcRenderer.invoke('desktop:set-pet-mode', enabled);
  },
  setCompanionPanel: (open, layout = 'compact') => {
    if (typeof open !== 'boolean') return Promise.reject(new TypeError('Companion panel visibility must be a boolean'));
    if (!['compact', 'classic', 'profile','chat'].includes(layout)) return Promise.reject(new TypeError('Unknown companion layout'));
    return ipcRenderer.invoke('desktop:set-companion-panel', open, layout);
  },
  setPetCanMove: (enabled) => {
    if (typeof enabled !== 'boolean') return Promise.reject(new TypeError('Pet mobility must be a boolean'));
    return ipcRenderer.invoke('desktop:set-pet-can-move', enabled);
  },
  setPetStatus:status=>ipcRenderer.invoke('desktop:set-pet-status',status),
  setPetEffectBounds:bounds=>ipcRenderer.invoke('desktop:set-pet-effect-bounds',bounds),
  setPetArtworkBounds:bounds=>ipcRenderer.invoke('desktop:set-pet-artwork-bounds',bounds),
  setPetAppearance:form=>ipcRenderer.invoke('desktop:set-pet-appearance',form),
  setRoomFullscreen:enabled=>ipcRenderer.invoke('desktop:set-room-fullscreen',enabled),
  startRoomResize:edge=>ipcRenderer.invoke('desktop:start-room-resize',edge),
  endRoomResize:()=>ipcRenderer.invoke('desktop:end-room-resize'),
  adjustRoomSize:(dx,dy)=>ipcRenderer.invoke('desktop:adjust-room-size',dx,dy),
  openManorSite:()=>ipcRenderer.invoke('desktop:open-manor-site'),
  openDeepSeekApiKeys:()=>ipcRenderer.invoke('desktop:open-deepseek-api-keys'),
  setEdgeHiding: (enabled) => {
    if (typeof enabled !== 'boolean') return Promise.reject(new TypeError('Edge hiding must be a boolean'));
    return ipcRenderer.invoke('desktop:set-edge-hiding', enabled);
  },
  revealPet: () => ipcRenderer.invoke('desktop:reveal-pet'),
  setEdgeHovered: (hovered) => {
    if(typeof hovered!=='boolean')return Promise.reject(new TypeError('Edge hover must be a boolean'));
    return ipcRenderer.invoke('desktop:set-edge-hovered',hovered);
  },
  setInteracting: (enabled) => {
    if (typeof enabled !== 'boolean') return Promise.reject(new TypeError('Interaction state must be a boolean'));
    return ipcRenderer.invoke('desktop:set-interacting', enabled);
  },
  setMousePassthrough: (ignore) => {
    if (typeof ignore !== 'boolean') throw new TypeError('Mouse passthrough must be a boolean');
    ipcRenderer.send('desktop:set-mouse-passthrough', ignore);
  },
  onPetModeChanged: (callback) => subscribeToState('desktop:pet-mode-changed', callback, (state) => state.petMode),
  onStateChanged: (callback) => subscribeToState('desktop:state-changed', callback, (state) => state),
  startPetDrag: (paintedOffset) => {
    if (paintedOffset !== undefined && (!paintedOffset || Array.isArray(paintedOffset)
      || typeof paintedOffset.x !== 'number' || typeof paintedOffset.y !== 'number'
      || !Number.isFinite(paintedOffset.x) || !Number.isFinite(paintedOffset.y)
      || Math.abs(paintedOffset.x) > 82 || Math.abs(paintedOffset.y) > 92)) {
      return Promise.reject(new TypeError('Painted pet offset must be a finite bounded screen-coordinate vector'));
    }
    return ipcRenderer.invoke('desktop:start-pet-drag', paintedOffset);
  },
  endPetDrag: () => ipcRenderer.invoke('desktop:end-pet-drag'),
  movePet: (dx, dy) => {
    if (typeof dx !== 'number' || typeof dy !== 'number' || !Number.isFinite(dx) || !Number.isFinite(dy)) {
      return Promise.reject(new TypeError('Pet movement must use finite screen-coordinate deltas'));
    }
    return ipcRenderer.invoke('desktop:move-pet', dx, dy);
  },
  wander: (enabled) => {
    if (typeof enabled !== 'boolean') return Promise.reject(new TypeError('Wandering must be a boolean'));
    return ipcRenderer.invoke('desktop:wander', enabled);
  },
  notify: (title, body) => {
    if (typeof title === 'string' && typeof body === 'string') {
      ipcRenderer.send('desktop:notify', title, body);
    }
  },
}));
