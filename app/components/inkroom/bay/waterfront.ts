import * as T from 'three'
import { conditions, type Conditions } from './conditions'
import { precipitation } from './precipitation'
import { fallingRain } from './rainfall'
import { weatherCycle, rainHistory } from './weather'
import { calendar, festivities } from './calendar'
import { bayDaylight } from './daylight'
import { plate, type Shore } from './shore'
import { atmosphere, cloudNoise } from './atmosphere'
import { cloudDeck, valleyClouds } from './valley-clouds'
import { skyProbe } from './glazing'
import { district } from './district'
import { traffic } from './traffic'
import { promenade } from './promenade'
import { airTraffic } from './aircraft'
import { observationWheel } from './observation-wheel'
import { eyeY, eyeZ, surveyGLSL, surveyScale } from './survey'
import { river } from './river'
import { shadowSize } from './shadows'

const fragmentShader=`
  ${valleyClouds}
  uniform vec3 topSky;
  uniform float blueHour;
  varying vec3 world;
  ${cloudDeck}
  ${atmosphere}
  void main(){
    #ifdef SKY_PROBE
      float r2=dot(world.xy,world.xy);
      vec3 ray=normalize(vec3(2.*world.x,max(0.,1.-r2),2.*world.y));
    #else
      vec3 ray=normalize(world);
    #endif
    vec3 col=sky(ray);
    col=mix(col,col*vec3(.48,.83,1.45)+vec3(.004,.015,.072),blueHour);
    col=mix(col,overcast(ray),climate.x);
    // A shallow fog layer gives the horizon the same colour as obscured hills.
    col=bayFog(col,32./max(.045,ray.y),night,climate.y);
    gl_FragColor=vec4(max(vec3(0.),col),1.);
    #include <colorspace_fragment>
  }`

export function waterfront(group:T.Group,shore:Shore) {
  const light=bayDaylight()
  const exterior=new T.Group()
  const drops=fallingRain(exterior,light.uniforms.night)
  const uniforms={
    ...light.uniforms,
    ...drops.uniforms,
    leaves:{value:new T.Color(1,1,1)},
    cloudPrecision:{value:1},mountainPrecision:{value:1},riverPrecision:{value:1},
    blueHour:{value:0},shoreWaves:{value:true},puddleReflections:{value:true},
    // Cloud cover, ground fog, wet surfaces and settled snow.
    climate:{value:new T.Vector4()},airDepth:{value:1},linked:{value:1},rainfall:{value:0},
    offices:{value:plate(shore.day)},litOffices:{value:plate(shore.night)},
    bridge:{value:plate(shore.bridge)},lamps:{value:plate(shore.lamps)},detail:{value:1},
    weather:{value:cloudNoise()},seconds:{value:0},
  }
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
  const precipitate=precipitation(exterior,uniforms.seconds,uniforms.night,uniforms.climate)
  let sky=conditions()
  const cycle=weatherCycle()
  const residue=rainHistory()
  const celebrate=festivities(exterior)
  let date='',holiday=false,midnight=false
  const foliage=new T.Color()
  let nextDrying=0
  // x = water remaining on the panes, y = rate of new impacts, z = time.
  const glass=new T.Vector3()
  function updateWeather(ms:number){
    const {cover,fog,rain,snow,wet,frost,glass:film}=cycle.sample(ms)
    const remaining=sky.weatherMemory?residue(ms,rain,sky.autoWeather,wet):0
    nextDrying=remaining>0?ms+60000:Infinity
    uniforms.climate.value.set(cover,fog,Math.max(wet,remaining*(1-frost)),frost)
    uniforms.rainfall.value=rain
    precipitate(rain,snow)
    glass.x=sky.windowDrops?film:0
    glass.y=rain
  }
  const probe=skyProbe(uniforms,fragmentShader)
  panel.userData.disposeRoom=()=>{
    probe.dispose()
    uniforms.weather.value.dispose()
    uniforms.offices.value.dispose()
    uniforms.litOffices.value.dispose()
    uniforms.bridge.value.dispose()
    uniforms.lamps.value.dispose()
  }
  exterior.add(panel)
  const mountain=district(exterior,shore.model,uniforms,probe.texture)
  const drive=traffic(exterior,shore.model,mountain,uniforms)
  const walk=promenade(exterior,uniforms)
  const pass=airTraffic(exterior)
  const sail=river(exterior,uniforms)
  const revolve=observationWheel(exterior)
  // Standard materials (boats and wheel) need the same distance law as
  // the custom district shader, including in the river reflection pass.
  exterior.traverse(object=>{
    if(!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial))return
    object.material.onBeforeCompile=shader=>{
      shader.uniforms.climate=uniforms.climate
      shader.uniforms.night=uniforms.night
      shader.fragmentShader=surveyGLSL+'uniform vec4 climate; uniform float night;\n'
        +shader.fragmentShader.replace('#include <opaque_fragment>',`
          outgoingLight=bayFog(outgoingLight,length(vViewPosition)/surveyScale,night,climate.y);
          #include <opaque_fragment>
        `)
    }
  })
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
    glass,
    impacts:drops.uniforms,
    climate:uniforms.climate.value,
    calendar(day:string,minutes:number){
      if(day!==date){
        date=day
        const info=calendar(day,minutes)
        foliage.copy(info.leaves).multiply(new T.Color(2.7,1.28,1.72))
        holiday=info.holiday
      }
      midnight=day.endsWith('-01-01') && minutes<10
    },
    weatherStep(ms:number){
      if(!cycle.active && ms<nextDrying)return false
      updateWeather(ms)
      return true
    },
    radiance:uniforms.litOffices.value,
    prepare(renderer:T.WebGLRenderer,camera:T.Camera){
      drops.update(uniforms.seconds.value,camera,uniforms.rainfall.value,uniforms.climate.value.z)
      drive(uniforms.seconds.value,sky.traffic,camera)
      walk(uniforms.seconds.value,sky.pedestrians,camera,sky.contactShadows)
      pass(uniforms.seconds.value,sky.aircraft,uniforms.night.value,uniforms.climate.value)
      probe.update(renderer)
    },
    quality(level:number){
      uniforms.detail.value=level
      shadowSize(key,[1024,2048,4096][level]!)
    },
    conditions(value:Conditions,instant=false){
      sky=conditions(value)
      const ms=Date.now()
      cycle.set(sky,ms,instant)
      updateWeather(ms)
      uniforms.cloudPrecision.value=sky.cloudPrecision/100
      uniforms.mountainPrecision.value=sky.mountainPrecision/100
      uniforms.riverPrecision.value=sky.riverPrecision/100
      uniforms.shoreWaves.value=sky.shoreWaves
      uniforms.puddleReflections.value=sky.reflections
      key.shadow.radius=sky.softShadows?1.8:.25
      uniforms.blueHour.value=sky.blue?1:0
      uniforms.airDepth.value=sky.air?1:0
      uniforms.linked.value=sky.linked?1:0
      probe.invalidate()
    },
    time(minutes:number){
      if(sky.seasons)uniforms.leaves.value.copy(foliage)
      else uniforms.leaves.value.setRGB(1,1,1)
      const state=light.time(sky.blue?1080:minutes)
      if(sky.linked){
        const shade=uniforms.climate.value.x
        state.power*=1-.94*shade
        state.skyLight.multiplyScalar(1-.44*shade)
        state.lamp=Math.max(state.lamp,shade*.78)
        uniforms.sunLight.value.copy(state.sunColor).multiplyScalar(state.power)
        state.night+=shade*.24*(1-state.night)
        uniforms.night.value=state.night
      }
      key.position.copy(key.target.position).addScaledVector(state.dir,178)
      key.shadow.needsUpdate=true
      return state
    },
    move(seconds:number,read:number){
      exterior.visible=read<1
      uniforms.seconds.value=seconds
      glass.z=seconds
      celebrate(seconds,uniforms.night.value,uniforms.climate.value.y,holiday && sky.festivals,midnight && sky.fireworks)
      sail(seconds,uniforms.night.value)
      revolve(seconds,uniforms.night.value)
    },
  }
}
