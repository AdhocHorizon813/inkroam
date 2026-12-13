import * as T from 'three'
import { random } from '../landscape'

// One periodic volume. Pack the broad gradient field, billows and erosion
// separately so the light march can skip the finest detail.
export function cloudNoise(){
  const size=64, cells=8
  const r=random(150)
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
export const atmosphere=`
  uniform highp sampler3D weather;
  uniform vec3 moon;
  const float earth=6371.;
  const vec3 betaR=vec3(.0058,.0135,.0331);
  const vec3 betaM=vec3(.0048);
  const vec3 ozone=vec3(.00065,.00188,.000085);

  float phaseHG(float mu,float g){
    float d=max(.001,1.+g*g-2.*g*mu);
    return (1.-g*g)/(d*sqrt(d));
  }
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
  vec3 clearSky(vec3 ray,float mu){
    float y=max(.001,ray.y+.042*(1.-ray.y*ray.y));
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
    float haze=exp(-y*14.);
    vec3 palette=mix(topSky,horizon,haze);
    vec3 day=scatter*vec3(4.05,6.8,10.4)+palette*.16;
    // Skylight and the orange band fade independently as the sun sets.
    vec3 twilight=mix(topSky,horizon,exp(-y*6.8));
    float facing=clamp(.5+.5*mu,0.,1.);
    day+=twilight*dusk*(.23+.83*facing*facing);
    day+=horizon*(1.-night)*exp(-y*8.)*pow(facing,3.)*.22;
    vec3 cityGlow=mix(vec3(.0015,.004,.013),vec3(.036,.065,.107),exp(-y*23.));
    return mix(day,cityGlow,night);
  }
  vec3 highClouds(vec3 ray,vec3 air,vec3 tint){
    // Intersect a horizontal ice layer. Straight wind streaks converge
    // towards the horizon without wrapping around the observer.
    vec2 p=ray.xz*(1.32/max(.035,ray.y));
    p=mat2(.96,.28,-.28,.96)*p+vec2(.008,-.001)*seconds;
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
    return mix(air,tint,opacity);
  }

  const float lowestBase=.91;
  const float cloudTop=3.5;
  float density(vec3 p,bool fine,out float h){
    h=0.;
    if(p.y<=lowestBase || p.y>=cloudTop)return 0.;
    vec3 q=p+vec3(.013*seconds,0.,-.004*seconds);
    vec4 cover=textureLod(weather,vec3(q.x*.011,.17,q.z*.012),0.);
    // Moisture shifts the local condensation level. Smaller eddies tear
    // into the underside without moving the towers above it.
    vec4 eddy=textureLod(weather,vec3(q.x*.044,.68,q.z*.044),0.);
    float baseY=1.25+clamp(.58*(.6-cover.r)+.66*(eddy.r-.5)+.29*(eddy.b-.46),-.34,.36);
    h=(p.y-baseY)/(cloudTop-baseY);
    if(h<=0.)return 0.;
    q.x+=.46*h;
    // Shear the rising lobes, then carve progressively smaller pockets in
    // their boundaries. Keep the main billows in the shadow pass as well.
    vec4 curl=textureLod(weather,q*.103+vec3(.19,-seconds*.001,.47),0.);
    vec3 w=q+vec3(curl.r-.5,curl.b-.46,curl.g-.46)*vec3(.46,.29,.43);
    vec4 base=textureLod(weather,w*vec3(.039,.052,.039),0.);
    float fringe=.065*(curl.g-.46)+.045*(curl.b-.46);
    float profile=smoothstep(0.,.155,h+fringe*smoothstep(0.,.063,h))*(1.-smoothstep(.27,1.,h));
    float body=.54*base.a+.30*base.g+.16*base.b+1.05*(cover.r-.61);
    body-=.31*(1.-profile);
    if(body<.44)return 0.;
    vec4 edge=textureLod(weather,w*.214+vec3(.0,-seconds*.002,.0),0.);
    body+=.18*(edge.g-.47)+.12*(edge.b-.47)+.10*(edge.a-.5);
    if(fine && detail>.5){
      vec4 small=textureLod(weather,w.zxy*.63+edge.rgb*.061,0.);
      body+=.105*(small.g-.47)+.076*(small.b-.47);
      if(detail>1.)body+=.058*(textureLod(weather,w*1.72+small.agr*.048,0.).g-.47);
    }
    return smoothstep(.608,.773,body)*profile;
  }
  float opticalDepth(vec3 p,vec3 light){
    int taps=detail>1.?10:detail>.5?6:3;
    float depth=0.,prev=0.;
    for(int i=0;i<taps;i++){
      float t=(float(i)+1.)/float(taps);
      float end=3.2*t*t;
      vec3 probe=p+light*((prev+end)*.5);
      if(probe.y>cloudTop)break;
      float h;
      depth+=density(probe,i<2,h)*(end-prev);
      prev=end;
    }
    return depth*6.3;
  }
  float shellDistance(float y,float h){
    return 2.*h/(sqrt(y*y+2.*h/earth)+y);
  }
  vec3 cumulus(vec3 ray,vec3 air,vec3 haze,vec3 light,vec3 radiance){
    if(ray.y<.006)return air;
    float a=shellDistance(ray.y,lowestBase);
    float b=min(79.,shellDistance(ray.y,cloudTop));
    if(b-a<.001)return air;
    // Keep samples on concentric shells across neighbouring pixels. Stepping
    // from the cloud base instead produces horizontal bands at grazing angles.
    float ds=min((b-a)/28.,detail>1.?.108:detail>.5?.195:.48);
    float start=floor(a/ds)*ds;
    int count=int(ceil((b-start)/ds));
    float jitter=.5+.12*(hash(floor(gl_FragCoord.xy))-.5);
    float mu=dot(ray,light);
    float phase=.72*phaseHG(mu,.53)+.28*phaseHG(mu,-.24);
    vec3 lower=mix(skyLight*vec3(.105,.138,.193),vec3(.002,.004,.009),night);
    vec3 upper=mix(skyLight*vec3(.39,.46,.55),vec3(.009,.018,.035),night);
    vec3 sum=vec3(0.);
    float trans=1.;
    for(int i=0;i<count;i++){
      float d=start+(float(i)+jitter)*ds;
      vec3 p=ray*d;
      p.y+=.5*d*d/earth;
      float h;
      float rho=density(p,true,h);
      if(rho<.0005)continue;
      float tau=opticalDepth(p,light);
      // Direct scattering, then two broader lobes with shorter effective
      // path lengths to approximate the light diffused through dense cores.
      vec3 beam=exp(-tau*vec3(1.,.34,.092));
      float energy=dot(beam,vec3(.81*phase,.21,.086));
      vec3 ambient=mix(lower,upper,smoothstep(.02,.82,h))*(.60+.40*beam.y);
      float rim=beam.x*exp(-rho*4.)*smoothstep(.14,.42,h);
      vec3 source=ambient+radiance*(energy*(.78+.22*(1.-exp(-rho*5.)))+.26*rim);
      // Compress the peak as one value, preserving hue, before the direct
      // sRGB path or a reflection target can clip individual channels.
      float peak=max(source.r,max(source.g,source.b));
      float excess=max(peak-.60,0.);
      source*=(peak-excess+.35*excess/(.35+excess))/max(peak,.00001);
      float veil=1.-exp(-.012*max(0.,d-8.));
      source=mix(source,haze,veil);
      float pass=exp(-rho*ds*4.8*(1.-smoothstep(66.,79.,d)));
      sum+=trans*(1.-pass)*source;
      trans*=pass;
      if(trans<.004)break;
    }
    return sum+trans*air;
  }
  vec3 sky(vec3 ray){
    vec2 dir=vec2(atan(ray.x,-ray.z),ray.y);
    float mu=clamp(dot(ray,solar),-1.,1.);
    vec3 haze=clearSky(ray,mu);
    vec3 col=haze;
    float lunar=smoothstep(.65,.99,night);
    float radius=length(ray-moon);
    vec2 grid=dir*435.;
    float stars=smoothstep(.992,1.,hash(floor(grid)))*exp(-24.*dot(fract(grid)-.5,fract(grid)-.5));
    col+=lunar*vec3(.56,.76,1.)*(.54*stars*smoothstep(.02,.14,dir.y)+.125*exp(-radius*45.)
      +1.6*(1.-smoothstep(.0067,.0074,radius)));
    col+=sunlightAt(.15,solar.y)*12.*(1.-smoothstep(.0044,.0051,length(ray-solar)));
    vec3 light=normalize(mix(vec3(solar.x,max(.025,solar.y),solar.z),moon,lunar));
    // Elevated cloud tops catch the sun beyond the local horizon.
    float twilight=smoothstep(-.09,.025,solar.y)*(1.-smoothstep(.025,.19,solar.y));
    vec3 radiance=mix(sunLight,vec3(.005,.012,.023),lunar);
    radiance+=twilight*horizon*.49;
    radiance+=dusk*vec3(.26,.074,.022)*smoothstep(-.12,-.022,solar.y);
    col=highClouds(ray,col,radiance+.24*haze);
    vec3 bank=normalize(ray+vec3(0.,.026,0.));
    return cumulus(bank,col,haze,light,radiance);
  }`
