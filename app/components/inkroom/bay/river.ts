import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { shadowVertex, castCoordinates, shadowFragment, receiveSun } from './shadows'

import { bankZ, channelZ, nearZ, waterLevel } from './survey'

const water={
  name:'Estuary',
  uniforms:{
    textureMatrix:{value:null},color:{value:null},tDiffuse:{value:null},
    seconds:{value:0},night:{value:1},sunDir:{value:new T.Vector3()},detail:{value:1},
    sunLight:{value:new T.Color()},skyLight:{value:new T.Color()},horizon:{value:new T.Color()},
    offices:{value:null},litOffices:{value:null},bridge:{value:null},lamps:{value:null},
  },
  vertexShader:`
    ${shadowVertex}
    uniform mat4 textureMatrix;
    varying vec4 reflected;
    varying vec3 world;
    void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      vec3 n=vec3(0.,1.,0.);
      ${castCoordinates}
      reflected=textureMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*viewMatrix*worldPosition;
    }`,
  fragmentShader:`
    ${shadowFragment}
    varying vec4 reflected;
    varying vec3 world;
    uniform sampler2D tDiffuse,offices,litOffices,bridge,lamps;
    uniform float seconds,night,detail;
    uniform vec3 sunDir,sunLight,skyLight,horizon;
    vec2 slope(vec2 p,vec2 dir,float wavelength,float speed){
      float phase=dot(p,dir)*6.283185/wavelength+seconds*speed;
      float aa=1.-smoothstep(.85,4.8,fwidth(phase));
      return dir*(cos(phase)+.22*cos(2.*phase))*aa;
    }
    vec3 baked(vec3 ray,vec2 ripple){
      vec2 dir=ray.xy/-min(ray.z,-.001);
      // Project the reflected ray into the Blender plates at the quay.
      vec2 uv=vec2(.5)+vec2(dir.x,(-dir.y-(cameraPosition.y-(${waterLevel})+7.95)/178.)*5.333)*(34./36.)+ripple;
      vec3 sky=mix(sqrt(horizon)*.84,vec3(.02,.085,.18),night);
      vec4 bank=mix(texture2D(offices,uv),texture2D(litOffices,uv),night);
      vec4 span=mix(texture2D(bridge,uv),texture2D(lamps,uv),night);
      vec3 c=span.rgb+(1.-span.a)*(bank.rgb+sky*(1.-bank.a));
      c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722)))*.78,night*.48);
      return c*c*mix(skyLight*.7+sunLight*.3,vec3(1.),night);
    }
    void main(){
      vec3 ray=normalize(world-cameraPosition);
      vec2 p=world.xz;
      vec2 swell=slope(p,vec2(.43,.9),3.3,1.2)+slope(p,vec2(-.35,.94),2.76,1.65);
      vec2 chop=slope(p+swell*.095,vec2(.62,.78),1.27,2.4)+slope(p,vec2(-.94,.34),.69,2.91);
      vec2 micro=slope(p+chop*.05,vec2(.95,-.3),.31,3.13)+slope(p,vec2(.88,.47),.184,-4.);
      vec2 wave=swell*.58+chop*.48+micro*.36;
      float x=world.x-(mod(seconds*.72+250.,484.)-242.);
      float wake=abs(world.z-float(${channelZ}))+.16*x;
      if(x<0.)wave.y+=exp(-abs(wake)*3.+x*.22)*sin(wake*11.);
      vec3 n=normalize(vec3(wave.x*.043,1.,wave.y*.034));
      vec2 ripple=vec2(.0028,.018)*wave;
      vec3 mirror;
      if(detail>.5){
        vec2 uv=reflected.xy/reflected.w;
        mirror=texture2D(tDiffuse,clamp(uv+ripple,.001,.999)).rgb;
      }else mirror=baked(ray,ripple);
      float fresnel=.021+.979*pow(1.-clamp(dot(n,-ray),0.,1.),5.);
      float visible=sunlight();
      vec3 body=mix(vec3(.014,.082,.11)*skyLight,vec3(.001,.008,.017),night)*(.55+.45*visible);
      float sun=pow(clamp(dot(reflect(ray,n),sunDir),0.,1.),710.)*visible;
      vec3 col=mix(body,mirror*(.86-.29*night),.18+.69*fresnel)+sunLight*sun*1.1;
      col+=vec3(.14,.29,.32)*exp(-abs(wake)*4.+min(x,0.)*.32)*step(x,0.);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
}

export function river(group:T.Group,state:Record<string,T.IUniform>){
  const plane=new Reflector(new T.PlaneGeometry(2100,nearZ-bankZ+24),{
    shader:water,textureWidth:1024,textureHeight:512,clipBias:.0001,multisample:0,
  })
  plane.rotation.x=-Math.PI/2
  plane.position.set(0,waterLevel,(bankZ+nearZ-24)/2)
  receiveSun(plane)
  const uniforms=(plane.material as T.ShaderMaterial).uniforms
  for(const key of Object.keys(state))if(key in uniforms)uniforms[key]=state[key]!
  const render=plane.onBeforeRender
  const target=plane.getRenderTarget()
  plane.onBeforeRender=function(renderer,scene,camera,geometry,material,drawGroup){
    if(camera.position.y<=plane.position.y || !uniforms.detail!.value)return
    const aspect=(camera as T.PerspectiveCamera).aspect
    const size=uniforms.detail!.value===2?2560:1280
    target.setSize(Math.round(size*Math.min(aspect,1)),Math.round(size/Math.max(aspect,1)))
    render.call(this,renderer,scene,camera,geometry,material,drawGroup)
  }
  plane.userData.disposeRoom=()=>target.dispose()
  group.add(plane)
  const ferry=new T.Group()
  const part=(w:number,h:number,d:number,y:number,color:number)=>{
    const body=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}))
    body.position.y=y
    body.castShadow=body.receiveShadow=true
    ferry.add(body)
    return body
  }
  part(1.82,.19,.54,.078,0x142739)
  part(1.23,.25,.45,.29,0xe5dac5)
  const cabins=part(1.14,.128,.46,.3,0x243441)
  part(1.44,.044,.51,.43,0x717882)
  group.add(ferry)
  return (seconds:number,night:number)=>{
    ferry.position.set((seconds*.72+250)%484-242,waterLevel,channelZ)
    cabins.material.emissive.setHex(0xffb454).multiplyScalar(night*1.6)
  }
}
