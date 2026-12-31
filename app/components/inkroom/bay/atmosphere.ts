import * as T from 'three'
import { random } from '../landscape'
import { scatteringGeometry, type BayWeather } from './valley-clouds'

// One periodic volume. Pack the broad gradient field, billows and erosion
// separately so the light march can skip the finest detail.
export function cloudNoise(seed=Math.floor(Math.random()*0x100000000)){
  const size=64, cells=8
  // Generate once per bay visit. Mountains, sky and reflections share it.
  const r=random(seed)
  const seeds=Float32Array.from({length:cells**3*6},()=>r()-.5)
  const cell=(x:number,y:number,z:number)=>6*((x&7)+8*(y&7)+64*(z&7))
  const voxels=new Uint8Array(size**3*4)
  const fade=(x:number)=>x*x*x*(x*(x*6-15)+10)
  const byte=(x:number)=>Math.round(255*Math.max(0,Math.min(1,x)))
  let index=0
  for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x%8+.5)/8,v=(y%8+.5)/8,w=(z%8+.5)/8
    const fx=fade(u),fy=fade(v),fz=fade(w)
    let gradient=0, nearest=3
    for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const id=cell((x>>3)+i,(y>>3)+j,(z>>3)+k)
      const dx=u-i,dy=v-j,dz=w-k
      const a=dx-.5-seeds[id]!,b=dy-.5-seeds[id+1]!,c=dz-.5-seeds[id+2]!
      nearest=Math.min(nearest,a*a+b*b+c*c)
      if(i<0 || j<0 || k<0)continue
      const dot=dx*seeds[id+3]!+dy*seeds[id+4]!+dz*seeds[id+5]!
      gradient+=dot*(i?fx:1-fx)*(j?fy:1-fy)*(k?fz:1-fz)
    }
    voxels[index++]=byte(.5+1.55*gradient)
    voxels[index++]=byte(1-Math.sqrt(nearest))
    index+=2
  }
  for(let i=0;i<size**3;i++){
    const x=i%size,y=(i>>6)%size,z=i>>12
    const twice=4*((x*2&63)+64*(y*2&63)+4096*(z*2&63))
    const four=4*((x*4&63)+64*(y*4&63)+4096*(z*4&63))
    voxels[i*4+2]=Math.round(.68*voxels[twice+1]!+.32*voxels[four+1]!)
    voxels[i*4+3]=Math.round(.63*voxels[i*4]!+.25*voxels[twice]!+.12*voxels[four]!)
  }
  const tex=new T.Data3DTexture(voxels,size,size,size)
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping
  tex.format=T.RGBAFormat
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// Distances above the bay are in km. The hall, water and floor reflection
// cameras all look into the same distant atmosphere by world direction.
const airIntegral=`
  const vec3 betaR=vec3(.0058,.0135,.0331);
  const vec3 betaM=vec3(.0048);
  const vec3 ozone=vec3(.00065,.00188,.000085);

  // Slant columns through the molecular and aerosol layers. Include the
  // extra path to the tangent point for rays on the twilight side.
  vec3 sunlightAt(float h,float cosine){
    float m=max(cosine,0.);
    vec2 scale=vec2(8.,1.2);
    vec2 column=exp(-h/scale)*scale*2./(m+sqrt(m*m+1.7*scale/earth));
    float tangent=h-.5*earth*min(cosine,0.)*min(cosine,0.);
    column+=max(-2.*earth*cosine,0.)*exp(-max(tangent,0.)/scale);
    float o3=15.*exp(-max(h-22.,0.)/9.)/sqrt(m*m+.006);
    return smoothstep(-.6,.6,tangent)*exp(-betaR*column.x-betaM*column.y-ozone*o3);
  }
  vec3 scatterAir(float y,float mu){
    float reach=sqrt(earth*earth*y*y+2.*earth*80.)-earth*y;
    vec3 trans=vec3(1.),scatter=vec3(0.);
    vec3 rayleigh=betaR*(.05968*(1.+mu*mu));
    vec3 mie=betaM*(.07958*phaseHG(mu,.79));
    int count=detail>1.?24:detail>.5?14:8;
    float prev=0.;
    for(int i=0;i<count;i++){
      float t=(float(i)+1.)/float(count);
      float end=reach*t*t;
      float ds=end-prev,d=(prev+end)*.5;
      prev=end;
      float h=.15+d*(y+.5*d*(1.-y*y)/earth);
      vec2 rho=exp(-h/vec2(8.,1.2));
      vec3 ext=betaR*rho.x+betaM*rho.y+ozone*max(0.,1.-abs(h-23.)/15.);
      vec3 pass=exp(-ds*ext);
      vec3 lit=sunlightAt(h,solar.y+d*(mu-y*solar.y)/earth);
      scatter+=trans*lit*(rayleigh*rho.x+mie*rho.y)*(1.-pass)/max(ext,vec3(.000001));
      trans*=pass;
    }
    return scatter;
  }
`

// Only elevation, scattering angle, solar height and sample count enter
// the integral. Concentrate texels at the horizon and near the solar disc.
export function skyScattering(state:BayWeather){
  const target=new T.WebGLRenderTarget(384,256,{type:T.HalfFloatType,depthBuffer:false})
  const airTable={value:null as T.Texture|null},useAirTable={value:false}
  const camera=new T.OrthographicCamera()
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{solar:state.solar,detail:state.detail,grid:{value:new T.Vector2(target.width,target.height)}},
    depthTest:false,depthWrite:false,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform vec2 grid;
      uniform vec3 solar;
      uniform float detail;
      ${scatteringGeometry}
      ${airIntegral}
      void main(){
        vec2 t=(gl_FragCoord.xy-.5)/(grid-1.);
        gl_FragColor=vec4(scatterAir(.001+.999*t.y*t.y,1.-2.*t.x*t.x),1.);
      }`,
  }))
  quad.frustumCulled=false
  let height=NaN,level=-1
  return {
    uniforms:{airTable,useAirTable},
    invalidate(){height=NaN;airTable.value=null;useAirTable.value=false},
    update(renderer:T.WebGLRenderer){
      if(!state.airDepth.value || !renderer.extensions.has('EXT_color_buffer_float'))return
      if(height===state.solar.value.y && level===state.detail.value)return
      const previous=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(target)
        renderer.render(quad,camera)
      }finally{
        renderer.setRenderTarget(previous)
      }
      height=state.solar.value.y
      level=state.detail.value
      airTable.value=target.texture
      useAirTable.value=true
    },
    dispose(){target.dispose();quad.geometry.dispose();quad.material.dispose()},
  }
}

export const clearAtmosphere=`
  ${airIntegral}
  uniform sampler2D airTable;
  uniform bool useAirTable;
  vec3 clearSky(vec3 ray,float mu){
    float y=max(.001,ray.y+.042*(1.-ray.y*ray.y));
    vec3 scatter;
    #ifndef SKY_PROBE
    if(useAirTable){
      vec2 grid=vec2(textureSize(airTable,0));
      vec2 t=sqrt(vec2(.5*(1.-mu),(y-.001)/.999));
      scatter=textureLod(airTable,(t*(grid-1.)+.5)/grid,0.).rgb;
    }else
    #endif
      scatter=scatterAir(y,mu);
    float haze=exp(-y*14.);
    vec3 palette=mix(topSky,horizon,haze);
    vec3 day=scatter*vec3(4.05,6.8,10.4)+palette*.16;
    // Skylight and the orange band fade independently as the sun sets.
    vec3 twilight=mix(topSky,horizon,exp(-y*6.8));
    float facing=clamp(.5+.5*mu,0.,1.);
    float afterglow=exp(-abs(y-.075)*7.5)*pow(facing,4.);
    day+=twilight*dusk*(.23+.83*facing*facing);
    day+=dusk*afterglow*vec3(.42,.102,.026);
    day+=horizon*(1.-night)*exp(-y*8.)*pow(facing,3.)*.22;
    // Keep the humid horizon pale while deepening the open summer sky.
    float summer=cumulus*smoothstep(.08,.55,solar.y)*(1.-climate.x);
    day*=mix(vec3(1.),vec3(.28,.79,1.02),summer*smoothstep(.035,.55,y));
    day+=summer*vec3(.14,.155,.16)*exp(-y*6.);
    // Light scattered back by the humid air over the harbour.
    float port=smoothstep(.25,.91,-ray.z);
    vec3 cityGlow=mix(vec3(.0015,.004,.015),vec3(.034,.048,.105),exp(-y*16.));
    cityGlow+=port*exp(-y*5.6)*(vec3(.010,.009,.027)+vec3(.105,.079,.165)*dusk);
    // The western horizon stays warm while the zenith turns deep blue.
    float blue=dusk*smoothstep(.02,.65,night);
    return mix(day,cityGlow,night)+blue*(vec3(.009,.028,.091)*smoothstep(.03,.48,y)
      +vec3(.062,.019,.024)*afterglow);
  }
`
export const atmosphere=`
  ${clearAtmosphere}
  #ifndef SKY_PROBE
    uniform sampler2D cloudBuffer;
    uniform vec2 cloudScreen;
    uniform bool useCloudBuffer;
  #endif
  vec3 highClouds(vec3 ray,vec3 air,vec3 tint){
    // Intersect a horizontal ice layer. Straight wind streaks converge
    // towards the horizon without wrapping around the observer.
    vec2 p=ray.xz*(1.32/max(.035,ray.y));
    p=mat2(.96,.28,-.28,.96)*p+cloudOffset+vec2(.008,-.001)*seconds;
    float footprint=max(length(dFdx(p)),length(dFdy(p)));
    float fade=smoothstep(.038,.18,ray.y)*(1.-smoothstep(.10,.47,footprint));
    if(fade<=0.)return air;
    vec2 drift=vec2(noise(p*.53+3.7),noise(p*.43-4.9))-.5;
    vec2 q=p+drift*vec2(.29,.14);
    float bank=.61*noise(q*.94+2.1)+.39*noise(q*vec2(1.3,2.7)-6.8);
    float patchiness=smoothstep(.51,.85,bank);
    if(patchiness<.001)return air;

    // Broken tufts feed much softer downwind trails. Shorter wavelengths
    // change direction slightly so they don't look like combed lines.
    vec2 wind=q+vec2(.002*seconds,0.);
    vec2 crosswind=mat2(.80,.60,-.60,.80)*wind;
    float billow=.5*noise(crosswind*4.2)+.27*noise(wind*9.7)
                +.15*noise(crosswind*22.)+.08*noise(wind*44.);
    wind.y+=.092*(noise(q*vec2(.91,1.6))-.5)+.061*(billow-.5);
    float tuft=noise(wind*vec2(2.7,5.1));
    float plume=noise(wind*vec2(2.93,12.)+4.6);
    wind.y+=.023*(plume-.5);
    // Fade unresolved frequencies to their mean at shallow angles.
    float fibers=.5;
    fibers+=.49*(noise(wind*vec2(5.6,29.)-2.2)-.5)*(1.-smoothstep(.014,.052,footprint));
    fibers+=.31*(noise(wind*vec2(12.7,59.)+7.3)-.5)*(1.-smoothstep(.007,.026,footprint));
    fibers+=.20*(noise(wind*vec2(28.,102.))-.5)*(1.-smoothstep(.004,.015,footprint));
    float veil=smoothstep(.40,.78,.34*tuft+.21*plume+.27*billow+.18*fibers);
    float opacity=patchiness*veil*(.12+.35*fibers)*fade;
    float grazing=pow(max(0.,dot(ray,solar)),6.);
    tint+=dusk*vec3(.42,.135,.047)*(.22+.78*grazing);
    tint+=night*vec3(.075,.096,.155)*pow(max(0.,dot(ray,moon)),12.);
    return mix(air,tint,opacity*(1.-.68*cumulus));
  }

  vec3 sky(vec3 ray){
    // Project the visible hemisphere continuously, including the pole.
    vec2 dir=ray.xz/max(.5,1.+ray.y);
    float mu=clamp(dot(ray,solar),-1.,1.);
    vec3 haze=airDepth>.5 ? clearSky(ray,mu) : mix(horizon,topSky,smoothstep(0.,.58,ray.y));
    vec3 col=haze;
    float lunar=smoothstep(.65,.99,night);
    float radius=length(ray-moon);
    float theta=length(ray-solar);
    // Filter in angular space for both the main view and small reflections.
    float pixel=max(length(dFdx(ray)),length(dFdy(ray)));
    float edge=max(.00032,.68*pixel);
    float sunDisc=1.-smoothstep(.00465-edge,.00465+edge,theta);
    float moonDisc=1.-smoothstep(.007-edge,.007+edge,radius);
    vec2 grid=dir*550.;
    float stars=smoothstep(.992,1.,hash(floor(grid)))*exp(-24.*dot(fract(grid)-.5,fract(grid)-.5));
    col+=lunar*vec3(.56,.76,1.)*(.26*stars*smoothstep(.02,.14,ray.y)+.14*exp(-radius*45.)
      +.036*exp(-radius*8.)+1.45*moonDisc);
    vec3 sunlightColor=sunlightAt(.15,solar.y)*smoothstep(-.013,.002,solar.y);
    float limb=sqrt(max(0.,1.-pow(theta/.00465,2.)));
    float aureole=.51*exp(-theta*67.)+.13*exp(-theta*12.);
    col+=sunlightColor*((1.8+5.*limb)*sunDisc+aureole);
    vec3 radiance=cloudLight(lunar);
    col=highClouds(ray,col,radiance+.24*haze);
    float jitter=marchJitter(gl_FragCoord.xy);
    vec4 volume;
    #ifndef SKY_PROBE
      if(useCloudBuffer){
        volume=textureLod(cloudBuffer,gl_FragCoord.xy/cloudScreen,0.);
        volume.rgb*=volume.rgb;
      }else
    #endif
    {
      volume=mountainAir(ray,2500.,haze,jitter,false);
    }
    vec3 clear=volume.rgb+volume.a*col;
    vec3 blueTint=mix(vec3(.78,.88,1.12),vec3(.44,.76,1.36),smoothstep(.015,.38,ray.y));
    clear=mix(clear,clear*blueTint+vec3(.003,.011,.041),blueHour);
    // Keep relief even under full cover, matching the mountain pass.
    if(climate.x<=0.)return clear;
    vec3 deck=overcast(ray);
    return mix(clear,deck*(.75+.25*volume.a)+.25*volume.rgb,climate.x*(1.-.72*convection.x));
  }`
