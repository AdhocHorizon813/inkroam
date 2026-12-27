import * as T from 'three'
import { paint, random } from './landscape'
import { skyline } from './skyline'

export const opening = { left:-5.65, right:2.7, top:4.1, floor:-1.55, z:-3.4, bars:[-3.98,.86] as const }

type Box = (x:number, y:number, z:number, w:number, h:number, d:number, material:T.Material, radius?:number) => T.Mesh

// Low contrast stone. The two courses are offset, with hairline grout.
function marble() {
  const r=random(724)
  const map=paint(1024,1024,c=>{
    c.fillStyle='#beb6aa'
    c.fillRect(0,0,1024,1024)
    for(let i=0;i<480;i++) {
      const x=r()*1024,y=r()*1024,d=12+r()*174
      const g=c.createRadialGradient(x,y,0,x,y,d)
      g.addColorStop(0,r()>.5?'#76645614':'#fffbee1c')
      g.addColorStop(1,'transparent')
      c.fillStyle=g;c.fillRect(x-d,y-d,d*2,d*2)
    }
    for(let i=0;i<38;i++) {
      const x=r()*1250-200,y=r()*1000
      c.beginPath();c.moveTo(x,y)
      let drift=0
      for(let j=1;j<90;j++){
        drift+=(r()-.5)*5
        c.lineTo(x+3*j,y-j*1.4+drift+Math.sin(j*.1)*8)
      }
      c.strokeStyle=i%3?'#fff8ec40':'#80694c20';c.lineWidth=r()*2;c.stroke()
    }
    for(let j=0;j<4;j++){
      c.fillStyle='#776c60'
      c.fillRect(0,j*256,1024,2.3)
      for(let i=0;i<2;i++) c.fillRect(i*512+(j%2)*256,j*256,2.3,256)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(3.2,2)
  map.anisotropy=4
  return map
}

function weave() {
  const r=random(420)
  return paint(768,512,c=>{
    c.fillStyle='#887d6f'; c.fillRect(0,0,768,512)
    for(let i=0;i<768;i++) {
      c.fillStyle=i%2?'#2d170c35':'#f1dfd629'
      c.fillRect(i,0,1,512)
    }
    for(let i=0;i<512;i++){
      c.fillStyle=r()>.5?'#2a160f2c':'#ffe9da22'
      c.fillRect(0,i,768,1)
    }
    for(const inset of [4,12,15]){
      c.strokeStyle='#55423480';c.lineWidth=2
      c.strokeRect(inset,inset,768-inset*2,512-inset*2)
    }
  })
}

export function city(scene:T.Group, wood:T.MeshStandardMaterial, box:Box, desk:T.MeshStandardMaterial) {
  const {left,right,top,floor,z,bars}=opening
  const width=right-left, h=top-floor, x=(left+right)/2, y=(top+floor)/2
  const wall=new T.MeshStandardMaterial({color:0xb2a99c})
  const frame=new T.MeshStandardMaterial({color:0x35343a,roughness:.45,metalness:.23})
  const rim=new T.MeshStandardMaterial({color:0x958877,metalness:.38,roughness:.44})
  box(left-6,y,z,12,h,.35,wall)
  box(right+6,y,z,12,h,.35,wall)
  box(0,top+2,z,30,4,.35,wall)
  box(0,(floor-3),z,30,6,.35,wall)
  for(const u of [left,...bars,right]){
    box(u,y,z,.066,h,.15,frame,.006)
    box(u-.024,y,z+.078,.008,h,.008,rim)
  }
  for(const v of [floor+.048,top-.048]){
    box(x,v,z,width,.096,.22,frame,.006)
    box(x,v+.03,z+.12,width,.012,.012,rim)
  }
  box(x,top-.07,z+.21,width+.28,.12,.16,wood,.01)
  box(0,floor-.045,z+5.02,16,.09,10,new T.MeshStandardMaterial({map:marble(),roughness:.62}))
  box(.08,floor+.013,1.48,5.05,.026,3.35,new T.MeshStandardMaterial({map:weave(),roughness:1}),.009)

  wood.color.set(0x9c776b)
  desk.color.copy(wood.color)
  box(0,-.089,.05,6.4,.178,3.7,desk,.032)
  box(0,-.208,.05,6.21,.06,3.52,frame,.01)
  for(const side of [-1,1]){
    const u=side*2.87
    box(u,-.34,.05,.17,.27,3.25,wood,.02)
    for(const v of [-1.41,1.5]){
      box(u,-.89,v,.16,1.32,.17,wood,.014)
      box(u,floor+.05,v,.165,.09,.18,rim,.01)
    }
  }
  const shade=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#190f0ac0');g.addColorStop(.64,'#24100e78');g.addColorStop(1,'#281b1200')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })})
  const shadow=new T.Mesh(new T.PlaneGeometry(9.1,5.7),shade)
  shadow.rotation.x=-Math.PI/2;shadow.position.set(0,floor+.03,.06);scene.add(shadow)
  return skyline(scene,opening)
}
