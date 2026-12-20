import * as T from 'three'
import { random, type daylight } from './landscape'
import type { opening } from './city'

const atmosphere = `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 zenith, horizon, sunDir;
  uniform float sunPower, evening, night, late, seconds;
  varying vec3 wp;
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * .1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
      mix(hash(i+vec2(0,1)), hash(i+1.), f.x),f.y);
  }
  vec3 air(vec3 ray) {
    float sun=max(dot(ray,sunDir),0.);
    vec3 sky=mix(horizon,zenith,smoothstep(-.12,.34,ray.y));
    return sky + vec3(1.,.60,.28)*sunPower*(pow(sun,22.)*.22 + pow(sun,230.)*.26);
  }
`

const project = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 wp;
  void main(){
    wp=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    #include <logdepthbuf_vertex>
  }`

const sky = atmosphere + `
  void main(){
    #include <logdepthbuf_fragment>
    vec3 ray=normalize(wp-cameraPosition);
    vec3 col=air(ray);
    vec2 uv=ray.xy/max(.2,-ray.z);
    float d=length(ray-sunDir);
    vec2 p=uv*vec2(4.,24.)+vec2(seconds*.006,0.);
    float n=noise(p)*.55+noise(p*2.1)*.26+noise(p*4.4)*.13+noise(p*9.)*.06;
    vec3 vapor=mix(vec3(1.,.92,.83),vec3(.19,.22,.32),night);
    col=mix(col,vapor,smoothstep(.46,.83,n)*.58*smoothstep(-.03,.15,ray.y));
    col+=vec3(1.,.85,.6)*sunPower*(1.-smoothstep(.022,.024,d));
    vec2 star=uv*155.;
    col+=night*max(0.,hash(floor(star))-.987)*40.*(1.-smoothstep(0.,.19,length(fract(star)-.5)));
    gl_FragColor=vec4(col,1.);
  }`

// One instance per volume. The facade grid is evaluated per fragment,
// including the occupancy pattern, so changing the hour uploads no geometry.
const blocks = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 wp, face, info;
  void main(){
    face=normal;
    info=instanceColor;
    wp=(instanceMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    #include <logdepthbuf_vertex>
  }`

const facade = atmosphere + `
  varying vec3 face, info;
  void main(){
    #include <logdepthbuf_fragment>
    vec3 ray=normalize(wp-cameraPosition);
    float id=info.x;
    float roof=abs(face.y);
    float office=step(.53,id);
    float sun=clamp(dot(face,sunDir),0.,1.);
    float light=sunPower*sun;
    float fog=smoothstep(7.,46.,-wp.z);
    vec3 stone=mix(vec3(.62,.57,.52),vec3(.36,.43,.52),id);
    vec3 col=stone*(.68+.28*face.y+.13*face.x)*(1.-night*.83);
    col+=vec3(.55,.32,.14)*light;
    if(roof<.5 && info.y>.5) {
      vec2 pos=vec2(abs(face.x)>.5 ? wp.z : wp.x,wp.y);
      vec2 grid=(pos+id*73.)*vec2(mix(5.2,7.,office),5.);
      vec2 cell=floor(grid);
      vec2 edge=abs(fract(grid)-.5);
      float row=hash(vec2(cell.y,id));
      float rib=step(.92,fract(grid.x*.25));

      float room=hash(cell);
      float aa=min(.24,fwidth(grid.y)*.45);
      vec2 pane=1.-smoothstep(vec2(.31,.29)+vec2(.12,.08)*office-aa,vec2(.31,.29)+vec2(.12,.08)*office+aa,edge);
      float windows=pane.x*pane.y*(1.-.76*rib*step(.72,id));
      float gold=pow(max(0.,dot(reflect(ray,face),sunDir)),8.)*sunPower;
      vec3 glass=mix(vec3(.19,.26,.33),vec3(.54,.63,.72),id)*(.72+.28*room);
      glass=mix(glass,vec3(.065,.09,.16),night)+vec3(1.,.56,.23)*(gold*.55+light*.43);
      float occupancy=mix(room,.65*row+.35*room,office);
      float threshold=.98-.44*evening-.05*office*evening+late*(.19+.28*office);
      float lit=smoothstep(threshold,threshold+.09,occupancy)*evening;
      vec3 warm=mix(vec3(1.,.65,.32),vec3(1.,.92,.66),room);
      glass=mix(glass,mix(warm,vec3(.78,.91,1.),office*.48)*(.73+.32*row),lit*.87);
      col=mix(col,glass,windows);
      col+=vec3(1.,.68,.32)*lit*.105;
      col*=.9+.1*smoothstep(-3.5,3.8,wp.y);
      col*=1.-.12*step(.452,edge.y);
    }
    if(info.z>.5) col+=vec3(1.,.76,.39)*evening;
    vec3 haze=mix(air(ray),vec3(.18,.21,.36),night*.75);
    col=mix(col,haze,.06+fog*mix(.68,.78,night));
    gl_FragColor=vec4(col,1.);
  }`

const water = atmosphere + `
  void main(){
    #include <logdepthbuf_fragment>
    vec3 ray=normalize(wp-cameraPosition);
    vec2 ripple=wp.xz*vec2(3.,34.)+vec2(seconds*.21,seconds*.48);
    float wave=noise(ripple)-.5;
    vec3 reflected=reflect(ray,vec3(0.,1.,0.));
    vec3 col=mix(air(reflected)*vec3(.53,.71,.8),vec3(.05,.1,.16),night);
    col+=wave*.085;
    float trail=abs(reflected.x-sunDir.x+wave*.16);
    col+=sunPower*vec3(1.,.6,.25)*exp(-20.*trail)*(.65+wave);
    float glow=abs(fract((wp.x+wave*.46)*.86)-.5);
    col+=vec3(1.,.62,.31)*evening*exp(-14.*glow)*(.57+wave)*exp(-.28*abs(wp.z+17.));
    gl_FragColor=vec4(col,1.);
  }`

export function skyline(scene:T.Group, window:typeof opening) {
  const uniforms={
    zenith:{value:new T.Color()}, horizon:{value:new T.Color()}, sunDir:{value:new T.Vector3()},
    sunPower:{value:1}, evening:{value:0}, late:{value:0}, night:{value:0}, seconds:{value:0},
  }
  function plane(w:number,h:number,fragmentShader:string) {
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.ShaderMaterial({uniforms,vertexShader:project,fragmentShader}))
    scene.add(panel)
    return panel
  }
  plane(140,82,sky).position.set(0,0,-42)
  const river=plane(74,42,water)
  river.rotation.x=-Math.PI/2
  river.position.set(0,-4.65,-23)

  const rng=random(8471)
  const volumes:T.Matrix4[]=[], finishes:T.Color[]=[]
  function block(x:number,y:number,z:number,w:number,h:number,d:number,tone=.45,windows=false,lit=false) {
    volumes.push(new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
    finishes.push(new T.Color(tone,Number(windows),Number(lit)))
  }
  function tower(x:number,z:number,w:number,d:number,y:number,tone:number) {
    const floor=-4.55
    block(x,(y+floor)/2,z,w,y-floor,d,tone,true)
    block(x,y,z,w+.035,.075,d+.035,tone*.6)
    block(x-w*.16,y+.12,z,w*.42,.22,d*.58,tone)
    if(tone>.7) {
      block(x+w*.25,y+.28,z,.03,.69,.03)
      block(x+w*.25,y+.63,z,.045,.045,.045,.6,false,true)
    }
  }
  // The river widens towards the viewer. Streets follow its two banks.
  for(let row=0;row<12;row++){
    const z=-6-row*2.76
    const center=-4.3+row*.41+Math.sin(row*.6)*.37
    const radius=row>9?0:4.72
    for(const side of [-1,1]){
      const bank=center+side*radius
      block(bank+side*12,-4.61,z,24,.36,2.78,.7)
      for(let u=.18;u<21;){
        const w=.74+rng()*1.98,d=1.2+rng()*1.32
        const x=bank+side*(u+w/2)
        const y=-4.18+Math.min(row,8)*.46+rng()**1.9*(row<3?2.25:4.22)
        if(Math.abs(x)<-z*1.13 && !(row<6 && z>-19 && Math.abs(x+3.74)<5.7 && z<-15))
          tower(x,z,w,d,y,rng())
        u+=w+.16+rng()*.36
      }
    }
  }
  // Stepped crown, service core and antenna on the far shore.
  tower(-5.7,-23,1.87,1.64,5.24,.85)
  block(-5.85,5.55,-23,1.58,.64,1.4,.76,true)
  block(-6.1,6.06,-23,1.04,.42,1,.65)
  block(-6.32,6.48,-23,.046,.84,.046)
  block(-6.32,6.91,-23,.074,.074,.074,.5,false,true)
  tower(4.85,-26,2.18,2.4,5.1,.91)

  const bridge=-18
  block(-2.3,-2.36,bridge,25,.22,.67,.7)
  for(let i=-8;i<=4;i+=3) block(i,-3.59,bridge,.31,2.4,.57,.45)
  for(let i=-9;i<=4;i++){
    block(i,-2.08,bridge+.3,.027,.4,.027)
    block(i,-1.87,bridge+.3,.095,.044,.046,.45,false,true)
  }
  // Illuminated rail and twin pylons. The curved cable and hangers
  // share the building batch instead of issuing separate draw calls.
  block(-2.3,-2.27,bridge+.355,25,.036,.035,.65,false,true)
  for (const x of [-5,1]) {
    block(x,-1.55,bridge-.2,.14,2.67,.18,.32)
    block(x,-.21,bridge-.2,.081,.061,.086,.4,false,true)
  }
  function cableY(x:number) {return -1.84+1.48*((x+2)/3)**2}
  for(let i=0;i<48;i++) {
    const x=-5+i/8, a=cableY(x), b=cableY(x+.125)
    const segment=new T.Matrix4().makeRotationZ(Math.atan2(b-a,.125))
    segment.scale(new T.Vector3(Math.hypot(.125,b-a)+.006,.038,.038))
    volumes.push(segment.setPosition(x+.0625,(a+b)/2,bridge-.2))
    finishes.push(new T.Color(.46,0,1))
    if(i%4===0) block(x,(a-2.29)/2,bridge-.2,.023,2.29+a,.024,.35)
  }
  const material=new T.ShaderMaterial({uniforms,vertexShader:blocks,fragmentShader:facade})
  const buildings=new T.InstancedMesh(new T.BoxGeometry(),material,volumes.length)
  volumes.forEach((matrix,i)=>{
    buildings.setMatrixAt(i,matrix)
    buildings.setColorAt(i,finishes[i]!)
  })
  scene.add(buildings)

  const train=new T.Group()
  scene.add(train)
  const carriage=new T.MeshBasicMaterial({color:0xb6ac9e})
  const lamp=new T.Color(0xffce81)
  const cabin=new T.MeshBasicMaterial({color:0xffce81})
  const body=new T.BoxGeometry(.93,.19,.23), glass=new T.BoxGeometry(.81,.061,.238)
  for(let i=0;i<4;i++){
    const car=new T.Mesh(body,carriage), stripe=new T.Mesh(glass,cabin)
    car.position.x=stripe.position.x=i*.98
    stripe.position.y=.026
    train.add(car,stripe)
  }
  // A virtual lamp behind the glass, clipped to the opening by the walls.
  const reflection=new T.Mesh(new T.CylinderGeometry(.12,.5,.39,36,1,true),
    new T.MeshBasicMaterial({color:0xffd29b,transparent:true,depthWrite:false,opacity:0}))
  reflection.position.set(1.47,1.54,2*window.z+.53)
  scene.add(reflection)
  return {
    quality(level:number) {
      train.visible=reflection.visible=level>0
    },
    relight(l:ReturnType<typeof daylight>,minutes:number) {
      const dusk=T.MathUtils.smoothstep(l.lamp,.19,.96)
      const hour=minutes/60
      const late=T.MathUtils.smoothstep(hour,21.5,24)+1-T.MathUtils.smoothstep(hour,4.5,6)
      uniforms.zenith.value.copy(l.top).convertLinearToSRGB()
      uniforms.horizon.value.copy(l.bottom).convertLinearToSRGB()
      uniforms.sunDir.value.set(l.dx,l.slope,-1).normalize()
      uniforms.sunPower.value=l.power*.47
      uniforms.night.value=dusk
      uniforms.evening.value=T.MathUtils.smoothstep(l.lamp,.1,.76)
      uniforms.late.value=late
      reflection.material.opacity=dusk*.105
      carriage.color.set(0xd8cebf).multiplyScalar(1-.89*dusk)
      cabin.color.set(0x526175).lerp(lamp,dusk)
    },
    move(t:number) {
      uniforms.seconds.value=t
      train.position.set((t*.79+5)%26-18,-2.14,bridge)
    },
  }
}
