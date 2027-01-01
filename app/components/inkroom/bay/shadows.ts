import * as T from 'three'
import { surveyScale, surveyMetres } from './survey'
import { defaultShadowDistance } from './conditions'

// Fixed footprints in metres. Increasing the draw distance may add a map,
// but never stretches a map already covering the foreground.
const radii=[27,95,300] as const
const border=5
const normalOffset=.55

export const shadowVertex=`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  #include <shadowmap_pars_vertex>
`
export const castCoordinates=`
  vec4 worldPosition=vec4(world,1.);
  vec3 transformedNormal=mat3(viewMatrix)*n;
  #include <shadowmap_vertex>
`
export const shadowFragment=`
  uniform float streetRadius;
  uniform bool objectPCSS;
  uniform vec3 shadowEye;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  #include <packing>
  #include <shadowmap_pars_fragment>
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
    // Directional light depth is linear. Convert a blocker-to-receiver gap
    // to the radius of the sun's projected disc using this cascade's scale.
    float contactSun(sampler2D depths,DirectionalLightShadow s,vec4 coord,mat4 projection){
      vec3 p=coord.xyz/coord.w;
      p.z+=s.shadowBias;
      if(any(lessThan(p.xy,vec2(0.))) || any(greaterThan(p,vec3(1.))))return 1.;
      vec3 u=vec3(projection[0].x,projection[1].x,projection[2].x);
      vec3 z=vec3(projection[0].z,projection[1].z,projection[2].z);
      float scale=.00465*s.shadowMapSize.x*sqrt(dot(u,u)/max(dot(z,z),1e-14));
      vec2 texel=1./s.shadowMapSize;
      float search=clamp(scale*p.z,1.,10.);
      float gaps=0.,count=0.;
      // Four nearby taps preserve thin poles. The outer cross detects
      // blockers outside the centre texel on the lit side of an edge.
      for(int j=0;j<9;j++){
        float a=float(j)*1.57079633+(j<4?.78539816:0.);
        float radius=j<4?1.:(j<8?search:0.);
        vec2 offset=vec2(cos(a),sin(a))*radius;
        float depth=unpackRGBAToDepth(textureLod(depths,p.xy+offset*texel,0.));
        float gap=p.z-depth;
        if(gap>0.){gaps+=gap;count+=1.;}
      }
      if(count==0.)return 1.;
      if(count==9.)return 0.;
      float penumbra=clamp(scale*gaps/count,min(1.35,s.shadowRadius),search);
      int taps=penumbra<1.5?6:(penumbra<4.?12:20);
      float lit=0.;
      for(int j=0;j<20;j++){
        if(j>=taps)break;
        float a=float(j)*2.399963;
        vec2 offset=vec2(cos(a),sin(a))*sqrt((float(j)+.5)/float(taps))*penumbra;
        float d=unpackRGBAToDepth(textureLod(depths,p.xy+offset*texel,0.));
        lit+=step(p.z,d);
      }
      return lit/float(taps);
    }
    float sampleSun(sampler2D depths,DirectionalLightShadow s,vec4 coord,mat4 projection,bool adaptive){
      if(s.shadowRadius<=0.){
        vec3 p=coord.xyz/coord.w;
        if(any(lessThan(p.xy,vec2(0.))) || any(greaterThan(p.xy,vec2(1.))))return 1.;
        return texture2DCompare(depths,p.xy,p.z+s.shadowBias);
      }
      if(adaptive)return contactSun(depths,s,coord,projection);
      return getShadow(depths,s.shadowMapSize,1.,s.shadowBias,s.shadowRadius,coord);
    }
  #endif
  #ifdef FACADE_BOX
    float streetSunlight(float eyeDistance,vec3 site,vec3 normalDir){
  #else
    float streetSunlight(float eyeDistance){
  #endif
    float vis=1., closeVis=0., weight=0.;
    float nearFade=smoothstep(2.4,2.7,eyeDistance);
    float midFade=smoothstep(8.6,9.5,eyeDistance);
    float reach=eyeDistance<0.?0.:1.-smoothstep(.92*streetRadius,max(.001,streetRadius),eyeDistance);
    bool adaptive=objectPCSS && (eyeDistance<0. || distance(cameraPosition,shadowEye)<.001);
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
        {
          DirectionalLightShadow s=directionalLightShadows[ i ];
          #ifdef FACADE_BOX
            // Shared box corners have no unique normal. Apply the bias
            // once the rasterizer has selected the visible face.
            vec4 coord=directionalShadowMatrix[ i ]*vec4(site+normalDir*s.shadowNormalBias,1.);
          #else
            vec4 coord=vDirectionalShadowCoord[ i ];
          #endif
          // Only the hall sun affects standard materials. The exterior
          // maps are custom-only and must never darken the oak floor.
          bool hall=eyeDistance<0.;
          if(coord.z>0. && coord.z<1. && hall==(s.shadowIntensity>0.)){
            mat4 projection=directionalShadowMatrix[ i ];
            vec3 axis=vec3(projection[0].x,projection[1].x,projection[2].x);
            // Orthographic half-width in metres, independent of map resolution.
            float span=${(.5*surveyMetres/surveyScale).toFixed(8)}*inversesqrt(dot(axis,axis));
            if(hall || span>500.){
              vis=sampleSun(directionalShadowMap[ i ],s,coord,projection,adaptive && hall);
            }else{
              float band=span<50.?1.-nearFade:(span<150.?nearFade-midFade:midFade);
              vec2 edge=abs(coord.xy-.5);
              float w=reach*band*(1.-smoothstep(.496,.499,max(edge.x,edge.y)));
              if(w>0.){
                closeVis+=w*sampleSun(directionalShadowMap[ i ],s,coord,projection,adaptive);
                weight+=w;
              }
            }
          }
        }
      }
      #pragma unroll_loop_end
    #endif
    return vis*(1.-weight)+closeVis;
  }
`
export function receiveSun(mesh:T.Mesh){
  const material=mesh.material as T.ShaderMaterial
  if(!material.lights){
    Object.assign(material.uniforms,T.UniformsUtils.clone(T.UniformsLib.lights))
    material.lights=true
  }
  mesh.receiveShadow=true
}

export function shadowSize(light:T.DirectionalLight | T.SpotLight,size:number){
  const shadow=light.shadow
  if(shadow.mapSize.width===size)return
  shadow.mapSize.set(size,size)
  shadow.map?.dispose()
  shadow.map=null
  shadow.needsUpdate=true
}

// Keep the full-size targets resident. Three lazily allocates one smaller
// target per light on the first turn. Restore the originals before any
// settings changes, still frames or screen captures can use the lights.
export function turnShadows(...lights:(T.DirectionalLight|T.SpotLight)[]){
  const passes=lights.map(light=>{
    const shadow=light.shadow
    const limit=light instanceof T.SpotLight?1024:2048
    let cached:T.WebGLRenderTarget|null=null
    light.userData.disposeRoom=()=>cached?.dispose()
    return (render:()=>void)=>{
      const {map,mapSize,radius}=shadow
      const size=mapSize.x
      if(size<=limit)return render()
      shadow.map=cached
      mapSize.setScalar(limit)
      shadow.radius=radius>1?Math.max(1,radius*limit/size):radius
      try{render()}finally{
        cached=shadow.map
        shadow.map=map
        mapSize.setScalar(size)
        shadow.radius=radius
      }
    }
  })
  return (render:()=>void)=>{
    const draw=passes.reduceRight<()=>void>((next,pass)=>()=>pass(next),render)
    draw()
  }
}

// Reuse the existing map and its full depth range. Translating both ends
// of the sun keeps the window frame, lamp and turning leaf on the same rays.
export function readingShadows(sun:T.DirectionalLight){
  const {shadow,target}=sun
  const {camera,bias,normalBias}=shadow
  const home=target.position.clone()
  const direction=new T.Vector3()
  const halfWidth=camera.right,halfHeight=camera.top
  let lastFocus=0,lastSpan=0
  return (read:number,span:number,bookZ:number)=>{
    const focus=T.MathUtils.smoothstep(read,.85,1)
    if(focus===lastFocus && (!focus || span===lastSpan))return false
    lastFocus=focus
    lastSpan=span
    direction.subVectors(sun.position,target.position)
    target.position.set(0,0,bookZ).lerp(home,1-focus)
    sun.position.addVectors(target.position,direction)
    camera.right=T.MathUtils.lerp(halfWidth,Math.min(span,halfWidth),focus)
    camera.top=T.MathUtils.lerp(halfHeight,Math.min(span,halfHeight),focus)
    camera.left=-camera.right
    camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    const scale=Math.max(camera.right/halfWidth,camera.top/halfHeight)
    shadow.bias=bias*scale
    shadow.normalBias=normalBias*scale
    return true
  }
}

export function streetShadows(exterior:T.Group,dir:T.Vector3,range:T.IUniform<number>){
  const eye=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
  const layers=radii.map((radius,index)=>{
    const light=new T.DirectionalLight(0xffffff,0)
    light.name='Street '+radius+'m'
    light.castShadow=true
    const {shadow,target}=light
    // Ignore in standard materials. Custom receivers blend the street maps.
    shadow.intensity=0
    shadow.autoUpdate=false
    const halfSpan=(radius+border)/surveyMetres
    const r=halfSpan*surveyScale
    Object.assign(shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.1,far:356*surveyScale})
    shadow.camera.updateProjectionMatrix()
    exterior.add(light,target)
    return {light,shadow,target,halfSpan,from:radii[index-1]??0,lastDir:new T.Vector3(),size:1024}
  })
  function configure(){
    for(const {light,shadow,size,halfSpan,from} of layers){
      const enabled=range.value*surveyMetres>from
      if(enabled!==light.visible){
        light.visible=enabled
        shadow.needsUpdate=true
        if(!enabled){
          shadow.map?.dispose()
          shadow.map=null
        }
      }
      if(!enabled)continue
      shadowSize(light,size)
      const texel=2*halfSpan*surveyScale/size
      shadow.normalBias=texel*normalOffset
      shadow.bias=-texel*.45/shadow.camera.far
    }
  }
  function distance(metres:number){
    range.value=metres/surveyMetres
    configure()
  }
  function resize(size:number,limit=16384){
    const base=Math.max(1024,size/2)
    for(const [i,layer] of layers.entries()){
      layer.size=Math.min(limit,8192,base*2**i)
    }
    configure()
  }
  distance(defaultShadowDistance)
  resize(2048)
  return {
    distance,resize,
    invalidate(){for(const {shadow} of layers)shadow.needsUpdate=true},
    soften(soft:boolean){for(const {shadow} of layers)shadow.radius=soft?1.3:0},
    update(renderer:T.WebGLRenderer,camera:T.Camera){
      exterior.worldToLocal(camera.getWorldPosition(eye))
      for(const {light,shadow,target,lastDir,halfSpan} of layers){
        if(!light.visible)continue
        if(!shadow.needsUpdate && lastDir.equals(dir) && eye.distanceToSquared(target.position)<.4**2)continue
        lastDir.copy(dir)
        right.crossVectors(light.up,dir).normalize()
        up.crossVectors(dir,right)
        const step=2*halfSpan/shadow.mapSize.width
        target.position.copy(eye)
        for(const axis of [right,up]){
          const d=eye.dot(axis)
          target.position.addScaledVector(axis,Math.round(d/step)*step-d)
        }
        light.position.copy(target.position).addScaledVector(dir,178)
        shadow.needsUpdate=renderer.shadowMap.needsUpdate=true
      }
    },
  }
}
