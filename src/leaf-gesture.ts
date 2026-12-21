export const leafGestures = {
  curious: {label:'好奇张望',duration:7200,base:'look-around'},
  shy: {label:'害羞', duration:6600, base:'mood-content'},
} as const;
export type LeafGesture = keyof typeof leafGestures;
export const isLeafGesture = (action:string): action is LeafGesture => Object.hasOwn(leafGestures,action);
export const gestureNames = Object.keys(leafGestures) as LeafGesture[];
const clamp = (n:number) => Math.min(1, Math.max(0,n));
const mix = (a:number,b:number,t:number) => a+(b-a)*t;
export function ease(a:number,b:number,t:number) {
  const u=clamp((t-a)/(b-a));
  return u*u*(3-2*u);
}
const pulse = (t:number,a:number,b:number,c:number,d:number) => ease(a,b,t)*(1-ease(c,d,t));
function keys(t:number, points:number[][]) {
  for(let i=1;i<points.length;i++){
    const [a,x]=points[i-1], [b,y]=points[i];
    if(t<b) return mix(x,y,ease(a,b,t));
  }
  return points[points.length-1][1];
}
const blink=(t:number,at:number)=>pulse(t,at-.075,at,at+.035,at+.14);
const beat=(t:number,n:number)=>Math.sin(t*2*Math.PI*n/6);

export function gesturePose(action:LeafGesture,ms:number){
  // The approved preview uses a six-unit timeline, independent of display FPS.
  const t=6*clamp(ms/leafGestures[action].duration);
  const p={squash:.023*beat(t,2),left:3.6*beat(t,3),right:4.7*beat(t,2),
    foldL:0,foldR:0,lean:0,lower:0,slant:0,lookX:0,lookY:0,eye:1,eyeR:1,smile:0,blush:0,heart:0,question:0};
  if(action==='shy')shy(t,p);else curious(t,p);
  return p;
}
export type GesturePose = ReturnType<typeof gesturePose>;
function curious(t:number,p:GesturePose) {
  // Gaze leads the torso. Leave a pause on each target and let the tips settle last.
  const lean=(u:number)=>keys(u,[[0,0],[.46,0],[1.05,6],[1.62,6],[2.32,-7],[3.05,-7],
    [3.85,5],[4.59,5],[5.33,-1],[5.76,0]]);
  p.lean=lean(t);
  p.slant=-.72*p.lean;
  p.left+=lean(t-.09)*1.45;
  p.right-=lean(t-.16)*1.7;
  p.lookX=keys(t,[[0,0],[.2,0],[.5,4],[1.47,4],[1.9,-4],[3,-4],[3.45,4],[4.55,4],[4.93,0]]);
  p.lookY=keys(t,[[0,0],[.54,-3],[1.48,-3],[2.07,2],[2.89,2],[3.56,-4],[4.57,-4],[5.1,0]]);
  p.eyeR=p.eye=(1-blink(t,1.57))*(1-blink(t,3.16))*(1-blink(t,5.18));
  p.question=pulse(t,.8,1.31,4.13,4.91);
}

function shy(t:number,p:GesturePose) {
  const hide=pulse(t,.83,1.3,3.72,4.24);
  const peek=pulse(t,1.78,2.2,2.95,3.22);
  p.foldL=pulse(t,.79,1.24,3.78,4.22)-peek*.67;
  p.foldR=pulse(t,.91,1.36,3.85,4.33);
  p.squash+=keys(t,[[0,0],[.61,.09],[.8,-.035],[1.31,.17],[2.22,.03],[2.91,.03],
    [3.3,.19],[3.67,.2],[4.17,-.06],[4.4,.055],[4.65,0],[5.13,.04],[5.8,0]]);
  p.slant=keys(t,[[0,0],[.51,4],[1.28,0],[2.22,-6],[3.27,0],[4.52,4],[5.8,0]]);
  p.lean=-peek*7+4*pulse(t,4,4.63,5.2,5.85);
  p.lower=hide*4-peek*3;
  p.lookX=keys(t,[[0,0],[.23,0],[.38,4],[.78,4],[1.28,0],[2,-3],[2.27,-3],[2.49,3],[2.99,3],[3.19,0]]);
  p.lookY=keys(t,[[0,0],[.43,0],[.78,3],[2.2,0],[3,1],[4,-2],[5.25,-2],[5.75,0]]);
  p.eye=(1-blink(t,.64))*(1-.96*hide*(1-peek));
  p.eyeR=p.eye*(1-peek);
  p.smile=pulse(t,3.82,4.15,5.05,5.39);
  p.blush=pulse(t,.29,.88,4.92,5.83);
  p.left+=keys(t,[[0,0],[.67,11],[.89,-13],[1.26,0],[3.86,0],[4.24,-19],[4.51,8],[4.82,-3],[5.21,0]]);
  p.right+=keys(t,[[0,0],[.63,7],[.9,-11],[1.26,0],[3.84,0],[4.32,-18],[4.59,9],[4.84,-4],[5.21,0]]);
  p.heart=clamp((t-4.06)/1.64);
}
// Each contour is a chain of cubic segments. The two end poses share knots,
// including the edge where the underside of the leaf turns toward the viewer.
function curve(coords:number[],move:(x:number,y:number,i:number)=>number[]){
  let d='M';
  for(let i=0;i<coords.length;i+=2) {
    if(i%6===2) d+=' C';
    d+=move(coords[i],coords[i+1],i).map(v=>v.toFixed(2)).join(' ')+' ';
  }
  return d+'Z';
}
const leaves=[
  {
    full:[84,94, 84,48,68,35,46,48, 20,62,22,90,38,97, 54,105,65,82,73,78, 80,75,81,92,84,94],
    folded:[84,94, 69,81,45,95,49,126, 50,148,62,157,78,155, 95,152,99,134,89,117, 85,111,85,100,84,94],
    light:[82,81, 79,47,65,41,49,51, 26,64,25,85,39,87, 51,90,59,66,70,66, 77,66,78,74,82,81],
    foldedLight:[82,95, 66,87,47,103,52,126, 55,144,65,151,76,146, 86,141,87,130,83,117, 81,109,82,100,82,95],
    shade:'#609a38',
  },{
    full:[84,94, 74,47,96,22,131,28, 165,34,191,77,170,91, 155,102,135,98,126,83, 113,61,92,72,84,94],
    folded:[84,94, 96,78,132,83,138,113, 146,146,126,164,105,155, 89,148,90,130,94,116, 98,101,88,98,84,94],
    light:[84,83, 79,46,102,25,130,31, 162,37,184,77,171,76, 152,76,131,44,112,46, 98,47,93,61,84,83],
    foldedLight:[86,93, 103,83,128,90,134,114, 140,140,122,155,109,147, 97,140,106,124,103,112, 101,100,93,96,86,93],
    shade:'#539b22',
  }
];
export function leaf(index:number,p:GesturePose){
  const {full,folded,light,foldedLight,shade}=leaves[index];
  const f=index?p.foldR:p.foldL, swing=index?p.right:p.left;
  const side=index?1:-1;
  const root=point(p,84,93);
  const peek=index?Math.max(0,p.foldR-p.foldL):0;
  function surface(from:number[],to:number[]) {
    return curve(from,(x,y,i)=>{
      const u=clamp(Math.abs(x-84)/(index?91:56));
      // Lag increases along the blade. The tip arcs out before shielding the eyes.
      const bend=swing*(.24*u+.76*u*u)*(1-f);
      const bow=4*f*(1-f)*u;
      const down=clamp((to[i+1]-94)/61);
      return [root[0]+mix(x,to[i],f)-84+side*26*bow+peek*16*down,
        root[1]+mix(y,to[i+1],f)-93+bend-6*bow-p.squash*62*down*f];
    });
  }
  return {edge:surface(full,folded), lit:surface(light,foldedLight), shade};
}

export function point(p:GesturePose,x:number,y:number) {
  const h=(170-y)/87, stretch=1+p.squash*(.68-.29*h);
  return [100+(x-100)*stretch+p.lean*h,170+(y-170)*(1-p.squash)+p.slant*(x-100)/40*h];
}
export function body(p:GesturePose) {
  const move=(x:number,y:number)=>point(p,x,y);
  const edge=[39,137,39,113,66,83,99,83,132,83,160,112,160,137,160,159,137,170,98,170,59,170,39,159,39,137];
  const top=[39,137,39,113,66,83,99,83,128,83,151,103,157,123,158,149,122,160,88,160,53,160,39,155,39,137];
  const gloss=[54,109,63,97,82,90,93,90,102,90,106,99,99,101,81,102,74,108,62,114,56,117,51,114,54,109];
  return {edge:curve(edge,move),top:curve(top,move),gloss:curve(gloss,move)};
}
