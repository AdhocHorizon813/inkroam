import * as T from 'three'
import { reflectionBand } from './reflection-band'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { shadowVertex, castCoordinates, shadowFragment, receiveSun } from './shadows'

import { fleet } from './vessels'
import { bankZ, surveyGLSL, surveyMetres, nearZ, waterLevel } from './survey'
import { rainRipples } from './rain-ripples'
import { cloudReceiver } from './cloud-shadows'

const water={
  name:'Estuary',
  uniforms:{
    streetRadius:{value:0},
    cloudSlope:{value:new T.Vector3()},cloudTransmission:{value:null},
    cloudPCSS:{value:false},
    objectPCSS:{value:false},shadowEye:{value:new T.Vector3()},
    textureMatrix:{value:null},color:{value:null},tDiffuse:{value:null},
    rainHits:{value:null},lastImpact:{value:-10},
    climate:{value:new T.Vector4()},linked:{value:1},rainfall:{value:0},shoreWaves:{value:true},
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
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader:`
    ${shadowFragment}
    ${cloudReceiver}
    ${surveyGLSL}
    ${rainRipples}
    uniform vec4 wakes[FLEET_SIZE];
    uniform float wakePower[FLEET_SIZE];
    varying vec4 reflected;
    varying vec3 world;
    uniform sampler2D tDiffuse,offices,litOffices,bridge,lamps;
    uniform float seconds,night,detail,linked,rainfall;
    uniform bool shoreWaves;
    uniform vec4 climate;
    uniform vec3 sunDir,sunLight,skyLight,horizon;
    vec2 slope(vec2 p,vec2 dir,float wavelength,float speed){
      float phase=dot(p,dir)*6.283185/wavelength+seconds*speed;
      float aa=1.-smoothstep(.85,4.8,fwidth(phase));
      return dir*(cos(phase)+.22*cos(2.*phase))*aa;
    }
    // Both profiles match the surveyed seawalls. Suppress unresolved
    // wavelets in the panorama before evaluating the foreshore.
    float quay(vec2 p){
      if(p.y>-60.)return ${nearZ}.-40.*smoothstep(20.,84.,abs(p.x))-p.y;
      vec3 d=(p.x-vec3(-8.,68.,-92.))/vec3(38.,48.,36.);
      return p.y-(${bankZ}.+dot(vec3(-8.,18.,12.),exp(-d*d)));
    }
    vec3 baked(vec3 ray,vec2 ripple){
      vec2 dir=ray.xy/-min(ray.z,-.001);
      // Project the reflected ray into the Blender plates at the quay.
      vec2 uv=vec2(.5)+vec2(dir.x,(-dir.y-(surveyPoint(cameraPosition).y-(${waterLevel})+7.95)/178.)*5.333)*(34./36.)+ripple;
      vec3 sky=mix(sqrt(horizon)*.84,vec3(.02,.085,.18),night);
      vec4 bank=mix(texture2D(offices,uv),texture2D(litOffices,uv),night);
      vec4 span=mix(texture2D(bridge,uv),texture2D(lamps,uv),night);
      vec3 c=span.rgb+(1.-span.a)*(bank.rgb+sky*(1.-bank.a));
      c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722)))*.78,night*.48);
      return c*c*mix(skyLight*.7+sunLight*.3,vec3(1.),night);
    }
    void main(){
      #include <logdepthbuf_fragment>
      vec3 ray=normalize(world-cameraPosition);
      vec2 p=surveyPoint(world).xz;
      vec2 swell=slope(p,vec2(.43,.9),3.3,1.2)+slope(p,vec2(-.35,.94),2.76,1.65);
      vec2 chop=slope(p+swell*.095,vec2(.62,.78),1.27,2.4)+slope(p,vec2(-.94,.34),.69,2.91);
      vec2 micro=slope(p+chop*.05,vec2(.95,-.3),.31,3.13)+slope(p,vec2(.88,.47),.184,-4.);
      vec2 wave=swell*.58+chop*.48+micro*.36;
      // Geometric mean of the projected pixel axes in metres. Blend
      // unresolved impacts into short, wind-driven surface roughness.
      vec2 dx=dFdx(p),dy=dFdy(p);
      float footprint=sqrt(abs(dx.x*dy.y-dx.y*dy.x))*${surveyMetres.toFixed(1)};
      vec3 drops=rainWaves(p,seconds,-1.,footprint);
      wave+=drops.xy*2.55+rainfall*smoothstep(.045,.21,footprint)*(.54*micro+.23*chop);
      float foam=0.;
      float pixel=length(fwidth(p));
      if(shoreWaves && pixel<.18 && (p.y<-119. || p.y>-17.)){
        float depth=quay(p)-.14;
        float strength=(1.-smoothstep(.035,.18,pixel))*(1.-smoothstep(0.,3.2,depth));
        float phase=depth*14.+seconds*3.7+.8*chop.x+.32*swell.y;
        float crest=sin(phase)+.46*sin(phase*1.38-seconds*6.2);
        wave.y+=strength*crest*.94;
        foam+=strength*smoothstep(.64,1.36,crest+micro.y*.42)*.41;
      }
      for(int i=0;i<FLEET_SIZE;i++){
        float power=wakePower[i];
        if(power<=0.)continue;
        vec4 boat=wakes[i];
        vec2 d=(p-boat.xy)/boat.w;
        vec2 dir=vec2(cos(boat.z),-sin(boat.z));
        float aft=-dot(d,dir);
        d.y=dot(d,vec2(-dir.y,dir.x));
        if(aft<-.45 || aft>6.)continue;
        float arm=abs(d.y)-.235*(aft+.45);
        float chopLine=arm+.013*micro.x;
        float crest=exp(-abs(chopLine)*29.-max(0.,aft)*.62);
        float screw=exp(-abs(d.y)*9.-abs(aft-.5)*1.6)*smoothstep(.38,.55,aft);
        wave+=power*vec2(-dir.y,dir.x)*(crest*cos(arm*105.-seconds*2.)*1.21+screw*micro.y);
        foam+=power*(crest*.55+screw)*(.68+.22*micro.x+.15*chop.y);
      }
      vec3 n=normalize(vec3(wave.x*.043,1.,wave.y*.034));
      vec2 ripple=vec2(.0028,.018)*wave;
      ripple+=night*vec2(.0016,.016)*(chop+.58*micro);
      vec3 mirror;
      if(detail>.5){
        vec2 uv=reflected.xy/reflected.w;
        // Integrate a narrow fan of reflected rays. Preserve a bright
        // centre and spread distant lamps vertically across ripple crests.
        // Bound rare overlapping wakes to the padded mirror band.
        uv+=vec2(ripple.x,clamp(ripple.y,-.1,.1));
        mirror=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
        if(night>.001){
          vec3 streak=vec3(0.);
          vec2 slopeUV=vec2(.0008*wave.x,clamp(.012+.004*chop.y,-.03,.03));
          for(int i=1;i<=4;i++){
            vec2 offset=slopeUV*float(i);
            streak+=texture2D(tDiffuse,clamp(uv+offset,.001,.999)).rgb;
            streak+=texture2D(tDiffuse,clamp(uv-offset,.001,.999)).rgb;
          }
          mirror=mix(mirror,streak*.125,night*.54);
        }
      }else mirror=baked(ray,ripple);
      float fresnel=.021+.979*pow(1.-clamp(dot(n,-ray),0.,1.),5.);
      float visible=streetSunlight(length(world-cameraPosition)/surveyScale)*cloudSun(surveyPoint(world));
      vec3 body=mix(vec3(.014,.082,.11)*skyLight,vec3(.007,.014,.048),night)*(.55+.45*visible);
      float sun=pow(clamp(dot(reflect(ray,n),sunDir),0.,1.),710.)*visible;
      vec3 col=mix(body,mirror*(.86-.08*night),.18+.69*fresnel)+sunLight*sun*1.1;
      col+=night*vec3(.005,.006,.017)*(.85+.27*wave.y);
      col+=mix(vec3(.32,.46,.5)*skyLight,vec3(.027,.046,.069),night)*foam;
      col=mix(col,mirror,.19*climate.z*linked*(1.-rainfall));
      col=rainLight(col,drops,-ray.xz,night);
      gl_FragColor=vec4(bayFog(col,length(world-cameraPosition)/surveyScale,night,climate.y),1.);
      #include <colorspace_fragment>
    }`,
}

// The plane overlaps the quay to avoid cracks. The far bank's apron spans
// x = +/-250 and its shore never reaches farther inland than bankZ-8.
// Keep a margin and the full ends of the river beyond the paved survey.
const overlap=24
export function riverVisibility(){
  const local=new T.Matrix4(),eye=new T.Vector3(),ray=new T.Vector3()
  return (camera:T.Camera,survey:T.Matrix4)=>{
    local.copy(survey).invert().multiply(camera.matrixWorld)
    eye.setFromMatrixPosition(local)
    if(eye.z>bankZ-10 || eye.y<waterLevel+.7 || Math.abs(eye.x)>240)return true
    // If the entire perspective cone points inland, its footprint up to
    // the back of the plane is bounded by these four rays and the eye.
    const reach=Math.max(0,eye.z-bankZ+overlap)
    for(let i=0;i<4;i++){
      ray.set(i&1?1:-1,i&2?1:-1,0).applyMatrix4(camera.projectionMatrixInverse).transformDirection(local)
      if(ray.z>=0 || Math.abs(eye.x-reach*ray.x/ray.z)>240)return true
    }
    return false
  }
}

export function river(group:T.Group,state:Record<string,T.IUniform>){
  const {wakes,wakePower,sail}=fleet(group)
  const plane=new Reflector(new T.PlaneGeometry(2100,nearZ-bankZ+overlap),{
    shader:water,textureWidth:1024,textureHeight:512,clipBias:.0001,multisample:0,
  })
  plane.camera.userData.inkroomRiverReflection=true
  plane.rotation.x=-Math.PI/2
  plane.position.set(0,waterLevel,(bankZ+nearZ-overlap)/2)
  receiveSun(plane)
  const uniforms=(plane.material as T.ShaderMaterial).uniforms
  const material=plane.material as T.ShaderMaterial
  material.defines.FLEET_SIZE=wakes.length
  uniforms.wakes={value:wakes}
  uniforms.wakePower={value:wakePower}
  for(const key of Object.keys(state))if(key in uniforms)uniforms[key]=state[key]!
  const render=plane.onBeforeRender
  const target=plane.getRenderTarget()
  const visibleBand=reflectionBand(plane,target)
  const inView=riverVisibility()
  plane.onBeforeRender=function(renderer,scene,camera,geometry,material,drawGroup){
    if(camera.userData.inkroomFloorReflection)return
    if(camera.position.y<=plane.matrixWorld.elements[13]! || !uniforms.detail!.value)return
    if(!inView(camera,group.matrixWorld))return
    const aspect=(camera as T.PerspectiveCamera).aspect
    const size=(uniforms.detail!.value===2?2560:1280)*state.riverPrecision!.value
    target.setSize(Math.max(1,Math.round(size*Math.min(aspect,1))),Math.max(1,Math.round(size/Math.max(aspect,1))))
    if(visibleBand(camera,state.night!.value>.001?.22:.1))render.call(this,renderer,scene,camera,geometry,material,drawGroup)
  }
  plane.userData.disposeRoom=()=>target.dispose()
  group.add(plane)
  return sail
}
