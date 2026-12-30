import * as T from 'three'
import { clearAtmosphere } from './atmosphere'
import { cloudDeck, valleyClouds, selectClouds, type BayWeather } from './valley-clouds'

// Greedy void ranking on a small torus. Repel neighbours in the same
// frame and at the same pixel across frames, not in the entire 3D volume.
function jitterTile(){
  const n=16,frames=8,area=n*n,count=area*frames
  const energy=new Float32Array(count),rank=new Uint8Array(count)
  const weights=Array.from({length:n},(_,i)=>Math.exp(-(Math.min(i,n-i)**2)/3))
  for(let k=0;k<count;k++){
    let best=(k*1597)%count
    for(let i=0;i<count;i++)if(energy[i]!<energy[best]!)best=i
    rank[best]=Math.floor(256*k/count)
    energy[best]=Infinity
    const frame=Math.floor(best/area),x=best%n,y=Math.floor(best/n)%n
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      energy[frame*area+j*n+i]!+=weights[Math.abs(i-x)]!*weights[Math.abs(j-y)]!
    }
    for(let f=0;f<frames;f++){
      const dt=Math.abs(frame-f)
      energy[f*area+best%area]!+=Math.exp(-(Math.min(dt,frames-dt)**2)/2)
    }
  }
  const texture=new T.Data3DTexture(rank,n,n,frames)
  texture.format=T.RedFormat
  texture.needsUpdate=true
  return texture
}

// Reproject the participating medium alone. The sky disk, stars and cirrus
// stay at native resolution. Geometry still performs its own truncated
// integral, so a moving skyline cannot leave a silhouette in the history.
const fragmentShader=`
  ${valleyClouds}
  ${cloudDeck}
  uniform vec3 topSky;
  ${clearAtmosphere}
  varying vec3 world;
  uniform mat4 previousClip;
  uniform sampler2D previousCloud;
  uniform vec3 previousEye;
  uniform sampler2D previousDepth;
  uniform highp sampler3D jitterVolume;
  uniform int frameIndex;
  layout(location=1) out highp vec4 cloudDepth;
  uniform float flashChange,dropChange;
  void main(){
    vec3 ray=normalize(world);
    float mu=clamp(dot(ray,solar),-1.,1.);
    vec3 haze=airDepth>.5 ? clearSky(ray,mu) : mix(horizon,topSky,smoothstep(0.,.58,ray.y));
    float jitter=texelFetch(jitterVolume,ivec3(ivec2(gl_FragCoord.xy)%16,frameIndex),0).r;
    vec4 air=mountainAir(ray,2500.,haze,jitter,false);
    float opacity=1.-air.a;
    // One R8 target for logarithmic extinction depth. Zero means sky.
    float depth=opacity>.003?cloudMoments.x/opacity:0.;
    cloudDepth=vec4(log2(1.+depth)/6.4);
    if(elapsed>0. && opacity>.003){
      // Undo each component's advection at the extinction-weighted depth.
      vec3 mean=cloudMoments/opacity;
      vec3 wind=mistWind*km*(1.-mean.y-mean.z)+cloudWind*mean.y;
      if(mean.z>0.)wind.x-=mean.z*.0448*cos(.016*seconds);
      vec3 point=cameraPosition+(ray*mean.x+wind*elapsed)*(surveyScale/km);
      point.y+=dropChange*mean.y*cumulus*(surveyScale/km);
      vec4 clip=previousClip*vec4(point,1.);
      if(clip.w>0. && all(lessThan(abs(clip.xy),vec2(clip.w)))){
        vec2 uv=.5+.5*clip.xy/clip.w;
        vec4 old=textureLod(previousCloud,uv,0.);
        float past=textureLod(previousDepth,uv,0.).r;
        float expected=log2(1.+length(point-previousEye)*(km/surveyScale))/6.4;
        old.rgb*=old.rgb;
        vec4 delta=abs(old-air);
        float change=max(delta.a,max(delta.r,max(delta.g,delta.b)));
        float trust=1.-smoothstep(.045,.23,change);
        // Reject a disoccluded layer even if its colour matches.
        trust*=1.-smoothstep(.012,.043,abs(expected-past));
        // A short flash should not reset jitter on unrelated sky pixels.
        trust*=1.-smoothstep(.005,.06,flashChange*mean.z);
        // Keep history on static views, fade it with screen motion during
        // turns and near-cloud passes before reaching the hard camera cut.
        vec2 travel=uv-gl_FragCoord.xy/vec2(textureSize(previousCloud,0));
        trust*=1.-.82*smoothstep(.005,.068,length(travel));
        air=mix(air,old,.74*trust);
      }
    }
    // Square-root encoding keeps dark gradients in a filterable RGBA8 pair.
    gl_FragColor=vec4(sqrt(max(air.rgb,vec3(0.))),air.a);
  }
`

export function cloudHistory(state:BayWeather){
  const size=new T.Vector2()
  const uniforms={
    cloudBuffer:{value:null as T.Texture|null},
    cloudScreen:{value:size},
    useCloudBuffer:{value:false},
  }
  const previousClip=new T.Matrix4(),clip=new T.Matrix4()
  const lastEye=new T.Vector3(),lastSun=new T.Vector3(),lastRotation=new T.Quaternion()
  const lastCell=new T.Vector3()
  const previousCloud={value:null as T.Texture|null}
  const previousDepth={value:null as T.Texture|null}
  const jitterVolume={value:jitterTile()}
  const elapsed={value:0},frameIndex={value:0}
  const flashChange={value:0},dropChange={value:0}
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{...state,previousClip:{value:previousClip},previousCloud,elapsed,frameIndex,flashChange,dropChange,
      previousDepth,previousEye:{value:lastEye},jitterVolume},
    defines:{CLOUD_HISTORY:1},depthTest:false,depthWrite:false,fragmentShader,
    vertexShader:`
      varying vec3 world;
      void main(){
        vec2 xy=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
        world=vec3(xy,-1.)*mat3(viewMatrix);
        gl_Position=vec4(position.xy,0.,1.);
      }`,
  }))
  quad.frustumCulled=false
  const target=()=>{
    const buffer=new T.WebGLRenderTarget(1,1,{count:2,depthBuffer:false})
    buffer.textures[1]!.format=T.RedFormat
    return buffer
  }
  let front=target(),back=target()
  let main:T.Camera|undefined
  let last=-Infinity,quality=-1,cover=0,night=0,focal=0,cumulus=0,drop=0
  return {
    uniforms,
    invalidate(){last=-Infinity;quality=-1},
    select(camera:T.Camera){
      uniforms.useCloudBuffer.value=camera===main
    },
    update(renderer:T.WebGLRenderer,camera:T.Camera){
      const level=state.detail.value,precision=state.cloudPrecision.value
      if(level===2 && precision===1){
        if(main){
          front.dispose()
          back.dispose()
          previousCloud.value=previousDepth.value=null
          uniforms.cloudBuffer.value=null
          main=undefined
        }
        return
      }
      camera.updateMatrixWorld()
      renderer.getDrawingBufferSize(size)
      const scale=Math.min(level===0?.5:level===1?.625:.75,1536/Math.max(size.x,size.y))
      const w=Math.max(1,Math.round(size.x*scale)),h=Math.max(1,Math.round(size.y*scale))
      const dt=state.seconds.value-last
      const key=level*10+precision+2*state.airDepth.value+4*Number(state.creamyClouds.value)
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const compatible=main===camera && front.width===w && front.height===h && quality===key
      dropChange.value=state.cumulus.value>0?state.summerDrop.value-drop:0
      // Captures and paused views may draw the same instant more than once.
      if(compatible && dt===0 && dropChange.value===0 && clip.equals(previousClip) && lastSun.equals(state.solar.value) &&
        night===state.night.value && cover===state.climate.value.x && cumulus===state.cumulus.value &&
        lastCell.equals(state.convection.value))return
      const cell=state.convection.value
      flashChange.value=Math.abs(lastCell.z-cell.z)
      const valid=compatible && Math.abs(dropChange.value)<.035 && dt>0 && dt<=.12 && lastEye.distanceToSquared(camera.position)<48**2 &&
        Math.abs(lastRotation.dot(camera.quaternion))>.995 &&
        Math.abs(camera.projectionMatrix.elements[5]-focal)<.1*focal &&
        (lastCell.x-cell.x)**2+(lastCell.y-cell.y)**2<.08**2 &&
        Math.abs(cumulus-state.cumulus.value)<.06 &&
        lastSun.distanceToSquared(state.solar.value)<.01**2 &&
        Math.abs(cover-state.climate.value.x)<.04 && Math.abs(night-state.night.value)<.025
      elapsed.value=valid?dt:0
      frameIndex.value=valid?(frameIndex.value+1)%8:0
      previousDepth.value=valid?front.textures[1]!:null
      previousCloud.value=valid?front.texture:null
      selectClouds(quad.material,state)
      back.setSize(w,h)
      const saved=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(back)
        renderer.render(quad,camera)
      }finally{
        renderer.setRenderTarget(saved)
      }
      const swap=front
      front=back
      back=swap
      uniforms.cloudBuffer.value=front.texture
      main=camera
      previousClip.copy(clip)
      lastEye.copy(camera.position)
      lastRotation.copy(camera.quaternion)
      focal=camera.projectionMatrix.elements[5]
      lastSun.copy(state.solar.value)
      lastCell.copy(state.convection.value)
      drop=state.summerDrop.value
      cumulus=state.cumulus.value
      last=state.seconds.value
      quality=key
      cover=state.climate.value.x
      night=state.night.value
    },
    dispose(){
      front.dispose()
      back.dispose()
      jitterVolume.value.dispose()
      quad.material.dispose()
      quad.geometry.dispose()
    },
  }
}
