import * as T from 'three'
import type { Decor } from './decor'
import { paint } from './landscape'

type Finish = T.MeshStandardMaterial
export function furnishings3D(group:T.Group,desk:Finish,lamp:Finish,chair:Finish,cloth:Finish,bay=false){
  const wood=desk.color.clone(), shade=lamp.color.clone(), fabric=cloth.color.clone()
  const glow=cloth.emissive.clone(), opacity=cloth.opacity
  const brass=new T.MeshStandardMaterial({color:0xc59a51,roughness:.32,metalness:.45})
  const ink=new T.MeshBasicMaterial({color:0x332721})
  const clock=new T.Group()
  clock.position.set(bay?-2.61:-2.82,.327,bay?-.21:-.14)
  clock.rotation.set(-.36,.27,0,'YXZ')
  group.add(clock)
  function part(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number){
    const node=new T.Mesh(g,m)
    node.position.set(x,y,z)
    node.castShadow=node.receiveShadow=true
    clock.add(node)
    return node
  }
  part(new T.CylinderGeometry(.28,.28,.132,56),brass,0,0,0).rotation.x=Math.PI/2
  part(new T.TorusGeometry(.25,.017,10,56),brass,0,0,.067)
  for(const side of [-1,1])part(new T.BoxGeometry(.046,.124,.1),brass,side*.147,-.263,.016)
  const dial=paint(384,384,c=>{
    c.fillStyle='#fff2cf';c.fillRect(0,0,384,384)
    c.translate(192,192)
    c.fillStyle='#392919';c.font='bold 39px Georgia';c.textAlign='center';c.textBaseline='middle'
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30
      c.save();c.rotate(a)
      c.fillRect(-1.5,-179,3,i%5?8:18);c.restore()
      if(i%5===0)c.fillText(String(i/5||12),Math.sin(a)*130,-Math.cos(a)*130)
    }
  })
  const face=new T.MeshStandardMaterial({map:dial,emissiveMap:dial,emissive:0x806c53})
  part(new T.CircleGeometry(.25,56),face,0,0,.068)
  function hand(length:number,width:number,z:number,m:T.Material){
    const h=part(new T.BoxGeometry(width,length+.029,.004).translate(0,(length-.029)/2,0),m,0,0,z)
    h.castShadow=false
    return h
  }
  const hour=hand(.122,.017,.074,ink),minute=hand(.195,.011,.08,ink)
  const second=hand(.215,.005,.086,new T.MeshBasicMaterial({color:0xb23927}))
  part(new T.SphereGeometry(.018,12,8),brass,0,0,.09)

  const paper=paint(512,512,()=>{})
  const note=new T.Mesh(new T.PlaneGeometry(.68,.68,1,12),new T.MeshStandardMaterial({map:paper,roughness:1}))
  const pos=note.geometry.getAttribute('position')
  for(let i=0;i<pos.count;i++)pos.setZ(i,Math.max(0,-pos.getY(i)-.18)**2)
  note.geometry.computeVertexNormals()
  note.position.set(bay?2.08:2.41,.008,.54)
  note.rotation.set(-Math.PI/2,0,-.15)
  note.receiveShadow=note.castShadow=true
  group.add(note)
  let previous:string|undefined
  function write(text:string){
    const c=(paper.image as HTMLCanvasElement).getContext('2d')!
    c.fillStyle='#ffe6a0';c.fillRect(0,0,512,512)
    c.fillStyle='#efcb72';c.fillRect(0,0,512,63)
    c.fillStyle='#735332';c.font='bold 25px Georgia';c.fillText('I N K   /   M E M O',32,43)
    c.font='43px KaiTi, serif'
    const lines=['']
    let x=0
    for(const ch of text.trim() || '写下今天的想法…'){
      const w=c.measureText(ch).width
      if(ch==='\n'||x+w>448){x=0;lines.push('')}
      if(ch==='\n')continue
      lines[lines.length-1]+=ch;x+=w
    }
    const count=Math.max(5,lines.length),step=410/count
    c.font=Math.min(43,step*.8)+'px KaiTi, serif'
    for(let i=0;i<count;i++){
      const y=78+step*(i+1)
      c.fillStyle='#ad81465c';c.fillRect(28,y,456,2)
      c.fillStyle='#422e24';c.fillText(lines[i]||'',34,y-step*.17)
    }
    paper.needsUpdate=true
  }

  return {
    time(mins:number){
      hour.rotation.z=-mins*Math.PI/360
      minute.rotation.z=-mins*Math.PI/30
      second.rotation.z=-Math.floor(mins*60)*Math.PI/30
    },
    decorate(d:Decor){
      desk.color.copy(wood)
      if(d.desk===1)desk.color.setRGB(1.78,2.1,2.55)
      if(d.desk===2)desk.color.set(0x67555a)
      desk.roughness=[.62,.81,.39][d.desk]!
      lamp.color.copy(shade)
      if(d.lamp)lamp.color.set(d.lamp===1?0xe9b766:0xfff5df)
      lamp.metalness=d.lamp===1?.67:.13
      lamp.roughness=d.lamp===1?.24:.38
      chair.color.set([0x412923,0x23483e,0xd2bb96][d.chair]!)
      chair.roughness=d.chair===2?.96:.51
      cloth.visible=d.curtain!==3 && (!bay || d.curtain!==0)
      cloth.color.copy(fabric);cloth.emissive.copy(glow)
      if(d.curtain===1){cloth.color.set(0xfff6dd);cloth.emissive.set(0xf4ddbd)}
      if(d.curtain===2){cloth.color.set(0x722339);cloth.emissive.set(0x471521)}
      cloth.opacity=d.curtain===1?.67:d.curtain===2?1:opacity
      cloth.transparent=cloth.opacity<1
      cloth.depthWrite=!cloth.transparent
      clock.visible=d.clock
      note.visible=d.sticky
      if(d.sticky && previous!==d.memo){write(d.memo);previous=d.memo}
    }
  }
}
