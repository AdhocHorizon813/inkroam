import { thunderhead } from './thunderhead'
import { summerClouds } from './cumulus'
import { cloudFloor, cloudCeiling, cloudSpan } from './cloud-shape'
import { bankZ, waterLevel, surveyGLSL } from './survey'
import type * as T from 'three'
import type { bayDaylight } from './daylight'

export type BayWeather=ReturnType<typeof bayDaylight>['uniforms'] & {
  leaves:T.IUniform<T.Color>
  convection:T.IUniform<T.Vector3>
  creamyClouds:T.IUniform<boolean>
  summerDrop:T.IUniform<number>
  summerMap:T.IUniform<T.DataArrayTexture|null>
  cumulus:T.IUniform<number>
  cumulusField:T.IUniform<T.Data3DTexture|null>
  climate:T.IUniform<T.Vector4>
  linked:T.IUniform<number>
  airDepth:T.IUniform<number>
  cloudPrecision:T.IUniform<number>
  mountainPrecision:T.IUniform<number>
  shape:T.IUniform<T.Data3DTexture>
  stormField:T.IUniform<T.Data3DTexture|null>
  valleyHeights:T.IUniform<T.DataTexture|null>
  weather:T.IUniform<T.Data3DTexture>
  cloudOffset:T.IUniform<T.Vector2>
  seconds:T.IUniform<number>
  detail:T.IUniform<number>
}

// Ordinary and summer clouds cross-fade with a uniform. Compiling a new
// program at each end of the fade stalls every view on the same frame.
// Still strip the much larger storm path and keep pure storms lean.
export function selectClouds(material:T.ShaderMaterial,state:BayWeather){
  const calm=state.convection.value.x===0
  const noSummer=!calm && state.cumulus.value===0
  const defines=material.defines
  if(defines.NO_STORM===calm && defines.NO_SUMMER===noSummer)return
  defines.NO_STORM=calm
  defines.NO_SUMMER=noSummer
  material.needsUpdate=true
}

// The same cloud can straddle the skyline. Both passes must use the
// same overcast colour at a given ray, even with different march budgets.
export const cloudDeck=`
  uniform vec2 cloudOffset;
  float hash(vec2 p){
    vec3 p3=fract(p.xyx*.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  // Sample an oblique slice of the periodic, trilinearly filtered volume.
  // A shared continuous field avoids square cell boundaries in both the
  // overcast deck and the domain warp of the cirrus above it.
  float noise(vec2 p){
    vec3 uv=vec3(p*.091,dot(p,vec2(.037,-.029))+.31);
    return textureLod(weather,uv,0.).r;
  }
  // Interleaved gradient noise keeps neighbours out of phase without
  // frame history. In particular, a stationary reading view never crawls.
  float marchJitter(vec2 pixel){
    return fract(52.982*fract(dot(floor(pixel),vec2(.06711056,.00583715))));
  }
  vec3 deckLight(){
    return mix(vec3(.48,.55,.63),vec3(.027,.036,.070),night);
  }
  vec3 overcast(vec3 ray){
    vec2 sheet=ray.xz/(max(ray.y,0.)+.24)+cloudOffset+vec2(seconds*.012,0.);
    float cover=noise(sheet*1.8)*.25+noise(sheet*3.7)*.12;
    return deckLight()*(.69+cover-.26*ray.y);
  }
`

export const scatteringGeometry=`
  const float earth=6371.;
  float phaseHG(float mu,float g){
    float d=max(.001,1.+g*g-2.*g*mu);
    return (1.-g*g)/(d*sqrt(d));
  }
`

// RGB holds in-scattered light and alpha holds transmittance.
export const valleyClouds=`
  ${surveyGLSL}
  uniform highp sampler3D weather,shape,stormField,cumulusField;
  uniform bool creamyClouds;
  uniform highp sampler2DArray summerMap;
  uniform float summerDrop;
  #ifdef NO_SUMMER
    const float cumulus=0.;
  #else
    uniform float cumulus;
  #endif
  uniform sampler2D valleyHeights;
  uniform vec4 climate;
  #ifdef NO_STORM
    const vec3 convection=vec3(0.);
  #else
    uniform vec3 convection;
  #endif
  uniform float airDepth,cloudPrecision;
  uniform float seconds,detail,night,dusk;
  uniform vec3 skyLight,sunLight,horizon,solar,moon;
  const vec3 cloudWind=vec3(.071,0.,-.016);
  const vec3 mistWind=vec3(1.34,0.,-.28);
  #ifdef CLOUD_HISTORY
    uniform float elapsed;
    vec3 cloudMoments=vec3(0.);
  #endif
  ${scatteringGeometry}
  const float km=.032;

  const float lowestBase=${cloudFloor};
  const float cloudTop=${cloudCeiling};
  vec3 windPoint(vec3 p){
    // Shear with altitude. Keep light and view samples in the same frame.
    return p+cloudWind*seconds+vec3(.23*(p.y-lowestBase),0.,0.);
  }
  vec2 massHeight(vec3 q){
    float z=(q.y-lowestBase)/(cloudTop-lowestBase);
    float layers=float(textureSize(shape,0).z);
    vec3 uv=vec3(q.xz/${cloudSpan.toFixed(1)},(z*(layers-1.)+.5)/layers);
    vec2 field=textureLod(shape,uv,0.).rg;
    // Open breaks in the foreground deck as the distant updraft forms.
    field.x+=.096*climate.x-convection.x*(.06+.08*climate.x);
    return field;
  }
  float profile(float h){
    return smoothstep(0.,.13,h)*(1.-smoothstep(.47,1.,h));
  }
  vec4 curlAt(vec3 q){
    return textureLod(weather,q*.105+vec3(.19,-seconds*.004,.47),0.);
  }
  float relief(vec4 curl){
    return .24*(curl.a-.5)+.16*(curl.g-.47);
  }
  float density(vec3 p,float detailWeight,out float h){
    h=0.;
    if(p.y<=lowestBase || p.y>=cloudTop)return 0.;
    vec3 q=windPoint(p);
    vec2 field=massHeight(q);
    h=field.y;
    if(field.x<.34 || h<=0. || h>=1.)return 0.;
    vec4 curl=curlAt(q);
    vec3 w=q+(curl.rbg-vec3(.5,.46,.46))*vec3(.42,.26,.39);
    // Give the lower boundary its own rolling relief.
    float rim=smoothstep(0.,.095,h)*(1.-smoothstep(.65,1.,h));
    h=clamp(h+rim*(.14*(curl.g-.48)+.073*(curl.b-.46)),0.,1.);
    float body=field.x+relief(curl);
    vec4 edge=textureLod(weather,w*.216+vec3(0.,-seconds*.007,0.),0.);
    body+=(.55+.45*detailWeight)*(.17*(edge.g-.47)+.14*(edge.a-.5)+.08*(edge.b-.47));
    if(detailWeight>.01 && body>.45 && body<.9){
      vec4 fine=textureLod(weather,w.zxy*.64+edge.rgb*.061,0.);
      body+=detailWeight*(.10*(fine.g-.47)+.072*(fine.b-.47));
      if(detail>1. && detailWeight>.5)
        body+=detailWeight*.056*(textureLod(weather,w*1.72+fine.agr*.048,0.).g-.47);
    }
    float soften=.054*(1.-detailWeight);
    return smoothstep(.585-soften,.77+soften,body)*profile(h);
  }

  // Quadratically spaced shadow footprint: integrate the filtered
  // macro shape instead of evaluating turbulent boundaries at every tap.
  float opticalDepth(vec3 p,vec3 light,float rho){
    float budget=detail>1.?6.:detail>.5?4.:2.;
    int taps=max(2,int(floor(budget*sqrt(cloudPrecision)+.5)));
    float reach=min(3.2,(cloudTop-p.y)/max(light.y,.001));
    float depth=0.,prev=0.;
    for(int i=0;i<taps;i++){
      float t=(float(i)+1.)/float(taps);
      float end=reach*t*t;
      vec3 q=windPoint(p+light*((prev+end)*.5));
      vec2 field=massHeight(q);
      if(i<2 && detail>.5)field.x+=relief(curlAt(q));
      float shadow=smoothstep(.54,.81,field.x)*profile(field.y);
      depth+=(i==0 ? mix(shadow,rho,.42) : shadow)*(end-prev);
      prev=end;
    }
    return depth*6.3;
  }

  float valleyDensity(vec3 p,out float lift){
    lift=0.;
    float inland=-p.z;
    float inversion=25.+34.*smoothstep(315.,719.,inland);
    if(p.y>inversion+31. || p.y<inversion-45.)return 0.;
    float belt=smoothstep(305.,369.,inland)*(1.-smoothstep(702.,805.,inland));
    // South-bank grid runs east to west, starting at bankZ beyond the
    // shoreline warp. Texel centres match the vertices, including roads.
    vec2 uv=vec2(.5-p.x/1840.,(${bankZ}.-p.z)/870.);
    vec2 size=vec2(textureSize(valleyHeights,0));
    vec4 terrainData=textureLod(valleyHeights,(uv*(size-1.)+.5)/size,0.);
    float ground=terrainData.r*112.+(${waterLevel}+.54);
    float clearance=p.y-ground;
    if(clearance<=0. || clearance>54.)return 0.;
    vec2 slope=terrainData.gb*2.-1.;
    float basin=terrainData.a*2.-1.;
    float humid=clamp(.23+.58*climate.x+.28*climate.z+44.*climate.y,0.,1.);
    float up=clamp(dot(slope,-normalize(mistWind.xz)),-1.,1.);
    float crest=max(-basin,0.)*smoothstep(.18,.8,humid);
    float height=p.y-mix(inversion,min(inversion+6.,ground+14.),.34);
    height-=humid*(6.*up+5.*crest-5.*max(0.,basin));
    if(abs(height)>28.)return 0.;
    vec3 wind=p+mistWind*seconds;
    vec4 field=textureLod(weather,wind*vec3(.00135,.003,.0016),0.);
    float h=(height-23.*(field.r-.5))/12.;
    float shelter=max(0.,dot(slope,solar.xz)-solar.y);
    lift=smoothstep(-.84,.85,h)*(1.-.55*min(1.,shelter));
    vec4 tufts=textureLod(weather,wind*vec3(.005,.016,.004)+.15*field.rgb,0.);
    float body=.55*field.a+.45*tufts.a+.23*(tufts.g-.5)-.26*h*h;
    float pool=max(0.,basin)*(1.-smoothstep(6.,23.,clearance));
    body+=humid*(.15*pool+.105*up+.13*crest*(tufts.g+.2));
    if(detail>.5 && body>.32)
      body+=.20*(textureLod(weather,wind*vec3(.013,.031,.011)+tufts.rgb*.13,0.).a-.5);
    float terrain=smoothstep(0.,2.8,clearance)*(1.-smoothstep(29.,54.,clearance));
    return smoothstep(.40,.71,body)*belt*terrain*smoothstep(5.,11.,p.y)*(1.-smoothstep(78.,84.,p.y));
  }
  vec3 cloudLight(float lunar){
    // Elevated cloud tops catch the sun beyond the local horizon.
    float twilight=smoothstep(-.09,.025,solar.y)*(1.-smoothstep(.025,.19,solar.y));
    vec3 radiance=mix(sunLight,vec3(.012,.019,.037),lunar);
    radiance+=twilight*horizon*.49;
    radiance+=dusk*vec3(.26,.074,.022)*smoothstep(-.12,-.022,solar.y);
    return radiance;
  }
  vec3 scatterCloud(vec3 p,float h,float rho,vec3 light,float phase,vec3 radiance,
                    vec3 haze,float d){
    vec3 lower=mix(skyLight*vec3(.139,.168,.211),vec3(.015,.016,.044),night);
    vec3 upper=mix(skyLight*vec3(.39,.46,.55),vec3(.048,.055,.115),night);
    float tau=opticalDepth(p,light,rho);
    // Direct scattering, then two broader lobes with shorter effective
    // path lengths to approximate the light diffused through dense cores.
    vec3 beam=exp(-tau*vec3(1.,.36,.105));
    float forward=smoothstep(1.2,4.6,phase);
    float energy=dot(beam,vec3(.75*min(phase,2.6),.235*mix(1.,phase,.18),.102));
    // Diffuse skylight enters through the top and through gaps at the
    // base. Local extinction damps the fill without flattening thin edges.
    float diffuse=.55+.32*beam.y+.18*(1.-rho);
    vec3 ambient=mix(lower,upper,smoothstep(.03,.77,h))*diffuse;
    float rim=beam.x*exp(-rho*3.5)*smoothstep(.05,.39,h);
    vec3 source=ambient+radiance*(energy*(.78+.22*(1.-exp(-rho*5.)))+(.21+1.36*forward)*rim);
    // Compress the peak as one value, preserving hue, before the direct
    // sRGB path or a reflection target can clip individual channels.
    float peak=max(source.r,max(source.g,source.b));
    float excess=max(peak-.60,0.);
    source*=(peak-excess+.35*excess/(.35+excess))/max(peak,.00001);
    float veil=1.-exp(-.012*max(0.,d-8.));
    source=mix(source,haze,veil);
    return source;
  }

  // Clip a ray to a slab, including parallel rays and eyes inside it.
  vec2 slab(float eye,float slope,float lo,float hi,float farD){
    if(abs(slope)<.000001)
      return vec2(0.,eye<lo || eye>hi ? -1. : farD);
    vec2 t=(vec2(lo,hi)-eye)/slope;
    return vec2(max(0.,min(t.x,t.y)),min(farD,max(t.x,t.y)));
  }

  ${thunderhead}
  ${summerClouds}

  float cloudDetail(){
    return detail>.5 ? smoothstep(.2,.95,cloudPrecision) : 0.;
  }
  // Both skyline and sky sample the same folds, falloff and extinction.
  // p is the curved altitude above the water, before weather lowering.
  vec3 viewCumulus(vec3 p,float fine,float d,bool rising,out float age,out float extinction){
    vec3 puff=summerDensity(p+vec3(0.,summerDrop,0.),fine,rising,age);
    extinction=puff.x*11.2*cumulus*(1.-smoothstep(66.,79.,d));
    return puff;
  }

  vec4 mountainAir(vec3 ray,float limit,vec3 haze,float jitter,bool extinctionOnly){
    vec4 air=vec4(0.,0.,0.,1.);
    vec3 eye=surveyPoint(cameraPosition);
    float farD=min(79.,limit*km);
    float base=(eye.y+5.6)*km;
    // The curved altitude lies between the linear ray and its chord.
    float ceiling=cumulus>0.?summerTop-summerDrop:cloudTop;
    float floorY=cumulus>0.?summerFloor-summerDrop:lowestBase;
    vec2 skyRange=slab(base,ray.y,floorY-.5*farD*farD/earth,ceiling,farD);
    // Solve the lower intersection exactly for rising rays. Starting
    // at the same distance on both sides of a ridge avoids phase seams.
    if(ray.y>=0. && base<floorY){
      float rise=floorY-base;
      skyRange.x=2.*rise/(ray.y+sqrt(ray.y*ray.y+2.*rise/earth));
    }
    vec2 belt=slab(eye.z*km,ray.z,-805.*km,-305.*km,farD);
    vec2 layer=slab(eye.y*km,ray.y,5.*km,84.*km,farD);
    vec2 valley=vec2(max(belt.x,layer.x),min(belt.y,layer.y));
    if(airDepth<.5 || valley.y<=valley.x)valley=vec2(farD,-1.);
    if(skyRange.y<=skyRange.x)skyRange=vec2(farD,-1.);
    vec2 cell=cellRange(vec3(eye.x*km,base,eye.z*km),ray,farD);
    if(cell.y<=cell.x)cell=vec2(farD,-1.);
    float start=min(cell.x,min(skyRange.x,valley.x));
    float end=max(cell.y,max(skyRange.y,valley.y));
    if(end<=start)return air;
    float lunar=smoothstep(.65,.99,night);
    vec3 light=normalize(mix(vec3(solar.x,max(.025,solar.y),solar.z),moon,lunar));
    vec3 radiance=cloudLight(lunar);
    float mu=clamp(dot(ray,light),-1.,1.);
    float phase=.72*phaseHG(mu,.53)+.28*phaseHG(mu,-.24);
    vec3 mist=mix(skyLight*vec3(.26,.31,.38)+horizon*.10,
                  vec3(.023,.026,.066)+dusk*vec3(.093,.062,.11),night);
    vec3 litMist=mist*1.13+radiance*(.19+.055*min(phase,3.));
    float fineWeight=cloudDetail();
    float stepSize=detail>1.?.115:detail>.5?.175:.23;
    // Precision controls samples per kilometre, not opacity. ds below
    // still integrates the full distance for the sky, terrain and lights.
    stepSize=min(stepSize,.082/max(.01,abs(ray.y)))/sqrt(cloudPrecision);
    #ifdef CLOUD_HISTORY
      // Vary the full stratum over time. Keep the first frame quiet for
      // motion-reduced views and the first draw after a camera cut.
      jitter=.5+(jitter-.5)*(elapsed>0. ? .82 : .29);
    #else
      jitter=.5+(jitter-.5)*mix(mix(.34,.21,cloudPrecision),creamyClouds?.46:.29,cumulus);
    #endif
    // Spend the empty-space savings on nearby summer silhouettes. The
    // distant deck and lower tiers keep their regular sampling budget.
    float closeDetail=detail>1.?cumulus*smoothstep(.5,1.,cloudPrecision):0.;
    // Jump between occupied ranges, including a possible gap above
    // the low deck. Overlaps use one extinction integral.
    float t=start;
    for(int i=0;i<600;i++){
      if(t>=end || air.a<.004)break;
      float next=min(t<skyRange.y ? skyRange.x : end,t<valley.y ? valley.x : end);
      if(t<cell.y)next=min(next,cell.x);
      t=max(t,next);
      float stop=max(t>=skyRange.x ? skyRange.y : -1.,t>=valley.x ? valley.y : -1.);
      if(t>=cell.x)stop=max(stop,cell.y);
      float spacing=stepSize*(1.+.82*smoothstep(12.,56.,t));
      if(closeDetail>0.)spacing*=1.-.4*closeDetail*(1.-smoothstep(8.,23.,t));
      float ds=min(spacing,stop-t);
      float d=t+jitter*ds;
      t+=ds;
      vec3 worldPos=eye+ray*(d/km);
      vec3 p=worldPos*km;
      p.y=base+ray.y*d+.5*d*d/earth;
      float h;
      float fine=fineWeight*(1.-smoothstep(14.,43.,d));
      float rho=0.,cu=0.;
      float age=1.;
      vec3 puff=vec3(0.);
      if(d>=skyRange.x && d<=skyRange.y){
        float fade=1.-smoothstep(66.,79.,d);
        if(cumulus<1.)rho=density(p,fine,h)*4.8*fade*(1.-cumulus);
        if(cumulus>0. && p.y>floorY && p.y<ceiling){
          puff=viewCumulus(p,fine,d,ray.y>=0.,age,cu);
          // Skip empty space only in the isolated summer layer. Keep the
          // next step inside the interval and away from other media.
          if(puff.z>spacing && cumulus==1.){
            float bound=min(stop,d+puff.z);
            if(d<valley.y)bound=min(bound,valley.x);
            if(d<cell.y)bound=min(bound,cell.x);
            // Stop before another medium, without shifting the sample
            // sequence along the rest of the ray.
            if(bound>t){
              t+=ds*floor((bound-t)/ds);
              continue;
            }
          }
        }
      }
      float lift;
      float fog=d>=valley.x && d<=valley.y ? valleyDensity(worldPos,lift)*.58 : 0.;
      float tower=0.;
      vec2 profileCell=vec2(0.);
      if(convection.x>0. && d>=cell.x && d<=cell.y){
        profileCell=cellDensity(p,fine);
        tower=profileCell.x*(1.85+.68*convection.y);
      }
      float total=rho+fog+tower+cu;
      if(total<.0005)continue;
      float pass=exp(-total*ds);
      if(!extinctionOnly){
        vec3 source=vec3(0.);
        if(fog>0.)source+=fog*mix(mist*.86,litMist,lift);
        if(cumulus<1. && rho>.0001)source+=rho*scatterCloud(p,h,rho/4.8,light,phase,radiance,haze,d);
        if(cumulus>0. && cu>.0001)source+=cu*summerLight(p+vec3(0.,summerDrop,0.),puff.xy,age,light,phase,radiance,haze,d);
        if(convection.x>0. && tower>.0001)source+=tower*cellLight(p,light,phase,radiance,haze,d,profileCell);
        source/=total;
        float weight=air.a*(1.-pass);
        air.rgb+=weight*source;
        #ifdef CLOUD_HISTORY
          cloudMoments+=weight*vec3(d,(rho+cu)/total,tower/total);
        #endif
      }
      air.a*=pass;
    }
    return air;
  }
`
