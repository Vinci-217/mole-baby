import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {care,createPet,getItem,parseSave,STAGES} from './game';
import {buyFurniture,placeFurniture,duplicateFurniture,removeFurniture,placementKey,normalizeRoom,canOwn,isRoomInteractiveFurniture,hasPlacedMusicBox,
  furnitureStack,moveFurnitureLayer,saveRoomLayout,applyRoomLayout,deleteRoomLayout,clearRoomFurniture,MAX_PLACED_FURNITURE,MUSIC_BOX_ID} from './room-furnishings';
import {furnitureById,furnitureImage,furniturePixelWidth,FURNITURE} from './furniture-catalog';
import {isFurnitureEffect,isRamFurniture,roomFurnitureAction} from './room-furniture-actions';
import {RAM_BOOKS,READING_SHELF_ID} from './reading-books';
import {FURNITURE_PRICE} from './economy';
import {furnitureArt,furnitureHit} from './furniture-art';
const now=1_700_000_000_000,p=()=>({...createPet('叶叶','blue',now),coins:1000});
describe('saved room layouts',()=>{
 it('keeps placements, depth, copies and scenery across save, clear, reload and apply',()=>{
  const placed=[
   {id:'plant',instanceId:'plant-front',x:52,y:64,scale:1.4,order:9},
   {id:'plant',instanceId:'plant-back',x:48,y:62},
   {id:READING_SHELF_ID,x:34,y:60,shelfPage:1,order:4},
  ];
  const original={...p(),room:{owned:['plant'],placed}};
  const saved=saveRoomLayout(original,'  花园  ','berry-picnic',now);
  const layout=saved.room!.layouts![0];
  const cleared=clearRoomFurniture(buyFurniture(saved,'picture').state);
  expect(cleared.room).toMatchObject({owned:['plant','picture'],placed:[],layouts:[layout]});
  const reopened=parseSave(JSON.stringify(cleared),now+1000)!;
  const result=applyRoomLayout(reopened,layout.id)!;
  expect(result.backgroundId).toBe('berry-picnic');
  expect(result.state.room).toMatchObject({placed,layouts:[{name:'花园'}]});
  const afterDelete=deleteRoomLayout(result.state,layout.id);
  expect(afterDelete.room!.placed).toEqual(placed);
  expect(applyRoomLayout(afterDelete,layout.id)).toBeUndefined();
 });
 it('moves the selected copy by one layer without changing its coordinates',()=>{
  const placed=[
   {id:'plant',instanceId:'a',x:50,y:55},
   {id:'plant',instanceId:'b',x:50,y:70},
   {id:'plant',instanceId:'c',x:50,y:10,order:6},
  ];
  const original={...p(),room:{owned:['plant'],placed}};
  const moved=moveFurnitureLayer(original,'a',1);
  const order=(state:typeof moved)=>furnitureStack(state.room!.placed).map(placementKey);
  expect(order(moved)).toEqual(['b','a','c']);
  expect(moved.room!.placed[0]).toMatchObject(placed[0]);
  expect(order(moveFurnitureLayer(moved,'a',-1))).toEqual(['a','b','c']);
  expect(moveFurnitureLayer(moved,'c',1)).toBe(moved);
 });
});
describe('independent furniture copies and free layout',()=>{
 it('unlocks a design once and places multiple copies without charging or replacing earlier copies',()=>{
  const bought=buyFurniture(p(),'plant');expect(bought.state.coins).toBe(920);expect(buyFurniture(bought.state,'plant').ok).toBe(false);
  const one=placeFurniture(bought.state,'plant',20,12),two=placeFurniture(one,'plant',70,87);
  expect(two.coins).toBe(920);expect(two.room!.placed).toHaveLength(2);expect(two.room!.placed[0]).toEqual(one.room!.placed[0]);expect(new Set(two.room!.placed.map(placementKey)).size).toBe(2);
 });
 it('duplicates a placed piece with its size and contents, and returns just that copy to storage',()=>{
  const original={id:READING_SHELF_ID,x:100,y:5,scale:1.4,order:7,shelfPage:1};
  const saved={...p(),room:{owned:[],placed:[original]}};
  const duplicated=duplicateFurniture(saved,READING_SHELF_ID);
  const [first,copy]=duplicated.room!.placed;
  expect(first).toEqual(original);
  expect(copy).toMatchObject({id:READING_SHELF_ID,x:94,y:9,scale:1.4,order:8,shelfPage:1});
  expect(placementKey(copy)).not.toBe(placementKey(first));
  expect(duplicated.coins).toBe(saved.coins);
  expect(removeFurniture(duplicated,placementKey(copy)).room).toEqual(saved.room);
 });
 it('keeps the room intact when a duplicate cannot be placed',()=>{
  const occupied=Array.from({length:MAX_PLACED_FURNITURE},(_,i)=>({id:'plant',instanceId:`piece-${i}`,x:50,y:56}));
  const saved={...p(),room:{owned:['plant'],placed:occupied}};
  expect(duplicateFurniture(saved,'piece-0')).toBe(saved);
  expect(duplicateFurniture(saved,'missing-piece')).toBe(saved);
 });
 it('allows every owned type anywhere, including wall decorations on open scenes, while respecting unlocks',()=>{
  expect(placeFurniture(p(),'plant',40,32)).toEqual(p());
  const owned=buyFurniture(p(),'plant').state;
  for(const y of [0,15,50,100])expect(placeFurniture(owned,'plant',40,y).room!.placed[0].y).toBe(y);
  expect(placeFurniture(p(),'message-board',2,95).room!.placed).toHaveLength(1);
  expect(canOwn(p(),'certificate-language')).toBe(false);
  const graduate={...p(),education:{lessons:{language:3},graduated:{language:now}}};
  expect(placeFurniture(graduate,'certificate-language',10,85).room!.placed).toHaveLength(1);
 });
 it('requires purchasing and placing the music box and drops only unowned legacy boxes',()=>{
  const initial=p(),legacy={...initial,room:{owned:[],placed:[{id:MUSIC_BOX_ID,x:72,y:65},{id:'message-board',x:5,y:40}]}},
   restored=parseSave(JSON.stringify(legacy),now)!;
  expect(restored.room?.placed).toEqual([{id:'message-board',x:5,y:40}]);
  expect(canOwn(initial,MUSIC_BOX_ID)).toBe(false);
  expect(hasPlacedMusicBox(restored)).toBe(false);
  expect(placeFurniture(restored,MUSIC_BOX_ID,72,65)).toBe(restored);
  expect(buyFurniture({...restored,coins:0},MUSIC_BOX_ID).ok).toBe(false);
  const purchase=buyFurniture(restored,MUSIC_BOX_ID);
  expect(purchase.ok).toBe(true);
  expect(purchase.state.coins).toBe(initial.coins-FURNITURE_PRICE);
  expect(hasPlacedMusicBox(purchase.state)).toBe(false);
  const musicBox=placeFurniture(purchase.state,MUSIC_BOX_ID,72,65);
  const saved=parseSave(JSON.stringify(musicBox),now)!;
  const piece=saved.room?.placed.find(piece=>piece.id===MUSIC_BOX_ID)!;
  expect(piece).toMatchObject({x:72,y:65});
  expect(furnitureById(MUSIC_BOX_ID)).toMatchObject({price:FURNITURE_PRICE,sourceId:'160169'});
  expect(saved.coins).toBe(purchase.state.coins);
  expect(hasPlacedMusicBox(saved)).toBe(true);
  expect(hasPlacedMusicBox(removeFurniture(saved,placementKey(piece)))).toBe(false);
 });
 it('moves, scales and removes only the selected instance, and retains the others through a save round trip',()=>{
  const first=placeFurniture(buyFurniture(p(),'plant').state,'plant',40,20),two=placeFurniture(first,'plant',70,75),a=two.room!.placed[0],b=two.room!.placed[1];
  const changed=placeFurniture(two,'plant',12,95,placementKey(a),.42,5);
  expect(changed.room!.placed[0]).toMatchObject({x:12,y:95,scale:.42,order:5});expect(changed.room!.placed[1]).toEqual(b);
  const restored=parseSave(JSON.stringify(changed),now+1)!;expect(restored.room).toEqual(changed.room);expect(restored.createdAt).toBe(two.createdAt);expect(restored.color).toBe(two.color);expect(restored.inventory).toEqual(two.inventory);
  expect(removeFurniture(restored,placementKey(a)).room!.placed).toEqual([b]);
 });
 it('keeps legacy furniture keys and coordinates and permits updates without reinitializing the room',()=>{
  const legacy={...p(),room:{owned:['plant','picture'],placed:[{id:'plant',x:40,y:72},{id:'picture',x:60,y:30}]}};
  const loaded=parseSave(JSON.stringify(legacy),now)!;expect(loaded.room).toEqual(legacy.room);
  const changed=placeFurniture(loaded,'picture',50,80,'picture',.7);expect(changed.room!.placed[0]).toEqual(legacy.room.placed[0]);expect(changed.room!.placed[1]).toEqual({id:'picture',x:50,y:80,scale:.7});
  expect(removeFurniture(changed,'picture').room!.placed).toHaveLength(1);
 });
 it('reopens a large valid room with its notes, reading progress and furniture intact',()=>{
  const ids=FURNITURE.map(item=>item.id);
  const room={owned:ids,placed:ids.slice(0,MAX_PLACED_FURNITURE).map((id,index)=>({
   id,instanceId:`room-piece-${index}`.padEnd(100,'x'),x:50.12345678901234,y:60.23456789123456,scale:1.15,order:index,
  }))};
  const notes=Array.from({length:40},(_,index)=>({id:`note-${index}`,text:'叶'.repeat(240),reply:'好'.repeat(240),createdAt:now,done:false}));
  const statHistory=Array.from({length:40},()=>({at:now,reason:'日'.repeat(100),delta:{hunger:-1,thirst:-1,happiness:1,cleanliness:-1,health:-1,energy:-1}}));
  const reading={pages:Object.fromEntries(RAM_BOOKS.map(book=>[book.id,book.pages.length-1]))};
  const save=JSON.stringify({...p(),room,notes,statHistory,reading});
  expect(save.length).toBeGreaterThan(100_000);
  expect(parseSave(save,now)).toMatchObject({room,notes,statHistory,reading});
 });
 it('places archived small-house and garden designs through the existing warehouse and save workflow',()=>{
  const chair='original-160002', garden='original-1220005', wall='original-160012';
  expect(furnitureById(chair)).toMatchObject({name:'木制方椅',originalArea:'house',surface:'floor'});
  expect(furnitureById(garden)).toMatchObject({name:'树根木椅',originalArea:'garden',surface:'floor'});
  expect(furnitureById(wall)).toMatchObject({name:'绿色蘑菇壁灯',surface:'wall'});
  expect(furniturePixelWidth(chair)).toBeCloseTo(furnitureById(chair)!.pixelWidth!*.68);
  let pet=p();
  for(const id of [chair,garden,wall]){
   pet=placeFurniture(buyFurniture(pet,id).state,id,40,65);
  }
  expect(pet.room?.placed.map(piece=>piece.id)).toEqual([chair,garden,wall]);
  expect(parseSave(JSON.stringify(pet),now)?.room).toEqual(pet.room);
  expect(buyFurniture(pet,'original-161447').ok).toBe(false);
  expect(furnitureById('original-1220429')).toBeUndefined();
 });
 it('validates identities and imported numeric bounds without collapsing different copies of the same design',()=>{
  const room=normalizeRoom({owned:['plant','plant','unknown'],placed:[{id:'plant',x:500,y:10},{id:'plant',x:30,y:70},{id:'plant',instanceId:'piece-2',x:20,y:30,scale:9},{id:'leaf-clock',x:50,y:90},{id:'plant',instanceId:'piece-2',x:80,y:50},{id:'plant',instanceId:'bad/key',x:40,y:80},{id:'plant',x:NaN,y:NaN}]})!;
  expect(room.owned).toEqual(['plant']);expect(room.placed).toEqual([{id:'plant',x:100,y:10},{id:'plant',instanceId:'piece-2',x:20,y:30,scale:3},{id:'leaf-clock',x:50,y:90}]);
  const bought=buyFurniture(p(),'plant').state;for(const [x,y,scale]of [[NaN,40,1],[40,Infinity,1],[-1,20,1],[10,20,0],[10,20,4]])expect(placeFurniture(bought,'plant',x,y,undefined,scale)).toBe(bought);
  expect(placeFurniture(bought,'plant',20,20,'missing')).toBe(bought);
  const full={...bought,room:{...bought.room!,placed:Array.from({length:MAX_PLACED_FURNITURE},(_,i)=>({id:'plant',instanceId:`piece-${i}`,x:40,y:50}))}};expect(placeFurniture(full,'plant',40,50)).toBe(full);
 });
 it('uses close visible bounds for every artwork and rejects transparent gaps when picking an object',()=>{
  const source=JSON.parse(readFileSync('public/assets/original/furniture/bounds.json','utf8'));
  source['reading-shelf']=JSON.parse(readFileSync('public/assets/original/reading-books/shelf-bounds.json','utf8'));
  for(const item of FURNITURE){
   const a=furnitureArt(item.id);
   expect(a.width).toBeGreaterThan(0);expect(a.height).toBeGreaterThan(0);
   expect(a.left+a.width).toBeLessThanOrEqual(a.imageWidth);expect(a.top+a.height).toBeLessThanOrEqual(a.imageHeight);
   expect(Buffer.from(a.mask!,'base64').toString('hex')).toBe(source[item.id].mask.join(''));
  }
  const id='original-160221';
  for(let row=0;row<32;row++)for(let column=0;column<32;column++){
   const hit=Boolean(parseInt(source[id].mask[row],16)&(1<<column));
   expect(furnitureHit(id,(column+.5)/32,(row+.5)/32)).toBe(hit);
  }
  expect(furnitureHit('plant',-1,.5)).toBe(false);expect(furnitureHit('plant',.5,1.1)).toBe(false);
 });
 it('activates archived pet furniture using its saved placement and normal ownership',()=>{
  const swing='original-160206';
  expect(isRoomInteractiveFurniture(swing)).toBe(true);
  expect(canOwn(p(),swing)).toBe(false);
  expect(placeFurniture(p(),swing,50,60)).toEqual(p());
  const first=placeFurniture(buyFurniture(p(),swing).state,swing,50,60);
  expect(parseSave(JSON.stringify(first),now)?.room).toEqual(first.room);
  expect(furnitureImage(swing)).toBe('./assets/original/furniture-actions/160206/idle.webp');
  const clip=roomFurnitureAction(swing)!;
  expect(clip.frames).toBe(38);
  expect(clip.durationMs).toBeGreaterThan(0);
  expect(roomFurnitureAction('original-160688')).toBeUndefined();
 });
 it('distinguishes the owner’s Ram, furniture effects with embedded characters, and dialogue',()=>{
  const props=['original-160058','original-1220013','original-161431','original-160237','original-1220079','original-1220143',
   'original-161363','original-1220394','original-1220322','original-1220183','original-1220317'];
  for(const id of props){
   expect(isFurnitureEffect(id)).toBe(true);
   expect(isRamFurniture(id)).toBe(false);
   expect(isRoomInteractiveFurniture(id)).toBe(true);
  }
  for(const id of ['original-160202','original-160203','original-160206','original-160208','original-160229','original-160773','original-160840','original-160889']){
   expect(isFurnitureEffect(id)).toBe(false);
   expect(isRamFurniture(id)).toBe(true);
   const motion=roomFurnitureAction(id)!;
   const clip=JSON.parse(readFileSync(`public/assets/original/furniture-actions/${motion.assetKey}/clip.json`,'utf8'));
   expect(clip.frameMap).toHaveLength(motion.frames);
   expect(clip.pages.every((page:{mask?:string})=>Boolean(page.mask))).toBe(true);
  }
  const picnic=JSON.parse(readFileSync('public/assets/original/furniture-actions/1220317/clip.json','utf8'));
  expect(picnic.frameMap).toHaveLength(142);
  expect(picnic.pages.every((page:{mask?:string})=>!page.mask)).toBe(true);
  expect(isRamFurniture('original-161496')).toBe(false);
  expect(isRoomInteractiveFurniture('original-161496')).toBe(false);
  expect(isRoomInteractiveFurniture('original-160424')).toBe(true);
  expect(isRamFurniture('original-160424')).toBe(true);
  expect(isFurnitureEffect('original-160424')).toBe(false);
  expect(roomFurnitureAction('original-160424')).toBeUndefined();
 });
 it('keeps the legacy wheel in saved rooms as a static furnishing',()=>{
  const id='original-160089';
  expect(isFurnitureEffect(id)).toBe(false);
  expect(isRoomInteractiveFurniture(id)).toBe(false);
  const stocked=placeFurniture(buyFurniture(p(),id).state,id,43,62);
  expect(canOwn(stocked,id)).toBe(true);
  expect(parseSave(JSON.stringify(stocked),now)?.room).toEqual(stocked.room);
 });
 it('places the two original pet-shop facilities and keeps their one-shot source lengths',()=>{
  for(const [id,frames] of [['pet-shop-slide',216],['pet-shop-wheel',188]] as const){
   expect(canOwn(p(),id)).toBe(false);
   const purchase=buyFurniture(p(),id);
   expect(purchase.ok).toBe(true);
   const stocked=placeFurniture(purchase.state,id,45,56);
   expect(parseSave(JSON.stringify(stocked),now)?.room).toEqual(stocked.room);
   expect(isRamFurniture(id)).toBe(true);
   expect(isFurnitureEffect(id)).toBe(false);
   expect(roomFurnitureAction(id)).toMatchObject({frames,playOnce:true});
   const clip=JSON.parse(readFileSync(`public/assets/original/furniture-actions/${id}/clip.json`,'utf8'));
   expect(clip.fps).toBe(24);
   expect(clip.frameMap).toHaveLength(frames);
   expect(clip.pages.every((page:{mask?:string})=>Boolean(page.mask))).toBe(true);
  }
 });
 it('opens both old bath previews without keeping the tub in the room or the inventory',()=>{
  const id='ram-bath';
  const placed=[{id,x:45,y:56},{id:'plant',x:50,y:55}];
  const original={...p(),growth:STAGES[1].threshold};
  const layout={id:'layout-a',name:'花园',backgroundId:'ramu-home'};
  const furnitureSave={...original,room:{owned:[id,'plant'],placed,layouts:[{...layout,placed}]}};
  const careSave={...original,inventory:{...original.inventory,[id]:1},room:{
   owned:['plant'],placed:placed.slice(1),layouts:[{...layout,placed:placed.slice(1)}],
  }};
  for(const old of [furnitureSave,careSave]){
   const restored=parseSave(JSON.stringify(old),now)!;
   expect(restored.coins).toBe(original.coins);
   expect(restored.inventory).toEqual(original.inventory);
   expect(restored.room?.owned).toEqual(['plant']);
   expect(restored.room?.placed).toEqual(placed.slice(1));
   expect(restored.room?.layouts?.[0]).toMatchObject({...layout,placed:placed.slice(1)});
   expect(buyFurniture(restored,id).ok).toBe(false);
   expect(care(restored,'wash',id,now).ok).toBe(false);
  }
  expect(isRamFurniture(id)).toBe(false);
  expect(getItem(id)).toBeUndefined();
 });
});
