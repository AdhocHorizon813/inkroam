import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { channelZ, personHeight, surveyMetres, waterLevel } from './survey'
import { ferryService } from './ferry'

type Point=[number,number,number]
const white=0xeeeadd, navy=0x102645, teak=0xa57046, rubber=0x151c24
const steel=0xbac7ce, glass=0x173349, brass=0xd8b471, red=0xc83724
const routes=[
  {length:23.6,beam:6.1,x:28,z:-65,speed:-5.8,ferry:false},
  {length:37,beam:9.4,x:17,z:-71,speed:6.5,ferry:true},
  {length:17.5,beam:4.9,x:-14,z:channelZ,speed:7.4,ferry:false},
  {length:32,beam:8.5,x:48,z:-104,speed:-5.2,ferry:true,local:true},
]

// Build in metres. +X points to the bow, +Z to starboard, Y=0 is the
// loaded waterline. Only the hull stations scale with the vessel's length.
function vessel({length,beam,ferry}:typeof routes[number]){
  const batches=new Map<number,T.BufferGeometry[]>()
  const port=0xff382b,starboard=0x22d987
  function add(geometry:T.BufferGeometry,color:number,glow=0){
    const geo=geometry.index?geometry.toNonIndexed():geometry
    geo.deleteAttribute('uv')
    const c=new T.Color(color)
    const count=geo.getAttribute('position').count
    const rgb=new Float32Array(count*3)
    for(let i=0;i<count;i++)c.toArray(rgb,i*3)
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    const batch=color===port || color===starboard ? color : glow
    if(!batches.has(batch))batches.set(batch,[])
    batches.get(batch)!.push(geo)
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,r=0,glow=0){
    const geo=r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)
    add(geo.translate(x,y,z),color,glow)
  }
  function rod(a:Point,b:Point,r:number,color=steel,glow=0){
    const p=new T.Vector3(...a),q=new T.Vector3(...b)
    const geo=new T.CylinderGeometry(r,r,p.distanceTo(q),8)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),q.clone().sub(p).normalize()))
    add(geo.translate(...p.lerp(q,.5).toArray()),color,glow)
  }
  function panel(a:Point,b:Point,c:Point,d:Point,color:number,glow=0){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3))
    geo.computeVertexNormals()
    add(geo,color,glow)
  }
  const l=length/2,b=beam/2,deck=ferry?1.76:1.39
  const accent=ferry?0x185049:navy
  // Each station has its own deadrise, flare and stem rake. Continuous
  // chines, rubbing strakes and lifelines follow the same sheer curve.
  function station(t:number,s:number):Point[]{
    const bow=Math.max(0,(t-.54)/.46)
    const z=s*b*(1-bow**(ferry?3.3:2.3))*(1-.12*(1-t)**6)
    const x=(2*t-1)*l,y=deck+bow**2*(ferry?.36:.88)
    const rake=bow**4
    return [[x-rake*1.6,-1.12+.9*rake,0],[x-rake*1.3,-.46,z*.84],
      [x-rake,.12,z*.89],[x-rake*.17,y-.39,z*.98],[x,y-.18,z],[x,y,z],[x,y,0]]
  }
  for(const s of [-1,1]){
    const steps=48
    for(let i=0;i<steps;i++){
      const a=station(i/steps,s),c=station((i+1)/steps,s)
      const paint=[rubber,navy,ferry?accent:white,accent,white,teak]
      for(const [j,color] of paint.entries()){
        panel(a[j]!,c[j]!,c[j+1]!,a[j+1]!,color)
        if(!i)panel(a[j]!,[-l,a[j]![1],0],[-l,a[j+1]![1],0],a[j+1]!,color)
      }
      const edge=(p:Point,h:number):Point=>[p[0],p[1]+h,p[2]]
      const p=a[5]!,q=c[5]!
      if(i%3===0)rod(p,edge(p,1),.033)
      for(const h of [.47,1])rod(edge(p,h),edge(q,h),.031)
      rod(a[4]!,c[4]!,.054,rubber)
    }
    for(let i=0;i<5;i++){
      const p=station(.08+i*.126,s)[5]!
      const z=p[2]+s*.11
      rod([p[0],p[1]+.49,p[2]],[p[0],p[1]-.28,z],.023,rubber)
      add(new T.TorusGeometry(.28,.104,8,20).translate(p[0],p[1]-.53,z),rubber)
      if(!ferry)add(new T.CylinderGeometry(.14,.14,.12,16).rotateX(Math.PI/2)
        .translate(p[0]+1,deck-.65,s*b*.974),glass)
    }
  }
  box(-l-.39,.47,0,.87,.19,beam*.76,teak,.08)
  for(let i=0;i<3;i++)box(-l-.35+i*.115,.68+i*.27,0,.43,.18,1.45,white,.04)

  const headroom=personHeight+.49
  function salon(aft:number,fore:number,half:number,y:number,level:number){
    const mid=(aft+fore)/2,len=fore-aft,top=y+headroom
    const rake=ferry?.46:1.12
    const frame=ferry?0xf0e3c6:white
    box(mid,y+.38,0,len,.76,2*half,frame,.1)
    box(mid-rake/2,top,0,len+1,.23,2*half+.68,frame,.09)
    box(mid-rake/2,top+.09,0,len+1.04,.084,2*half+.72,accent,.04)
    const count=Math.round((len-rake)/1.55)
    const pitch=(len-rake)/count
    for(const s of [-1,1]){
      const z=s*half
      for(let i=0;i<count;i++){
        const x=aft+pitch*i
        rod([x,y+.65,z],[x,top,z],.082,frame)
        const glow=(i*7+level*3+(s+1))%5
        const end=x+pitch
        panel([x,y+.72,z],[end+(i===count-1?rake:0),y+.72,z],
          [end,top,z],[x,top,z],glass,glow===0?0:glow===1?.35:1)
      }
      rod([fore,y+.67,z],[fore-rake,top,z],.12,frame)
      rod([aft,y+.67,z],[aft,top,z],.11,frame)
      rod([aft,top-.17,z],[fore-rake,top-.17,z],.05,frame)
      rod([aft,top-.09,z+s*.2],[fore-rake,top-.09,z+s*.2],.047,brass,1.9)
      if(ferry){
        for(const x of [aft+.7,mid,fore-2]){
          add(new T.TorusGeometry(.34,.09,8,24).translate(x,y+.69,z+s*.13),red)
          for(const side of [-1,1])box(x+side*.34,y+.69,z+s*.13,.19,.15,.19,white)
        }
      }
    }
    for(const front of [true,false]){
      const x=front?fore:aft,dx=front?-rake:0
      panel([x,y+.72,-half],[x,y+.72,half],[x+dx,top,half],[x+dx,top,-half],glass,front?.35:1)
      for(const z of [-.52,0,.52])rod([x,y+.7,z*half],[x+dx,top,z*half],.062,frame)
    }
  }
  salon(-l*.78,l*(ferry?.75:.51),b*.75,deck,0)
  const upper=deck+headroom+.14
  if(ferry)salon(-l*.74,l*.66,b*.7,upper,1)
  else{
    // Open flybridge, twin helm seats, sunpad and a cambered canvas top.
    box(-l*.17,upper+.3,0,l*.89,.62,b*1.25,white,.18)
    box(-l*.43,upper+.69,0,l*.31,.21,b*1.15,0xd7c6ae,.08)
    for(const s of [-1,1]){
      const z=s*b*.57
      box(.4,upper+.77,z*.45,.67,.21,.65,white,.1)
      box(.1,upper+1.03,z*.45,.18,.59,.65,white,.08)
      rod([-l*.45,upper,z],[-l*.36,upper+2.04,z],.057)
      rod([l*.18,upper,z],[l*.09,upper+2.04,z],.057)
    }
    box(-l*.14,upper+2.06,0,l*.65,.22,b*1.42,navy,.108)
    box(l*.19,upper+.88,0,.41,.64,b*1.12,glass,.12)
    box(l*.62,deck+.29,0,l*.22,.32,b*.91,white,.15)
  }
  const roof=upper+(ferry?headroom+.14:2.18)
  if(ferry){
    // Liferaft canisters on cradles, twin ventilators and safety rails.
    for(const side of [-1,1]){
      const z=side*b*.57
      for(let j=0;j<4;j++){
        const x=-l*.59+j*1.75
        box(x,roof+.1,z,1.23,.19,.45,steel)
        rod([x-.65,roof+.4,z],[x+.65,roof+.4,z],.32,white)
        for(const dx of [-.36,.36])rod([x+dx-.04,roof+.4,z],[x+dx+.04,roof+.4,z],.332,navy)
      }
      box(-l*.19,roof+.32,side*.84,1.9,.66,1.04,navy,.09)
      for(let j=0;j<4;j++)box(-l*.19,roof+.13+.13*j,side*1.37,1.71,.054,.04,steel)
      rod([.5,roof+.83,z],[l*.51,roof+.83,z],.035)
      for(let j=0;j<=6;j++){
        const x=.5+(l*.51-.5)*j/6
        rod([x,roof,z],[x,roof+.83,z],.028)
      }
    }
  }
  rod([0,roof,0],[-.24,roof+1.26,0],.072)
  rod([-.24,roof+1.26,0],[-.24,roof+1.83,0],.024)
  add(new T.CylinderGeometry(.41,.4,.23,20).translate(-.15,roof+.75,0),white)
  box(-.24,roof+1.28,0,.2,.16,.2,white,.05,1.9)
  for(const s of [-1,1])box(.1,upper+.05,s*b*.82,.25,.16,.14,s===1?starboard:port,.04)

  const group=new T.Group()
  const lamps:{mat:T.MeshStandardMaterial;power:number}[]=[]
  for(const [power,parts] of batches){
    const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.39,metalness:.13})
    if(power){
      const navigation=power===port || power===starboard
      mat.emissive.setHex(navigation?power:0xffb35f)
      lamps.push({mat,power:navigation?3:power})
    }
    const mesh=new T.Mesh(mergeGeometries(parts),mat)
    mesh.receiveShadow=true
    group.add(mesh)
    for(const part of parts)part.dispose()
  }
  group.scale.setScalar(1/surveyMetres)
  return {group,lamps}
}

export function fleet(parent:T.Group){
  const boats=routes.map(route=>{
    const boat=vessel(route)
    parent.add(boat.group)
    const service=route.local?ferryService(route.beam,route.speed):undefined
    return {...boat,route,service}
  })
  // Reuse the yacht meshes and lamp materials in the mooring area.
  // Only vessels under way contribute a wake to the river shader.
  const moorings=[
    {group:boats[0]!.group.clone(),x:23.5,z:-57.65,yaw:Math.PI+.86},
    {group:boats[2]!.group.clone(),x:18.2,z:-63,yaw:.59},
  ]
  for(const {group} of moorings)parent.add(group)
  const wakes=routes.map(()=>new T.Vector4())
  const wakePower=new Float32Array(routes.length).fill(1)
  function sail(seconds:number,night:number){
    const light=T.MathUtils.smoothstep(night,.05,.7)
    for(const {group,x,z,yaw} of moorings){
      const phase=seconds*1.26+x
      group.position.set(x,waterLevel+.01*Math.sin(phase),z)
      group.rotation.set(.026*Math.sin(phase*.76),yaw+.06*Math.sin(seconds*.12+x),.01*Math.cos(phase),'YXZ')
    }
    for(const [i,{group,lamps,route,service}] of boats.entries()){
      const {x,z,speed,length}=route
      const heading=Math.sign(speed)
      const local=service?.sample(seconds)
      const px=local?.x??(T.MathUtils.euclideanModulo(x+seconds*speed/surveyMetres+242,484)-242)
      const phase=seconds*1.36+i*2.45
      const bend=(px-x)*.052
      const pz=local?.z??(z+1.35*Math.sin(bend))
      const yaw=local?.yaw??((heading>0 ? 0 : Math.PI)-Math.atan(1.35*.052*Math.cos(bend)))
      wakePower[i]=local?.power??1
      group.position.set(px,waterLevel+.009*Math.sin(phase),pz)
      group.rotation.set(.021*Math.sin(phase*.76),yaw,.009*Math.cos(phase),'YXZ')
      for(const {mat,power} of lamps)mat.emissiveIntensity=light*power
      wakes[i]!.set(px,pz,yaw,length/surveyMetres)
    }
  }
  return {wakes,wakePower,sail}
}
