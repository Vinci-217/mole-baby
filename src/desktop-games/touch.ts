import {leaf,type GesturePose} from '../leaf-gesture'
import type {NetPose} from './motion'
import {arc,clamp,contactAt,smooth,type Motion} from './core'

// A contact consists of a held anticipation, the reach, a yielding surface,
// a short upward flick, and a damped recovery. Units are 192 × 208 atlas pixels.
export const meetAt=contactAt-.245
export const pressure=(t:number)=>smooth((t-meetAt)/.15)*(1-.28*smooth((t-meetAt-.15)/.095))
const bump=(t:number,a:number,b:number)=>arc(clamp((t-a)/(b-a),0,1))
export function touchPose(style:Motion['style'],t:number,side:number){
  const crouch=bump(t,.23,.48),extend=bump(t,.405,meetAt+.085)
  const press=t<contactAt?pressure(t):.72*(1-smooth((t-contactAt)/.075))
  const flick=bump(t,contactAt-.06,contactAt+.17)
  const recover=bump(t,contactAt+.17,contactAt+.45)
  const impulse=extend*.72+press*.84+flick*.92
  const squash=.2*crouch-.16*extend+.11*press-.12*flick+.17*recover
  const lean=side*(-8*crouch+13*extend+7*press-6*flick)
  const left=16*crouch-22*extend+10*press-20*flick+9*recover
  const right=26*crouch-32*extend+34*press-35*flick+15*recover
  const flight=style==='glide'||style==='rotor'
  return {style,t,side,lean,squash,left,right,impulse,press,
    lids:t>meetAt+.11&&t<contactAt+.22?2:t>meetAt+.045&&t<=meetAt+.11?1:0,
    // Tip displacement in desktop coordinates, shared by the prop and model.
    tip:style==='leaf'?(right*.28+squash*37):style==='hop'?squash*54:flight?press*7-flick*4:0}
}
export type TouchPose=ReturnType<typeof touchPose>
export const activeTouches=new WeakMap<HTMLElement,TouchPose>()
type Pen=CanvasRenderingContext2D

export function castPose(style:Motion['style'],net:NetPose,t:number):TouchPose{
  const {side,load,cast,swing,bag,alpha}=net
  // Lean into the grip as the hoop moves out, then let the blades trail it.
  const squash=(.15*load-.125*cast+.053*swing+.025*Math.sin(t*10))*alpha
  const lean=side*(4+10*swing-8*load)*alpha
  const bend=(13*load-19*cast+11*bag)*alpha
  return {style,t,side,lean,squash,left:bend,right:bend*.6+bag*10*alpha,
    impulse:cast*.45,press:0,tip:0,lids:0}
}

// Reuse the existing paired Bézier leaf rig. The base follows the head;
// the bend at each tip and the lag on the opposite leaf have separate curves.
export function paintGroundTouch(c:Pen,sheet:HTMLCanvasElement,frame:number,p:TouchPose){
  const middle=p.style==='leaf'
  const bottom=middle?170:155,head=middle?84:27,bodyX=middle?100:96
  const h=bottom-head
  // Scanlines follow a curved spine with a weighted base. Preserve the alpha
  // edge and the owner's exact tint by sampling the live coloured atlas.
  const top=Math.round(head+h*p.squash)
  for(let y=top-2;y<=bottom+2;y++){
    const u=clamp((bottom-y)/(bottom-top),0,1)
    const src=Math.round(bottom-(bottom-y)/(1-p.squash))
    const width=1+p.squash*(.28+.62*Math.sin(u*Math.PI))
    const offset=p.lean*u*(.6+.4*u)
    c.drawImage(sheet,frame*192,src,192,1,bodyX*(1-width)+offset,y,192*width,1)
    if(frame===0)c.drawImage(sheet,576,src,192,1,bodyX*(1-width)+offset+p.side*2,y-2,192*width,1)
  }
  if(middle){
    const pose={left:p.left,right:p.right,foldL:0,foldR:0,squash:p.squash,lean:p.lean,
      slant:0,lower:0,lookX:0,lookY:0,eye:1,eyeR:1,smile:0,blush:0,heart:0,question:0} satisfies GesturePose
    for(const index of [0,1]){
      const blade=leaf(index,pose)
      c.fillStyle=blade.shade;c.fill(new Path2D(blade.edge))
      c.fillStyle='#72ba36';c.fill(new Path2D(blade.lit))
    }
  }
  if(p.lids===2){
    c.save()
    c.globalAlpha=.8
    c.fillStyle='#ff99a4'
    const u=middle?.31:.32
    for(const side of [-1,1]){
      c.beginPath()
      c.ellipse(bodyX+side*(middle?34:39)+p.lean*u,bottom-u*h*(1-p.squash),8,4,0,0,Math.PI*2)
      c.fill()
    }
    c.restore()
  }
}

// The flying atlas already includes the rotating blades or the animated
// golden crest. Flex only the tip rows, with no movement at the neck joint.
export function paintFlightTouch(c:Pen,sheet:HTMLCanvasElement,index:number,p:TouchPose){
  const rotor=p.style==='rotor',joint=rotor?112:121
  const sx=index%8*192,sy=Math.floor(index/8)*208
  const dip=rotor?16*p.press:12*p.press
  for(let y=0;y<joint;y++){
    const u=1-y/joint
    const src=Math.round(y-dip*u)
    if(src<0)continue
    const open=1+(rotor?.12:-.17)*p.impulse*u
    const bend=(rotor?10:19)*p.side*p.impulse*u*u
    c.drawImage(sheet,sx,sy+src,192,1,96*(1-open)+bend,y,192*open,1)
  }
  c.drawImage(sheet,sx,sy+joint,192,208-joint,0,joint,192,208-joint)
}
