import * as T from 'three'
import { bankZ, eyeY, eyeZ, surveyScale, waterLevel } from './survey'
import { selectClouds, type BayWeather } from './valley-clouds'

// A single hemispherical sky capture shared by the main, river and floor
// cameras. The probe looks out from the centre of the waterfront offices.
export function skyProbe(state:BayWeather,fragmentShader:string){
  const target=new T.WebGLRenderTarget(192,192,{depthBuffer:false})
  const camera=new T.OrthographicCamera()
  camera.position.set(0,eyeY+(waterLevel+13-eyeY)*surveyScale,eyeZ+(bankZ-34-eyeZ)*surveyScale)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{...state,detail:{value:0},cloudPrecision:{value:.25}},
    vertexShader:`
      varying vec3 world;
      void main(){
        world=position;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    defines:{SKY_PROBE:1},fragmentShader,
    depthTest:false,depthWrite:false,
  }))
  quad.frustumCulled=false
  let last=-Infinity,sunY=-2,sunX=-2,flash=0
  return {
    texture:target.texture,
    invalidate(){last=-Infinity},
    update(renderer:T.WebGLRenderer){
      const now=state.seconds.value, sun=state.solar.value
      const strike=state.convection.value.z
      if(Math.abs(now-last)<.18 && Math.abs(sunY-sun.y)+Math.abs(sunX-sun.x)<.003 &&
        Math.abs(strike-flash)<.19)return
      flash=strike
      selectClouds(quad.material,state)
      last=now;sunY=sun.y;sunX=sun.x
      const previous=renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      renderer.render(quad,camera)
      renderer.setRenderTarget(previous)
    },
    dispose(){
      target.dispose()
      quad.material.dispose()
      quad.geometry.dispose()
    },
  }
}

// Top-down height and colour of the actual tower masses. Four texels per
// survey unit (2.5 m); omit poles, projecting sills and window inserts.
export function roofMap(records:Int16Array,palette:number[]){
  const width=2048,height=1024
  const pixels=new Uint8Array(width*height*4)
  for(let i=0;i<records.length;i+=8){
    const kind=records[i]!&255,id=records[i]!>>8
    // Kind 5 describes the core of a model whose actual walls are local faces.
    if((kind>1 && kind!==5) || records[i+4]!<760 || records[i+5]!<760 || records[i+6]!<260)continue
    const cx=width/2+records[i+1]!/32,cy=records[i+2]!/32
    const rx=records[i+4]!/512,ry=records[i+5]!/512
    const top=Math.round((records[i+3]!/256+records[i+6]!/4096)*2.65*6)
    const tint=palette[id]!
    for(let y=Math.max(0,Math.round(cy-ry));y<Math.min(height,Math.round(cy+ry));y++){
      for(let x=Math.max(0,Math.round(cx-rx));x<Math.min(width,Math.round(cx+rx));x++){
        if(kind===1 && Math.abs((x+.5-cx)/rx)+Math.abs((y+.5-cy)/ry)>1.8)continue
        const index=(y*width+x)*4
        if(top<=pixels[index+3]!)continue
        pixels[index]=tint>>16
        pixels[index+1]=(tint>>8)&255
        pixels[index+2]=tint&255
        pixels[index+3]=Math.min(255,top)
      }
    }
  }
  const map=new T.DataTexture(pixels,width,height)
  map.needsUpdate=true
  return map
}

export const glazingGLSL=`
  uniform sampler2D skyCapture,roofs;
  float roomSeed(vec2 cell){
    vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
  }

  vec3 surroundings(vec3 p,vec3 normalDir,vec3 ray){
    vec2 st=.5+.5*ray.xz/(1.+abs(ray.y));
    vec3 env=textureLod(skyCapture,st,0.).rgb;
    vec3 ground=mix(vec3(.053,.091,.12)*skyLight,vec3(.013,.012,.021),night);
    env=mix(ground,env,smoothstep(-.20,.035,ray.y));
    // Trace only the nearest few blocks. Step out of the originating
    // facade first, including at grazing angles and across mullions.
    vec3 start=p+.34*normalDir;
    int steps=detail>1.?32:detail>.5?20:10;
    for(int i=0;i<32;i++){
      if(i>=steps)break;
      float distanceAlong=.27+float(i)*(.58+.02*float(i));
      vec3 hit=start+ray*distanceAlong;
      vec2 uv=vec2(.5,0.)+vec2(hit.x,${bankZ}.-hit.z)/vec2(512.,256.);
      float above=hit.y-(${waterLevel});
      if(uv.y<0. || uv.y>=1. || above>42.5 || above<0.)break;
      vec4 block=textureLod(roofs,uv,0.);
      float height=block.a*42.5;
      if(height<=above+.01)continue;
      vec3 silhouette=(.05+.29*block.rgb*block.rgb)*skyLight;
      float floorNo=above/.37;
      float band=smoothstep(.14,.24,fract(floorNo))*(1.-smoothstep(.67,.84,fract(floorNo)));
      float lit=step(.76,roomSeed(vec2(floor((hit.x+hit.z)*1.5),floor(floorNo))));
      silhouette=mix(silhouette*(.68+.32*band),vec3(.014,.021,.046)+
        vec3(.44,.31,.17)*lit*band,night);
      return mix(env,silhouette,1.-smoothstep(7.,30.,distanceAlong));
    }
    return env;
  }

  vec3 curtainWall(int id,vec3 p,vec3 normalDir,vec3 viewDir,float sun,float specular){
    vec3 coating=id==40 ? vec3(.32,.63,1.) : id==41 ? vec3(.35,.94,.89) : vec3(1.,.69,.31);
    float u=abs(normalDir.x)>.5?p.z:p.x;
    vec2 grid=vec2(u/.178,(p.y-(${waterLevel})-.78)/.385);
    vec2 aa=clamp(fwidth(grid),.003,1.);
    vec2 cell=floor(grid);
    vec2 center=abs(fract(grid)-.5);
    vec2 panes=1.-smoothstep(vec2(.468,.408)-aa*.5,vec2(.468,.408)+aa*.5,center);
    // Replace unresolved lines with the average coverage of one pane.
    panes=mix(panes,vec2(.936,.816),smoothstep(.26,.93,aa));
    float window=panes.x*panes.y;
    vec2 suiteCell=floor(grid/vec2(2.5,1.))+fixture.y*391.;
    float suite=roomSeed(suiteCell);
    float blinds=roomSeed(cell+fixture.y*71.);
    float tint=.93+.14*roomSeed(cell);
    vec3 ray=reflect(-viewDir,normalDir);
    float grazing=pow(1.-clamp(dot(normalDir,viewDir),0.,1.),4.);
    vec3 env=surroundings(p,normalDir,ray);
    vec3 film=mix(coating,vec3(1.),.52*grazing);
    vec3 glazing=env*film*(.48+.34*grazing)*tint
      +albedo*skyLight*(.13+.11*sun)*(1.-.83*night)+sunLight*specular*.52;
    // A few floors stay open late. Leave dark gaps between offices
    // and dim the far windows once individual panes become subpixel.
    float late=1.-smoothstep(.08,.78,solar.x);
    float shift=.60+.22*late+.10*fixture.y+.039*sin(seconds*.081+suite*615.);
    glazing=mix(glazing,env*film*.8,climate.z*linked*.28);
    float occupied=smoothstep(shift,shift+.065,suite)*smoothstep(.18,.78,night);
    vec3 light=mix(vec3(.47,.67,1.),vec3(1.,.70,.39),step(.53,fract(suite*17.)));
    float shade=smoothstep(.26,.39,blinds)+.16;
    float radiance=occupied*(.11+.38*fract(31.*suite))*shade;
    float coverage=smoothstep(.48,1.,aa.y);
    glazing+=light*mix(radiance,.047*night*(1.-.64*late),coverage);
    glazing+=skyLight*vec3(.025,.026,.028)*(1.-night)*blinds;
    vec3 frame=mix(vec3(.08,.10,.13)*skyLight+sunLight*sun*.11,vec3(.009,.013,.028),night);
    return mix(frame,glazing,window);
  }`
