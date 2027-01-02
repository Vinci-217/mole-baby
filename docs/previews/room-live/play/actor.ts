// Art direction from the supplied diary cover (leaf silhouette, eyes) and the
// pink "悄悄告诉你" illustration. All joints are sampled at the same instant.
export type Pen=CanvasRenderingContext2D
export type Point={x:number;y:number}
export const tau=Math.PI*2
export const clamp=(n:number,min=0,max=1)=>Math.min(max,Math.max(min,n))
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const smooth=(t:number)=>clamp(t)**2*(3-2*clamp(t))

export function oval(c:Pen,x:number,y:number,w:number,h:number,fill:string|CanvasGradient,rotation=0){
  c.fillStyle=fill;c.beginPath();c.ellipse(x,y,w,h,rotation,0,tau);c.fill()
}
export function path(c:Pen,d:string,fill:string|CanvasGradient,stroke='',width=2){
  const shape=new Path2D(d)
  if(fill){c.fillStyle=fill;c.fill(shape)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(shape)}
}
export function shadow(c:Pen,x:number,y:number,r:number,height:number){
  c.save()
  c.translate(x,y);c.scale(1,.24)
  const fade=clamp(1-height/235,.26,1)
  const extent=r*(.72+.43*fade)
  const g=c.createRadialGradient(0,0,0,0,0,extent)
  g.addColorStop(0,'#345820a8');g.addColorStop(.58,'#4b752a80');g.addColorStop(1,'#4b752a00')
  c.globalAlpha*=fade
  oval(c,0,0,extent,extent,g);c.restore()
}

export interface Pose extends Point{
  lift:number
  compression:number
  lean:number
  flutter:number
  gaze:Point
  joy:number
  surprise:number
  blink:number
  effort:number
}
export function neutralPose():Pose{
  return {x:188,y:408,lift:0,compression:0,lean:0,flutter:0,gaze:{x:0,y:0},joy:0,surprise:0,blink:0,effort:0}
}
const leafShape=new Path2D('M-2 3 C0 -13 10 -32 32 -37 C57 -43 78 -28 75 -9 C72 9 53 11 36 6 Q13 -2 -2 3 Z')
function leaf(c:Pen,side:number,p:Pose,t:number){
  c.save()
  // Both leaves hinge at the crown. The outer halves catch up after landing.
  c.scale(side,1)
  const drag=p.flutter+.043*Math.sin(t*3+side*1.25)+side*p.lean*.64
  c.rotate(drag)
  c.transform(1-side*p.gaze.x*.073,drag*.25,0,1+Math.cos(t*3.3+side)*.038,0,0)
  const g=c.createLinearGradient(0,-38,4,10)
  g.addColorStop(0,'#c3ef74');g.addColorStop(.58,'#8fda47');g.addColorStop(1,'#71c934')
  c.fillStyle=g;c.fill(leafShape)
  c.save();c.clip(leafShape)
  path(c,'M-4 2 C17 -28 31 -4 52 -6 Q72 -8 74 -28 L84 12 L-4 14Z','#55ac32')
  path(c,'M5 -14 Q36 -48 64 -27 Q34 -39 5 -14Z','#e7fc9b')
  oval(c,57,-29,6,2,'#f7ffccbb',.45)
  oval(c,65,-23,2.6,1.4,'#f7ffccbb',.65)
  c.restore()
  c.strokeStyle='#376f21';c.lineWidth=3.1;c.stroke(leafShape)
  c.restore()
}
export function drawRam(c:Pen,p:Pose,t:number){
  const {x,y,lift,compression:s,gaze,joy,blink,effort,surprise}=p
  const h=88*(1-s),w=1+s*.67
  const lean=p.lean,cheek='#c03770'
  shadow(c,x,y+1,56,lift)
  c.save()
  c.translate(x,y-lift)
  // Hold the foot on the grass; move the crown and face separately from it.
  c.transform(w,0,-lean*.74,1-s,0,0)
  c.lineJoin='round';c.lineCap='round'
  const base=clamp(lift/15)
  const b=17-base*10
  const body=new Path2D('M0 -88 C32 -88 52 -64 52 -36 C52 -13 36 -1 '+b+' -1 Q0 -1 '+(-b)+' -1 C-36 -1 -52 -13 -52 -36 C-52 -64 -32 -88 0 -88Z')
  const g=c.createLinearGradient(-8,-86,12,0)
  g.addColorStop(0,'#ffb7e4');g.addColorStop(.56,'#ff86cf');g.addColorStop(1,'#f95bad')
  c.fillStyle=g;c.fill(body)
  c.save();c.clip(body)
  path(c,'M-57 -37 C-49 8 34 -5 45 -27 Q51 -37 48 -58 L65 2 L-54 6Z','#df3c8c99')
  path(c,'M-47 -51 Q-45 -74 -19 -81 Q-10 -81 -18 -76 Q-35 -73 -42 -52Z','#ffe2ef')
  oval(c,-44,-45,2,3,'#ffebf6')
  c.restore();c.strokeStyle=cheek;c.lineWidth=3.25;c.stroke(body)
  c.save();c.translate(-gaze.x*4,-87);c.rotate(-lean*.53)
  leaf(c,-1,p,t);leaf(c,1,p,t);c.restore()
  // Twin-lobed sclera and pupils share a gaze target, not a rotating texture.
  c.translate(gaze.x*10,-43+gaze.y*6)
  c.rotate(-lean*.53)
  c.scale(1-.06*Math.abs(gaze.x),88/h)
  for(const side of [-1,1]){
    oval(c,side*31,11,8,4.8,'#ff4c93aa',side*.13)
    oval(c,side*32,9,4,1.2,'#ffc5d9c9',side*.13)
  }
  const close=clamp(Math.max(blink,joy*.98,effort*.96))
  if(close<.61){
    c.save();c.scale(1-.04*effort,(1-close*.81)*(1+.08*surprise))
    const eyes='M0 -12 C-13 -30 -33 -17 -32 2 C-31 21 -14 24 0 13 C14 24 31 21 32 2 C33 -17 13 -30 0 -12Z'
    path(c,eyes,'#fff','#a33767',2.1)
    path(c,'M-30 5 Q-23 21 0 10 Q22 21 30 5 Q25 27 0 12 Q-25 27 -30 5','#e5e3ed')
    for(const side of [-1,1]){
      const ex=side*13.1+gaze.x*6,ey=gaze.y*6
      oval(c,ex,ey,5.75,10.2,'#421829')
      oval(c,ex,ey+5.8,3.5,2.6,'#813246')
      oval(c,ex-1,ey-3.5,2.1,3.7,'#fff')
      oval(c,ex+2.4,ey+3,1.15,1.3,'#fff9e1')
    }
    c.restore()
  }else{
    for(const side of [-1,1]){
      c.save();c.scale(side,1)
      path(c,effort>.5?'M22 -8 L9 0 L22 5':joy>.5?'M7 1 Q16 -13 25 0':'M7 0 Q15 6 25 -1','','#652135',3.4)
      c.restore()
    }
  }
  c.translate(0,20-3*clamp(gaze.y))
  if(joy>.16){
    c.save();c.scale(.44+.64*joy,.4+.58*joy)
    path(c,'M-15 -3 Q-1 3 15 -3 Q10 14 0 14 Q-11 14 -15 -3Z','#8a2141','#7f1838',1.9)
    path(c,'M-8 9 Q0 2 8 9 Q0 17 -8 9Z','#ff849b');c.restore()
  }else if(surprise>.25)oval(c,0,3,3.8,3+3*surprise,'#85213e')
  else path(c,'M-6 1 Q0 6 6 1','','#7a1a3e',2.1)
  c.restore()
}

// The two wings fold around the thorax. Hovering and perching have different beats.
export function butterfly(c:Pen,at:Point,t:number,perch:number,tilt:number){
  c.save();c.translate(at.x,at.y);c.rotate(tilt)
  const beat=mix(Math.cos(t*27+Math.sin(t*3)),Math.sin(t*5),perch)
  for(const side of [-1,1]){
    c.save();c.scale(side*(.67+.32*beat),1)
    c.rotate(-beat*.15)
    path(c,'M0 2 C7 -31 38 -28 26 -5 Q23 0 16 1 C36 12 11 27 3 10 L0 5Z','#fa8756','#973952',2.7)
    path(c,'M3 2 Q5 -13 19 -17 Q28 -16 22 -9 Q18 -2 3 2 M4 5 Q23 2 16 12 Q9 16 4 5','#ffdb61')
    oval(c,18,-12,3,3,'#fffcce');oval(c,11,9,2,2,'white')
    path(c,'M0 0 Q2 -13 8 -12','','#7d4931',1.6)
    c.restore()
  }
  oval(c,0,3,3.4,9,'#794335');oval(c,0,-4,4.1,4.1,'#59342b')
  c.restore()
}
