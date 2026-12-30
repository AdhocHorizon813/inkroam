import * as T from 'three'
import { paint, random } from '../landscape'
import { jacketStyle, shelfOrigin, type ShelfEntry } from './catalogue'

const jackets=['#763c36','#21444b','#354467','#6b512f','#385548','#57384a','#324856','#884834']
const serif='Georgia,"Songti SC","SimSun",serif'
const gold='#ffdfa0'
function binding(entry:ShelfEntry){
  let seed=71
  for(const ch of entry.path)seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0
  return {seed,cloth:jackets[seed%jackets.length]!}
}

function jacket(entry:ShelfEntry,front:boolean,back=false){
  const {seed,cloth}=binding(entry)
  const width=front?512:224
  return paint(width,768,c=>{
    const r=random(seed)
    c.fillStyle=cloth
    c.fillRect(0,0,width,768)
    for(let i=0;i<width;i++){
      c.fillStyle=r()>.5?'#ffffff0a':'#120c1315'
      c.fillRect(i,0,1,768)
    }
    const wrap=c.createLinearGradient(0,0,width,0)
    wrap.addColorStop(0,'#090504a0')
    wrap.addColorStop(.08,'#fff5d519')
    wrap.addColorStop(.36,'#fff5e009')
    wrap.addColorStop(.87,'#11090822')
    wrap.addColorStop(1,'#0c06099a')
    c.fillStyle=wrap
    c.fillRect(0,0,width,768)
    const light=c.createLinearGradient(0,0,0,768)
    light.addColorStop(0,'#13060779')
    light.addColorStop(.15,'#fff1bd18')
    light.addColorStop(.76,'#03010700')
    light.addColorStop(1,'#08050480')
    c.fillStyle=light
    c.fillRect(0,0,width,768)
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=c.strokeStyle=gold
    c.lineWidth=2
    const text=entry.title.trim()
    if(!front){
      for(const y of [37,45,664,674])c.fillRect(16,y,192,y===37||y===674?4:1.6)
      c.font='bold 25px '+serif
      c.fillText(entry.path.startsWith('/notes/')?'笔 记':'文 章',112,88)
      c.font='25px Georgia'
      c.fillText(entry.date.slice(0,4),112,714)
      c.fillStyle='#ffefd0'
      if(/[a-z]{3}/i.test(text)){
        c.translate(112,385);c.rotate(Math.PI/2)
        c.font='bold 46px '+serif
        c.fillText(text.length>21?text.slice(0,20)+'…':text,0,0,502)
      }else{
        const chars=Array.from(text.replace(/\s/g,''))
        if(chars.length>13)chars.splice(12,Infinity,'…')
        const step=Math.min(55,514/chars.length)
        c.font='bold '+Math.floor(step*.9)+'px '+serif
        chars.forEach((ch,i)=>c.fillText(ch,112,389+(i-(chars.length-1)/2)*step))
      }
      return
    }
    c.strokeRect(35,28,451,712)
    c.font='19px Georgia'
    c.fillText('I N K R O A M     /     '+entry.date.slice(0,4),260,80)
    c.fillStyle='#fff1d3'
    if(back){
      c.textAlign='left'
      c.font='bold 28px '+serif
      c.fillText(entry.title,68,148,383)
      c.font='24px '+serif
      const lines=['']
      for(const ch of entry.description || entry.tags?.join(' · ') || '江湾藏书'){
        if(c.measureText(lines.at(-1)+ch).width>382)lines.push('')
        lines[lines.length-1]+=ch
      }
      lines.slice(0,9).forEach((s,i)=>c.fillText(i===8 && lines.length>9?s.slice(0,-1)+'…':s,68,212+i*38,384))
      c.fillStyle=gold
      c.fillText(entry.date.slice(0,10)+'   ·   '+(entry.readingTime||'InkRoam'),68,586,382)
      c.fillText(entry.progress==null?'尚未阅读':'阅读进度   '+entry.progress+'%',68,646)
      c.fillStyle='#fff3';c.fillRect(68,678,382,5)
      c.fillStyle=gold;c.fillRect(68,678,382*(entry.progress||0)/100,5)
      return
    }
    const font=Math.min(53,Math.max(24,Math.floor(389/Math.ceil(Math.sqrt(text.length*2.4)))))
    c.font='bold '+font+'px '+serif
    const lines:string[]=[]
    let line=''
    for(const token of text.match(/[A-Za-z0-9]+|./gu) || []){
      if(token==='：' && line && text.length>7){
        lines.push(line);line=''
        continue
      }
      if(line && c.measureText(line+token).width>395 && !/^[，。！？、；）》」]/.test(token)){
        lines.push(line.trim());line=''
      }
      line+=token
    }
    if(line)lines.push(line.trim())
    if(lines.length>6)lines.splice(5,Infinity,lines[5]!.slice(0,-1)+'…')
    const leading=Math.min(1.42*font,242/Math.max(1,lines.length-1))
    lines.forEach((s,i)=>c.fillText(s,260,250+(i-(lines.length-1)/2)*leading,406))
    c.fillStyle=gold
    const style=jacketStyle(entry)
    if(style==='geometry'){
      c.save();c.translate(260,518)
      const n=5+seed%5
      for(let i=0;i<3;i++){
        c.beginPath()
        for(let k=0;k<n;k++){
          const a=k*Math.PI*2/n
          c.lineTo(Math.cos(a)*108,Math.sin(a)*108)
        }
        c.closePath();c.stroke()
        c.rotate(Math.PI/n);c.scale(.77,.77)
      }
      c.restore()
    }else if(style==='stars'){
      for(let i=0;i<100;i++){
        c.beginPath();c.arc(55+r()*404,405+r()*220,r()*1.9+.5,0,Math.PI*2);c.fill()
      }
      c.beginPath();c.arc(260,517,59,0,Math.PI*2);c.fill()
      c.fillStyle=cloth
      c.beginPath();c.arc(277,509,50,0,Math.PI*2);c.fill()
      for(const radius of [116,166]){
        c.beginPath();c.ellipse(260,517,radius,29,-.43,0,Math.PI*2);c.stroke()
      }
    }else{
    c.beginPath();c.arc(160+r()*200,460,26+r()*16,0,Math.PI*2);c.fill()
    c.save()
    c.beginPath();c.rect(36,396,449,242);c.clip()
    for(let j=0;j<4;j++){
      const phase=r()*6.28
      c.beginPath()
      for(let x=35;x<=488;x+=2){
        const y=526+j*27+Math.cos(x*.014+phase)*27+Math.sin(x*.038+phase)*8
        c.lineTo(x,y)
      }
      c.lineTo(490,660);c.lineTo(34,660);c.closePath()
      c.fillStyle=cloth;c.fill();c.stroke()
    }
    c.restore()
    }
    c.fillStyle=gold;c.font='22px '+serif
    c.fillText('江 湾 藏 书',260,693)
  })
}

export function bookcase(parent:T.Group){
  const root=new T.Group()
  root.position.copy(shelfOrigin)
  root.rotation.y=Math.PI/2
  parent.add(root)
  const books:{body:T.Group;home:number;entry:ShelfEntry;lift:number;spine:T.MeshStandardMaterial}[]=[]
  const cube=new T.BoxGeometry()
  const plane=new T.PlaneGeometry()
  const pages=new T.MeshStandardMaterial({color:0xe4cd9c})
  const cover=new T.Mesh(plane,new T.MeshStandardMaterial({roughness:.68,emissive:0xffffff,emissiveIntensity:.8}))
  cover.scale.set(.6,.92,1)
  cover.rotation.y=Math.PI/2
  cover.position.x=.131
  const reverse=cover.clone()
  reverse.material=cover.material.clone()
  reverse.rotation.y=-Math.PI/2
  reverse.position.x=-.131
  const ribbon=new T.MeshStandardMaterial({color:0xce2424,emissive:0x73120c})
  const materials:T.MeshStandardMaterial[]=[]
  let hover=-1, selected=-1
  const up=new T.Vector3(0,1,0)
  const front=new T.Quaternion().setFromAxisAngle(up,-1.42)
  const back=new T.Quaternion().setFromAxisAngle(up,-1.42-Math.PI)
  const orientation=front.clone(),target=front.clone(),identity=new T.Quaternion()
  const delta=new T.Quaternion(),angles=new T.Euler(),normal=new T.Vector3()
  let dragged=false
  function reset(){
    for(const face of [cover,reverse]){
      face.removeFromParent()
      face.material.map?.dispose()
      face.material.map=face.material.emissiveMap=null
    }
    for(const mat of materials){mat.map?.dispose();mat.dispose()}
    materials.length=books.length=0
    root.clear()
    hover=selected=-1
    dragged=false
  }
  function populate(entries:ShelfEntry[],pitch:number){
    reset()
    entries.forEach((entry,i)=>{
      const home=(i-(entries.length-1)/2)*pitch
      const body=new T.Group()
      body.position.set(home,0,-.3)
      const cloth=new T.MeshStandardMaterial({color:binding(entry).cloth,roughness:.78})
      const map=jacket(entry,false)
      map.anisotropy=4
      const spine=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.76,roughness:.64})
      materials.push(cloth,spine)
      function part(x:number,z:number,w:number,h:number,d:number,material:T.Material){
        const m=new T.Mesh(cube,material)
        m.position.set(x,0,z)
        m.scale.set(w,h,d)
        body.add(m)
      }
      part(0,0,.231,.891,.564,pages)
      for(const side of [-1,1])part(side*.122,0,.014,.92,.6,cloth)
      part(0,.289,.258,.92,.023,cloth)
      const face=new T.Mesh(plane,spine)
      face.scale.set(.258,.92,1)
      face.position.z=.302
      body.add(face)
      if(entry.progress!=null){
        const tab=new T.Mesh(cube,ribbon)
        tab.scale.set(.048,.145,.009)
        tab.position.set(.079,.406,.311)
        tab.rotation.z=-.1
        body.add(tab)
      }
      root.add(body)
      books.push({body,home,entry,lift:0,spine})
    })
  }
  function select(index:number){
    selected=index
    hover=-1
    const item=books[index]
    if(!item)return
    orientation.copy(front)
    target.copy(front)
    for(const face of [cover,reverse]){
      const texture=jacket(item.entry,true,face===reverse)
      face.material.map?.dispose()
      face.material.map=face.material.emissiveMap=texture
      face.material.needsUpdate=true
      item.body.add(face)
    }
  }
  function step(dt:number){
    let changed=dragged
    dragged=false
    if(selected>=0 && orientation.angleTo(target)>1e-6){
      orientation.rotateTowards(target,Math.PI*2.3*dt)
      changed=true
    }
    books.forEach(({body,home,lift,spine},i)=>{
      // Returning keyboard focus must never pull a shelved book forward.
      spine.emissiveIntensity=hover===i && selected<0?1.16:.76
      const goal=i===selected?1:0
      if(lift===goal && !(selected===i && changed))return
      changed=true
      const t=T.MathUtils.clamp(goal,lift-dt*2.35,lift+dt*2.35)
      books[i]!.lift=t
      // Pull the back cover past the boards before pivoting the book.
      const turn=T.MathUtils.smoothstep(t,.43,1)
      if(goal)body.quaternion.identity().slerp(orientation,turn)
      else if(turn===0)body.quaternion.identity()
      else body.quaternion.slerp(identity,1-turn/T.MathUtils.smoothstep(lift,.43,1))
      body.position.set(home*(1-turn),.064*turn,-.3+1.22*t+.15*Math.sin(t*Math.PI))
    })
    return changed
  }
  root.userData.disposeRoom=()=>{
    reset()
    cube.dispose();plane.dispose();pages.dispose();cover.material.dispose();reverse.material.dispose();ribbon.dispose()
  }
  return {populate,select,step,reset,hover(index:number){hover=index},
    reverse(value:boolean){
      target.copy(value?back:front)
      return orientation.angleTo(target)>1e-6
    },
    inspect(yaw:number,pitch:number){
      // Rotate about the viewer's axes even after turning the book upside down.
      delta.setFromEuler(angles.set(pitch,yaw,0,'YXZ'))
      orientation.premultiply(delta).normalize()
      target.copy(orientation)
      dragged=true
      return normal.set(1,0,0).applyQuaternion(orientation).z<0
    },
    take(){
      const map=cover.material.map
      cover.material.map=cover.material.emissiveMap=null
      reset()
      return map
    }}
}
