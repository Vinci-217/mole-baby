type Point = [x:number, y:number, z:number];
const tau = Math.PI * 2;

function unit(x:number, y:number, z:number):Point {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

function cross([x,y,z]:Point, [a,b,c]:Point):Point {
  return [y*c-z*b, z*a-x*c, x*b-y*a];
}

const dot = (a:Point,b:Point) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

// Truncate the edges of an icosahedron at one third, then project the
// vertices and seams onto a unit sphere. The white areas form 20 hexagons.
function panels() {
  const poles:Point[] = [[0,0,1],[0,0,-1]];
  for (let i=0; i<10; i++) {
    const a = tau*i/10 - Math.PI/2;
    poles.push(unit(2*Math.cos(a), 2*Math.sin(a), i%2 ? -1 : 1));
  }
  const pentagons:Point[][] = [], seams:Point[][] = [];
  const corner = (a:Point,b:Point) => unit(2*a[0]+b[0], 2*a[1]+b[1], 2*a[2]+b[2]);
  function arc(a:Point,b:Point) {
    return Array.from({length:5},(_,i)=>{
      const j = 4-i;
      return unit(j*a[0]+i*b[0], j*a[1]+i*b[1], j*a[2]+i*b[2]);
    });
  }
  for (const p of poles) {
    const neighbours = poles.filter(q=>q!==p && dot(p,q)>0);
    const u = cross(p,neighbours[0]), v = cross(p,u);
    const angle = (q:Point) => Math.atan2(dot(q,v),dot(q,u));
    const corners = neighbours.sort((a,b)=>angle(a)-angle(b)).map(q=>corner(p,q));
    pentagons.push(corners.flatMap((c,i)=>arc(c,corners[(i+1)%5]).slice(0,4)));
    for (const q of neighbours) {
      if (poles.indexOf(q)>poles.indexOf(p)) seams.push(arc(corner(p,q),corner(q,p)));
    }
  }
  return {pentagons,seams};
}

const {pentagons,seams} = panels();

/** Positive spin rolls right. Tilt adds a signed turn about the vertical axis. */
export function drawFootball(ctx:CanvasRenderingContext2D, x:number, y:number, radius:number, spin:number, tilt=0):void {
  if (!(radius>0)) return;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(radius,radius);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const outline = new Path2D();
  outline.arc(0,0,1,0,tau);
  ctx.fillStyle = '#fffefa';
  ctx.fill(outline);
  ctx.save();
  ctx.clip(outline);

  // A fixed camera pitch makes the far panels roll over the horizon.
  // Only the leather rotates. Illumination stays in the meadow's frame.
  const cs = Math.cos(spin), ss = Math.sin(spin), ct = Math.cos(tilt), st = Math.sin(tilt);
  const ca = Math.cos(.66), sa = Math.sin(.66), cp = Math.cos(.48), sp = Math.sin(.48);
  function project([a,b,c]:Point):Point {
    const up = ca*b-sa*c, depth = sa*b+ca*c;
    const h = cs*a-ss*up, v = ss*a+cs*up;
    const px = ct*h+st*depth, pz = ct*depth-st*h;
    return [px,cp*v+sp*pz,cp*pz-sp*v];
  }
  function trace(points:Point[], closed:boolean) {
    // Start a pentagon on its visible side. Intersect edges crossing z=0
    // with the true horizon, joining them along the silhouette of the ball.
    const vertices = points.map(project);
    const start = closed ? vertices.findIndex(p=>p[2]>=0) : 0;
    if (start<0) return;
    let a = vertices[start], exit = 0;
    if (a[2]>=0) ctx.moveTo(a[0],a[1]);
    for (let i=1; i<vertices.length+Number(closed); i++) {
      const b = vertices[(start+i)%vertices.length];
      if ((a[2]<0)!==(b[2]<0)) {
        const t = a[2]/(a[2]-b[2]);
        const angle = Math.atan2(a[1]*(1-t)+b[1]*t, a[0]*(1-t)+b[0]*t);
        if (b[2]<0) {
          ctx.lineTo(Math.cos(angle),Math.sin(angle));
          exit = angle;
        } else if (closed) {
          ctx.arc(0,0,1,exit,angle,Math.sin(angle-exit)<0);
        } else ctx.moveTo(Math.cos(angle),Math.sin(angle));
      }
      if (b[2]>=0) ctx.lineTo(b[0],b[1]);
      a=b;
    }
    if (closed) ctx.closePath();
  }
  ctx.beginPath();
  for (const line of seams) trace(line,false);
  ctx.strokeStyle = '#8393b0';
  ctx.lineWidth = .028;
  ctx.stroke();

  ctx.beginPath();
  for (const group of pentagons) trace(group,true);
  ctx.fillStyle = '#25304a';
  ctx.strokeStyle = '#172038';
  ctx.lineWidth = .032;
  ctx.fill();
  ctx.stroke();
  const shade = ctx.createRadialGradient(-.31,-.42,.12,-.12,-.19,1.22);
  shade.addColorStop(0,'rgba(255,255,254,.35)');
  shade.addColorStop(.43,'rgba(226,247,255,0)');
  shade.addColorStop(.68,'rgba(79,139,203,.16)');
  shade.addColorStop(.84,'rgba(53,92,174,.42)');
  shade.addColorStop(1,'rgba(175,224,255,.68)');
  ctx.fillStyle = shade;
  ctx.fill(outline);
  ctx.fillStyle = 'rgba(255,255,255,.82)';
  ctx.beginPath();
  ctx.ellipse(-.43,-.63,.165,.067,-.59,0,tau);
  ctx.moveTo(-.595,-.45);
  ctx.ellipse(-.64,-.45,.045,.04,0,0,tau);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = .055;
  ctx.strokeStyle = '#25334d';
  ctx.stroke(outline);
  ctx.restore();
}
