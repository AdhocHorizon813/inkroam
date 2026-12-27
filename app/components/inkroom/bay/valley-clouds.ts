import { surveyGLSL } from './survey'
import type * as T from 'three'
import type { bayDaylight } from './daylight'

export type BayWeather=ReturnType<typeof bayDaylight>['uniforms'] & {
  leaves:T.IUniform<T.Color>
  climate:T.IUniform<T.Vector4>
  linked:T.IUniform<number>
  airDepth:T.IUniform<number>
  cloudPrecision:T.IUniform<number>
  mountainPrecision:T.IUniform<number>
  weather:T.IUniform<T.Data3DTexture>
  cloudOffset:T.IUniform<T.Vector2>
  seconds:T.IUniform<number>
  detail:T.IUniform<number>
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
  float noise(vec2 p){
    vec2 f=fract(p),i=floor(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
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

// RGB holds in-scattered light and alpha holds transmittance.
export const valleyClouds=`
  ${surveyGLSL}
  uniform highp sampler3D weather;
  uniform vec4 climate;
  uniform float airDepth,cloudPrecision;
  uniform float seconds,detail,night,dusk;
  uniform vec3 skyLight,sunLight,horizon,solar,moon;
  const float earth=6371.;
  const float km=.032;
  float phaseHG(float mu,float g){
    float d=max(.001,1.+g*g-2.*g*mu);
    return (1.-g*g)/(d*sqrt(d));
  }

  const float lowestBase=.91;
  const float cloudTop=3.5;
  float density(vec3 p,bool fine,out float h){
    h=0.;
    if(p.y<=lowestBase || p.y>=cloudTop)return 0.;
    vec3 q=p+vec3(.071*seconds,0.,-.016*seconds);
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
    vec4 curl=textureLod(weather,q*.103+vec3(.19,-seconds*.004,.47),0.);
    vec3 w=q+vec3(curl.r-.5,curl.b-.46,curl.g-.46)*vec3(.46,.29,.43);
    vec4 base=textureLod(weather,w*vec3(.039,.052,.039),0.);
    float fringe=.065*(curl.g-.46)+.045*(curl.b-.46);
    float profile=smoothstep(0.,.155,h+fringe*smoothstep(0.,.063,h))*(1.-smoothstep(.27,1.,h));
    float body=.54*base.a+.30*base.g+.16*base.b+1.05*(cover.r-.61);
    body-=.31*(1.-profile);
    if(body<.44)return 0.;
    vec4 edge=textureLod(weather,w*.214+vec3(.0,-seconds*.007,.0),0.);
    // At wider intervals, fade details smaller than a marching step.
    float fineWeight=smoothstep(.2,.95,cloudPrecision);
    body+=(.46+.54*fineWeight)*(.18*(edge.g-.47)+.12*(edge.b-.47)+.10*(edge.a-.5));
    if(fine && detail>.5 && cloudPrecision>.25){
      vec4 small=textureLod(weather,w.zxy*.63+edge.rgb*.061,0.);
      body+=fineWeight*(.105*(small.g-.47)+.076*(small.b-.47));
      if(detail>1. && cloudPrecision>.5)body+=.058*(textureLod(weather,w*1.72+small.agr*.048,0.).g-.47);
    }
    float soften=.038*(1.-fineWeight);
    return smoothstep(.608-soften,.773+soften,body)*profile;
  }
  float opticalDepth(vec3 p,vec3 light){
    // Ease off the secondary march more gradually to preserve self-shadow.
    float budget=detail>1.?10.:detail>.5?6.:3.;
    int taps=max(2,int(floor(budget*sqrt(cloudPrecision)+.5)));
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

  float valleyDensity(vec3 p){
    if(p.z>=-305. || p.z<=-805. || p.y<5. || p.y>84.)return 0.;
    float inland=-p.z;
    float belt=smoothstep(305.,369.,inland)*(1.-smoothstep(702.,805.,inland));
    float height=p.y-22.-37.*smoothstep(315.,719.,inland);
    if(abs(height)>25.)return 0.;
    vec3 wind=p+vec3(seconds*1.34,0.,-seconds*.28);
    vec4 field=textureLod(weather,wind*vec3(.00135,.003,.0016),0.);
    float h=(height-19.*(field.r-.5))/13.;
    vec4 tufts=textureLod(weather,wind*vec3(.004,.012,.004)+.15*field.rgb,0.);
    float body=.67*field.a+.33*tufts.a+.16*(tufts.g-.5)-.31*h*h;
    if(detail>.5 && body>.32)
      body+=.135*(textureLod(weather,wind*vec3(.013,.031,.011)+tufts.rgb*.13,0.).a-.5);
    return smoothstep(.43,.74,body)*belt;
  }
  vec3 cloudLight(float lunar){
    // Elevated cloud tops catch the sun beyond the local horizon.
    float twilight=smoothstep(-.09,.025,solar.y)*(1.-smoothstep(.025,.19,solar.y));
    vec3 radiance=mix(sunLight,vec3(.005,.012,.023),lunar);
    radiance+=twilight*horizon*.49;
    radiance+=dusk*vec3(.26,.074,.022)*smoothstep(-.12,-.022,solar.y);
    return radiance;
  }
  vec3 scatterCloud(vec3 p,float h,float rho,vec3 light,float phase,vec3 radiance,
                    vec3 haze,float d){
    vec3 lower=mix(skyLight*vec3(.105,.138,.193),vec3(.015,.016,.044),night);
    vec3 upper=mix(skyLight*vec3(.39,.46,.55),vec3(.048,.055,.115),night);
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
    return source;
  }

  // Trace the same world-space volume to the sky, the first terrain
  // triangle or a lamp. Distances along the ray are in kilometres.
  vec4 mountainAir(vec3 ray,float limit,vec3 haze,float jitter,bool extinctionOnly){
    vec4 air=vec4(0.,0.,0.,1.);
    float end=min(79.,limit*km);
    float base=(surveyPoint(cameraPosition).y+5.6)*km;
    float start=0.;
    if(ray.y>0.){
      // The camera can be inside valley fog. A direction-dependent
      // cloud base cuts the sky in half when looking along the ridge.
      start=max(0.,(.16-base)/ray.y);
      end=min(end,(cloudTop-base)/ray.y);
    }else if(base<.16)return air;
    if(end<=start)return air;
    float lunar=smoothstep(.65,.99,night);
    vec3 light=normalize(mix(vec3(solar.x,max(.025,solar.y),solar.z),moon,lunar));
    vec3 radiance=cloudLight(lunar);
    float mu=dot(ray,light);
    float phase=.72*phaseHG(mu,.53)+.28*phaseHG(mu,-.24);
    vec3 mist=mix(skyLight*vec3(.26,.31,.38)+horizon*.10,
                  vec3(.023,.026,.066)+dusk*vec3(.093,.062,.11),night);
    float stepSize=detail>1.?.103:detail>.5?.18:.36;
    // Precision controls samples per kilometre, not opacity. ds below
    // still integrates the full distance for the sky, terrain and lights.
    stepSize=min(stepSize,.092/max(.01,abs(ray.y)))/cloudPrecision;
    jitter=.5+(jitter-.5)*cloudPrecision;
    float t=floor(start/stepSize)*stepSize;
    for(int i=0;i<800;i++){
      if(t>=end || air.a<.004)break;
      float ds=min(stepSize,end-t);
      float d=t+jitter*ds;
      t+=ds;
      vec3 worldPos=surveyPoint(cameraPosition)+ray*(d/km);
      vec3 p=worldPos*km;
      p.y=base+ray.y*d+.5*d*d/earth;
      float h;
      float rho=density(p,true,h)*4.8*(1.-smoothstep(66.,79.,d));
      float fog=airDepth*valleyDensity(worldPos)*.41;
      float total=rho+fog;
      if(total<.0005)continue;
      float pass=exp(-total*ds);
      if(!extinctionOnly){
        vec3 source=mist;
        if(rho>.0001){
          vec3 cloud=scatterCloud(p,h,rho/4.8,light,phase,radiance,haze,d);
          source=mix(mist,cloud,rho/total);
        }
        air.rgb+=air.a*(1.-pass)*source;
      }
      air.a*=pass;
    }
    return air;
  }
`
