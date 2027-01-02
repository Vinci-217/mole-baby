import type {NetPose} from './motion'
type Pen = CanvasRenderingContext2D
const turn = 2*Math.PI

function ellipse(x:number,y:number,rx:number,ry=rx,angle=0){
  const shape = new Path2D()
  shape.ellipse(x,y,rx,ry,angle,0,turn)
  return shape
}

function line(c:Pen,shape:Path2D,width:number,color:string){
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke(shape)
}

export function drawStar(c:Pen,x:number,y:number,r:number,angle:number):void {
  if(!(r>0))return
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.scale(r/24,r/24)
  c.lineJoin = 'round'
  const gradient = c.createLinearGradient(0,-20,0,22)
  gradient.addColorStop(0,'#fff5a0')
  gradient.addColorStop(.42,'#ffdd3f')
  gradient.addColorStop(1,'#ff9312')
  const star = new Path2D('M-4 -20 Q0 -27 4 -20 L10 -10 21 -8 Q28 -7 22 -1 L14 7 16 17 Q18 24 11 21 L0 16 -11 21 Q-18 24 -16 17 L-14 7 -22 -1 Q-28 -7 -21 -8 L-10 -10Z')
  line(c,star,6,'#985018db')
  line(c,star,3.4,'#fffbea')
  c.fillStyle = gradient
  c.fill(star)
  c.fillStyle = 'white'
  c.fill(new Path2D('M-17 -5 L-7 -7 -1 -17 L-5 -4Z'))
  c.restore()
}

export function drawBubble(c:Pen,x:number,y:number,r:number,gold:boolean,time:number,pressure=0):void {
  if(!(r>0))return
  c.save()
  c.translate(x,y)
  const wave = .022*Math.sin(time*3.5+r)
  c.scale(r*(1+wave+.21*pressure)/44,r*(1-wave-.23*pressure)/44)
  // Keep a round top but draw an inward curve where the crown pushes the film.
  const shell=pressure>0?new Path2D('M-44 0 C-44 -59 44 -59 44 0 C44 25 26 47 12 '+(42-7*pressure)+
    ' Q0 '+(46-23*pressure)+' -12 '+(42-7*pressure)+' C-26 47 -44 25 -44 0Z'):ellipse(0,0,44)
  const film = c.createRadialGradient(-3,-4,3,0,0,44)
  film.addColorStop(0,gold?'#fff7bc83':'#fffaff35')
  film.addColorStop(.64,gold?'#ffd561c9':'#7bdbff77')
  film.addColorStop(.91,gold?'#fda327ed':'#6fc2efdd')
  film.addColorStop(1,gold?'#ffefb1':'#ebfbff')
  c.fillStyle = film
  c.fill(shell)
  line(c,shell,5.4,gold?'#a15508cf':'#366498b5')
  line(c,shell,2.8,'#ffffff')
  c.clip(shell)
  c.rotate(.11*Math.sin(time*2+r)*(1-pressure))
  c.fillStyle = gold?'#fff699':'#ffc3f2'
  c.fill(new Path2D('M-32 19 C-18 33 10 40 32 16 Q11 49 -17 34Z'))
  c.fillStyle = '#fffaba'
  c.fill(new Path2D('M-35 10 Q-33 30 -8 38 Q-32 35 -35 10'))
  c.fillStyle = 'white'
  c.fill(new Path2D('M-32 -14 C-31 -27 -9 -40 1 -35 Q4 -31 -5 -29 Q-15 -27 -24 -14 Q-32 -6 -32 -14'))
  c.fill(ellipse(-33,-5,3,4))
  c.fill(ellipse(22,22,8,2.5,-.6))
  if(gold)drawStar(c,0,0,20,.15*Math.sin(time*4))
  c.translate(gold?34:22,gold?-26:-19)
  const glint = (gold?9:5)+2*Math.cos(time*5)
  c.scale(glint*.84,glint)
  c.fill(new Path2D('M0 -1 Q.14 -.12 .94 0 Q.14 .1 0 1 Q-.14 .1 -.94 0 Q-.14 -.12 0 -1'))
  c.restore()
}

export function drawTarget(c:Pen,x:number,y:number,time:number):void {
  c.save()
  c.translate(x,y)
  const phase = time-Math.floor(time)
  const mark = ellipse(0,0,17,6.5)
  c.fillStyle = '#ffbb3978'
  c.fill(mark)
  line(c,mark,4.5,'#953e0fcb')
  line(c,mark,2.6,'#fffadd')
  c.fillStyle = '#fffce8'
  c.fill(ellipse(0,0,5,2.4))
  c.globalAlpha *= (1-phase)**1.4
  const ripple = ellipse(0,0,19+phase*20,7+phase*10)
  line(c,ripple,3.4,'#df7921')
  line(c,ripple,1.9,'#fffbd6')
  c.restore()
}

// Two pairs of wings pivot around the thorax. The far wing folds first.
export function drawButterfly(c:Pen,x:number,y:number,flap:number,tilt:number,alpha=1){
  c.save()
  c.translate(x,y)
  c.rotate(tilt)
  c.globalAlpha=alpha
  c.lineCap='round'
  const body=new Path2D('M-6 -12 Q-1 -10 0 -3 Q2 -10 6 -12 M0 -5 Q-1 3 0 9')
  line(c,body,4,'#fffbed')
  line(c,body,1.7,'#613956')
  for(const side of [-1,1]){
    c.save()
    c.scale(side*(.17+.83*flap)*(1+side*tilt*.26),1)
    c.rotate((1-flap)*-.34)
    const back=new Path2D('M1 1 C14 -6 21 10 13 15 C6 21 3 10 1 1Z')
    const front=new Path2D('M1 3 C0 -8 18 -26 23 -17 C27 -9 16 6 1 3Z')
    const gradient=c.createLinearGradient(1,0,21,-14)
    gradient.addColorStop(0,'#ffeda1')
    gradient.addColorStop(.45,'#ffb453')
    gradient.addColorStop(.8,'#ff7495')
    gradient.addColorStop(1,'#e05498')
    for(const wing of [back,front]){
      line(c,wing,4.2,'#fff9e7')
      line(c,wing,2.6,'#7a3755')
      c.fillStyle=wing===front?gradient:'#ff8a73'
      c.fill(wing)
    }
    c.fillStyle='#fff8bf'
    c.fill(ellipse(10,8,3.4,4.5,-.6))
    c.fill(ellipse(14,-6,6,2.2,-.65))
    c.fillStyle='#fff'
    c.fill(ellipse(19,-14,2.2))
    c.fill(ellipse(14,-12,1.1))
    c.restore()
  }
  c.fillStyle='#542e4a'
  c.fill(ellipse(0,2,1.8,7))
  c.fill(ellipse(0,-5,2.8,2.8))
  c.restore()
}

// Each click keeps its own ripple while the previous bubbles are in flight.
export function drawRipple(c:Pen,x:number,y:number,t:number,gold:boolean){
  if(t>=1)return
  c.save()
  c.globalAlpha=(1-t)**1.4
  const r=12+30*t
  line(c,ellipse(x,y,r),4,gold?'#e28816':'#3b95c5')
  line(c,ellipse(x,y,r),2,'#fffaf2')
  for(let i=0;i<7;i++){
    const a=i*turn/7+t*.32
    c.fillStyle=gold?'#ffe367':'#a5efff'
    const dot=ellipse(x+Math.cos(a)*(r+7),y+Math.sin(a)*(r+7),3.3-t*2)
    c.fill(dot);line(c,dot,1.1,'white')
  }
  c.restore()
}

export function drawBurst(c:Pen,x:number,y:number,t:number,gold:boolean,combo:number){
  c.save()
  c.globalAlpha=1-t*t
  const r=13+42*(1-(1-t)**2)
  for(let i=0;i<9;i++){
    const a=i*turn/9+t*.46,px=x+r*Math.cos(a),py=y+r*Math.sin(a)*.74+6*t*t
    if(i%3===0)drawStar(c,px,py,8*(1-t*.64),a)
    else{
      c.fillStyle=gold?'#ffdc61':i%2?'#74edff':'#ffa8dc'
      const dot=ellipse(px,py,3.8-2*t)
      c.fill(dot);line(c,dot,1.6,'#fffcf5')
    }
  }
  c.font='bold 17px "Microsoft YaHei",sans-serif'
  c.textAlign='center'
  c.lineWidth=3.5
  c.lineJoin='round'
  const text=combo>1?combo+' 连击':gold?'+3':'+1'
  c.strokeStyle='#844721'
  c.strokeText(text,x,y-24-30*t)
  c.fillStyle='#fff7c3'
  c.fillText(text,x,y-24-30*t)
  c.restore()
}


// The handle, rim and mouth share one pivot. The cross-woven net sags
// separately behind the moving rim, so the cast has a clear follow-through.
export function drawNet(c:Pen,x:number,y:number,n:NetPose){
  if(n.alpha<=0)return
  c.save()
  c.globalAlpha=n.alpha
  c.lineCap='round'
  c.lineJoin='round'
  c.translate(x,y)
  c.scale(n.side,1)
  c.rotate(n.angle)
  const L=n.length
  if(n.cast>.03){
    c.save()
    c.globalAlpha*=n.cast
    for(const r of [L+12,L+21,L+29]){
      const streak=new Path2D()
      streak.arc(0,0,r,-2.46+(r-L)*.01,-1.84)
      line(c,streak,3.5,'#649cac77');line(c,streak,1.9,'#fffcef')
    }
    c.restore()
  }
  const wood=new Path2D('M0 7 L0 '+(-L+14))
  line(c,wood,8.5,'#fff4d7');line(c,wood,6.7,'#784128');line(c,wood,4,'#e7a452')
  line(c,new Path2D('M0 7 V-10'),7,'#7a4b2d')
  line(c,new Path2D('M0 6 V-9'),4.4,'#82bd6e')
  c.translate(0,-L)
  const sag=28*Math.sin(n.angle)+35*n.bag-20
  const low=23*Math.cos(n.angle)+28-11*n.cast
  const bag=new Path2D()
  bag.moveTo(-25,-2)
  bag.bezierCurveTo(-25,15,sag-14,low+1,sag,low)
  bag.bezierCurveTo(sag+18,low-1,25,13,25,-2)
  bag.quadraticCurveTo(0,-21,-25,-2)
  c.fillStyle='#d3f7ffd1';c.fill(bag);line(c,bag,3.4,'#fffef6');line(c,bag,1.55,'#478399')
  c.save()
  c.clip(bag)
  for(let i=-5;i<=5;i++){
    for(const slope of [-1,1]){
      const thread=new Path2D()
      thread.moveTo(i*10,-11)
      thread.quadraticCurveTo(sag*.24+i*9+slope*11,low*.4,sag+i*6+slope*26,low+3)
      line(c,thread,1.1,'#468aa578')
    }
  }
  c.restore()
  const edge=ellipse(0,0,25,14)
  c.fillStyle='#c1ecff5c';c.fill(edge)
  line(c,edge,7,'#fffaec');line(c,edge,5.3,'#903d37');line(c,edge,3.1,'#fc8159')
  const shine=new Path2D()
  shine.ellipse(0,0,25,14,0,3.48,4.8)
  line(c,shine,1.7,'#ffe8b2')
  c.fillStyle='#ffc642';c.fill(ellipse(0,15,5,3));line(c,ellipse(0,15,5,3),1.3,'#94472b')
  c.restore()
}
