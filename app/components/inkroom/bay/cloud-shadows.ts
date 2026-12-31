import * as T from 'three'
import { valleyClouds, type BayWeather } from './valley-clouds'
import { waterLevel } from './survey'
import { cloudShadowResolution, type CloudShadowRate, type CloudShadowSize } from './conditions'

// The map is anchored to the water plane, not to a camera. A reflection
// and the main view therefore sample the same patch of sunlight.
const projection=`
  const vec2 shadeCentre=vec2(0.,-200.);
  const float shadeSpan=2560.;
  uniform vec3 cloudSlope;
`
export const cloudReceiver=`
  ${projection}
  uniform sampler2D cloudTransmission;
  uniform bool cloudPCSS;
  float cloudPass(vec4 layers,vec4 below){
    vec4 t=mix(layers,vec4(1.),below);
    return t.x*t.y*t.z*t.w;
  }
  // A mip footprint searches the solar cone for partially opaque blockers.
  // The four extinction bands give an opacity-weighted distance estimate.
  float adaptiveCloudPass(vec2 uv,vec4 below,vec4 widths,float secant,float size){
    vec4 center=textureLod(cloudTransmission,uv,0.);
    float direct=cloudPass(center,below);
    float search=widths.w*sqrt(secant);
    if(search<=1.)return direct;
    vec4 blockers=1.-textureLod(cloudTransmission,uv,log2(search));
    blockers=mix(1.-center,blockers,.75)*(1.-below);
    float mass=dot(blockers,vec4(1.));
    if(mass<.002 || (direct<.002 && max(max(blockers.x,blockers.y),max(blockers.z,blockers.w))>.998))return direct;
    float diameter=dot(widths,blockers)/mass;
    float major=diameter*sqrt(secant);
    if(major<=1.)return direct;
    // The projected sun is elongated along the direction of the light.
    vec2 axis=dot(cloudSlope.xy,cloudSlope.xy)>.000001?normalize(cloudSlope.xy):vec2(1.,0.);
    vec2 dx=.5*major*axis/size;
    vec2 dy=vec2(-dx.y,dx.x)/secant;
    float lod=log2(max(1.,diameter*.42));
    int taps=major>5.?8:4;
    float sum=0.;
    for(int i=0;i<8;i++){
      if(i>=taps)break;
      float angle=float(i)*2.399963;
      float radius=sqrt((float(i)+.5)/float(taps));
      vec2 offset=(dx*cos(angle)+dy*sin(angle))*radius;
      sum+=cloudPass(textureLod(cloudTransmission,uv+offset,lod),below);
    }
    return mix(direct,sum/float(taps),smoothstep(1.,2.,major));
  }
  float cloudSun(vec3 site){
    if(cloudSlope.z<=0.)return 1.;
    float height=max(0.,site.y-(${waterLevel}));
    vec2 uv=.5+(site.xz-height*cloudSlope.xy-shadeCentre)/shadeSpan;
    vec2 edge=abs(uv-.5);
    float strength=cloudSlope.z*(1.-smoothstep(.45,.5,max(edge.x,edge.y)));
    // Project the sky's solar disc (angular radius .00465) onto each
    // altitude band. Use the geometric mean of the two footprint axes
    // for an oblique sun. The penumbra is independent of camera distance.
    float h=height*.032;
    float secant=length(vec3(cloudSlope.xy,1.));
    float size=float(textureSize(cloudTransmission,0).x);
    float pixelsPerKm=size/(shadeSpan*.032);
    vec4 separation=max(vec4(.75,1.5,2.5,4.5)-h,vec4(0.));
    vec4 width=separation*(.0093*secant*sqrt(secant)*pixelsPerKm);
    vec4 below=smoothstep(vec4(0.,1.,2.,3.),vec4(1.,2.,3.,5.),vec4(h));
    if(cloudPCSS)return mix(1.,adaptiveCloudPass(uv,below,width,secant,size),strength);
    vec4 pass;
    if(width.w<=1.){
      pass=textureLod(cloudTransmission,uv,0.);
    }else{
      vec4 lod=log2(max(vec4(1.),width));
      pass=vec4(textureLod(cloudTransmission,uv,lod.x).r,
                textureLod(cloudTransmission,uv,lod.y).g,
                textureLod(cloudTransmission,uv,lod.z).b,
                textureLod(cloudTransmission,uv,lod.w).a);
    }
    // Fade out the part of each layer below the receiving surface.
    return mix(1.,cloudPass(pass,below),strength);
  }
`

const fragmentShader=`
  ${valleyClouds}
  ${projection}
  varying vec2 mapUV;
  void main(){
    vec2 ground=shadeCentre+(mapUV-.5)*shadeSpan;
    vec4 depth=vec4(0.);
    // Use the actual wind, erosion, growth and rain lowering of the sky.
    // Store independent transmission per band so the receiver can filter
    // distant occluders more broadly without blurring a nearby cloud.
    float top=cumulus>0.?max(cloudTop,summerTop-summerDrop):cloudTop;
    float stepY=.20;
    // An oblique solar ray advances in XZ and shears another .13 km
    // per km of altitude. Skip only whole empty strata on the same grid.
    float travel=stepY*(length(cloudSlope.xy)+.13);
    int first=cumulus==1.?max(0,int((summerFloor-summerDrop)/stepY)):0;
    for(int i=first;i<38;i++){
      float y=(float(i)+.5)*stepY;
      if(y>top)break;
      vec3 p=vec3(ground.x*km+cloudSlope.x*y,y,ground.y*km+cloudSlope.y*y);
      float h,age;
      float rho=0.;
      if(cumulus<1.)rho=4.8*(1.-cumulus)*density(p,0.,h);
      if(cumulus>0. && y+summerDrop>summerFloor && y+summerDrop<summerTop){
        vec3 puff=summerDensity(p+vec3(0.,summerDrop,0.),0.,true,age);
        if(cumulus==1. && puff.z>0.){
          i+=int(puff.z/travel);
          continue;
        }
        rho+=11.2*cumulus*puff.x;
      }
      vec4 above=step(vec4(0.,1.,2.,3.),vec4(y));
      depth+=(above-vec4(above.yzw,0.))*rho;
    }
    gl_FragColor=exp(-depth*(stepY/solar.y));
  }
`

export function cloudShadows(state:BayWeather){
  const cloudSlope={value:new T.Vector3()}
  const cloudTransmission={value:null as T.Texture|null}
  const camera=new T.OrthographicCamera()
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{...state,cloudSlope},depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 mapUV;
      void main(){mapUV=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,fragmentShader,
  }))
  quad.frustumCulled=false
  let map:T.WebGLRenderTarget|undefined
  let last=-Infinity
  let nextRefresh=0
  let lastRate:CloudShadowRate='auto'
  const direction=new T.Vector3()
  function release(){
    map?.dispose()
    map=undefined
    cloudTransmission.value=null
    cloudSlope.value.setScalar(0)
    last=-Infinity
  }
  return {
    uniforms:{cloudSlope,cloudTransmission},
    invalidate(){last=-Infinity},
    dispose(){release();quad.geometry.dispose();quad.material.dispose()},
    update(renderer:T.WebGLRenderer,enabled:boolean,resolution:CloudShadowSize=0,rate:CloudShadowRate='auto',nowMs=performance.now()){
      const sun=state.solar.value
      if(!enabled || sun.y<=.04){
        if(map)release()
        return
      }
      const now=state.seconds.value
      const size=cloudShadowResolution(resolution,state.detail.value)
      const reuse=map?.width===size && rate===lastRate && now>=last && last!==-Infinity
      if(reuse){
        const stableSun=direction.distanceToSquared(sun)<.000001
        if(stableSun && (now===last || (rate==='auto' && now-last<.16)))return
        if(typeof rate==='number' && nowMs+.001<nextRefresh)return
      }
      if(!map)map=new T.WebGLRenderTarget(size,size,{
        depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
      })
      map.setSize(size,size)
      cloudSlope.value.set(sun.x/sun.y,sun.z/sun.y,.84*T.MathUtils.smoothstep(sun.y,.04,.22))
      const saved=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(map)
        renderer.render(quad,camera)
      }finally{
        renderer.setRenderTarget(saved)
      }
      cloudTransmission.value=map.texture
      direction.copy(sun)
      last=now
      lastRate=rate
      if(typeof rate==='number'){
        // Carry sub-frame timing across draws, skipping missed ticks after a pause.
        const interval=1000/rate
        nextRefresh=(reuse && nowMs-nextRefresh<interval?nextRefresh:nowMs)+interval
      }
    },
  }
}
