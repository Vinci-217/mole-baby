const {importAppModule}=require('./import-app-module.cjs');
const PET_SIZE = Object.freeze({ width: 160, height: 240 });
const PET_PADDING = Object.freeze({ left: 30, right: 30, top: 71, bottom: 61 });

function scaledPetMetrics(scale=1){
 return {size:{width:Math.round(160*scale),height:Math.round(240*scale)},padding:Object.fromEntries(Object.entries(PET_PADDING).map(([key,n])=>[key,n*scale]))};
}
module.exports.scaledPetMetrics=scaledPetMetrics;
/** Transparent margins may leave the work area; the 100×108 pet body may not. */
function fitPetBounds(bounds, area,scale=1) {
  const {size:PET_SIZE,padding:PET_PADDING}=scaledPetMetrics(scale);
  const left = area.x - PET_PADDING.left;
  const right = area.x + area.width - PET_SIZE.width + PET_PADDING.right;
  const top = area.y - PET_PADDING.top;
  const bottom = area.y + area.height - PET_SIZE.height + PET_PADDING.bottom;
  const x = Number.isFinite(bounds?.x) ? bounds.x : area.x + area.width - PET_SIZE.width - 6;
  const y = Number.isFinite(bounds?.y) ? bounds.y : area.y + area.height - PET_SIZE.height - 8;
  return {
    x: Math.round(left <= right ? Math.max(left, Math.min(x, right)) : (left + right) / 2),
    y: Math.round(top <= bottom ? Math.max(top, Math.min(y, bottom)) : (top + bottom) / 2),
    ...PET_SIZE,
  };
}

// Only an actual body touch docks. Order resolves an exact corner tie stably.
function cornerSide(bounds, area,scale=1) {
  const {size:PET_SIZE,padding:PET_PADDING}=scaledPetMetrics(scale);
  const distances = [
    ['left', Math.abs(bounds.x + PET_PADDING.left - area.x)],
    ['right', Math.abs(area.x + area.width - bounds.x - PET_SIZE.width + PET_PADDING.right)],
    ['top', Math.abs(bounds.y + PET_PADDING.top - area.y)],
    ['bottom', Math.abs(area.y + area.height - bounds.y - PET_SIZE.height + PET_PADDING.bottom)],
  ];
  let closest = null;
  let distance = Infinity;
  for (const [side, gap] of distances) if (gap <= 1 && gap < distance) { closest = side; distance = gap; }
  return closest;
}

function cornerBounds(bounds, area, side,scale=1) {
  const {size:PET_SIZE,padding:PET_PADDING}=scaledPetMetrics(scale);
  const next = { ...bounds };
  if (side === 'left') next.x = area.x - PET_PADDING.left;
  if (side === 'right') next.x = area.x + area.width - PET_SIZE.width + PET_PADDING.right;
  if (side === 'top') next.y = area.y - PET_PADDING.top;
  if (side === 'bottom') next.y = area.y + area.height - PET_SIZE.height + PET_PADDING.bottom;
  return fitPetBounds(next, area,scale);
}

/** Renderer target translation; native bounds remain anchored to the body edge. */
function edgeOffset(side,pose,form='junior',scale=1) {
 if(pose==='visible'||!['tucking','hidden','peek'].includes(pose))return{x:0,y:0};
 const profile=require('./edge-visibility.json').forms[form]??require('./edge-visibility.json').forms.junior;
 const amount=profile[pose==='peek'?'peek':'hidden'][side]*scale;if(!Number.isFinite(amount))return{x:0,y:0};
 return {x:side==='left'?-amount:side==='right'?amount:0,y:side==='top'?-amount:side==='bottom'?amount:0};
}

function canAnimateDesktop(state) {
  return state.visible && state.petMode && state.petCanMove && !state.panel && !state.dragging && !state.interacting;
}

/** Deliberate roaming in a wider, bounded area around the last manual placement. */
function nearbyWanderTarget(bounds,area,anchor=bounds,random=Math.random,scale=1){
 const start=fitPetBounds(bounds,area,scale),home=fitPetBounds(anchor,area,scale);
 const distance=28+Math.round(random()*36),angle=random()*Math.PI*2;
 const x=Math.max(home.x-150,Math.min(home.x+150,start.x+Math.cos(angle)*distance));
 const y=Math.max(home.y-100,Math.min(home.y+100,start.y+Math.sin(angle)*distance*.65));
 return fitPetBounds({...start,x,y},area,scale);
}

module.exports = { scaledPetMetrics, PET_SIZE, PET_PADDING, fitPetBounds, cornerSide, cornerBounds, edgeOffset, canAnimateDesktop, nearbyWanderTarget };

let chatLayout;
module.exports.chatLayoutReady = importAppModule('desktop-chat-layout.mjs').then(layout => { chatLayout = layout; });

/** Expand the transparent host around the controls and the unchanged pet. */
function chatPanelBounds(base, area, scale) {
  const {size}=scaledPetMetrics(scale);
  const boxes=chatLayout.desktopChatLayout({...base,...size},area,scale);
  const {input,reply}=boxes;
  const x=Math.floor(Math.min(base.x,input.x,reply.x));
  const y=Math.floor(Math.min(base.y,input.y,reply.y));
  const right=Math.ceil(Math.max(base.x+size.width,input.x+input.width,reply.x+reply.width));
  const bottom=Math.ceil(Math.max(base.y+size.height,input.y+input.height,reply.y+reply.height));
  return {
    bounds:{x,y,width:right-x,height:bottom-y},
    panelSide:'right',
    geometry:{petX:base.x-x,petY:base.y-y,...chatLayout.chatPanelGeometry(boxes,{x,y}),scale:1},
  };
}

/** A pocket follows the pet without changing its physical anchor. */
function compactPanelBounds(base, area,scale=1,layout='compact') {
  if(layout==='chat')return chatPanelBounds(base,area,scale);
  const {size:PET_SIZE,padding:PET_PADDING}=scaledPetMetrics(scale);
  const gap=20*scale,margin=4;
  const width=Math.round(212*scale),height=Math.round(216*scale);
  const right=base.x+PET_PADDING.left+100*scale+gap,left=base.x+PET_PADDING.left-width-gap;
  const side=right+width<=area.x+area.width-margin?'right':'left';
  const x=Math.round(Math.max(area.x+margin,Math.min(side==='right'?right:left,area.x+area.width-width-margin)));
  const y=Math.round(Math.max(area.y+margin,Math.min(base.y+PET_PADDING.top-54*scale,area.y+area.height-height-margin)));
  const hostX=Math.min(base.x,x),hostY=Math.min(base.y,y);
  return {bounds:{x:hostX,y:hostY,width:Math.max(base.x+PET_SIZE.width,x+width)-hostX,height:Math.max(base.y+PET_SIZE.height,y+height)-hostY},panelSide:side,geometry:{petX:base.x-hostX,petY:base.y-hostY,panelX:x-hostX,panelY:y-hostY,panelWidth:width,panelHeight:height,scale:1}};
}
module.exports.compactPanelBounds=compactPanelBounds;

/** Reserve transparent space around the pet's logical screen anchor. */
function effectWindowBounds(base,area,effect,scale=1,allowInwardPadding=false){
 const {size:PET_SIZE}=scaledPetMetrics(scale);
 // Reserve a few pixels for fractional CSS registration and antialiased ink.
 const margin=4*scale;
 if(allowInwardPadding){
  const fit=(anchor,length,start,extent,areaStart,areaLength)=>{
   const near=Math.floor(Math.min(anchor,anchor+start-margin));
   const far=Math.ceil(Math.max(anchor+length,anchor+start+extent+margin));
   const size=Math.min(areaLength,far-near);
   return [Math.max(areaStart,Math.min(near,areaStart+areaLength-size)),size];
  };
  const [x,width]=fit(base.x,PET_SIZE.width,effect.x,effect.width,area.x,area.width);
  const [y,height]=fit(base.y,PET_SIZE.height,effect.y,effect.height,area.y,area.height);
  return {x,y,width,height};
 }
 const x=Math.floor(Math.min(base.x,Math.max(area.x,base.x+effect.x-margin)));
 const y=Math.floor(Math.min(base.y,Math.max(area.y,base.y+effect.y-margin)));
 const right=Math.ceil(Math.max(base.x+PET_SIZE.width,Math.min(area.x+area.width,base.x+effect.x+effect.width+margin)));
 const bottom=Math.ceil(Math.max(base.y+PET_SIZE.height,Math.min(area.y+area.height,base.y+effect.y+effect.height+margin)));
 return {x,y,width:right-x,height:bottom-y};
}
module.exports.effectWindowBounds=effectWindowBounds;
