import type {Plugin} from 'vite';
import type {BookPageFrame,BookPageLayouts} from '../src/reading-page-layout';

type ExportedControl=BookPageFrame['controls'][number]&{path?:string};
type BookLayouts=Record<string,{frames:(Omit<BookPageFrame,'controls'|'purchases'>&{controls:ExportedControl[]})[]}>;
const pageControls=new Set(['pre_btn','next_btn','close_btn']);

// Indexed by the original petBookView.swf btnmc/__idN_/btn_1 symbols.
const handbookItems=[
 '180064','180060','180055',
 '180047','180020',
 '180022','180049','180014',
 '180002','180001','180008',
 '180003','180005','180009','180024',
 '180004','180023','180097','180115',
];

/** Retain the paper bounds and interactive button bounds from the export. */
export function packReadingGeometry(layouts:BookLayouts):BookPageLayouts {
 const unique=new Map<string,number>(),frames:BookPageFrame[]=[];
 const books=Object.fromEntries(Object.entries(layouts).map(([id,layout])=>[id,
  layout.frames.map(({rect,viewRect,controls})=>{
   const close=controls.find(control=>/close/i.test(control.name));
   const purchases=id==='supplies'?controls.flatMap(({path,rect})=>{
    const index=path?.match(/^btnmc\/__id(\d+)_\/btn_1$/)?.[1];
    const itemId=index===undefined?undefined:handbookItems[Number(index)];
    return itemId?[{itemId,rect}]:[];
   }):[];
   const frame:BookPageFrame={rect,viewRect,controls:controls.filter(control=>pageControls.has(control.name)||control===close)
    .map(({name,rect})=>({name,rect}))};
   if(purchases.length)frame.purchases=purchases;
   const key=JSON.stringify(frame),existing=unique.get(key);
   if(existing!==undefined)return existing;
   const index=frames.push(frame)-1;
   unique.set(key,index);
   return index;
  }),
 ]));
 return {books,frames};
}

function packFurnitureMask<T extends {mask:string[]}>({mask,...bounds}:T){
 if(mask.length!==32||mask.some(row=>!/^[0-9a-f]{8}$/i.test(row)))throw Error('Invalid furniture alpha mask');
 return {...bounds,mask:Buffer.from(mask.join(''),'hex').toString('base64')};
}

export function runtimeAssetData():Plugin {
 return {name:'runtime-asset-data',enforce:'pre',transform(code,id){
  if(id.endsWith('/public/assets/original/reading-books/layout.json')){
   return JSON.stringify(packReadingGeometry(JSON.parse(code)));
  }
  if(id.endsWith('/public/assets/original/furniture/bounds.json')){
   const bounds=JSON.parse(code) as Record<string,{mask:string[]}>;
   return JSON.stringify(Object.fromEntries(Object.entries(bounds).map(([key,art])=>[key,packFurnitureMask(art)])));
  }
  if(id.endsWith('/public/assets/original/reading-books/shelf-bounds.json')){
   return JSON.stringify(packFurnitureMask(JSON.parse(code)));
  }
 }};
}
