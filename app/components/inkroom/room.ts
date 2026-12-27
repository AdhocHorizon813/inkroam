import * as T from 'three'
import { readingShadows, shadowSize, turnShadows } from './bay/shadows'
import { steam } from './steam'
import { furnishings3D } from './furnishing'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { daylight, landscape, paint, random, timber } from './landscape'

export type CityModule = typeof import('./city')

interface WindowView {
  move(seconds:number):void
  relight(light:ReturnType<typeof daylight>, minutes:number):void
  quality?(level:number):void
}

export function room(scene:T.Group, urban?:CityModule, rail?:typeof import('./train')) {
  const r = random(2308)
  const grain = timber()
  const wood = new T.MeshStandardMaterial({ map: grain, roughness: .72 })
  const trim = new T.MeshStandardMaterial({ map: grain, color: 0x926445 })
  const cream = new T.MeshStandardMaterial({ color: 0xede3cf })
  const brass = new T.MeshStandardMaterial({ color: 0xc48c41, metalness: .36, roughness: .32 })
  const dark = new T.MeshStandardMaterial({ color: 0x273a39 })
  function mesh(g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, parent: T.Object3D = scene) {
    const node = new T.Mesh(g, m)
    node.position.set(x,y,z)
    node.castShadow = node.receiveShadow = true
    parent.add(node)
    return node
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material,rad=0, parent?:T.Object3D) {
    return mesh(rad ? new RoundedBoxGeometry(w,h,d,2,rad) : new T.BoxGeometry(w,h,d),m,x,y,z,parent)
  }
  function round(x:number,y:number,z:number,a:number,b:number,h:number,m:T.Material,parent?:T.Object3D) {
    return mesh(new T.CylinderGeometry(a,b,h,36),m,x,y,z,parent)
  }
  function arc(points:number[][], radius:number, mat:T.Material) {
    const path = new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)))
    return mesh(new T.TubeGeometry(path,30,radius,9,false),mat,0,0,0)
  }
  const aperture=urban?.opening
  const desk=wood.clone()
  const view:WindowView = rail ? rail.train(scene,wood,brass) : urban ? urban.city(scene,wood,box,desk) : landscape(scene)
  // Close the two returns at the window wall. In landscape the side rays
  // hit these before reaching the edge of the scenery behind the window.
  const halfWidth=urban?7.65:6.25
  const floor=aperture?.floor ?? -1.55
  const wallZ=aperture?.z ?? -2.65
  const depth=10-wallZ
  const centerZ=wallZ+depth/2
  const plaster=new T.MeshStandardMaterial({color:urban?0x988e84:0xd6c7ae})
  const panel=urban?dark:trim
  for(const side of [-1,1]){
    const x=side*halfWidth
    // Keep the existing light through the window and the desk shadows.
    box(x+side*.1,floor+4,centerZ,.2,8,depth,plaster).castShadow=false
    box(x-side*.025,floor+.65,centerZ,.05,1.30,depth,panel).castShadow=false
    box(x-side*.06,floor+.1,centerZ,.12,.20,depth,wood).castShadow=false
    box(x-side*.07,floor+1.32,centerZ,.14,.08,depth,wood).castShadow=false
    for(let z=wallZ+.24;z<9;z+=1.55){
      box(x-side*.07,floor+.74,z,.05,1.08,.075,panel).castShadow=false
    }
  }
  if (!urban) {
    box(0,floor-.05,centerZ,2*halfWidth,.1,depth,trim)
    for(const x of [-4.18,4.18]){
      for(const z of [-2.08,1.88])box(x,(floor-.25)/2,z,.23,-floor-.25,.23,wood,.018)
    }
    // Desk, plaster reveal and recessed sash. The mullions cast real shadows.
    box(0,-.125,-.12,9,.25,4.64,desk,.045)
  }
  if (!urban && !rail) {
    box(-1.1,.25,-2.48,5.92,.16,.62,wood,.025)
    box(0,-1.96,-2.65,18,4.4,.36,cream)
    box(-6,2.4,-2.65,4,4.8,.36,cream)
    box(5.89,2.4,-2.65,8.2,4.8,.36,cream)
    box(0,5.34,-2.65,18,2.4,.36,cream)
    for (let i=0;i<=3;i++) {
      const x = -4+i*1.93
      box(x,2.24,-2.56,.112,4.05,.21,trim,.012)
      box(x-.03,2.24,-2.442,.034,4.05,.025,wood)
    }
    for (const y of [.38,1.65,3.94]) box(-1.1,y,-2.54,5.8,.086,.18,trim,.012)
    box(-1.1,4.1,-2.3,6.13,.15,.28,wood,.018)
  }

  const cloth = new T.MeshStandardMaterial({ color:0xfff5dc, emissive:0xffdfbb, emissiveIntensity:.16, transparent:true, opacity:.73, side:T.DoubleSide, roughness:1 })
  if(rail){
    cloth.color.set(0x7a2533);cloth.emissive.set(0x501723)
    cloth.opacity=1;cloth.transparent=false
  }
  const curtains = [-1,1].map(side => {
    const geo = new T.PlaneGeometry(1,1,40,26)
    const curtain = mesh(geo,cloth,aperture ? (side<0?aperture.left+.07:aperture.right-.08) : (side<0?-3.85:1.7),
      aperture ? aperture.top-.08 : 4, aperture ? aperture.z+.27 : -2.14)
    if(rail)curtain.position.set(side*4.46,4.05,-2.2)
    curtain.castShadow = false
    curtain.renderOrder = 1
    return { geo, side }
  })

  // Small bookcase. Group repeated cloth bindings by color.
  const bindings = [0x635453,0x3e5d58,0x884134,0x8e6035,0xa09577,0x465068,0x543232]
    .map(color=>new T.MeshStandardMaterial({ color }))
  if(!rail){
    const shelf=new T.Group()
    scene.add(shelf)
    if(aperture) shelf.position.set(.82,0,aperture.z+2.65)
    box(3.44,1.84,-2.26,2.76,urban?5.65:4.8,.15,trim,0,shelf)
    for(const x of [2.05,4.79]) box(x,1.91,-1.98,.13,4.85,.76,wood,.016,shelf)
    for(let row=0;row<4;row++) {
      const y = .24 + row*1.04
      box(3.4,y,-1.98,2.76,.095,.8,wood,.014,shelf)
      for(let x=2.14;x<4.58;) {
        const w=.1+r()*.16, h=.54+r()*.39, z=-1.78+r()*.09
        box(x+w/2,y+.05+h/2,z,w,h,.48,bindings[Math.floor(r()*7)]!,.018,shelf)
        if(r()>.38) for(const f of [.15,.77,.82]) box(x+w/2,y+.05+f*h,z+.242,w*.88,.012,.004,brass,0,shelf)
        x+=w+.012
      }
    }
    if(aperture) {
      box(3.4,-.66,-1.98,2.87,1.78,.8,wood,.018,shelf)
      for (const side of [-1,1]) {
        box(3.4+side*.697,-.65,-1.56,1.36,1.62,.045,wood,.014,shelf)
        box(3.4+side*.12,-.35,-1.51,.04,.34,.07,brass,.012,shelf)
      }
    }
  }

  // Piles of volumes, each with a paper block, covers and a rounded spine.
  for(let i=0;i<3;i++) {
    const group = new T.Group()
    scene.add(group)
    group.position.set(-2.35+i*.06,.103+i*.202,-1.1)
    group.rotation.y = -.18 + i*.18
    const mat=bindings[[2,4,1][i]!]!
    box(0,0,0,1.13,.15,.84,cream,.01,group)
    for(const y of [-.088,.088]) box(0,y,0,1.17,.026,.89,mat,.012,group)
    box(0,0,.434,1.17,.194,.068,mat,.03,group)
    for(const x of [-.46,.46]) box(x,0,.469,.018,.165,.008,brass,0,group)
  }

  // Soft contact shadows keep objects grounded even outside direct sunlight.
  const contact = new T.MeshBasicMaterial({
    transparent:true, depthWrite:false,
    map:paint(128,128,c=>{
      const g=c.createRadialGradient(64,64,0,64,64,64)
      g.addColorStop(0,'#1d0b05ab'); g.addColorStop(.57,'#2410077a'); g.addColorStop(1,'#2c160d00')
      c.fillStyle=g;c.fillRect(0,0,128,128)
    })
  })
  for (const [x,z,w,d] of [[-2.05,.19,1.46,1.3],[2.27,-.89,1.39,1.38],[-2.34,-1.1,2.48,1.53],[0,.48,4.7,3.38]] as const) {
    const shade = new T.Mesh(new T.PlaneGeometry(w,d),contact)
    shade.rotation.x=-Math.PI/2
    shade.position.set(x,.003,z);scene.add(shade)
  }

  // Glazed porcelain and tea, elliptical handle in the same plane as the cup.
  const porcelain = new T.MeshStandardMaterial({ color:0xb1cdc2,roughness:.24 })
  round(-2.05,.042,.19,.485,.415,.074,porcelain)
  round(-2.05,.27,.19,.307,.237,.425,porcelain)
  round(-2.05,.486,.19,.298,.298,.014,cream)
  round(-2.05,.495,.19,.262,.262,.005,new T.MeshStandardMaterial({color:0x6e3321,roughness:.13}))
  const vapour=steam(scene,-2.05,.498,.19,.262)
  arc([[-2.3,.4,.19],[-2.48,.39,.19],[-2.5,.24,.19],[-2.29,.16,.19]],.041,porcelain)
  for (const y of [.118,.445]) mesh(new T.TorusGeometry(.238+(y-.06)*.164,.009,6,40),brass,-2.05,y,.19).rotation.x = Math.PI/2
  const pen = new T.Group()
  scene.add(pen)
  pen.position.set(1.72,.049,.72)
  pen.rotation.set(Math.PI/2,0,.28)
  round(0,0,0,.034,.045,1.16,dark,pen)
  round(0,.63,0,.003,.035,.108,brass,pen)
  round(0,-.42,0,.051,.05,.38,dark,pen)
  for (const y of [-.61,-.24,-.2,.51]) round(0,y,0,.051,.051,.019,brass,pen)
  box(0,-.47,-.054,.024,.26,.012,brass,.005,pen)



  if (!urban && !rail) {
    // Potted vines on the sill.
    const pot = new T.MeshStandardMaterial({color:0xb65337})
    round(-1.2,.526,-2.16,.212,.158,.38,pot)
    round(-1.2,.7,-2.16,.239,.239,.079,pot)
    const leaves = [0x57793e,0x9bab42,0x476045,0x728d41].map(color=>new T.MeshStandardMaterial({color,side:T.DoubleSide}))
    for(let j=0;j<11;j++) {
      const x=-1.2+(r()-.5)*1.17, y=.68+r()*.68, z=-2.1+r()*.45
      arc([[-1.2,.69,-2.16],[(x-1.2)/2,y+.14,z-.1],[x,y,z]],.009,leaves[0]!)
      for(const side of [-1,1]){
        const leaf=mesh(new T.SphereGeometry(1,10,7),leaves[j%4]!,x+side*.07,y,z)
        leaf.scale.set(.144,.025,.072); leaf.rotation.set(r(),.4,side*(r()-.64))
      }
    }
  }

  // Reading lamp with articulated brass arm, dark enamel shade and diffuser.
  const enamel=dark.clone()
  const upholstery=new T.MeshStandardMaterial()
  for(const x of [-.5,.5])for(const z of [2.34,3.1]){
    box(x,(floor-.66)/2,z,.08,-floor-.66,.08,trim,.018)
  }
  box(0,-.61,2.72,1.2,.16,1,upholstery,.075)
  box(0,-.14,3.14,1.2,.98,.14,upholstery,.06).rotation.x=.1
  const decor=furnishings3D(scene,desk,enamel,upholstery,cloth)
  round(2.27,.065,-.89,.365,.423,.126,enamel)
  round(2.27,.146,-.89,.155,.21,.068,brass)
  arc([[2.27,.18,-.89],[2.47,1.43,-.91],[2.28,1.88,-.82],[1.54,1.96,-.57],[1.47,1.8,-.53]],.033,brass)
  round(1.47,1.78,-.53,.108,.118,.19,brass)
  round(1.47,1.538,-.53,.184,.502,.395,enamel)
  round(1.47,1.346,-.53,.506,.509,.027,brass)
  const lampFace = new T.MeshBasicMaterial({color:0xfff3bf})
  round(1.47,1.324,-.53,.487,.477,.017,lampFace).castShadow = false
  const glow=urban ? new T.Sprite(new T.SpriteMaterial({
    color:0xffad52, blending:T.AdditiveBlending, depthWrite:false,
    map:paint(96,96,c=>{
      const g=c.createRadialGradient(48,48,0,48,48,48)
      g.addColorStop(0,'#fff');g.addColorStop(.46,'#ffffff70');g.addColorStop(1,'#ffffff00')
      c.fillStyle=g;c.fillRect(0,0,96,96)
    })
  })) : null
  if (glow) {
    glow.position.set(1.47,1.28,-.44)
    glow.scale.set(2.16,1.05,1)
    scene.add(glow)
  }
  const lamp = new T.SpotLight(0xffd294,0,6,1.02,.8,1.5)
  lamp.position.set(1.47,1.291,-.53)
  lamp.target.position.set(-.12,0,.43)
  const bounce = new T.PointLight(0xffb869,0,4.6,1.7)
  bounce.position.set(1.62,1.12,-.57)
  scene.add(bounce)
  const fill = new T.HemisphereLight(0xfff9ed,0xc4846a,1.8)
  const sun = new T.DirectionalLight()
  sun.castShadow = true
  Object.assign(sun.shadow.camera,{ left:urban?-6:-5,right:urban?6:5,top:urban?5:4,bottom:urban?-5:-4,near:.15,far:30 })
  sun.shadow.normalBias=.01; sun.shadow.bias=-.00023
  scene.add(fill,sun,sun.target,lamp,lamp.target)
  const seeds = new Float32Array(380*3)
  for(let i=0;i<seeds.length;i+=3) {
    seeds[i]=r()*6-3; seeds[i+1]=.4+r()*2.9; seeds[i+2]=r()*2.75-2.2
  }
  const specks = new T.BufferGeometry()
  specks.setAttribute('position',new T.BufferAttribute(seeds,3))
  const dust = new T.Points(specks, new T.PointsMaterial({
    color:0xffedbb,size:.012,transparent:true,depthWrite:false,
    map:paint(16,16,c=>{const a=c.createRadialGradient(8,8,0,8,8,8); a.addColorStop(0,'white'); a.addColorStop(1,'transparent'); c.fillStyle=a; c.fillRect(0,0,16,16)}),
  }))
  scene.add(dust)
  // Trace a short line segment up to each visible fragment of the floor and
  // back wall of a shaft. Four sloping sides feather out at the sash.
  const beamMat = new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending,
    defines:urban ? {CITY:1} : {},
    uniforms:{
      opening:{value:aperture ? new T.Vector4(aperture.left,aperture.right,aperture.floor,aperture.top) : new T.Vector4()},
      bars:{value:aperture ? new T.Vector2(...aperture.bars) : new T.Vector2()},
      paneZ:{value:aperture?.z ?? -2.5}, slope:{value:1}, dx:{value:0}, strength:{value:0} },
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 wp;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec3 wp; uniform float slope,dx,strength,paneZ;
      uniform vec4 opening;
      uniform vec2 bars;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 dir=normalize(wp-cameraPosition);
        float end=length(wp-cameraPosition), start=max(0.,end-6.);
        float glow=0.;
        for(int i=0;i<14;i++){
          vec3 p=cameraPosition+dir*mix(start,end,(float(i)+.5)/14.);
          float d=p.z-paneZ;
          vec2 uv=vec2(p.x+d*dx,p.y+d*slope);
          #ifdef CITY
          float k=smoothstep(opening.x,opening.x+.4,uv.x)*(1.-smoothstep(opening.y-.4,opening.y,uv.x));
          k*=smoothstep(opening.z,opening.z+.2,uv.y)*(1.-smoothstep(opening.w-.3,opening.w,uv.y));
          k*=smoothstep(0.,.1,min(abs(uv.x-bars.x),abs(uv.x-bars.y)));
          #else
          float sash=abs(fract((uv.x+4.)/1.93)-.5);
          float k=(1.-smoothstep(.36,.5,sash))*smoothstep(.0,.13,abs(uv.y-1.65));
          k*=smoothstep(.39,.67,uv.y)*(1.-smoothstep(3.45,3.93,uv.y));
          k*=smoothstep(-4.,-3.4,uv.x)*(1.-smoothstep(1.28,1.79,uv.x));
          #endif
          glow+=k*max(0.,1.-d*.25)*smoothstep(.16,.68,p.y)*smoothstep(0.,.12,d);
        }
        gl_FragColor=vec4(vec3(1.,.81,.55),glow*strength*.005);
      }`,
  })
  const beam = new T.Mesh(new T.BoxGeometry(urban?12:9,4.1,urban?6.8:4.9),beamMat)
  beam.position.set(0,2,-.04)
  scene.add(beam)
  let light = daylight(990)
  let beamsEnabled = true
  return {
    decorate:decor.decorate,
    focusShadows:readingShadows(sun),
    turnShadows:turnShadows(sun),
    shadows(size:number){shadowSize(sun,size)},
    quality(level:number) {
      specks.setDrawRange(0,[48,180,380][level]!)
      beamsEnabled=level>0
      view.quality?.(level)
    },
    time(mins:number) {
      decor.time(mins)
      const previous=light
      light=daylight(mins)
      if (urban) {
        // The river-facing window looks west. The sun crosses the open
        // central pane in the evening, then passes below the far bank.
        light.dx=T.MathUtils.clamp((mins/60-17.8)*.22-.18,-1.25,.45)
        light.slope=T.MathUtils.clamp((18.9-mins/60)*.093,.016,1.4)
      }
      view.relight(light,mins)
      sun.position.set(light.dx*8,light.slope*8,-8).add(sun.target.position)
      sun.color.copy(light.sun); sun.intensity=light.power
      fill.color.copy(light.ambient)
      fill.intensity=2.05-light.lamp*1.24
      if (glow) glow.material.opacity=light.lamp*.27
      lamp.intensity=light.lamp*(urban?3.85:4.9)
      bounce.intensity=light.lamp*(urban?1.15:.86)
      cloth.emissiveIntensity=.04+.21*(1-light.lamp)
      lampFace.color.set(0xffde94).multiplyScalar(.42+light.lamp*1.3)
      beamMat.uniforms.dx!.value=light.dx
      beamMat.uniforms.slope!.value=light.slope
      // The shadow map stores depth, not the strength or colour of the sun.
      return light.power>0 && (!previous.power || previous.dx!==light.dx || previous.slope!==light.slope)
    },
    move(t:number,read:number,hot:boolean) {
      vapour(t,hot && read<1)
      dust.visible=read<1 && light.power>0
      beam.visible=!rail && beamsEnabled && dust.visible
      if(read===1) return
      view.move(t)
      dust.position.set(.12*Math.sin(t*.21),.08*Math.cos(t*.37),.092*Math.sin(t*.36))
      dust.rotation.y=.04*Math.cos(t*.42)
      dust.material.opacity=light.power*.19*(1-read)
      beamMat.uniforms.strength!.value=light.power*(1-read)*1.65
      for(const {geo,side} of curtains) {
        const attr=geo.getAttribute('position'), uv=geo.getAttribute('uv')
        for(let i=0;i<attr.count;i++) {
          const u=uv.getX(i),v=1-uv.getY(i)
          const wave=Math.sin(t*.83+u*4-v*2)*.065+Math.sin(t*1.27-v*6)*.03
          attr.setXYZ(i,-side*u*(.77-.37*Math.sin(v*3.57)+wave*v), -v*((aperture ? aperture.top-aperture.floor-.16 : 3.52)+.033*Math.cos(u*27)+wave*.32),
            .086*Math.sin(u*33+v*.5)+v*(.136+wave))
        }
        attr.needsUpdate=true
        geo.computeVertexNormals()
      }
    },
  }
}
