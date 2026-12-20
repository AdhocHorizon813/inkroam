import * as T from 'three'
import { bayDaylight } from './daylight'
import { plate, type Shore } from './shore'
import { atmosphere, cloudNoise } from './atmosphere'
import { valleyClouds } from './valley-clouds'
import { district } from './district'
import { observationWheel } from './observation-wheel'
import { eyeY, eyeZ, surveyScale } from './survey'
import { river } from './river'
import { shadowSize } from './shadows'

const fragmentShader=`
  ${valleyClouds}
  uniform vec3 topSky;
  varying vec3 world;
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
  ${atmosphere}
  void main(){
    vec3 ray=normalize(world);
    vec3 col=sky(ray);
    gl_FragColor=vec4(max(vec3(0.),col),1.);
    #include <colorspace_fragment>
  }`

export function waterfront(group:T.Group,shore:Shore) {
  const light=bayDaylight()
  const uniforms={
    ...light.uniforms,
    offices:{value:plate(shore.day)},litOffices:{value:plate(shore.night)},
    bridge:{value:plate(shore.bridge)},lamps:{value:plate(shore.lamps)},detail:{value:1},
    weather:{value:cloudNoise()},seconds:{value:0},
  }
  const exterior=new T.Group()
  exterior.scale.setScalar(surveyScale)
  exterior.position.set(0,eyeY,eyeZ).multiplyScalar(1-surveyScale)
  group.add(exterior)
  const panel=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms,fragmentShader,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 world;
      void main(){
        world=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
  }))
  panel.frustumCulled=false
  panel.renderOrder=2
  panel.userData.disposeRoom=()=>{
    uniforms.weather.value.dispose()
    uniforms.offices.value.dispose()
    uniforms.litOffices.value.dispose()
    uniforms.bridge.value.dispose()
    uniforms.lamps.value.dispose()
  }
  exterior.add(panel)
  district(exterior,shore.model,uniforms)
  const sail=river(exterior,uniforms)
  const revolve=observationWheel(exterior)
  // Supplies a wide shadow map only. Direct light is evaluated in the
  // district and river shaders, so this must never double-light the book.
  const key=new T.DirectionalLight(0xffffff,0)
  key.castShadow=true
  key.target.position.set(0,0,-141)
  const radius=121*surveyScale
  Object.assign(key.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:356*surveyScale})
  key.shadow.bias=-.00012
  key.shadow.normalBias=.023*surveyScale
  key.shadow.autoUpdate=false
  key.shadow.camera.updateProjectionMatrix()
  exterior.add(key,key.target)
  return {
    radiance:uniforms.litOffices.value,
    quality(level:number){
      uniforms.detail.value=level
      shadowSize(key,[1024,2048,4096][level]!)
    },
    time(minutes:number){
      const state=light.time(minutes)
      key.position.copy(key.target.position).addScaledVector(state.dir,178)
      key.shadow.needsUpdate=true
      return state
    },
    move(seconds:number,read:number){
      exterior.visible=read<1
      uniforms.seconds.value=seconds
      sail(seconds,uniforms.night.value)
      revolve(seconds,uniforms.night.value)
    },
  }
}
