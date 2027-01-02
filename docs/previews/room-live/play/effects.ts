import {clamp,mix,oval,path,tau,type Pen,type Point} from './actor'
export interface Orb extends Point {id:number;radius:number;gold:boolean;speed:number;origin:number}
export function star(c:Pen,x:number,y:number,r:number,angle:number){
  c.save();c.translate(x,y);c.rotate(angle)
  c.scale(r/24,r/24)
  const g=c.createLinearGradient(0,-19,0,22)
  g.addColorStop(0,'#fffab1');g.addColorStop(.4,'#ffdf42');g.addColorStop(1,'#ff9f12')
  path(c,'M-4 -20 Q0 -27 4 -20 L10 -10 21 -8 Q28 -7 22 -1 L14 7 16 17 Q18 24 11 21 L0 16 -11 21 Q-18 24 -16 17 L-14 7 -22 -1 Q-28 -7 -21 -8 L-10 -10Z',g,'#fff8c9',3)
  path(c,'M-17 -5 L-7 -7 -1 -17 L-5 -4Z','white')
  c.restore()
}
export function glint(c:Pen,x:number,y:number,r:number,col='#fffef7'){
  c.save();c.translate(x,y);c.scale(r*.82,r)
  path(c,'M0 -1 Q.14 -.12 .94 0 Q.14 .1 0 1 Q-.14 .1 -.94 0 Q-.14 -.12 0 -1',col)
  c.restore()
}
export function bubble(c:Pen,b:Orb,t:number,hover:boolean){
  const {x,y,id,radius:r,gold}=b
  c.save();c.translate(x,y)
  c.rotate(.14*Math.sin(t*2+id))
  const wave=.023*Math.sin(t*4+id*1.2)
  c.scale((1+wave)*r/44,(1-wave)*r/44)
  const hue=['#84cdfd','#fea6da','#8fe8e3'][id%3]
  const foam=c.createRadialGradient(-2,-4,5,0,0,44)
  foam.addColorStop(0,gold?'#fff9a18f':'#fffaff53')
  foam.addColorStop(.62,gold?'#ffcb29cf':hue+'6f')
  foam.addColorStop(.88,gold?'#ffb228':'#ade3ffde')
  foam.addColorStop(1,'#fffcffc9')
  c.shadowBlur=gold?18:6;c.shadowColor=gold?'#ffb50a':'#237c9938'
  oval(c,0,0,44,44,foam);c.shadowBlur=0
  c.strokeStyle=hover?'#fffc96':'#ffffff';c.lineWidth=hover?4.5:2.7;c.stroke()
  path(c,'M-32 19 C-18 33 10 40 32 16 Q11 49 -17 34Z',gold?'#fff699':'#ffc7ee')
  path(c,'M-35 10 Q-33 30 -8 38 Q-32 35 -35 10','#fffaba')
  path(c,'M-32 -14 C-31 -27 -9 -40 1 -35 Q4 -31 -5 -29 Q-15 -27 -24 -14 Q-32 -6 -32 -14','white')
  oval(c,-33,-5,3,4,'#fff')
  oval(c,22,22,8,2.5,'#fff',-.6)
  if(gold){
    star(c,0,0,20,.16*Math.sin(t*4))
    glint(c,34,-26,9+4*Math.cos(t*6))
    glint(c,-38,18,6)
  }else glint(c,22,-19,5+3*Math.sin(t*4+id))
  c.restore()
}
export function marker(c:Pen,to:Point,t:number){
  c.save();c.translate(to.x,to.y)
  const phase=t%1
  c.lineWidth=3;c.strokeStyle='#fff9d6'
  oval(c,0,0,21,8,'#f29d27aa');c.stroke()
  c.globalAlpha=1-phase
  oval(c,0,0,21+phase*27,8+phase*11,'#ffeb9433');c.stroke()
  c.globalAlpha=1
  c.translate(0,-4-6*Math.sin(t*6)**2)
  path(c,'M0 0 Q-19 -16 -19 -28 A19 19 0 0 1 19 -28 Q19 -16 0 0Z','#fa783d','#fff9e1',3.8)
  oval(c,0,-28,7,7,'#fff8d9')
  c.restore()
}
export const gate={x:718,y:366}
export function hoop(c:Pen,t:number,progress:number,ready:boolean){
  c.save();c.translate(gate.x,gate.y)
  const pulse=2.5*Math.sin(t*6)
  oval(c,0,43,63,10,'#98843744')
  c.shadowColor='#ffcc23';c.shadowBlur=12
  oval(c,0,0,53+pulse,53+pulse,ready?'#fff281bc':'#ffe46559')
  c.strokeStyle='white';c.lineWidth=10;c.stroke()
  c.shadowBlur=0;c.lineWidth=6;c.strokeStyle=ready?'#60ca46':'#ffad1b';c.stroke()
  c.lineWidth=4;c.strokeStyle='#ffffffc9';c.beginPath();c.arc(0,0,69,-Math.PI/2,tau*clamp(progress)-Math.PI/2);c.stroke()
  for(let i=0;i<4;i++){
    c.rotate(tau/4)
    path(c,'M-8 -80 L0 -70 8 -80Z',ready?'#ff8323':'#ffd330','white',2)
  }
  c.restore()
}
interface Fleck extends Point{vx:number;vy:number;life:number;ttl:number;r:number;ink:string;kind:'star'|'dot'|'grass'|'ring'}
export class FX{
  bits:Fleck[]=[]
  burst(p:Point,kind:'pop'|'gold'|'hit'|'landing'){
    const grass=kind==='landing',n=grass?6:kind==='gold'?25:14
    const inks=grass?['#fff6c7','#daff82','#90cb3a']:kind==='pop'?['#fcffff','#fff37e','#fa97da','#84ebfe']:['#ffe240','#ffffff','#ffae36','#ff915c']
    if(!grass)this.bits.push({x:p.x,y:p.y,vx:0,vy:0,life:0,ttl:.44,r:kind==='hit'?22:32,ink:'#fffdf4',kind:'ring'})
    for(let i=0;i<n;i++){
      const a=i*tau/n,v=grass?60+i*22:110+(i*47)%184
      this.bits.push({x:p.x+(grass?Math.sign(Math.cos(a))*35:0),y:p.y,vx:v*Math.cos(a),vy:grass?-45-Math.abs(88*Math.sin(a)):v*Math.sin(a)-92,
        life:0,ttl:grass?.32:.42+(i%4)*.11,r:grass?5+i%3:4+i%5,kind:grass?'grass':i%3?'star':'dot',ink:inks[i%inks.length]})
    }
  }
  tick(dt:number){
    this.bits=this.bits.filter(f=>{
      f.life+=dt;f.x+=dt*f.vx;f.y+=dt*f.vy
      if(f.kind!=='ring')f.vy+=dt*400
      return f.life<f.ttl
    })
  }
  draw(c:Pen){
    c.save()
    for(const f of this.bits){
      const u=f.life/f.ttl
      c.globalAlpha=clamp((1-u)*1.6)
      const r=f.r*mix(1,.2,u)
      if(f.kind==='ring'){
        c.lineWidth=4*(1-u);c.strokeStyle=f.ink
        c.beginPath();c.arc(f.x,f.y,f.r*(1+1.8*u),0,tau);c.stroke()
      }else if(f.kind==='star')glint(c,f.x,f.y,r*1.5,f.ink)
      else oval(c,f.x,f.y,r,f.kind==='grass'?r*.54:r,f.ink,u*3)
    }
    c.restore()
  }
}
