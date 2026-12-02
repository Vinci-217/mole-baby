// Derive close selection rectangles and a small alpha hit map from source art.
// The original images are never modified.
const sharp=require('sharp'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),catalog=[
 ...require('../../public/assets/original/furniture/catalog.json'),
 ...require('../../public/assets/original/furniture/pet-shop-catalog.json'),
 ...require('../../public/assets/original/furniture/archive-catalog.json'),
];
const items=[...catalog.map(x=>[x.id,x.image]),...['leaf-rug','cushion','plant','bookcase','tea-table','lamp','leaf-clock','picture','certificate'].map(id=>[id,`./assets/generated/school/furniture/${id}.png`]),['message-board','./assets/original/message-board/board.png'],['music-box','./assets/original/furniture/music-box.png']];
(async()=>{const output={};for(const[id,url]of items){const {data,info}=await sharp(path.join(root,'public',url.replace('./',''))).ensureAlpha().raw().toBuffer({resolveWithObject:true});let left=info.width,top=info.height,right=0,bottom=0;for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(data[(y*info.width+x)*4+3]>8){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1)}const width=right-left,height=bottom-top,mask=[];for(let row=0;row<32;row++){let bits=0;for(let col=0;col<32;col++){let hit=false;for(let y=top+Math.floor(row*height/32);y<top+Math.ceil((row+1)*height/32)&&!hit;y++)for(let x=left+Math.floor(col*width/32);x<left+Math.ceil((col+1)*width/32);x++)if(data[(y*info.width+x)*4+3]>8){hit=true;break}if(hit)bits|=1<<col}mask.push((bits>>>0).toString(16).padStart(8,'0'))}output[id]={imageWidth:info.width,imageHeight:info.height,left,top,width,height,mask}}fs.writeFileSync(path.join(root,'public/assets/original/furniture/bounds.json'),JSON.stringify(output)+'\n');console.log('Furniture bounds and alpha masks:',Object.keys(output).length)})().catch(e=>{console.error(e);process.exitCode=1});
