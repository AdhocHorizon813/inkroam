import * as T from 'three'
import { random } from '../landscape'

// A repeating 48 km wind tile. Horizontal axes wrap, altitude does not.
// R stores distance-like relief around the surface, G diffuse sky access.
export const cumulusSpan=48, cumulusFloor=1, cumulusTop=7.4
export function cumulusShape(seed:number){
  const rand=random(seed)
  const width=192,layers=32,stride=width*width
  const dx=cumulusSpan/width,dy=(cumulusTop-cumulusFloor)/layers
  const field=new Float32Array(stride*layers).fill(-1)
  const data=new Uint8Array(field.length*2)
  function puff(x:number,y:number,z:number,rx:number,ry:number,rz:number){
    const r=Math.min(rx,ry,rz)
    const left=Math.floor((x-rx-1)/dx),right=Math.ceil((x+rx+1)/dx)
    const front=Math.floor((z-rz-1)/dx),back=Math.ceil((z+rz+1)/dx)
    const low=Math.max(0,Math.floor((y-ry-1)/dy))
    const high=Math.min(layers,Math.ceil((y+ry+1)/dy))
    for(let j=low;j<high;j++){
      const v=((j+.5)*dy-y)/ry
      for(let k=front;k<back;k++){
        const w=((k+.5)*dx-z)/rz
        const row=j*stride+((k+width)%width)*width
        const bound=Math.min(ry*(1-Math.abs(v)),rz*(1-Math.abs(w)))
        const vw=v*v+w*w
        for(let i=left;i<right;i++){
          const u=((i+.5)*dx-x)/rx
          const index=row+(i+width)%width
          const d=Math.min(bound,rx*(1-Math.abs(u)),r*(1-Math.sqrt(u*u+vw)))
          const previous=field[index]!
          // Round the narrow join between adjacent lobes. A sharp union
          // here breaks into separate dots when the edge is eroded.
          const blend=.16
          const join=Math.max(0,blend-Math.abs(previous-d))
          field[index]=Math.max(previous,d)+join*join/(4*blend)
        }
      }
    }
  }

  // Wide, shallow feet share a condensation level. Several updrafts
  // compete along each foot. Smaller turrets grow on the outer shoulders.
  for(let row=0;row<6;row++)for(let col=0;col<6;col++){
    const x=(col+rand())*8,z=(row+rand())*8
    const scale=.55+.72*rand(),height=1.1+3.5*rand()**1.6
    const base=.22+rand()*.2
    puff(x,base+.38*scale,z,2.92*scale,.62*scale,1.83*scale)
    const count=3+Math.floor(rand()*4)
    for(let n=0;n<count;n++){
      const a=n*2.4+rand()*.7
      const spread=n===0?0:scale*(.94+rand()*1.2)
      const cx=x+spread*Math.cos(a),cz=z+.66*spread*Math.sin(a)
      const rise=height*(n===0?1:.32+.56*rand())
      const root=Math.min(rise*.92,scale*(.62+.63*rand()))
      // Share excess vertical growth between a lower summit and a wider
      // footprint. Thin roots otherwise produce isolated pencil towers.
      const maxRisePerRadius=2.45
      const excess=Math.max(0,rise-maxRisePerRadius*root)
      const h=rise-.63*excess
      const r=Math.max(root,h/maxRisePerRadius)
      puff(cx,base+.51*h,cz,r,.54*h,r*.94)
      if(excess>0){
        // Offset a broad shoulder toward the parent bank. The overlap
        // grows continuously as the tower gets taller than its root.
        const flare=Math.min(1,excess/root)
        const offset=.49*r*flare
        puff(cx-offset*Math.cos(a),base+.42*h,cz-offset*Math.sin(a),
          r*(.84+.39*flare),.4*h,r*(.79+.34*flare))
      }
      for(let i=0;i<8;i++){
        const angle=a+i*2.4
        const f=.32+.078*i, radius=r*Math.sqrt(4*f*(1-f))
        const s=root*(.34+.28*rand())
        const bx=cx+Math.cos(angle)*radius*.79,bz=cz+Math.sin(angle)*radius*.79
        puff(bx,base+h*f,bz,s,s*1.17,s)
        if(s>.35){
          const bud=s*(.44+.22*rand())
          puff(bx+.46*s*Math.cos(angle),base+h*f+s*.73,bz+.46*s*Math.sin(angle),bud,bud,bud)
        }
      }
    }
  }
  for(let i=0;i<stride;i++){
    let depth=0
    for(let j=layers-1;j>=0;j--){
      const idx=i+j*stride,d=field[idx]!
      data[2*idx]=Math.round(255*Math.min(1,.5+.5*d))
      data[2*idx+1]=Math.round(255/(1+depth))
      depth+=.56*T.MathUtils.clamp(d+.28,0,1)
    }
  }
  const texture=new T.Data3DTexture(data,width,width,layers)
  texture.format=T.RGFormat
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

export const summerClouds=`
  const float summerFloor=${cumulusFloor.toFixed(1)};
  const float summerTop=${cumulusTop.toFixed(1)};
  vec2 summerField(vec3 q){
    vec3 uv=vec3(q.xz/${cumulusSpan.toFixed(1)},(q.y-summerFloor)/(summerTop-summerFloor));
    return textureLod(cumulusField,uv,0.).rg;
  }
  // Keep the base at the condensation level while the crown rises.
  // Travelling waves follow the wind tile, with independent lifetimes.
  vec3 summerPoint(vec3 p,out float age){
    vec3 q=p+cloudWind*seconds;
    float wave=sin(dot(q.xz,vec2(.31,.173))+.031*seconds)
        +.54*sin(dot(q.xz,vec2(.107,-.22))-.019*seconds);
    age=smoothstep(-1.42,.55,wave);
    float height=max(0.,q.y-1.32);
    q.x+=.13*height;
    q.y+=height*(.61*(1.-age));
    return q;
  }
  vec3 summerFlow(vec3 q){
    return q*.124+vec3(.001,-.004,.0007)*seconds;
  }
  float summerRelief(vec4 n){
    // Square the distance to form round crowns with defined creases.
    float r=1.-n.g;
    return .62*(.31-r*r)+.26*(n.r-.5)+.20*(n.b-.46);
  }
  float summerFolds(vec4 n){
    float r=1.-n.g;
    return .24*(.31-r*r)+.12*(n.a-.5)+.105*(n.b-.46);
  }
  // Keep turbulence on the cloud surface. In open air a Worley peak
  // alone must not condense a small detached puff.
  float summerSupport(float body){
    return smoothstep(-.31,.08,body);
  }
  float summerBody(float field,float age){
    return 2.*field-1.-.23*(1.-age);
  }
  float summerFade(float age){
    return smoothstep(.05,.57,age);
  }
  // x: density, y: vertical sky visibility, z: clearance in empty voxels.
  vec3 summerDensity(vec3 p,float fine){
    float age;
    vec3 q=summerPoint(p,age);
    vec2 field=summerField(q);
    if(field.r<.13)return vec3(0.,0.,1.);
    float body=summerBody(field.r,age);
    float support=summerSupport(body);
    if(support<=0.)return vec3(0.);
    vec3 flow=summerFlow(q);
    vec4 curl=textureLod(weather,flow,0.);
    float foot=smoothstep(1.21,1.85,p.y);
    body+=support*summerRelief(curl)*mix(.47,.86,foot);
    if(body<-.37)return vec3(0.);
    if(body<.55){
      vec3 edge=flow.zxy*3.25+.074*(curl.rgb-.5);
      vec4 n=textureLod(weather,edge,0.);
      body+=support*summerFolds(n);
      if(fine>.01 && body<.29)
        body+=support*fine*.096*(textureLod(weather,edge*2.56+n.agr*.043,0.).g-.46);
    }
    float bottom=smoothstep(1.15,1.39,p.y+.095*(curl.r-.5));
    // Active updrafts have crisp outlines. The dissipating edges broaden
    // as they dry, and subpixel details soften on distant clouds.
    float soften=.074*(1.-fine)+.09*(1.-age);
    float mask=bottom*(1.-smoothstep(summerTop-.5,summerTop,q.y));
    return vec3(mask*smoothstep(-.023-soften,.094+soften,body)*summerFade(age),field.g,0.);
  }
  vec3 summerLight(vec3 p,vec2 medium,vec3 light,float phase,vec3 radiance,vec3 haze,float d){
    // The nearest tap sees the lit ridges. Distant taps use the coarse
    // field alone, including the same vertical growth as the view ray.
    float age;
    vec3 q=summerPoint(p+light*.105,age);
    float local=summerBody(summerField(q).r,age);
    float support=summerSupport(local);
    vec3 flow=summerFlow(q);
    vec4 curl=textureLod(weather,flow,0.);
    float crown=smoothstep(1.21,1.85,q.y);
    local+=support*mix(.47,.86,crown)*summerRelief(curl);
    if(detail>1. && cloudPrecision>.5 && d<30. && abs(local)<.4){
      vec3 edge=flow.zxy*3.25+.074*(curl.rgb-.5);
      local+=support*summerFolds(textureLod(weather,edge,0.))*(1.-smoothstep(16.,30.,d));
    }
    float tau=1.62*smoothstep(-.06,.137,local)*summerFade(age);
    q=summerPoint(p+light*.62,age);
    tau+=2.1*smoothstep(-.22,.34,summerBody(summerField(q).r,age))*summerFade(age);
    if(detail>.5 && cloudPrecision>.25){
      q=summerPoint(p+light*1.57,age);
      tau+=2.85*smoothstep(-.26,.44,summerBody(summerField(q).r,age))*summerFade(age);
    }
    vec3 beam=exp(-tau*vec3(1.15,.39,.115));
    float powder=1.-exp(-4.*medium.x);
    float sun=dot(beam,vec3(.82*phase,.34,.19))*(.58+.53*powder);
    float rim=beam.x*(1.-powder)*min(phase,3.);
    float lift=smoothstep(1.3,4.1,p.y);
    vec3 fill=mix(vec3(.16,.23,.34),vec3(.42,.48,.59),.54*medium.y+.46*lift);
    fill=mix(skyLight*fill,vec3(.026,.033,.075),night);
    vec3 source=fill*(.67+.38*beam.y+.12*(1.-medium.x))
               +radiance*(sun+.24*rim)*mix(1.,.26+1.06*lift,dusk);
    float peak=max(source.r,max(source.g,source.b));
    float excess=max(peak-.62,0.);
    source*=(peak-excess+.37*excess/(.37+excess))/max(peak,.00001);
    return mix(source,haze,1.-exp(-.019*max(d-6.,0.)));
  }
`
