import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { daylight, paint, random } from './landscape'

function compartment(scene:T.Group,wood:T.Material,brass:T.Material){
  const lining=new T.MeshStandardMaterial({color:0x213939,roughness:.85})
  const leather=new T.MeshStandardMaterial({color:0x752f24,roughness:.64})
  const silk=new T.MeshBasicMaterial({color:0xffd893})
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,material:T.Material,r=0)=>{
    const node=new T.Mesh(r?new RoundedBoxGeometry(w,h,d,3,r):new T.BoxGeometry(w,h,d),material)
    node.position.set(x,y,z);node.receiveShadow=true;scene.add(node)
    return node
  }
  // A single continuous rounded opening, including the inset rubber gasket.
  function outline(w:number,h:number,r:number){
    const p=new T.Path()
    p.moveTo(-w+r,-h)
    p.lineTo(w-r,-h);p.absarc(w-r,-h+r,r,-Math.PI/2,0,false)
    p.lineTo(w,h-r);p.absarc(w-r,h-r,r,0,Math.PI/2,false)
    p.lineTo(-w+r,h);p.absarc(-w+r,h-r,r,Math.PI/2,Math.PI,false)
    p.lineTo(-w,-h+r);p.absarc(-w+r,-h+r,r,Math.PI,1.5*Math.PI,false)
    return p
  }
  const panel=new T.Shape()
  panel.moveTo(-7,-4);panel.lineTo(-7,5);panel.lineTo(7,5);panel.lineTo(7,-4);panel.closePath()
  panel.holes.push(outline(4.23,1.76,.48))
  const wall=new T.Mesh(new T.ExtrudeGeometry(panel,{depth:.16,bevelEnabled:false}),wood)
  wall.position.set(0,2.11,-2.84);wall.castShadow=wall.receiveShadow=true;scene.add(wall)
  for(const [offset,radius,material] of [[0,.09,lining],[.093,.036,brass],[.18,.068,wood]] as const){
    const curve=new T.CatmullRomCurve3(outline(4.23+offset,1.76+offset,.48+offset).getSpacedPoints(160).slice(0,-1).map(p=>new T.Vector3(p.x,p.y+2.11,-2.63)),true)
    scene.add(new T.Mesh(new T.TubeGeometry(curve,220,radius,8,true),material))
  }
  box(0,.16,-2.44,9.3,.135,.45,wood,.03)
  box(0,.146,-2.208,9.18,.022,.018,brass)
  box(0,4.43,-2.35,12.55,.66,1.1,lining,.12)
  box(0,4.14,-1.79,12.55,.034,.06,brass)
  box(0,4.74,3.4,12.6,.1,13,wood)
  const ticket=new T.MeshBasicMaterial({map:paint(384,212,c=>{
    c.fillStyle='#193132';c.fillRect(0,0,384,212)
    c.strokeStyle=c.fillStyle='#e1bd79';c.lineWidth=5;c.strokeRect(8,8,368,196)
    c.textAlign='center';c.font='25px Georgia';c.fillText('I N K R O O M',192,55)
    c.font='88px Georgia';c.fillText('Nº 07',192,155)
  })})
  for(const side of [-1,1]){
    const x=side*5.25
    box(x,2.73,-2.58,1.32,2.23,.14,lining,.08)
    box(x,2.82,-2.46,.62,.95,.19,brass,.08)
    box(x,2.82,-2.33,.51,.82,.22,silk,.06)
    for(const y of [2.41,3.23])box(x,y,-2.3,.58,.07,.31,brass,.02)
    const lamp=new T.PointLight(0xffb05e,3,4,1.6)
    lamp.position.set(x,2.82,-1.84);scene.add(lamp)
    if(side<0)box(x,1.24,-2.56,1.02,.57,.09,ticket)
    else{
      box(x,1.36,-2.56,1.05,.036,.08,brass)
      for(const dx of [-.31,0,.31])box(x+dx,1.26,-2.5,.05,.22,.1,brass,.022)
    }
    // Leather berth and the individual stitched rolls on its back.
    box(x,-.54,2.55,1.82,.55,9.5,leather,.18)
    for(let i=0;i<13;i++)box(5.94*side,.51,-1.86+i*.74,.56,1.74,.73,leather,.15)
    box(x,3.55,2.85,1.87,.18,10.1,wood,.045)
    box(side*4.39,3.76,2.85,.057,.057,10.1,brass)
    for(let i=0;i<9;i++)box(side*4.39,3.67,-2.08+i*1.22,.055,.28,.055,brass)
  }
}

export function train(scene:T.Group,wood:T.Material,brass:T.Material){
  compartment(scene,wood,brass)
  const r=random(1906)
  const skyMap=paint(2048,768,()=>{})
  const sky=new T.Mesh(new T.PlaneGeometry(320,120),new T.MeshBasicMaterial({map:skyMap}))
  sky.position.set(0,0,-105);scene.add(sky)
  function skyLight(light:ReturnType<typeof daylight>){
    const ctx=(skyMap.image as HTMLCanvasElement).getContext('2d')!
    const gradient=ctx.createLinearGradient(0,140,0,395)
    gradient.addColorStop(0,light.top.getStyle());gradient.addColorStop(1,light.bottom.getStyle())
    ctx.fillStyle=gradient;ctx.fillRect(0,0,2048,768)
    const star=random(62)
    for(let i=0;i<38;i++){
      const x=star()*2048,y=230+star()*142
      ctx.fillStyle=light.bottom.getStyle()
      for(let j=0;j<14;j++){
        ctx.globalAlpha=.025+star()*.045
        ctx.beginPath()
        ctx.ellipse(x+star()*98,y+star()*9,15+star()*80,1+star()*4,-.04,0,Math.PI*2)
        ctx.fill()
      }
    }
    ctx.fillStyle='#fcf7da'
    for(let i=0;i<900;i++){
      ctx.globalAlpha=star()*.8*light.lamp**3
      const size=star()*1.8+.5
      ctx.fillRect(star()*2048,star()*370,size,size)
    }
    ctx.globalAlpha=light.lamp**2
    const glow=ctx.createRadialGradient(865,289,13,865,289,77)
    glow.addColorStop(0,'#ffefc74d');glow.addColorStop(1,'#ffe1ba00')
    ctx.fillStyle=glow;ctx.fillRect(780,204,170,170)
    ctx.beginPath();ctx.arc(865,289,13,0,2*Math.PI);ctx.fillStyle='#fff4cf';ctx.fill()
    ctx.globalAlpha=1;skyMap.needsUpdate=true
  }
  const layers:{group:T.Group;speed:number;span:number}[]=[]
  function track(template:T.Group,speed:number,span:number){
    // Reuse each batch across the wrap seam. The train stays at the origin.
    const group=new T.Group()
    for(const x of [-span,0,span]){
      const piece=template.clone()
      piece.position.x=x;group.add(piece)
    }
    layers.push({group,speed,span});scene.add(group)
  }
  const ridges=[0,1,2].map(i=>{
    const group=new T.Group()
    const g=new T.PlaneGeometry(240,1,480,1)
    const attr=g.getAttribute('position')
    for(let j=0;j<=480;j++){
      const a=2*Math.PI*j/480
      const y=8-i*3.3+2.2*Math.sin(6*a+i)+1.5*Math.sin(11*a+2*i)+.38*Math.cos(a*28)+(j%480===0?0:r()*.55)
      attr.setY(j,y);attr.setY(481+j,-45)
    }
    const mat=new T.MeshBasicMaterial()
    const ridge=new T.Mesh(g,mat)
    ridge.position.z=-90+12*i
    group.add(ridge);track(group,.24+i*.31,240)
    return mat
  })
  const shade=new T.MeshBasicMaterial()
  const lit=new T.MeshBasicMaterial()
  const metal=new T.MeshBasicMaterial()
  // A continuous bed underneath all parallax layers, from the window
  // to behind the last ridge. Keep it fixed across the wrap seams.
  const land=new T.PlaneGeometry(384,98,1,98).rotateX(-Math.PI/2)
  const points=land.getAttribute('position')
  const colors=new Float32Array(points.count*3)
  const soil=new T.Color(0x39493d),field=new T.Color(0x69805a),far=new T.Color(0x829599)
  for(let i=0;i<points.count;i++){
    const depth=52-points.getZ(i)
    const tint=soil.clone().lerp(field,T.MathUtils.smoothstep(depth,9,24))
    tint.lerp(far,T.MathUtils.smoothstep(depth,28,66))
    tint.multiplyScalar(1+.08*Math.sin(depth*1.45)+.06*Math.cos(depth*.62))
    tint.toArray(colors,3*i)
  }
  land.setAttribute('color',new T.BufferAttribute(colors,3))
  const ground=new T.Mesh(land,new T.MeshBasicMaterial({vertexColors:true}))
  ground.position.set(0,-1.55,-52)
  scene.add(ground)
  type Part=[number,number,number,number,number,number,number,number?]
  function batch(group:T.Group,parts:Part[],material:T.Material,geometry:T.BufferGeometry=new T.BoxGeometry()){
    const mesh=new T.InstancedMesh(geometry,material,parts.length)
    const transform=new T.Object3D()
    parts.forEach(([x,y,z,w,h,d,color,angle],i)=>{
      transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.z=angle||0
      transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);mesh.setColorAt(i,new T.Color(color))
    })
    group.add(mesh)
  }
  const city=new T.Group(),walls:Part[]=[],lights:Part[]=[]
  for(let i=0;i<130;i++){
    const x=-130+i*2
    const density=Math.max(0,Math.cos(x*.024))
    if(r()>.18+density)continue
    const h=1.4+r()*1.8+density**2*(1+r()*7)
    const z=-52-r()*9
    const w=1.24+r()*.67
    walls.push([x,h/2-2,z,w,h,1.65,r()>.6?0xc0af9a:0x899bb2],
      [x,h-1.9,z,w*.58,.23,1.15,0x718092])
    for(let y=-1.5;y<h-2.2;y+=.42)for(let col=-1;col<=1;col++)if(r()<.49){
      lights.push([x+col*w*.31,y,z+.84,w*.215,.133,.024,r()>.42?0xffc477:0xffeed4])
    }
    if(h>8 && r()>.58){
      walls.push([x,h-1.5,z,.055,1,.055,0x625970])
      lights.push([x,h-1,z,.11,.1,.11,0xff4c3b])
    }
  }
  batch(city,walls,shade);batch(city,lights,lit)
  track(city,2.65,260)
  function fir(parts:Part[],trunks:Part[],x:number,z:number,h:number){
    const width=.24+r()*.25
    trunks.push([x,-1.55+h*.13,z,.05*h,h*.35,.05*h,0x574131])
    for(let j=0;j<5;j++){
      const w=width*h*(1-.13*j)
      parts.push([x,-1.75+h*(.31+j*.135),z,w,h*(.5-j*.034),w,j%2?0x43665b:0x395449])
    }
  }
  const village=new T.Group(),houses:Part[]=[],windows:Part[]=[],trees:Part[]=[]
  for(let i=0;i<70;i++){
    const x=i*2-70
    const z=-27-r()*12
    if(r()<.45+.32*Math.cos(.22*x)){
      const y=-.35+r()*1.25,w=1.26+r()*.6
      houses.push([x,y-1.6,z,w,3.2,1.83,r()>.5?0xedd7b6:0x9ea2a9])
      if(r()<.65)houses.push([x+.39,y+.42,z,.16,.81,.22,0x805443])
      for(const side of [-1,1]){
        houses.push([x+side*w*.27,y+.19,z,w*.66,.13,2.11,0x92574b,-side*.45])
        for(let row=0;row<2;row++)if(r()<.69){
          const tint=r()>.4?0xffb76b:0xf1dcaa
          for(const offset of [-.078,.078])windows.push([x+side*w*.25+offset,y-.35-row*.64,z+.935,.119,.246,.04,tint])
        }
      }
    }else{
      for(let j=0;j<3;j++)fir(trees,houses,x+r()*2-1,z+r(),1.7+r()*3.4)
    }
  }
  batch(village,houses,shade);batch(village,windows,lit)
  batch(village,trees,shade,new T.ConeGeometry(.5,1,7))
  track(village,5.35,140)
  const verge=new T.Group(),pines:Part[]=[],poles:Part[]=[],bulbs:Part[]=[]
  for(let i=0;i<64;i++){
    const x=i-32
    if(i%16===0){
      poles.push([x,1.38,-11,.11,8.2,.12,0x686368],[x,4.8,-11,1.3,.098,.14,0x686368],
        [x-.27,4.48,-11,.055,.94,.09,0x686368,-.72])
      bulbs.push([x-.47,4.66,-10.9,.31,.095,.16,0xffd089])
    }
    if(r()<.35)fir(pines,poles,x,-18-r()*4,1.4+r()*3.3)
    fir(pines,poles,x+.25,-17,.45+r()*.82)
    poles.push([x,-1.75,-10,.08,1.87,.09,0xa9a69d])
  }
  for(const y of [-.91,-1.23,4.95])poles.push([0,y,y>0?-11:-10,64,y>0?.025:.065,.07,0x888580])
  batch(verge,pines,shade,new T.ConeGeometry(.5,1,7))
  batch(verge,poles,metal);batch(verge,bulbs,lit)
  track(verge,7.6,64)
  return {
    relight(light:ReturnType<typeof daylight>){
      skyLight(light)
      ridges.forEach((mat,i)=>mat.color.copy(light.bottom).lerp(light.valley,.4).multiplyScalar(.57-i*.16))
      shade.color.copy(light.valley).multiplyScalar(.83-.52*light.lamp)
      ground.material.color.copy(shade.color)
      metal.color.copy(shade.color).multiplyScalar(.6)
      lit.color.setScalar(.25+1.25*light.lamp)
    },
    move(t:number){
      for(const {group,speed,span} of layers)group.position.x=span/2-((speed*t+span/2)%span)
    },
  }
}
