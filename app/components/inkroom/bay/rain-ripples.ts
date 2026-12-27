import { surveyMetres } from './survey'
import { rainGrid, rainPitch, ringLifetime } from './rainfall'

// World-locked impacts. xy is signed surface slope, z is the crest/trough
// contrast that remains visible even under a featureless overcast sky.
export const rainRipples=`
  uniform sampler2D rainHits;
  uniform float lastImpact;
  const float pitch=${rainPitch};
  vec3 dropPacket(vec2 point,float time,float footprint,float layer,float surface){
    vec2 cell=floor(point/pitch-layer*.5);
    vec2 index=mod(cell,${rainGrid}.)+vec2(0.,layer*${rainGrid}.);
    vec4 hit=texelFetch(rainHits,ivec2(index),0);
    float age=(time-hit.z)/${ringLifetime};
    if(hit.w*surface<=0. || age<0. || age>=1.)return vec3(0.);
    vec2 d=(point-hit.xy)/pitch;
    float r=length(d);
    if(r>.34)return vec3(0.);
    float energy=abs(hit.w);
    // Leading wave and smaller trailing crest. Both decay inside the cell.
    float radius=(.12+.18*energy)*age*(1.43-.43*age);
    float width=.012+.009*age;
    float blur=sqrt(width*width+.22*footprint*footprint);
    float x=(r-radius)/blur;
    float envelope=smoothstep(0.,.07,age)*(1.-smoothstep(.16,.98,age));
    float strength=envelope*width/blur*energy;
    float crest=exp(-x*x);
    float tail=exp(-(x+2.55)*(x+2.55))*.47*smoothstep(.05,.28,age);
    float slope=2.33*(x*crest+(x+2.55)*tail);
    float trough=exp(-2.*(x+1.24)*(x+1.24));
    return vec3(d/max(r,.001)*slope,crest+tail-.8*trough)*strength;
  }
  vec3 rainWaves(vec2 surveyXZ,float seconds,float surface,float pixel){
    float footprint=pixel/pitch;
    if(seconds-lastImpact>=${ringLifetime} || footprint>=.16)return vec3(0.);
    vec2 q=surveyXZ*${surveyMetres.toFixed(1)};
    vec3 waves=dropPacket(q,seconds,footprint,0.,surface)+dropPacket(q,seconds,footprint,1.,surface);
    return waves*(1.-smoothstep(.045,.16,footprint));
  }
  vec3 rainLight(vec3 color,vec3 waves,vec2 view,float night){
    float glint=.28*waves.z-.70*dot(waves.xy,view);
    vec3 sky=mix(vec3(.15,.19,.23),vec3(.016,.023,.039),night);
    return color*clamp(1.+glint,.38,2.)+sky*max(0.,glint);
  }
`
