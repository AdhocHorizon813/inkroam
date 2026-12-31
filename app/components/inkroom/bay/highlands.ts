import * as T from 'three'
import { hillside, terrainSampler } from './hillside'
import { cloudReceiver } from './cloud-shadows'
import { cloudDeck, selectClouds, valleyClouds, type BayWeather } from './valley-clouds'
import { bankZ, nearZ, shoreline, surveyGLSL, waterLevel } from './survey'

const { smoothstep, lerp }=T.MathUtils

// A fixed lattice keeps the watershed identical across quality levels,
// reflection passes and visits to the room.
function sample(x:number,z:number){
  let n=Math.imul(x,1597334677)^Math.imul(z,3812015801)
  n=Math.imul(n^(n>>>16),2246822519)
  return ((n^(n>>>13))>>>0)/2147483648-1
}
function noise(x:number,z:number){
  const a=Math.floor(x),b=Math.floor(z)
  const u=smoothstep(x-a,0,1),v=smoothstep(z-b,0,1)
  return lerp(lerp(sample(a,b),sample(a+1,b),u),lerp(sample(a,b+1),sample(a+1,b+1),u),v)
}
function falloff(x:number,width:number){
  return Math.exp(-((x/width)**2))
}

function elevation(x:number,inland:number,south:boolean){
  const rim=Math.max(Math.abs(x)-200,inland-(south?172:111))
  const rise=smoothstep(rim,0,78)*smoothstep(inland,0,72)
  if(!rise)return 0

  // Three offset divides. Warp the valleys across the slope before
  // carving branching spurs, keeping the centre of the bay open.
  const u=x+32*noise(x*.008,inland*.011)+7*noise(x*.037,inland*.023)
  const v=inland+37*noise(x*.006-6,inland*.009)+10*noise(x*.018,inland*.021)
  const foothills=falloff(v-243-.14*u,61)*(12+22*falloff(u+91,96))
  const middle=falloff(v-377+.08*u,74)*(23+34*falloff(u-143,115))
  const back=falloff(v-537-.035*u,89)*(36+37*falloff(u+168,155))
  let px=u*.013,pz=v*.006
  let relief=0,weight=1
  for(let k=0;k<5;k++){
    const ridge=1-Math.abs(noise(px,pz))
    relief+=weight*(ridge*ridge-.48)
    weight*=.52
    const nx=1.92*px+.68*pz
    pz=1.92*pz-.68*px
    px=nx
  }
  const mass=foothills+middle+back
  return rise*Math.max(1.2,4+mass+relief*(3.3+.23*mass)+.48*noise(x*.59,inland*.52))
}

const fragmentShader=`
  ${surveyGLSL}
  ${cloudReceiver}
  uniform float night,dusk,airDepth;
  uniform vec3 skyLight,sunLight,horizon;
  uniform vec4 climate;
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunDir;
  uniform sampler2D heights;
  uniform vec3 leaves;
  uniform vec2 uvScale;
  varying vec3 world,slope;
  varying vec2 atlas;
  #ifdef VILLAS
    varying vec3 tint;
    varying vec2 light;
  #elif defined(SOUTH_BANK)
    varying vec3 verge;
  #endif
  float terrainHash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yxz+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float grove(vec2 p){
    vec2 a=floor(p),u=smoothstep(0.,1.,fract(p));
    return mix(mix(terrainHash(a),terrainHash(a+vec2(1,0)),u.x),
               mix(terrainHash(a+vec2(0,1)),terrainHash(a+1.),u.x),u.y);
  }
  float visibility(float height){
    if(max(sunLight.r,max(sunLight.g,sunLight.b))<.001)return 1.;
    // March toward the current sun over the same relief as the mesh.
    float cover=0.,d=3.;
    for(int i=0;i<10;i++){
      vec2 tap=atlas+sunDir.xz*uvScale*d;
      if(any(greaterThan(abs(tap-.5),vec2(.5))))break;
      float terrain=textureLod(heights,tap,0.).r*112.;
      cover=max(cover,(terrain-height-1.)/d-sunDir.y);
      d*=1.56;
    }
    return (1.-smoothstep(.01,.22,cover))*cloudSun(world);
  }
  void main(){
    #include <logdepthbuf_fragment>
    float h=world.y-(${waterLevel}+.54);
    vec3 n=normalize(slope);
    float dist=length(world-surveyPoint(cameraPosition));
    #ifdef VILLAS
    vec3 foliage=tint*(skyLight*(.37+.22*n.y)+sunLight*max(dot(n,sunDir),0.)*visibility(h));
    foliage*=1.-night*.84;
    float gate=smoothstep(.02+.18*light.y,.62,night);
    foliage+=mix(vec3(1.,.39,.12),vec3(1.,.86,.68),light.y*light.y)*gate*light.x;
    #else
    vec2 p=world.xz+world.y*vec2(.39,-.63);
    float wood=.48*grove(p*.064)+.32*grove(p*.25)+.20*grove(p*.86);
    float stone=smoothstep(.22,.56,1.-n.y+.27*(wood-.5));
    vec3 leaf=mix(vec3(.017,.059,.058),vec3(.091,.182,.094),wood);
    vec3 surface=mix(leaf*leaves,vec3(.19,.18,.16),stone);
    #ifdef SOUTH_BANK
    float aa=clamp(fwidth(verge.x)*.5,.01,.45);
    if(verge.y<2.6){
      float d=abs(verge.x);
      float edge=smoothstep(.54-aa,.54+aa,d);
      vec3 asphalt=mix(vec3(.053,.056,.062),vec3(.26,.24,.21),edge);
      float dash=step(.51,fract(verge.z*1.25));
      float lines=min(abs(d-.45),d+1.-dash);
      asphalt=mix(asphalt,vec3(.82,.74,.53),
        (1.-smoothstep(.013-aa,.013+aa,lines))*(1.-smoothstep(.018,.16,aa)));
      surface=mix(surface,asphalt,1.-smoothstep(.66-aa,.66+aa,d));
    }
    #endif
    float sun=max(0.,dot(n,sunDir))*visibility(h);
    // Broad overcast light reaches steep slopes even in the ridge shadow.
    float diffuse=mix(.28+.34*max(n.y,0.),.55+.21*max(n.y,0.),climate.x);
    vec3 foliage=surface*(skyLight*diffuse+sunLight*sun*1.43)*(.58+.83*wood);
    foliage*=1.-night*.91;
    #ifdef SOUTH_BANK
    // Stations correspond to individual fixtures on the switchbacks.
    float along=mod(verge.z+1.,4.)-2.;
    float cone=exp(-2.6*along*along-3.7*verge.x*verge.x);
    foliage+=vec3(.081,.053,.028)*cone*night*(1.-smoothstep(1.8,2.6,verge.y));
    #endif
    #endif
    // Air light builds over distance, with mist settling in the valleys.
    float veil=1.-exp(-max(0.,dist-175.)*(.00128+.00067*climate.x));
    float mist=exp(-max(0.,h)*.047)*(.18+.13*dusk)*smoothstep(145.,370.,dist);
    vec3 air=mix(horizon*vec3(.49,.70,.88),vec3(.009,.012,.044)+dusk*vec3(.016,.012,.036),night);
    float snow=climate.w*smoothstep(.53,.91,n.y);
    foliage=mix(foliage,skyLight*vec3(.73,.83,.96)*(.82-.73*night),snow*.89);
    vec3 col=mix(foliage,air,airDepth*clamp(veil+mist,0.,.94));
    // Compand linear radiance into RGBA8, retaining dark hillside detail.
    gl_FragColor=vec4(sqrt(max(col,vec3(0.))*.5),1.);
  }`

// Logarithmic depth prevents reliable early Z rejection. Resolve overlapping
// slopes, trees and houses first, then march only to the nearest surface.
function terrainLayer(group:T.Group,state:BayWeather){
  const surfaces=new T.Group()
  surfaces.visible=false
  group.add(surfaces)
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    minFilter:T.NearestFilter,magFilter:T.NearestFilter,
  })
  const viewport=new T.Vector4()
  const clip={value:new T.Vector2()}
  const material=new T.ShaderMaterial({
    uniforms:{...state,terrainColor:{value:target.texture},terrainDepth:{value:target.depthTexture},clip},
    vertexShader:`
      varying vec3 direction;
      void main(){
        vec2 xy=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
        direction=vec3(xy,-1.)*mat3(viewMatrix);
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
    ${valleyClouds}
    ${cloudDeck}
    uniform sampler2D terrainColor;
    uniform highp sampler2D terrainDepth;
    uniform vec2 clip;
    varying vec3 direction;
    void main(){
      ivec2 pixel=ivec2(gl_FragCoord.xy);
      float depth=texelFetch(terrainDepth,pixel,0).r;
      if(depth>=1.)discard;
      // Large opaque city faces mark hidden terrain in the spare alpha
      // channel. The main pass supplies their actual colour and depth.
      vec4 surface=texelFetch(terrainColor,pixel,0);
      if(surface.a<.5)discard;
      gl_FragDepth=depth;
      #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
        float axial=exp2(depth*log2(1.+clip.y))-1.;
      #else
        float axial=clip.x*clip.y/mix(clip.y,clip.x,depth);
      #endif
      float dist=axial*length(direction)/surveyScale;
      vec3 col=surface.rgb;
      col*=2.*col;
      vec3 air=mix(horizon*vec3(.49,.70,.88),vec3(.009,.012,.044)+dusk*vec3(.016,.012,.036),night);
      float jitter=marchJitter(gl_FragCoord.xy);
      vec3 ray=normalize(direction);
      vec4 cloud=vec4(0.,0.,0.,1.);
      if(dist*climate.y<7.)cloud=mountainAir(ray,dist,air,jitter,false);
      // Alpha stores transmittance. Tint only the light scattered between
      // the eye and the ridge, leaving unobscured terrain and snow intact.
      if(climate.x>0. && cloud.a<1.)
        cloud.rgb=mix(cloud.rgb,overcast(ray)*(1.-cloud.a),.75*climate.x*(1.-.72*convection.x));
      gl_FragColor=vec4(bayFog(col*cloud.a+cloud.rgb,dist,night,climate.y),1.);
      #include <colorspace_fragment>
    }`,
  })
  const layer=new T.Mesh(new T.PlaneGeometry(2,2),material)
  layer.frustumCulled=false
  layer.onBeforeRender=(renderer,_scene,camera)=>{
    const saved=renderer.getRenderTarget()
    const {near,far}=camera as T.PerspectiveCamera
    clip.value.set(near,far)
    selectClouds(material,state)
    // Reuse a single allocation across nested floor and river views.
    renderer.getCurrentViewport(viewport)
    target.setSize(Math.max(target.width,viewport.z),Math.max(target.height,viewport.w))
    target.viewport.copy(viewport)
    target.scissorTest=!!saved?.scissorTest
    if(saved)target.scissor.copy(saved.scissor)
    try{
      surfaces.visible=true
      renderer.setRenderTarget(target)
      if(!renderer.autoClear)renderer.clear()
      renderer.render(surfaces,camera)
    }finally{
      surfaces.visible=false
      renderer.setRenderTarget(saved)
    }
  }
  layer.userData.disposeRoom=()=>target.dispose()
  group.add(layer)
  return surfaces
}

export function hinterland(group:T.Group,state:BayWeather){
  let road:Pick<ReturnType<typeof hillside>,'track'|'ground'> | undefined
  let north!:(x:number,z:number)=>number
  // The terrain, villas and lamp halos share a separate marching budget.
  const air={...state,cloudPrecision:state.mountainPrecision}
  const surfaces=terrainLayer(group,air)
  for(const side of [-1,1]){
    const south=side<0
    const cols=south?960:410,rows=south?376:188
    const grid=new T.PlaneGeometry(1840,870,cols,rows)
    if(!south)north=terrainSampler(grid,side,nearZ).ground
    const p=grid.getAttribute('position')
    const channels=south?4:1
    const data=new Uint8Array(p.count*channels)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)*side,inland=435-p.getY(i)
      const shore=south?lerp(shoreline(x),bankZ,smoothstep(inland,0,64)):nearZ
      const h=elevation(x,inland,south)
      p.setXYZ(i,x,waterLevel+.54+h,shore+side*inland)
    }
    const heights=new T.DataTexture(data,cols+1,rows+1,south?T.RGBAFormat:T.RedFormat)
    heights.minFilter=heights.magFilter=T.LinearFilter
    heights.needsUpdate=true
    const material=new T.ShaderMaterial({
      defines:south?{SOUTH_BANK:1}:{},
      uniforms:{
        ...air,heights:{value:heights},
        uvScale:{value:new T.Vector2(side/1840,side/870)},
        gridSize:{value:new T.Vector2(cols+1,rows+1)},
      },
      vertexShader:`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 world,slope;
        varying vec2 atlas;
        uniform vec2 gridSize;
        #ifdef SOUTH_BANK
          attribute vec3 road;
          varying vec3 verge;
        #endif
        void main(){
          #ifdef SOUTH_BANK
          verge=road;
          #endif
          world=position;
          slope=normal;
          atlas=(vec2(uv.x,1.-uv.y)*(gridSize-1.)+.5)/gridSize;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader,
    })
    if(south){
      state.valleyHeights.value=heights
      const buildings=new T.ShaderMaterial({
        defines:{VILLAS:1},uniforms:material.uniforms,fragmentShader,
        vertexShader:`
          #include <common>
          #include <logdepthbuf_pars_vertex>
          uniform vec2 gridSize,uvScale;
          varying vec3 world,slope,tint;
          varying vec2 atlas,light;
          attribute vec2 fixture;
          void main(){
            world=(instanceMatrix*vec4(position,1.)).xyz;
            mat3 m=mat3(instanceMatrix);
            slope=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
            light=fixture;
            tint=instanceColor;
            vec2 uvHill=vec2(.5,0.)+(world.xz-vec2(0.,${bankZ}.))*uvScale;
            atlas=(uvHill*(gridSize-1.)+.5)/gridSize;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
            #include <logdepthbuf_vertex>
          }`,
      })
      const hill=hillside(surfaces,grid,buildings)
      hillsideLights(group,air,hill)
      road={track:hill.track,ground:hill.ground}
    }
    grid.computeVertexNormals()
    for(let i=0;i<p.count;i++){
      const h=p.getY(i)-waterLevel-.54
      data[i*channels]=Math.round(255*T.MathUtils.clamp(h/112,0,1))
      if(south){
        // Central differences over ~150 m on either side smooth road
        // cuts. Both atlas axes run opposite to the world axes.
        const x=i%(cols+1),z=Math.floor(i/(cols+1))
        const west=p.getY(i+Math.min(cols-x,8)),east=p.getY(i-Math.min(x,8))
        const southY=p.getY(i+Math.min(rows-z,7)*(cols+1)),north=p.getY(i-Math.min(z,7)*(cols+1))
        const pack=(v:number)=>Math.round(255*T.MathUtils.clamp(.5+.5*v,0,1))
        data[4*i+1]=pack((east-west)*cols/(16*1840))
        data[4*i+2]=pack((north-southY)*rows/(14*870))
        data[4*i+3]=pack(((west+east+north+southY)*.25-p.getY(i))/6)
      }
    }
    material.side=T.DoubleSide
    const mesh=new T.Mesh(grid,material)
    mesh.userData.disposeRoom=()=>heights.dispose()
    surfaces.add(mesh)
  }
  return {...road!,surfaces,terrain(x:number,z:number){
    if(z>=nearZ)return north(x,z)
    if(z<=bankZ-64)return road!.ground(x,z)
    // Only the first 64 units follow the curved shore. The quay is flat.
    return Math.abs(x)<920 && z<=shoreline(x)?waterLevel+.54:-Infinity
  }}
}

// Only physical light fixtures contribute halos in the distance.
function hillsideLights(group:T.Group,state:BayWeather,{points,lamps}:ReturnType<typeof hillside>){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('lamp',new T.Float32BufferAttribute(lamps,3))
  const screen={value:655}
  const lights=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{...state,screen},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      ${valleyClouds}
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float screen;
      attribute vec3 lamp;
      varying vec3 radiance;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
        float gate=smoothstep(.02+.18*lamp.y,.62,night);
        if(gate<=0. || gl_Position.w<=0.){
          gl_Position=vec4(2.,2.,2.,1.);
          gl_PointSize=1.;
          return;
        }
        vec3 delta=position-surveyPoint(cameraPosition);
        float pass=mountainAir(normalize(delta),length(delta),vec3(0.),.5,true).a;
        pass*=exp(-climate.y*length(delta));
        float footprint=screen*projectionMatrix[1][1]*.5*lamp.x*surveyScale/gl_Position.w;
        gl_PointSize=clamp(footprint*3.8,4.,22.);
        vec3 tint=mix(vec3(1.,.39,.12),vec3(1.,.86,.68),lamp.y*lamp.y);
        radiance=tint*(gate*pass*lamp.z*min(1.,footprint)*1.55);
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec3 radiance;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 d=gl_PointCoord-.5;
        float r=dot(d,d);
        gl_FragColor=vec4(radiance*(exp(-82.*r)+.064*exp(-18.*r)),1.);
        #include <colorspace_fragment>
      }`,
  }))
  const viewport=new T.Vector4()
  lights.onBeforeRender=renderer=>{screen.value=renderer.getCurrentViewport(viewport).w}
  group.add(lights)
}
