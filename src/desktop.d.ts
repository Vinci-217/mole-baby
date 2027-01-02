import type {ChatApiCompletion,ChatApiConnection,ChatApiDraft,ChatApiMessage} from '../electron/ram-chat-transport.mjs';
declare global {
  interface BookDownloadStatus {
    phase:'idle'|'downloading'|'pausing'|'paused'|'error';
    downloaded:number;
    total:number;
    downloadedBytes:number;
    totalBytes:number;
  }
  interface UpdateState {releaseNotes?:string|null;downloadPolicy?:'auto'|'full';status:'disabled'|'idle'|'checking'|'available'|'downloading'|'ready'|'installing'|'current'|'error';currentVersion:string;version:string|null;percent:number;enabled:boolean;automaticInstall:boolean;checkedAt:number|null;message:string;downloadMode?:'differential'|'full'|'cached'|null;transferredBytes?:number;totalBytes?:number;fullSize?:number;reusedBytes?:number;fallbackReason?:string|null}
  type DesktopGameMode = 'walk'|'bubbles'|'butterfly';
  interface DesktopState {
    desktopGame?:DesktopGameMode|null;
    petMode: boolean;
    petScale?:number;
    petResizing?:boolean;
    roomFullscreen?:boolean;
    roomMinimized?:boolean;
    effectExpanded?:boolean;
    trayTooltip?:string;
    windowVisible?: boolean;
    dragPoint?:{x:number;y:number;at:number};
    petOffset?:{x:number;y:number};
    petPaintArea?:{x:number;y:number;width:number;height:number}|null;
    petWorkArea?:{x:number;y:number;width:number;height:number}|null;
    mouseThrough?:boolean;
    petDetailsOnHover?:boolean;
    mousePassthrough?:boolean;
    alwaysOnTop: boolean;
    wandering: boolean;
    motion?: 'idle' | 'left' | 'right';
    companionPanel: boolean;
    panelSide: 'left' | 'right';
    panelLayout?: 'compact' | 'classic' | 'profile' | 'chat';
    panelGeometry?: {petX:number;petY:number;panelX:number;panelY:number;panelWidth:number;panelHeight:number;scale:number;
      chatReplyX?:number;chatReplyBottom?:number;chatReplyWidth?:number;chatReplyHeight?:number}|null;
    edgeSide: 'left' | 'right' | 'top' | 'bottom' | null;
    edgePose: 'visible' | 'tucking' | 'hidden' | 'peek';
    edgeOffset?: { x: number; y: number };
    edgeHiding: boolean;
    edgeNextPeekAt?: number | null;
  }
  interface Window {
    desktop?: {
      isElectron: boolean;
      prepareBookPages?:(id:string)=>Promise<Record<string,string>|null>;
      bookDownloads?: {
        getStatus:()=>Promise<BookDownloadStatus>;
        downloadAll:()=>Promise<BookDownloadStatus>;
        pauseAll:()=>Promise<BookDownloadStatus>;
        onStatus:(callback:(status:BookDownloadStatus)=>void)=>()=>void;
      };
      updates:{openRelease:()=>Promise<void>;getState:()=>Promise<UpdateState|null>;check:()=>Promise<boolean>;download:()=>Promise<boolean>;install:()=>Promise<boolean>;setEnabled:(enabled:boolean)=>Promise<UpdateState>;setDownloadPolicy:(policy:'auto'|'full')=>Promise<UpdateState>;setBusy:(busy:boolean)=>void;onStateChanged:(callback:(state:UpdateState)=>void)=>()=>void;onPrepare:(callback:()=>boolean|Promise<boolean>)=>()=>void};
      platform: string;
      getLaunchAtLogin?:()=>Promise<boolean|null>;
      setLaunchAtLogin?:(enabled:boolean)=>Promise<boolean|null>;
      flushSave?:()=>Promise<boolean>;
      ramChat?: {
        getConnection:()=>Promise<ChatApiConnection>;
        saveConnection:(draft:ChatApiDraft)=>Promise<ChatApiConnection>;
        clearConnection:()=>Promise<ChatApiConnection>;
        testConnection:()=>Promise<boolean>;
        complete:(id:string,messages:ChatApiMessage[],searchText?:string)=>Promise<ChatApiCompletion|string>;
        cancel:(id:string)=>void;
      };
      localSaves?:{
        inspect:()=>Promise<{version:string;profileDirectory:string;storageDirectory:string;backupDirectory:string;profiles:{directory:string;active:boolean;hasBrowserData:boolean;hasBackup:boolean;backupAt:number|null;backupBytes:number}[]}>;
        checkpoint:(text:string,reason?:'automatic'|'before-update'|'before-import')=>Promise<boolean>;
        read:(profile?:string)=>Promise<string|null>;
        openFolder:(kind:'profile'|'backups')=>Promise<string>;
        forget:(petId:number)=>Promise<boolean>;
      };
      messageBoard?:{
        open:(snapshot:import('./components/MessageBoard').BoardSnapshot)=>Promise<boolean>;
        publish:(snapshot:import('./components/MessageBoard').BoardSnapshot|null)=>Promise<unknown>;
        get:()=>Promise<import('./components/MessageBoard').BoardSnapshot|null>;
        change:(change:{petId:number;baseNotes:string;notes:import('./pet-records').PetNote[]})=>Promise<import('./components/MessageBoard').BoardSnapshot>;
        close:()=>Promise<void>;
        onSnapshot:(callback:(snapshot:import('./components/MessageBoard').BoardSnapshot|null)=>void)=>()=>void;
        onPatch:(callback:(request:{id:number;petId:number;baseNotes:string;notes:import('./pet-records').PetNote[]})=>{ok:boolean;reason?:string;snapshot?:import('./components/MessageBoard').BoardSnapshot})=>()=>void;
      };
      setMusicState?:(state:{playing:boolean;enabled:boolean;background:boolean})=>Promise<void>;
      onMusicToggle?:(callback:(enabled:boolean)=>void)=>()=>void;
      openMacSettings: (kind:'security')=>Promise<boolean>;
      openMacGuide: ()=>Promise<boolean>;
      getState: () => Promise<DesktopState>;
      openSizeEditor?:()=>Promise<boolean>;
      startPetResize?:(corner:'nw'|'ne'|'sw'|'se')=>Promise<boolean>;
      stopPetResizeDrag?:()=>Promise<void>;
      finishPetResize?:(commit:boolean)=>Promise<boolean>;
      setPetScale?:(scale:number)=>Promise<number>;
      minimize: () => void;
      close: () => void;
      hideToTray: () => void;
      readyToShow: (hasPet: boolean) => void;
      preparePetDrag:()=>Promise<boolean>;
      dragPetToCursor:()=>Promise<boolean>;
      setMouseThrough:(enabled:boolean)=>Promise<boolean>;
      toggleAlwaysOnTop: () => Promise<boolean>;
      setPetMode: (enabled: boolean) => Promise<boolean>;
      setRoomFullscreen:(enabled:boolean)=>Promise<boolean>;
      startRoomResize:(edge:'n'|'ne'|'e'|'se'|'s'|'sw'|'w'|'nw')=>Promise<boolean>;
      endRoomResize:()=>Promise<void>;
      adjustRoomSize:(dx:number,dy:number)=>Promise<boolean>;
      openManorSite:()=>Promise<void>;
      openDeepSeekApiKeys?:()=>Promise<void>;
      startDesktopGame?:(mode:DesktopGameMode)=>Promise<{x:number;y:number}|null>;
      endDesktopGame?:(position?:{x:number;y:number})=>Promise<void>;
      setCompanionPanel: (open: boolean, layout?: 'compact' | 'classic' | 'profile' | 'chat') => Promise<DesktopState>;
      setPetStatus:(status:{name:string;stage:number;sleeping:boolean;stats:Record<string,number>;activity?:'course'|'restaurant'|'outing'}|null)=>Promise<void>;
      setPetEffectBounds:(bounds:{x:number;y:number;width:number;height:number}|null)=>Promise<DesktopState>;
      setPetArtworkBounds?:(bounds:{x:number;y:number;width:number;height:number}|null)=>Promise<DesktopState>;
      setPetAppearance:(form:string)=>Promise<DesktopState>;
      setPetCanMove: (enabled: boolean) => Promise<boolean>;
      setEdgeHiding: (enabled: boolean) => Promise<boolean>;
      revealPet: () => Promise<DesktopState>;
      setEdgeHovered: (hovered: boolean) => Promise<DesktopState>;
      setInteracting: (enabled: boolean) => Promise<boolean>;
      setMousePassthrough: (ignore: boolean) => void;
      onPetModeChanged: (callback: (enabled: boolean) => void) => () => void;
      onStateChanged: (callback: (state: DesktopState) => void) => () => void;
      startPetDrag: (paintedOffset?: { x: number; y: number }) => Promise<boolean>;
      endPetDrag: () => Promise<boolean>;
      movePet: (dx: number, dy: number) => Promise<boolean>;
      wander: (enabled: boolean) => Promise<boolean>;
      notify: (title: string, body: string) => void;
    };
  }
}
