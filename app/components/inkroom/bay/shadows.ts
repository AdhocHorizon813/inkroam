import * as T from 'three'

// Share Three's PCF kernel and its shadow matrices with custom materials.
// A small frustum follows the book, a second covers both banks. Test depth
// too so the back of the indoor frustum never shades a building behind it.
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
  #include <common>
  #include <logdepthbuf_pars_fragment>
  #include <packing>
  #include <shadowmap_pars_fragment>
  float sunlight(){
    float vis=1.;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
        if(vDirectionalShadowCoord[ i ].z>0. && vDirectionalShadowCoord[ i ].z<1.){
          vis=min(vis,getShadow(directionalShadowMap[ i ],directionalLightShadows[ i ].shadowMapSize,
            directionalLightShadows[ i ].shadowIntensity,directionalLightShadows[ i ].shadowBias,
            directionalLightShadows[ i ].shadowRadius,vDirectionalShadowCoord[ i ]));
        }
      }
      #pragma unroll_loop_end
    #endif
    return vis;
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
