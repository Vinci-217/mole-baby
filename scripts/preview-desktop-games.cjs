/**
 * In F:\mole-baby-latest, serve this checkout on http://127.0.0.1:5173 first.
 *   node scripts/preview-desktop-games.cjs --check
 *   node scripts/preview-desktop-games.cjs --open --form middle --color pink
 *   node scripts/preview-desktop-games.cjs --check --form super --outfit original-1200038
 * Each invocation creates a fresh isolated, non-updating profile in TEMP.
 */
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {parseArgs}=require('node:util');
const {setTimeout:delay}=require('node:timers/promises');
const root=path.resolve(__dirname,'..');
const origin='http://127.0.0.1:5173';
const out=path.join(root,'artifacts','desktop-games');
const growthByForm={junior:60,middle:180,senior:420,classic:840,super:840,water:840,wood:840,fire:840};

function options(){
  const {values:o}=parseArgs({options:{
    open:{type:'boolean'},chat:{type:'boolean'},petting:{type:'string'},check:{type:'boolean'},film:{type:'boolean'},round:{type:'boolean'},untimed:{type:'boolean'},form:{type:'string',default:'middle'},
    color:{type:'string',default:'pink'},outfit:{type:'string'},electron:{type:'string'},
  }});
  assert(Boolean(o.open)!==Boolean(o.check),'Specify exactly one of --open or --check');
  assert(Object.hasOwn(growthByForm,o.form),'Expected --form '+Object.keys(growthByForm).join('|'));
  assert(['pink','red','blue','yellow'].includes(o.color),'Unknown --color');
  if(o.outfit)assert(/^[a-z0-9-]{1,64}$/.test(o.outfit),'Use a wardrobe ID for --outfit');
  return o;
}

async function verifyServer(){
  const get=async uri=>{
    const r=await fetch(origin+uri,{redirect:'error',signal:AbortSignal.timeout(15000)});
    assert(r.ok,'Vite not available at '+origin+uri);return r.text();
  };
  const [html,source]=await Promise.all([get('/'),get('/scripts/preview-desktop-games.cjs?raw')]);
  assert(html.includes('/src/main.tsx')&&html.includes('/@vite/client'),'Expected the normal Vite entry point');
  // Ask Vite for our exact script, not just another app using this port.
  const script=fs.readFileSync(__filename,'utf8');
  assert(source===script||source.includes(JSON.stringify(script)),'5173 does not serve this checkout');
}

function prepare(o){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mole-desktop-games-'));
  const profile=path.join(tmp,'profile');
  fs.mkdirSync(path.join(profile,'save-backups'),{recursive:true});
  fs.mkdirSync(path.join(tmp,'app-data'));
  const now=Date.now(),growth=growthByForm[o.form];
  const fixture={
    version:1,name:'小粉',color:o.color,createdAt:now-86400000,lastTick:now,growth,
    highestGrowth:growth,naturalGrowth:growth,growthLocked:true,evolution:growth===840?o.form:undefined,
    education:{lessons:{language:1},graduated:{language:now-3600000}},
    ...(o.outfit?{wardrobe:[o.outfit],wearing:o.outfit}:{}),
    coins:1000,stats:{hunger:92,thirst:95,energy:91,cleanliness:90,health:100,happiness:80},
    inventory:{},sleeping:false,lastRewardAt:0,completedGames:0,
    localData:{'ramu-house-preferences-v2':JSON.stringify({lively:false,reminders:!o.untimed,reminderSound:false,roomWander:false,
      sound:false,gameSound:false,presence:false,outings:false,randomMagic:false})},
  };
  fs.writeFileSync(path.join(profile,'save-backups','latest.json'),JSON.stringify(fixture));
  // Electron uses appData to probe *other* profiles even with --user-data-dir.
  // A small temporary launcher sets both paths BEFORE loading production main.
  fs.writeFileSync(path.join(tmp,'package.json'),JSON.stringify({name:'desktop-games-preview',main:'start.cjs'}));
  fs.writeFileSync(path.join(tmp,'start.cjs'),'require('+JSON.stringify(__filename)+').start(__dirname,'+!!o.open+','+!!o.petting+');\n');
  return {tmp,profile,fixture,chat:o.chat,petting:o.petting,film:o.film?o.form:null,round:o.round,untimed:o.untimed};
}

exports.start=function start(tmp,open,petting){
  const {app,session,screen}=require('electron');
  const profile=path.join(tmp,'profile');
  assert.equal(path.resolve(app.commandLine.getSwitchValue('user-data-dir')),profile);
  app.setPath('appData',path.join(tmp,'app-data'));
  app.setPath('userData',profile);
  app.setPath('sessionData',profile);
  process.env.MOLE_BABY_DISABLE_UPDATES='1';
  process.env.ELECTRON_DEV='1';
  app.whenReady().then(()=>{
    const area=screen.getPrimaryDisplay().workArea;
    const petBounds={x:area.x+Math.round(area.width*.33)-80,y:area.y+Math.round(area.height*.63)-120,width:160,height:240};
    fs.writeFileSync(path.join(profile,'window-state.json'),JSON.stringify({petBounds,wandering:false,edgeHiding:false}));
    session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},
      (d,cb)=>cb({cancel:new URL(d.url).origin!==origin&&
        (open||!process.env.MOLE_CHAT_QA_PORT||d.url!=='http://127.0.0.1:'+process.env.MOLE_CHAT_QA_PORT+'/v1/chat/completions')}));
  });
  // Serve unbuilt clothing clips from the same read-only protocol as an install.
  const assets=require('../electron/original-assets.cjs');
  const register=assets.registerOriginalAssets;
  assets.registerOriginalAssets=protocol=>register(protocol,path.join(root,'public/assets/original/official'));
  if(open){
    app.once('browser-window-created',(_event,win)=>{
      win.webContents.once('did-finish-load',async()=>{
        try{
          assert.equal(new URL(win.webContents.getURL()).origin,origin);
          await win.webContents.executeJavaScript('('+openPlayMenu.toString()+')('+petting+')');
          fs.writeFileSync(path.join(tmp,'ready'),petting?'petting':'menu');
        }catch(e){fs.writeFileSync(path.join(tmp,'error'),e.stack);app.quit()}
      });
    });
  }
  require('../electron/main.cjs');
};

// Runs only for --open. No remote debugging session or automation remains
// attached once the user has the interactive menu.
async function openPlayMenu(petting){
  const wait=async query=>{
    for(let i=0;i<400;i++){
      const element=document.querySelector(query);
      if(element&&element.getBoundingClientRect().width)return element;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw Error('Missing '+query);
  };
  const body=await wait('.desktop-character');
  const pet=JSON.parse(localStorage.getItem('ramu-house-save-v1'));
  await wait(pet.wearing?'.desktop-character .official-ram-clip[data-loaded="true"]':'.desktop-character [data-loaded="true"]');
  if(petting)return;
  body.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
  const play=await wait('.pet-actions [aria-label="玩耍"]');
  play.click();
  await wait('.panel-play');
  const entries=Array.from(document.querySelectorAll('.desktop-play > button'));
  if(entries.length!==12||entries.slice(-3).map(el=>el.ariaLabel).join('/')!=='点点走/抓泡泡/和蝴蝶玩')
    throw Error('活动顺序不正确');
  for(const game of ['点点走','抓泡泡','和蝴蝶玩']){
    const button=await wait('.desktop-play button[aria-label="'+game+'"]');
    if(button.disabled)throw Error(game+'暂不可用');
  }
}

async function open(exe,args,env,tmp){
  const log=fs.openSync(path.join(tmp,'electron.log'),'a');
  const child=spawn(exe,args,{env,cwd:root,detached:true,windowsHide:true,stdio:['ignore',log,log]});
  fs.closeSync(log);
  let error;child.on('error',e=>{error=e});child.unref();
  const end=Date.now()+65000;
  for(;;){
    if(error)throw error;
    if(fs.existsSync(path.join(tmp,'error')))throw Error(fs.readFileSync(path.join(tmp,'error'),'utf8'));
    if(fs.existsSync(path.join(tmp,'ready'))){
      const petting=fs.readFileSync(path.join(tmp,'ready'),'utf8')==='petting';
      console.log(petting?'桌宠已打开，可以直接摸头。':'活动已打开，可选择点点走、抓泡泡或和蝴蝶玩。','退出请使用本次预览的托盘菜单。PID',child.pid);return;
    }
    if(child.exitCode!==null||Date.now()>end)throw Error('Preview not ready, inspect '+path.join(tmp,'electron.log'));
    await delay(200);
  }
}

// Browser input alone bypasses Windows hit-testing. Check whether the actual
// foreground game window receives an empty-space click without moving the
// user's pointer, clicking on another application or reading the desktop.
async function walkHitTest(app){
  if(process.platform!=='win32')return;
  const point=await app.evaluate(({BrowserWindow,screen})=>{
    const w=BrowserWindow.getAllWindows()[0],b=w.getBounds();
    return {...screen.dipToScreenPoint({x:b.x+Math.round(b.width*.7),y:b.y+Math.round(b.height*.6)}),
      hud:screen.dipToScreenPoint({x:b.x+Math.round(b.width*.5),y:b.y+34}),
      handle:w.getNativeWindowHandle().readUInt32LE(0)};
  });
  const script=`Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class DesktopGameHit {
  [StructLayout(LayoutKind.Sequential)] struct Point {public int x,y;}
  [DllImport("user32.dll")] static extern IntPtr WindowFromPhysicalPoint(Point p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flags);
  public static bool Check(int x,int y,long hwnd) {
    IntPtr child=WindowFromPhysicalPoint(new Point{x=x,y=y});
    return GetAncestor(child,2).ToInt64()==hwnd;
  }
}
'@
Write-Output ([DesktopGameHit]::Check(${point.hud.x},${point.hud.y},${point.handle}))
Write-Output ([DesktopGameHit]::Check(${point.x},${point.y},${point.handle}))`;
  const result=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:15000,encoding:'utf8'});
  assert.deepEqual(result.trim().split(/\s+/),['True','True'],'Windows did not route the HUD and the transparent target to the game');
  console.log('PASS Windows desktop hit test');
}

async function check(exe,args,env,{profile,fixture,film,round,untimed,petting,chat,provider}){
  const {_electron,expect}=require('@playwright/test');
  const {fitPetBounds}=require('../electron/desktop-geometry.cjs');
  const sharp=require('sharp');
  fs.mkdirSync(out,{recursive:true});
  const app=await _electron.launch({executablePath:exe,args,env,cwd:root,timeout:60000});
  try{
    const page=await app.firstWindow({timeout:45000});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(16000);
    const character=page.getByTestId('desktop-character');
    const model=character.locator('.ram-sprite').first();
    const state=()=>page.evaluate(()=>window.desktop.getState());
    const bounds=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getBounds());
    const btn=name=>page.getByRole('button',{name,exact:true});
    const loaded=async()=>{
      await expect(model).toBeVisible({timeout:45000});
      const painted=fixture.wearing?'.ram-outfit-source .official-ram-clip[data-loaded="true"]':'[data-loaded="true"]';
      await expect(character.locator(painted).first()).toBeVisible({timeout:45000});
      await expect(model).toHaveAttribute('data-color',fixture.color);
      if(fixture.wearing)await expect(character.locator('.ram-outfit-host')).toBeVisible();
    };
    await loaded();
    assert.equal(new URL(page.url()).origin,origin);
    assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile);
    await expect.poll(async()=>{const s=await state();return s.petMode&&s.windowVisible}).toBe(true);
    const identity=()=>page.evaluate(()=>{
      const {createdAt,color,growth,wearing,evolution}=JSON.parse(localStorage.getItem('ramu-house-save-v1'));
      return [createdAt,color,growth,wearing,evolution];
    });
    assert.deepEqual(await identity(),[fixture.createdAt,fixture.color,fixture.growth,fixture.wearing,fixture.evolution]);
    const initial=await bounds();
    const originalModel=await model.elementHandle();
    const sameModel=async mode=>assert(await model.evaluate((node,original)=>node===original,originalModel),
      mode+': the game replaced the live pet node');
    if(chat){
      await character.hover();
      await btn('进入小屋').click();
      await checkChat();
      assert.deepEqual(errors,[]);
      return;
    }
    if(petting){
      assert(['before','after'].includes(petting));
      const clip=require('../public/assets/original/flight/runtime.json').forms.senior.clips.down;
      const indices=new Map(clip.frames.map(({sourceFrame,index})=>[sourceFrame,index]));
      const rotor=character.locator('canvas[data-form=senior][data-sheet=flight]');
      const original=await rotor.elementHandle();
      // Decode the unmodified sheet independently of the renderer. Apply the
      // saved body colour, then compare the entire cell, including the crown.
      const reference=petting==='after'?await page.evaluateHandle(async({color,frames})=>{
        const [{tintAtlas},{petColorOffsets}]=await Promise.all([import('/src/atlas-tint.ts'),import('/src/pet-color.ts')]);
        const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d',{willReadFrequently:true});
        const decode=async kind=>{
          const img=new Image();
          img.src='/assets/original/flight/senior-'+kind+'.png';
          await img.decode();
          sheet.width=img.width;sheet.height=img.height;
          ctx.drawImage(img,0,0);
          return ctx.getImageData(0,0,img.width,img.height);
        };
        const pixels=await decode('neutral'),mask=await decode('mask');
        await tintAtlas(pixels.data,mask.data,petColorOffsets(color));
        ctx.putImageData(pixels,0,0);
        return Object.fromEntries(frames.map(({index})=>[index,ctx.getImageData(index%8*192,Math.floor(index/8)*208,192,208).data]));
      },{color:fixture.color,frames:clip.frames}):null;
      const verifyLoop=async action=>{
        const seen=await rotor.evaluate(async(canvas,{reference,action})=>{
          const ctx=canvas.getContext('2d'),root=canvas.closest('.ram-sprite');
          const seen=new Set(),start=performance.now();
          while(performance.now()-start<1100){
            await new Promise(requestAnimationFrame);
            if(root.dataset.action!==action||!canvas.dataset.loaded)continue;
            const {frame}=canvas.dataset;
            if(seen.has(frame))continue;
            const pixels=ctx.getImageData(0,0,192,208).data;
            const expected=reference[frame];
            if(!expected||pixels.some((v,i)=>v!==expected[i]))throw Error(action+': pixels differ from source cell '+frame);
            seen.add(frame);
            if(seen.size===Object.keys(reference).length)break;
          }
          return Array.from(seen,Number).sort((a,b)=>a-b);
        },{reference,action});
        assert.deepEqual(seen,[...indices.values()],action+': incomplete original loop');
        console.log('PASS',action,seen.length,'original cells pixel-matched');
      };
      const frames=[];
      const read=async()=>{
        const c=character.locator('canvas[data-loaded=true]').first();
        const meta=await c.evaluate(n=>({...n.dataset}));
        const rect=await character.boundingBox();
        const png=await app.evaluate(async({BrowserWindow},rect)=>{
          const web=BrowserWindow.getAllWindows()[0].webContents;
          const pic=await web.capturePage({x:Math.round(rect.x-18),y:Math.round(rect.y-26),width:136,height:146});
          return pic.toPNG().toString('base64');
        },rect);
        frames.push({meta,buf:Buffer.from(png,'base64'),at:Date.now()});
      };
      if(reference)await verifyLoop('idle');
      await read();
      await character.click();
      const begin=Date.now();
      await expect(model).toHaveAttribute('data-action','pet');
      await Promise.all([reference&&verifyLoop('pet'),(async()=>{
        for(const t of [100,250,430,620,820,1050,1280,1510,1780,2050,2270,2520,2790,3250]){
          await page.waitForTimeout(Math.max(0,t-Date.now()+begin));
          await read();
        }
      })()]);
      const files=await Promise.all(frames.map(async({buf},i)=>({
        input:await sharp(buf).resize(204,219).png().toBuffer(),left:i%5*204,top:Math.floor(i/5)*219
      })));
      await sharp({create:{width:1020,height:657,channels:3,background:'#fff9eb'}}).composite(files).png().toFile(path.join(out,reference?'petting-original.png':'petting-before.png'));
      console.log(frames.map(({meta:m})=>[m.sheet,m.frame,m.sourceFrame,m.rotorFrame,m.fanSpeed]));
      if(petting==='after'){
        assert(await rotor.evaluate((n,prev)=>n===prev,original));
        assert(frames.every(({meta:m})=>m.sheet==='flight'&&indices.get(+m.sourceFrame)===+m.frame));
        await reference.dispose();
        await expect(model).toHaveAttribute('data-action','idle');
        if(film){
          // Record only the live pet in this isolated window. Match the
          // renderer's timing and keep a narrow margin around the leaf tips.
          const rect=await character.boundingBox();
          const raw=await app.evaluate(async({BrowserWindow},rect)=>{
            const web=BrowserWindow.getAllWindows()[0].webContents;
            const frames=[],start=performance.now();
            let clicked=false;
            while(performance.now()-start<4400){
              const at=performance.now()-start;
              if(at>=800&&!clicked){
                clicked=true;
                const point={x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2),button:'left',clickCount:1};
                web.sendInputEvent({...point,type:'mouseDown'});
                web.sendInputEvent({...point,type:'mouseUp'});
              }
              const image=await web.capturePage({x:Math.round(rect.x-18),y:Math.round(rect.y-16),width:136,height:126});
              frames.push({at:Math.round(performance.now()-start),png:image.toPNG().toString('base64')});
              await new Promise(resolve=>setTimeout(resolve,Math.max(1,32-(performance.now()-start-at))));
            }
            return frames;
          },rect);
          const width=272,pageHeight=252;
          const images=await Promise.all(raw.map(({png})=>sharp(Buffer.from(png,'base64')).resize(width,pageHeight)
            .flatten({background:'#fff9eb'}).raw().toBuffer()));
          const delay=raw.map(({at},i)=>Math.max(10,(raw[i+1]?.at??at+150)-at));
          await sharp(Buffer.concat(images),{raw:{width,height:pageHeight*images.length,pageHeight,channels:3}})
            .gif({delay,loop:0}).toFile(path.join(out,'senior-original-frames.gif'));
          console.log('Captured',images.length,'live frames');
        }
      }
      assert.deepEqual(errors,[]);
      return;
    }
    const captures=[];
    const memories=()=>page.evaluate(createdAt=>{
      const data=JSON.parse(localStorage.getItem('ramu-companion-memory-v1:'+createdAt)||'{}');
      return data.events?.filter(e=>['walk','bubbles','butterfly'].includes(e.activity?.type)).map(e=>e.activity)??[];
    },fixture.createdAt);
    async function capture(id){
      const box=await character.boundingBox();
      const viewport=await page.evaluate(()=>({w:innerWidth,h:innerHeight}));
      assert(box?.width>10&&box.height>10,'No desktop model');
      const encoded=await app.evaluate(async({BrowserWindow})=>{
        const pic=await BrowserWindow.getAllWindows()[0].webContents.capturePage();
        return pic.toPNG().toString('base64');
      });
      const png=Buffer.from(encoded,'base64');
      fs.writeFileSync(path.join(out,id+'.png'),png);
      const {data,info}=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      const sx=info.width/viewport.w,sy=info.height/viewport.h;
      let clear=0,petPixels=0;
      for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
        const alpha=data[4*(y*info.width+x)+3];
        // A near-transparent hit surface catches target clicks on Windows.
        if(alpha<=2)clear++;
        if(alpha>128&&x>box.x*sx&&x<(box.x+box.width)*sx&&y>box.y*sy&&y<(box.y+box.height)*sy)petPixels++;
      }
      const ratio=clear/(info.height*info.width);
      captures.push({id,viewport,bounds:await bounds(),box,pixels:petPixels,transparent:ratio});
      assert(petPixels>100,id+': no painted pixels within pet bounds');
      if(id!=='menu'&&id!=='reading')assert(ratio>.55,id+': expected transparent desktop, got '+ratio);
    }
    async function recordAction(layer,butterfly=false){
      const {x,y,width,height}=await character.boundingBox();
      const right=x+width/2<await page.evaluate(()=>innerWidth/2);
      const rect=butterfly?{x:Math.round(x+width/2-(right?104:310)),y:Math.round(y+height/2-239),width:414,height:338}
        :{x:Math.round(x+width/2-207),y:Math.round(y+height/2-217),width:348,height:306};
      const dir=path.join(out,film+(butterfly?'-net':'-touch'));
      fs.mkdirSync(dir,{recursive:true});
      const {frames,times}=await app.evaluate(async({BrowserWindow},{rect,butterfly})=>{
        const web=BrowserWindow.getAllWindows()[0].webContents;
        const frames=[],times=[],start=performance.now();
        let tapped=false;
        while(performance.now()-start<(butterfly?8200:2130)){
          const ms=performance.now()-start;
          if(!butterfly&&ms>270&&!tapped){
            await web.executeJavaScript("document.querySelectorAll('.desktop-game-bubble')[1].click()");
            tapped=true;
          }
          const png=(await web.capturePage(rect)).toPNG();
          frames.push(png.toString('base64'));
          times.push(Math.round(performance.now()-start));
          await new Promise(r=>setTimeout(r,Math.max(1,38-(performance.now()-start-ms))));
        }
        return {frames,times};
      },{rect,butterfly});
      const files=frames.map((base64,i)=>{
        const name='frame-'+i+'.png';
        fs.writeFileSync(path.join(dir,name),Buffer.from(base64,'base64'));
        return "file '"+name+"'\nduration "+((times[i+1]??times[i]+370)-times[i])/1000;
      });
      fs.writeFileSync(path.join(dir,'frames.txt'),files.join('\n'));
      console.log('Recorded',frames.length,'transparent client frames',film);
      if(!butterfly)await expect(layer).toHaveAttribute('data-score','1');
    }
    for(const [mode,label] of [['walk','点点走'],['bubbles','抓泡泡'],['butterfly','和蝴蝶玩']]){
      await character.hover();
      await btn('玩耍').click();
      await expect(btn('桌面游戏')).toHaveCount(0);
      await expect(btn('默契传球')).toHaveCount(0);
      await expect(page.locator('.desktop-play > button')).toHaveCount(12);
      await expect(btn(label)).toBeEnabled();
      if(mode==='walk'){
        await capture('menu');
        const rows=await page.locator('.desktop-play > button').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().y));
        assert.deepEqual([...new Set(rows)].map(y=>rows.filter(row=>row===y).length),[4,4,4]);
        const last=await page.locator('.desktop-play > button').evaluateAll(els=>els.slice(-3).map(el=>el.ariaLabel));
        assert.deepEqual(last,['点点走','抓泡泡','和蝴蝶玩']);
      }
      await btn(label).click();
      const stage=page.locator('[data-desktop-game="'+mode+'"]');
      await expect(stage).toBeVisible();
      const layer=stage.locator('.desktop-game-layer');
      await expect(layer).toBeVisible();
      const s=await state();
      assert.equal(s.desktopGame,mode);
      const area=s.petWorkArea,game=await bounds();
      if(mode==='butterfly'){
        if(['win32','darwin'].includes(process.platform))assert.equal(s.mousePassthrough,true);
        assert(game.width<area.width||game.height<area.height);
        await expect(layer.locator('.desktop-game-hud,button')).toHaveCount(0);
      }else{
        assert.equal(s.mousePassthrough,false);
        for(const key of ['x','y','width','height'])assert(Math.abs(area[key]-game[key])<=2,mode+' '+key+': '+JSON.stringify({area,game}));
      }
      await loaded();
      await sameModel(mode);
      if(mode==='walk'){
        const before=await character.boundingBox();
        const center=await page.evaluate(()=>[Math.round(innerWidth/2),Math.round(innerHeight/2)]);
        await walkHitTest(app);
        await page.mouse.click(Math.round(center[0]/3),center[1]);
        await expect(model).toHaveAttribute('data-action','walk-left');
        await page.mouse.click(...center);
        await expect(model).toHaveAttribute('data-action','walk-right');
        await expect.poll(async()=>{
          const b=await character.boundingBox();
          return b&&Math.hypot(b.x-before.x,b.y-before.y);
        }).toBeGreaterThan(12);
      }else{
        const hit=async loc=>{
          await loc.waitFor({state:'visible'});
          const target=await loc.boundingBox();
          assert(target,'Missing '+mode+' target');
          await page.mouse.click(target.x+target.width/2,target.y+target.height/2);
        };
        if(mode==='bubbles'){
          await expect(layer.locator('time')).toHaveText('30s');
          const orbs=layer.locator('.desktop-game-bubble');
          if(film)await recordAction(layer);
          await hit(orbs.nth(0));
          await page.waitForTimeout(165);
          await hit(orbs.nth(film?2:1));
          await expect(layer).toHaveAttribute('data-combo','2');
          await expect(layer).toHaveAttribute('data-score',film?'3':'2');
          await page.waitForFunction(()=>document.querySelector('.desktop-game-layer')?.dataset.phase==='press',null,{polling:'raf',timeout:3500});
          await page.waitForTimeout(100);
          await capture('touch');
          await page.waitForFunction(()=>document.querySelector('.desktop-game-layer')?.dataset.phase==='contact',null,{polling:'raf',timeout:3500});
          await page.waitForTimeout(150);
        }else{
          await expect(layer).toHaveAttribute('data-phase','chase');
          if(film)await recordAction(layer,true);
          else {
            await page.waitForFunction(()=>document.querySelector('.desktop-game-layer')?.dataset.net==='swing',null,{polling:'raf',timeout:3000});
            await capture('swing');
            await expect(layer.locator('.desktop-game-hud,button')).toHaveCount(0);
          }
          await expect(layer).toHaveAttribute('data-phase','perched',{timeout:9000});
          await expect(layer).toHaveAttribute('data-net','away');
        }
      }
      await capture(mode);
      if(mode==='bubbles'&&round){
        const gold=layer.locator('.desktop-game-bubble[aria-label^="金"]');
        await expect(gold.first()).toBeInViewport({timeout:5000,ratio:.95});
        const box=await gold.first().boundingBox();
        await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
        await expect(layer).toHaveAttribute('data-score',film?'6':'5');
        await expect(layer).toHaveAttribute('data-done','true',{timeout:37000});
        await expect(layer.locator('.desktop-game-bubble:visible')).toHaveCount(0);
        await expect.poll(memories).toHaveLength(2);
        const first=(await memories())[1];
        assert.deepEqual(first,{type:'bubbles',count:film?4:3,gold:1,score:film?6:5,combo:first.combo,seconds:30});
        assert(first.combo>=2);
        await capture('round');
        await btn('再玩').click();
        await expect(layer).toHaveAttribute('data-done','false');
        await expect(layer).toHaveAttribute('data-score','0');
        await expect(layer.locator('.desktop-game-bubble:visible')).toHaveCount(4);
        for(let i=0;i<4;i++)await layer.locator('.desktop-game-bubble').nth(i).evaluate(b=>b.click());
        await expect(layer).toHaveAttribute('data-score','4');
        await expect(layer).toHaveAttribute('data-done','true',{timeout:37000});
        await expect(layer.locator('.desktop-game-hud')).toContainText('本局 4 个 · 上局 '+first.count+' 个');
        if(!film)await expect(layer.locator('.desktop-game-hud')).toContainText('新纪录');
        await expect.poll(memories).toHaveLength(3);
        assert.deepEqual((await memories())[2],{type:'bubbles',count:4,gold:0,score:4,combo:4,seconds:30});
        await capture('comparison');
        await btn('再玩').click();
        await layer.locator('.desktop-game-bubble').first().evaluate(b=>b.click());
        await expect(layer).toHaveAttribute('data-score','1');
      }
      let expected;
      if(mode==='walk'){
        // Wait for the destination after photographing the pet in motion.
        // Compare the logical anchor, independent of sprite animation or
        // extra transparent pixels around a large outfit on the native HWND.
        const pet=stage.locator('.compact-pet');
        await expect(layer).toHaveAttribute('data-score','1',{timeout:10000});
        let last=await pet.boundingBox(),settled=0;
        await expect.poll(async()=>{
          const next=await pet.boundingBox({timeout:1500});
          if(!next)throw Error('Missing live walk bounds');
          settled=Math.hypot(next.x-last.x,next.y-last.y)<.5?settled+1:0;
          last=next;
          return settled;
        },{timeout:10000,intervals:[100]}).toBeGreaterThanOrEqual(3);
        expected=fitPetBounds({x:area.x+last.x*s.petScale,y:area.y+last.y*s.petScale},area,s.petScale);
      }
      await sameModel(mode);
      if(mode==='bubbles')await btn('退出桌面游戏').click();
      else if(mode!=='butterfly')await page.keyboard.press('Escape');
      await expect(stage).toHaveCount(0);
      await expect.poll(async()=>{const s=await state();return s.petMode&&!s.companionPanel&&!s.desktopGame}).toBe(true);
      await loaded();
      await sameModel(mode+' exit');
      await expect.poll(memories).toHaveLength({walk:1,bubbles:round?3:1,butterfly:round?4:2}[mode]);
      if(mode==='butterfly')assert.equal((await memories()).at(-1).type,'butterfly');
      await expect.poll(async()=>{
        const b=await bounds();
        return Math.max(Math.abs(b.width-initial.width),Math.abs(b.height-initial.height));
      },{timeout:8000}).toBeLessThanOrEqual(2);
      const restored=await bounds(),body=await character.boundingBox();
      if(expected){
        const {petOffset,petScale}=await state();
        const actual={x:restored.x+petOffset.x*petScale,y:restored.y+petOffset.y*petScale};
        assert(Math.hypot(actual.x-expected.x,actual.y-expected.y)<=3,
          'Walk destination changed on Escape: '+JSON.stringify({expected,actual}));
        captures.at(-1).walkDestination={expected,actual};
      }
      const cx=restored.x+body.x+body.width/2,cy=restored.y+body.y+body.height/2;
      assert(cx>=area.x&&cy>=area.y&&cx<area.x+area.width&&cy<area.y+area.height,'Pet left the work area');
      assert.deepEqual(await identity(),[fixture.createdAt,fixture.color,fixture.growth,fixture.wearing,fixture.evolution]);
      console.log('PASS',mode,{game,restored});
    }
    await character.hover();
    const book=btn(untimed?'读书':'开始计时');
    await expect(book).toBeEnabled();
    await book.click();
    const reading=character.locator('[data-study-visible="true"] canvas[data-loaded="true"]').first();
    await expect(reading).toBeVisible({timeout:25000});
    await expect.poll(async()=>await reading.getAttribute('data-source-frame')).not.toBe(null);
    const first=await reading.getAttribute('data-source-frame');
    await expect.poll(async()=>await reading.getAttribute('data-source-frame')).not.toEqual(first);
    await capture('reading');
    await character.hover();
    await btn(untimed?'停止读书':'取消计时').click();
    await expect(reading).toHaveCount(0);
    console.log('PASS book action',untimed?'without timer':'with timer');
    if(round){
      await character.hover();
      await btn('进入小屋').click();
      await btn('照料回忆').click();
      await page.getByRole('button',{name:/抓泡泡.*最多抓到/}).click();
      const table=page.getByRole('region',{name:'抓泡泡记录'});
      await expect(table.locator('tbody tr')).toHaveCount(2);
      await expect(table.locator('tbody tr').first().locator('td').nth(1)).toHaveText('4');
      await expect(table.locator('tbody tr').last().locator('td').nth(4)).toHaveText(film?'6':'5');
      await page.locator('.diary-sections').screenshot({path:path.join(out,'bubble-memories.png')});
      await checkChat();
      console.log('PASS room bubble records: 2 full rounds, 1 abandoned replay');
    }
    async function checkChat(){
      const input=page.getByRole('textbox',{name:'和拉姆说句话'});
      const replies=page.locator('.ram-chat-log .is-ram');
      const readJournal=()=>page.evaluate(id=>JSON.parse(localStorage.getItem('ramu-chat-v1:'+id)||'{}'),fixture.createdAt);
      await btn(round?'聊天':'和拉姆聊天').click();
      await expect(btn('前往设置')).toBeVisible();
      await expect(input).toBeDisabled();
      await expect(btn('发送')).toBeDisabled();
      await expect(page.locator('.ram-chat-prompts,.ram-introduction,.ram-nickname')).toHaveCount(0);
      await expect(replies).toHaveCount(0);
      assert.deepEqual((await readJournal()).lines??[],[]);
      assert.equal(provider.requests.length,0);
      await page.locator('.ram-chat').screenshot({path:path.join(out,'chat-no-api.png')});
      await btn('前往设置').click();
      const settings=page.locator('.settings-chat-provider');
      await settings.locator('input[type=url]').fill(provider.url);
      await btn('保存设置').click();
      await expect(settings).toContainText('聊天设置已保存');
      await btn('聊天').click();
      await expect(input).toBeEnabled();
      await expect(page.locator('.ram-chat-prompts,.ram-introduction,.ram-nickname')).toHaveCount(0);
      const send=async text=>{await input.fill(text);await input.press('Enter')};
      const question='上次我们抓了多少个泡泡？';
      await send(question);
      await expect(replies).toHaveCount(1);
      await expect(replies.last()).toContainText(provider.answer);
      assert.equal(provider.requests[0].turn.text,question);
      if(round){
        assert.equal(provider.requests[0].bubbleRecord.latest.count,4);
        assert.equal(provider.requests[0].bubbleRecord.previous.count,film?4:3);
      }
      await send('叫我小芽');
      await expect(replies).toHaveCount(2);
      assert.equal((await readJournal()).memories[0].text,'小芽');
      await send('给我变个魔术吧');
      await expect(page.locator('.ram-chat-log [role=alert]')).toContainText('没有返回完整');
      await expect(replies).toHaveCount(2);
      await send(question);
      await expect(page.locator('.ram-chat-log [role=alert]')).toContainText('503');
      assert.equal(provider.requests.length,4);
      assert.equal(provider.requests[2].importantMemories[0].text,'小芽');
      assert.deepEqual((await readJournal()).lines.filter(x=>x.role==='ram').map(x=>x.text),[provider.answer,'称呼测试']);
      const beforeClear=await readJournal();
      await btn('设置').click();
      await page.locator('button[aria-controls=preference-chat]').click();
      await settings.locator('.settings-chat-clear').click();
      await expect(settings).toContainText('聊天设置已清除');
      await btn('聊天').click();
      await expect(btn('前往设置')).toBeVisible();
      await expect(input).toBeDisabled();
      await expect(btn('发送')).toBeDisabled();
      await expect(replies).toHaveCount(2);
      assert.equal(provider.requests.length,4);
      assert.deepEqual((await readJournal()).lines,beforeClear.lines);
      console.log('PASS no API, provider-only replies, memory, malformed response, 503 and clearing API');
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({initial,captures,memories:await memories(),errors},null,2));
  }finally{await app.close()}
}

async function main(){
  const o=options();
  const exe=o.electron?path.resolve(o.electron):require('electron');
  assert(fs.existsSync(exe),'Electron is missing');
  await verifyServer();
  const qa=prepare(o);
  console.log('QA:',qa.tmp);
  const args=[qa.tmp,'--user-data-dir='+qa.profile];
  const env={...process.env,ELECTRON_DEV:'1',MOLE_BABY_DISABLE_UPDATES:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  if(o.open)await open(exe,args,env,qa.tmp);
  else if(o.chat||o.round){
    const requests=[],answer='API-test-'+require('node:crypto').randomUUID();
    const server=require('node:http').createServer(async(req,res)=>{
      let body='';
      for await(const part of req)body+=part;
      const data=JSON.parse(body);
      requests.push(JSON.parse(data.messages[1].content));
      const response=[{text:answer},{text:'称呼测试',memories:[{kind:'name',text:'小芽'}]},{}][requests.length-1];
      res.writeHead(response?200:503,{'Content-Type':'application/json'});
      res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(response)}}]}));
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    env.MOLE_CHAT_QA_PORT=String(server.address().port);
    const provider={requests,answer,url:'http://127.0.0.1:'+server.address().port};
    try{await check(exe,args,env,{...qa,provider})}finally{server.close()}
  }else await check(exe,args,env,qa);
}

if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
