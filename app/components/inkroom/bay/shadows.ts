import * as T from 'three'
import { surveyScale, surveyMetres } from './survey'
import { defaultShadowDistance } from './conditions'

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
  #include <common>
  #include <logdepthbuf_pars_fragment>
  #include <packing>
  #include <shadowmap_pars_fragment>
  float sunlight(float detailWeight){
    float vis=1., closeVis=1., weight=0.;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
        if(vDirectionalShadowCoord[ i ].z>0. && vDirectionalShadowCoord[ i ].z<1.){
          DirectionalLightShadow s=directionalLightShadows[ i ];
          vec4 coord=vDirectionalShadowCoord[ i ];
          if(s.shadowIntensity==0.){
            // Mirror cameras share the main camera's map. Fall back at its edges.
            vec2 edge=abs(coord.xy-.5);
            weight=detailWeight*(1.-smoothstep(.46,.499,max(edge.x,edge.y)));
            if(weight>0.) closeVis=getShadow(directionalShadowMap[ i ],s.shadowMapSize,1.,s.shadowBias,s.shadowRadius,coord);
          }else{
            vis=min(vis,getShadow(directionalShadowMap[ i ],s.shadowMapSize,s.shadowIntensity,s.shadowBias,s.shadowRadius,coord));
          }
        }
      }
      #pragma unroll_loop_end
    #endif
    return mix(vis,closeVis,weight);
  }
  float streetSunlight(float eyeDistance){
    return sunlight(1.-smoothstep(.75*streetRadius,streetRadius,eyeDistance));
  }
`
export function receiveSun(mesh:T.Mesh){
  const material=mesh.material as T.ShaderMaterial
  Object.assign(material.uniforms,T.UniformsUtils.clone(T.UniformsLib.lights))
  material.lights=true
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
  const light=new T.DirectionalLight(0xffffff,0)
  const {shadow,target}=light
  let halfSpan=0
  light.castShadow=true
  // Zero intensity excludes this cascade from standard materials and lets
  // sunlight() identify it regardless of Three's light sorting order.
  shadow.intensity=0
  shadow.autoUpdate=false
  shadow.camera.near=.1
  shadow.camera.far=356*surveyScale
  function bias(){
    const texel=2*halfSpan*surveyScale/shadow.mapSize.width
    shadow.normalBias=texel*.55
    shadow.bias=-texel*.45/shadow.camera.far
  }
  function distance(metres:number){
    const next=metres/surveyMetres
    if(halfSpan && next===range.value)return
    range.value=next
    // Reserve room for the 4 m recenter threshold, texel snapping and PCF.
    halfSpan=next+.5
    const r=halfSpan*surveyScale
    Object.assign(shadow.camera,{left:-r,right:r,top:r,bottom:-r})
    shadow.camera.updateProjectionMatrix()
    bias()
    shadow.needsUpdate=true
  }
  distance(defaultShadowDistance)
  exterior.add(light,target)
  const eye=new T.Vector3(),lastDir=new T.Vector3()
  const right=new T.Vector3(),up=new T.Vector3()
  return {
    distance,
    resize(size:number){
      shadowSize(light,Math.max(1024,size/2))
      bias()
    },
    invalidate(){shadow.needsUpdate=true},
    soften(soft:boolean){shadow.radius=soft?1.3:.25},
    update(renderer:T.WebGLRenderer,camera:T.Camera){
      exterior.worldToLocal(camera.getWorldPosition(eye))
      if(!shadow.needsUpdate && lastDir.equals(dir) && eye.distanceToSquared(target.position)<.4**2)return
      lastDir.copy(dir)
      // Move in whole light-space texels so a static shadow won't crawl
      // across the paving stones when the camera crosses the 4 m threshold.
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
    },
  }
}
