import * as T from 'three'
import { steam } from '../steam'
import { furnishings3D } from '../furnishing'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { paint, random, timber } from '../landscape'
import { oakFloor } from './floor'
import type { Conditions } from './conditions'
import { lighting } from './lighting'
import { readingShadows, shadowSize, turnShadows } from './shadows'
import { floorY, surveyScale, waterLevel, eyeY } from './survey'
import { waterfront } from './waterfront'
import { bookcase } from './bookcase'
import { shelfBay, shelfRow } from './catalogue'

import type { Shore } from './shore'
export { fly } from './flight'
export { loadShore } from './shore'

export function hall(group:T.Group,shore:Shore) {
  const bay=waterfront(group,shore)
  const ceilingY=10.7
  const light=lighting(group,bay.glass,ceilingY,bay.climate,bay.impacts)
  const height=ceilingY-floorY, middle=(floorY+ceilingY)/2
  const floor=oakFloor(group,bay.radiance,floorY,ceilingY)
  const rng=random(8721)
  const finish=(color:number, roughness=.6, metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
  const ebony=finish(0x29262a,.4)
  const black=finish(0x161b22,.38,.42)
  const brass=finish(0xc69053,.33,.62)
  const leather=finish(0x412923,.53)
  const walnut=new T.MeshStandardMaterial({map:timber(),color:0x836854,roughness:.58})
  walnut.bumpMap=walnut.map
  walnut.bumpScale=.004
  const paper=finish(0xe1ccaa)
  const linen=finish(0x224344)
  const bronze=finish(0x94673d,.44,.5)
  const enamel=finish(0x153633,.27,.18)
  const diffuser=new T.MeshBasicMaterial({color:0xffd795})
  // The tall window and the reading lamp reflected in the metal and glaze.
  const probe=paint(512,256,c=>{
    c.fillStyle='#0b101b';c.fillRect(0,0,512,256)
    c.fillStyle='#adcdee';c.fillRect(57,96,142,56)
    c.fillStyle='#141924'
    for(const x of [87,108,148,169])c.fillRect(x,96,2,56)
    c.fillStyle='#ffce8c';c.fillRect(294,66,46,9)
    c.fillStyle='#372522';c.fillRect(0,153,512,103)
  })
  probe.mapping=T.EquirectangularReflectionMapping
  const polished=[brass,bronze,black,enamel]
  for(const mat of polished)mat.envMap=probe
  group.userData.disposeRoom=()=>probe.dispose()
  const unit=new T.BoxGeometry()
  function mesh(geo:T.BufferGeometry, material:T.Material, x:number,y:number,z:number) {
    const m=new T.Mesh(geo,material)
    m.position.set(x,y,z)
    m.castShadow=m.receiveShadow=true
    group.add(m)
    return m
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,r=0) {
    const m=mesh(r ? new RoundedBoxGeometry(w,h,d,2,r) : unit,mat,x,y,z)
    if(!r) m.scale.set(w,h,d)
    return m
  }
  function lathe(x:number,y:number,z:number,a:number,b:number,h:number,mat:T.Material) {
    return mesh(new T.CylinderGeometry(a,b,h,40),mat,x,y,z)
  }
  function rod(a:number[],b:number[],r:number,mat:T.Material) {
    const p=new T.Vector3().fromArray(a),q=new T.Vector3().fromArray(b)
    const m=mesh(new T.CylinderGeometry(r,r,p.distanceTo(q),16),mat,0,0,0)
    m.position.lerpVectors(p,q,.5)
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),q.sub(p).normalize())
  }

  // Architecture. Long parallel joints give the centred shot its vanishing point.
  const ceiling=new T.MeshStandardMaterial({color:0x8d8783,roughness:.62,map:paint(1024,512,c=>{
    c.fillStyle='#333336';c.fillRect(0,0,1024,512)
    for(let i=0;i<1024;i++){
      c.fillStyle=i%32===0?'#18171a':rng()<.5?'#ffffff06':'#00000010'
      c.fillRect(i,0,1,512)
    }
  })})
  ceiling.map!.wrapS=ceiling.map!.wrapT=T.RepeatWrapping
  ceiling.map!.repeat.set(2.5,5)
  const darkness={value:1}
  const ceilingFill={value:new T.Color()}
  // Broad bounce from the glazing, strongest on the acoustic panels near the sill.
  ceiling.onBeforeCompile=shader=>{
    shader.uniforms.darkness=darkness
    shader.uniforms.ceilingFill=ceilingFill
    shader.fragmentShader='uniform float darkness; uniform vec3 ceilingFill;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      vec3 p=(vec4(-vViewPosition,1.)*viewMatrix).xyz+cameraPosition;
      float wash=exp(-.079*max(p.z+6.5,0.));
      vec3 reflected=mix(ceilingFill*.19,vec3(.009,.024,.048),darkness);
      totalEmissiveRadiance+=reflected*(.09+wash)*(.51+diffuseColor.r*31.);
    `)
  }
  box(0,ceilingY+.1,19.5,42,.2,52,ceiling)
  for(const y of [floorY+.05,ceilingY-.07]){
    box(0,y,-6.5,42,.14,.29,black)
    box(0,y+.034,-6.34,42,.014,.025,bronze)
  }
  for(const x of [-20.7,-11.4,-7,7,11.4,20.7]){
    box(x,middle,-6.5,.135,height,.21,black)
    box(x+.048,middle,-6.39,.012,height,.018,bronze)
  }
  const finishInset=finish(0x778797,.25)
  const volumes:T.Matrix4[]=[],colors:T.Color[]=[]
  let firstSlot=0,lastSlot=0
  const jackets=[0x462825,0x193642,0x4d3923,0x4d5049,0x364849,0x714a37,0x565264,0x213038]
  function bind(x:number,y:number,z:number,w:number,h:number,d:number,color:number) {
    volumes.push(new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
    colors.push(new T.Color(color))
  }
  // The reverse view from the river exposes the back wall and the floors below.
  box(0,middle,45.42,42,height,.16,ceiling)
  // Carry the study down to the near quay, including the reverse view in flight.
  const bottom=eyeY+(waterLevel-eyeY)*surveyScale
  box(0,(floorY+bottom)/2-.01,19.45,42,floorY-bottom,52,ebony)
  for(let y=floorY-1;y>bottom+7;y-=8.4){
    box(0,y,19.45,42.4,.42,52.4,bronze)
    box(0,y-3.5,19.45,42.08,6.3,52.08,finishInset)
  }
  for(const side of [-1,1]){
    box(side*20.98,middle,19.45,.4,height+.2,52,ebony)
    for(let i=0;i<6;i++){
      const z=-4.2+i*3.5
      box(side*20.36,(floorY-.15)/2,z,1,-.15-floorY,3.46,ebony)
      box(side*20.4,(ceilingY-.15)/2,z-1.72,.88,ceilingY+.15,.085,black)
      for(let row=0;row<10;row++){
        const y=-.15+row*1.07
        box(side*20.36,y,z,.98,.081,3.48,ebony)
        const publicRow=side===-1 && i===shelfBay && row===shelfRow
        if(publicRow)firstSlot=volumes.length
        for(let j=-1.6;j<1.5;){
          const h=.57+rng()*.38, d=.08+rng()*.13
          const x=19.95+rng()*.07
          bind(side*(x+.3),y+h/2+.04,z+j,.6,h,d,jackets[Math.floor(rng()*jackets.length)]!)
          if(rng()>.28) bind(side*x,y+h*.75,z+j,.015,.035,d*.8,0xb1986c)
          j+=d+.014
        }
        if(publicRow)lastSlot=volumes.length
      }
      for(const x of [11,17]) {
        lathe(side*x,ceilingY-.012,z,.174,.174,.025,black)
        lathe(side*x,ceilingY-.032,z,.11,.11,.015,finishInset)
      }
    }
  }
  const library=bookcase(group)
  const placeholders=volumes.splice(firstSlot,lastSlot-firstSlot)
  const cloth=colors.splice(firstSlot,lastSlot-firstSlot)
  const shelves=new T.InstancedMesh(unit,new T.MeshStandardMaterial({roughness:.76}),volumes.length)
  const row=new T.InstancedMesh(unit,shelves.material,placeholders.length)
  placeholders.forEach((v,i)=>{row.setMatrixAt(i,v);row.setColorAt(i,cloth[i]!)})
  row.castShadow=row.receiveShadow=true
  group.add(row)
  volumes.forEach((v,i)=>{shelves.setMatrixAt(i,v);shelves.setColorAt(i,colors[i]!)})
  group.add(shelves)

  const curtain=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:1,emissiveIntensity:.08})
  for(const side of [-1,1]){
    const folds=new T.PlaneGeometry(1,1,96,12)
    const p=folds.getAttribute('position'), uv=folds.getAttribute('uv')
    for(let i=0;i<p.count;i++){
      const u=uv.getX(i),v=uv.getY(i)
      p.setXYZ(i,-side*u*(4.35-1.35*Math.sin(v*3.62)),v*(height-.18),.15*Math.sin(46*u+v))
    }
    folds.computeVertexNormals()
    mesh(folds,curtain,side*20.6,floorY+.14,-6).castShadow=false
  }
  const decor=furnishings3D(group,walnut,enamel,leather,curtain,true)
  // Desk, tapered legs, drawers and a curved leather chair.
  const firstFurniture=group.children.length
  const desktop=box(0,-.088,0,6.4,.176,3.78,walnut,.027)
  box(0,-.19,0,6.28,.03,3.68,bronze,.006)
  box(0,-.32,0,6.12,.25,3.54,ebony,.025)
  for(const side of [-1,1]) {
    for(const z of [-1.6,1.6]){
      const x=side*2.86
      lathe(x,(floorY-.32)/2,z,.118,.074,-floorY-.54,ebony)
      lathe(x,floorY+.055,z,.078,.074,.11,brass)
    }
    box(side*1.84,-.34,1.79,2.17,.22,.07,walnut,.01)
    box(side*1.84,-.33,1.85,.43,.038,.048,brass,.01)
    for(const z of [2.07,2.92]) rod([side*.63,floorY,z],[side*.53,-.62,z===2.07?2.17:2.83],.043,black)
    rod([side*.53,-.69,2.83],[side*.55,.51,3.08],.055,walnut)
    rod([side*.54,-.67,2.18],[side*.54,-.25,2.16],.034,black)
    box(side*.54,-.245,2.56,.115,.088,.99,walnut,.032)
  }
  box(0,-.685,2.51,1.18,.15,.96,leather,.072)
  const back=new RoundedBoxGeometry(1.26,.88,.165,5,.078)
  const attr=back.getAttribute('position')
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),y=attr.getY(i)
    attr.setZ(i,attr.getZ(i)-x*x*.44+.17*y)
    attr.setX(i,x*(1+.15*y))
  }
  back.computeVertexNormals()
  mesh(back,leather,0,.095,3.06)
  const furniture=group.children.slice(firstFurniture).filter((part):part is T.Mesh=>part instanceof T.Mesh)
  // Scale the small desktop items about their own contact points.
  const firstProp=group.children.length
  for(let i=0;i<3;i++){
    const cover=[linen,bronze,black][i]!
    const x=-2.28+i*.055,y=.112+i*.22
    box(x,y,-.72,1.08,.18,.82,paper,.016)
    for(const v of [-1,1])box(x,y+v*.098,-.72,1.12,.025,.85,cover,.01)
    box(x,y,-.295,1.12,.21,.055,cover,.024)
    for(const v of [-1,1])box(x+v*.423,y,-.264,.018,.162,.008,brass)
  }
  function shrink(start:number,x:number,z:number,factor:number){
    const pivot=new T.Vector3(x,0,z)
    for(const part of group.children.slice(start)){
      part.position.sub(pivot).multiplyScalar(factor).add(pivot)
      part.scale.multiplyScalar(factor)
    }
  }
  shrink(firstProp,-1.52,-.65,.63)
  const cup=group.children.length
  const ceramic=finish(0x57706c,.23)
  ceramic.envMap=probe
  polished.push(ceramic)
  lathe(-1.97,.03,.54,.39,.34,.052,ceramic)
  lathe(-1.97,.22,.54,.245,.177,.355,ceramic)
  const drink=lathe(-1.97,.401,.54,.235,.235,.005,finish(0x301608,.15))
  mesh(new T.TorusGeometry(.242,.012,10,44),brass,-1.97,.4,.54).rotation.x=Math.PI/2
  mesh(new T.TorusGeometry(.114,.024,12,32),ceramic,-2.204,.24,.54)
  shrink(cup,-1.26,.57,.56)
  const vapour=steam(group,drink.position.x,drink.position.y+.002,drink.position.z,.235*.56)
  const pen=group.children.length
  rod([1.59,.034,.28],[1.82,.034,1.29],.033,black)
  rod([1.58,.034,.23],[1.61,.034,.36],.034,brass)
  shrink(pen,1.14,.5,.34)
  lathe(2.26,.07,-.76,.346,.397,.133,enamel)
  lathe(2.26,.145,-.76,.16,.26,.05,brass)
  rod([2.26,.16,-.76],[2.63,1.13,-.92],.049,black)
  rod([2.63,1.13,-.92],[1.62,1.72,-.65],.046,brass)
  rod([1.62,1.72,-.65],[1.55,1.55,-.57],.068,black)
  for(const [x,y,z] of [[2.63,1.13,-.92],[1.62,1.72,-.65]] as const)
    mesh(new T.SphereGeometry(.098,18,10),brass,x,y,z)
  lathe(1.55,1.423,-.57,.15,.468,.39,enamel)
  lathe(1.55,1.23,-.57,.47,.47,.029,brass)
  lathe(1.55,1.206,-.57,.45,.45,.016,diffuser).castShadow=false

  const sun=new T.DirectionalLight()
  sun.castShadow=true
  // Enclose the entire 42 x 52 hall at every sun angle, including the
  // ceiling above the side shelves and the wall behind the reading chair.
  const radius=Math.ceil(Math.hypot(21.2,26.2,height/2+.2))
  sun.target.position.set(0,middle,19.5)
  group.add(sun.target)
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:2*radius+2})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.0003;sun.shadow.normalBias=.014
  const fill=new T.HemisphereLight(0xabcbee,0x718fbb)
  const lamp=new T.SpotLight(0xffcd91,3,6,1.14,.94,1.6)
  lamp.castShadow=true
  lamp.shadow.camera.near=.04
  lamp.shadow.bias=-.00035
  lamp.shadow.normalBias=.003
  lamp.position.set(1.55,1.15,-.57)
  lamp.target.position.set(-.4,0,.34)
  floor.setLamp(lamp,desktop,furniture)
  shelves.castShadow=shelves.receiveShadow=true
  const rim=new T.DirectionalLight(0x8ecafc)
  rim.position.set(-6,3,-13)
  group.add(rim)
  group.add(sun,fill,lamp,lamp.target)
  return {
    library,row,shelves,
    walkFloor:bay.walkFloor,
    invalidate(){
      light.invalidate()
      bay.invalidate()
    },
    focusShadows:readingShadows(sun),
    turnShadows:turnShadows(sun,lamp),
    decorate:decor.decorate,
    calendar:bay.calendar,
    weatherStep:bay.weatherStep,
    conditions(value:Conditions,instant=false){
      bay.conditions(value,instant)
      floor.contactShadows(value.contactShadows,value.objectPCSS)
      light.conditions(value)
      sun.shadow.radius=value.softShadows?2.3:.25
      lamp.shadow.radius=value.softShadows?3.4:.25
    },
    render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,read:number){
      // A camera-only refresh of the street map must not redraw the hall.
      sun.shadow.autoUpdate=lamp.shadow.autoUpdate=renderer.shadowMap.needsUpdate
      if(read<1)bay.prepare(renderer,camera)
      light.render(renderer,scene,camera,read)
    },
    quality(level:number) {
      light.quality(level)
      floor.quality(level)
      bay.quality(level)
    },
    shadows(size:number,limit?:number){
      bay.shadows(size,limit)
      shadowSize(sun,size)
      shadowSize(lamp,size/2)
    },
    time(minutes:number) {
      decor.time(minutes)
      const {dir,sunColor,power,skyLight,night,lamp:lamplight}=bay.time(minutes)
      const direct=2.43*power
      floor.time(night,direct*Math.max(0,dir.y),dir,sunColor,skyLight)
      ceilingFill.value.copy(skyLight)
      darkness.value=night
      for(const mat of polished)mat.envMapIntensity=1.24-.79*night
      light.night(night)
      sun.position.copy(sun.target.position).addScaledVector(dir,radius+1)
      sun.color.copy(sunColor);sun.intensity=direct
      fill.color.copy(skyLight)
      fill.intensity=1.63-night*.92
      rim.intensity=.35*night
      lamp.intensity=.2+1.85*lamplight
      return true
    },
    move(seconds:number,read:number,hot:boolean) {
      vapour(seconds,hot && read<1)
      bay.move(seconds,read)
    },
  }
}
