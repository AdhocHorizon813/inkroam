import * as T from 'three'
import { random } from '../landscape'

// A repeating 48 km wind tile. Horizontal axes wrap, altitude does not.
// R stores distance-like relief around the surface, G diffuse sky access.
export const cumulusSpan=48, cumulusFloor=1, cumulusTop=7.4
export type CloudBank={x:number,z:number,scale:number}
export function cumulusShape(seed:number,banks:CloudBank[]=[]){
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
    banks.push({x,z,scale})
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

const clearanceLayers=8
function spreadDistance(distance:Uint16Array,n:number){
  // Two sweeps per direction across each periodic seam, then convert
  // Manhattan to Euclidean and allow for BOTH bilinear footprints.
  for(const stride of [1,n])for(let line=0;line<n;line++){
    const origin=stride===1?line*n:line
    for(const dir of [-1,1]){
      let d=n*2
      for(let j=0;j<2*n;j++){
        const i=origin+((2*n+dir*j)%n)*stride
        d=Math.min(d+1,distance[i]!)
        distance[i]=d
      }
    }
  }
}

// Each slice bounds the horizontal clearance to all cloud at or ABOVE
// its altitude. A rising ray can pass over the broad base of a low cloud.
// Descending rays still use the full column. GBA describe the updraft.
export function summerAtlas(volume:T.Data3DTexture,seed:number,banks:CloudBank[]){
  const {width:n,depth,data}=volume.image
  const rand=random(seed^0x15a38)
  const pixels=new Uint8Array(n*n*4*clearanceLayers),distance=new Uint16Array(n*n)
  const dx=cumulusSpan/n
  const tops=new Uint8Array(n*n)
  for(let i=0;i<n*n;i++)for(let j=depth-1;j>=0;j--){
    // Density, including erosion, requires relief above -.31.
    if(data![2*(j*n*n+i)]!>=87){tops[i]=j+1;break}
  }
  const phases=new Float32Array(n*n*4)
  for(const {x,z,scale} of banks){
    const angle=rand()*Math.PI*2,a=Math.sin(angle),b=Math.cos(angle),rate=rand()
    const r=Math.ceil((3.8*scale+1.4)/dx)
    for(let k=Math.floor(z/dx)-r;k<=Math.floor(z/dx)+r;k++)
      for(let j=Math.floor(x/dx)-r;j<=Math.floor(x/dx)+r;j++){
        const u=(j+.5-x/dx)/r,v=(k+.5-z/dx)/r
        const weight=Math.max(0,1-u*u-v*v)**3
        const i=4*((j+n)%n+n*((k+n)%n))
        phases[i]!+=weight
        phases[i+1]!+=weight*a
        phases[i+2]!+=weight*b
        phases[i+3]!+=weight*rate
      }
  }
  for(let i=0;i<n*n;i++){
    const j=i*4,w=phases[j] || 1
    pixels[j+1]=Math.round(127.5*(1+phases[j+1]!/w))
    pixels[j+2]=Math.round(127.5*(1+phases[j+2]!/w))
    pixels[j+3]=Math.round(255*phases[j+3]!/w)
  }
  for(let layer=0;layer<clearanceLayers;layer++){
    // Include the voxel just below the slice for vertical interpolation.
    const first=Math.max(1,Math.floor(layer*depth/clearanceLayers))
    for(let i=0;i<n*n;i++)distance[i]=tops[i]!>=first?0:n*2
    spreadDistance(distance,n)
    const offset=layer*n*n*4
    if(layer)pixels.copyWithin(offset,0,n*n*4)
    for(let i=0;i<n*n;i++)
      pixels[offset+4*i]=Math.min(255,Math.max(0,Math.floor(32*dx*(distance[i]!-4)/Math.SQRT2)))
  }
  const atlas=new T.DataArrayTexture(pixels,n,n,clearanceLayers)
  atlas.wrapS=atlas.wrapT=T.RepeatWrapping
  atlas.minFilter=atlas.magFilter=T.LinearFilter
  atlas.needsUpdate=true
  return atlas
}

export const summerClouds=`
  const float summerFloor=${cumulusFloor.toFixed(1)};
  const float summerTop=${cumulusTop.toFixed(1)};
  vec2 summerField(vec3 q){
    vec3 uv=vec3(q.xz/${cumulusSpan.toFixed(1)},(q.y-summerFloor)/(summerTop-summerFloor));
    return textureLod(cumulusField,uv,0.).rg;
  }
  // Keep the base at the condensation level while the crown rises.
  // Only the original soft style uses the travelling wave.
  vec3 summerPoint(vec3 p,inout float age){
    vec3 q=p+cloudWind*seconds;
    if(creamyClouds){
      float wave=sin(dot(q.xz,vec2(.31,.173))+.031*seconds)
        +.54*sin(dot(q.xz,vec2(.107,-.22))-.019*seconds);
      age=smoothstep(-1.42,.55,wave);
    }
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
    if(!creamyClouds)return .77*(.29-r*r)+.44*(n.a-.51)+.31*(n.b-.47);
    return .62*(.31-r*r)+.26*(n.r-.5)+.20*(n.b-.46);
  }
  float summerFolds(vec4 n){
    float r=1.-n.g;
    if(!creamyClouds)return .34*(.28-r*r)+.20*(n.a-.52)+.14*(n.b-.48);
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
  // Independent growth and decay without a clock discontinuity at
  // cluster boundaries. Evaluate once, share age across the light cone.
  vec3 summerDensity(vec3 p,float fine,bool rising,out float age){
    vec2 tile=(p.xz+cloudWind.xz*seconds+vec2(.13*max(0.,p.y-1.32),0.))/${cumulusSpan.toFixed(1)};
    // summerPoint only raises the sampled altitude, even while dissipating.
    float slice=rising?floor((p.y-summerFloor)*${clearanceLayers.toFixed(1)}/(summerTop-summerFloor)):0.;
    vec4 bank=textureLod(summerMap,vec3(tile,slice),0.);
    age=1.;
    if(bank.r>0.)return vec3(0.,0.,bank.r*(255./32.)*.87);
    if(!creamyClouds){
      vec2 phase=2.*bank.gb-1.;
      vec2 clock=mix(vec2(cos(.022*seconds),sin(.022*seconds)),
                     vec2(cos(.036*seconds),sin(.036*seconds)),bank.a);
      age=smoothstep(-.96,.18,dot(phase,clock)+.16*sin(.061*seconds+bank.a*6.));
      if(age<.05)return vec3(0.);
    }
    vec3 q=summerPoint(p,age);
    vec2 field=summerField(q);
    if(field.r<.344)return vec3(0.);
    float body=summerBody(field.r,age);
    float support=summerSupport(body);
    if(support<=0.)return vec3(0.);
    vec3 flow=summerFlow(q);
    vec4 curl=textureLod(weather,flow,0.);
    float foot=smoothstep(1.21,1.85,p.y);
    body+=support*summerRelief(curl)*mix(.47,.86,foot);
    if(body<-.37)return vec3(0.);
    if(body<.55 && fine>=0.){
      vec3 edge=flow.zxy*3.25+.074*(curl.rgb-.5);
      vec4 n=textureLod(weather,edge,0.);
      body+=support*summerFolds(n);
      // Fine erosion can cut into an existing crown, never seed new puffs.
      if(!creamyClouds && fine>.01 && abs(body)<.32){
        vec4 cuts=textureLod(weather,edge*2.56+n.agr*.076,0.);
        body+=support*fine*(.13*(cuts.g-.53)+.10*(cuts.a-.5));
      }else if(creamyClouds && fine>.01 && body<.29)
        body+=support*fine*.096*(textureLod(weather,edge*2.56+n.agr*.043,0.).g-.46);
    }
    float bottom=smoothstep(1.15,1.39,p.y+.095*(curl.r-.5));
    // Active updrafts have crisp outlines. The dissipating edges broaden
    // as they dry, and subpixel details soften on distant clouds.
    float soften=.074*(1.-max(fine,0.))+.09*(1.-age);
    float mask=bottom*(1.-smoothstep(summerTop-.5,summerTop,q.y));
    if(!creamyClouds)
      return vec3(mask*smoothstep(-.012-soften,.059+soften,body)*summerFade(age),field.g,0.);
    return vec3(mask*smoothstep(-.023-soften,.094+soften,body)*summerFade(age),field.g,0.);
  }
  vec3 summerLight(vec3 p,vec2 medium,float age,vec3 light,float phase,vec3 radiance,vec3 haze,float d){
    // The nearest tap sees the lit ridges. Distant taps use the coarse
    // field alone, including the same vertical growth as the view ray.
    vec3 q=summerPoint(p+light*(creamyClouds?.105:.073),age);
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
    if(!creamyClouds){
      // Narrow direct lobe in translucent edges. The broad return from
      // skylight is cooler in overhangs and less saturated at dusk.
      float cavity=(1.-medium.y)*(1.-beam.y);
      float thin=exp(-3.8*medium.x);
      float forward=smoothstep(1.1,5.,phase);
      vec3 ambient=mix(vec3(.104,.171,.286),vec3(.38,.46,.59),.58*medium.y+.42*lift);
      ambient=mix(ambient*skyLight,vec3(.022,.032,.069),night);
      // Keep forward scattering concentrated in the sunlit skin. A bright
      // core otherwise washes out the smaller lobes around the silhouette.
      float direct=dot(beam,vec3(.90*min(phase,2.7),.40,.13))*(.58+.51*powder);
      direct+=thin*beam.x*forward*2.15;
      vec3 tint=mix(radiance,vec3(dot(radiance,vec3(.24,.65,.11))),.52*dusk*(1.-lift));
      source=ambient*(.85-.36*cavity+.27*beam.y)
            +tint*direct*mix(1.,.16+1.18*lift,dusk);
      source+=dusk*thin*beam.x*lift*vec3(.19,.061,.013);
    }
    float peak=max(source.r,max(source.g,source.b));
    float excess=max(peak-.62,0.);
    source*=(peak-excess+.37*excess/(.37+excess))/max(peak,.00001);
    return mix(source,haze,1.-exp(-.019*max(d-6.,0.)));
  }
`
