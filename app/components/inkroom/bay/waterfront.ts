import * as T from 'three'
import { conditions, supportedCloudShadowSize, type Conditions } from './conditions'
import { precipitation } from './precipitation'
import { fallingRain } from './rainfall'
import { weatherCycle, rainHistory, summerLowering } from './weather'
import { calendar, festivities } from './calendar'
import { bayDaylight } from './daylight'
import { plate, type Shore } from './shore'
import { atmosphere, cloudNoise, skyScattering } from './atmosphere'
import { cloudHistory } from './cloud-history'
import { cloudShadows } from './cloud-shadows'
import { cloudShape } from './cloud-shape'
import { stormShape } from './storm-shape'
import { cumulusShape, summerAtlas, type CloudBank } from './cumulus'
import { cloudDeck, valleyClouds, selectClouds } from './valley-clouds'
import { skyProbe } from './glazing'
import { district } from './district'
import { traffic } from './traffic'
import { promenade } from './promenade'
import { airTraffic } from './aircraft'
import { observationWheel } from './observation-wheel'
import { eyeY, eyeZ, surveyGLSL, surveyScale } from './survey'
import { river } from './river'
import { shadowSize, streetShadows } from './shadows'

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
    // A shallow fog layer gives the horizon the same colour as obscured hills.
    col=bayFog(col,32./max(.045,ray.y),night,climate.y);
    gl_FragColor=vec4(max(vec3(0.),col),1.);
    #include <colorspace_fragment>
  }`

export function waterfront(group:T.Group,shore:Shore) {
  const light=bayDaylight()
  const exterior=new T.Group()
  const drops=fallingRain(exterior,light.uniforms.night)
  const state={
    ...light.uniforms,
    ...drops.uniforms,
    leaves:{value:new T.Color(1,1,1)},
    streetRadius:{value:0},
    cloudPCSS:{value:false},
    objectPCSS:{value:false},shadowEye:{value:new T.Vector3()},
    windStrength:{value:0},streetSnow:{value:true},
    cloudPrecision:{value:1},mountainPrecision:{value:1},riverPrecision:{value:1},
    blueHour:{value:0},shoreWaves:{value:true},puddleReflections:{value:true},damp:{value:0},
    // Cloud cover, ground fog, wet surfaces and settled snow.
    convection:{value:new T.Vector3()},
    summerDrop:{value:summerLowering(0)},creamyClouds:{value:false},summerMap:{value:null as T.DataArrayTexture|null},
    cumulus:{value:0},cumulusField:{value:null as T.Data3DTexture|null},
    climate:{value:new T.Vector4()},airDepth:{value:1},linked:{value:1},rainfall:{value:0},
    offices:{value:plate(shore.day)},litOffices:{value:plate(shore.night)},
    bridge:{value:plate(shore.bridge)},lamps:{value:plate(shore.lamps)},detail:{value:1},
    weather:{value:cloudNoise()},stormField:{value:null as T.Data3DTexture|null},seconds:{value:0},
    cloudOffset:{value:new T.Vector2().random().multiplyScalar(32)},
  }
  const clouds={...state,valleyHeights:{value:null as T.DataTexture|null},shape:{value:cloudShape(state.weather.value)}}
  const shade=cloudShadows(clouds)
  const air=skyScattering(clouds)
  const uniforms={...clouds,...shade.uniforms,...air.uniforms}
  exterior.scale.setScalar(surveyScale)
  exterior.position.set(0,eyeY,eyeZ).multiplyScalar(1-surveyScale)
  group.add(exterior)
  const history=cloudHistory(uniforms)
  function prepareClouds(renderer:T.WebGLRenderer,camera:T.Camera){
    air.update(renderer)
    history.update(renderer,camera)
  }
  // Mirror cameras render recursively. Never change the shared weather
  // uniforms, since terrain and the temporal pass also consume them.
  const skyPrecision={value:1}
  const panel=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms:{...uniforms,...history.uniforms,cloudPrecision:skyPrecision},fragmentShader,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 world;
      void main(){
        world=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
  }))
  const skyMaterial=panel.material
  panel.onBeforeRender=(_renderer,_scene,camera)=>{
    history.select(camera)
    const budget=camera.userData.inkroomFloorReflection?.25:
      camera.userData.inkroomRiverReflection?uniforms.riverPrecision.value:1
    skyPrecision.value=Math.min(uniforms.cloudPrecision.value,budget)
  }
  panel.frustumCulled=false
  panel.renderOrder=2
  const precipitate=precipitation(exterior,uniforms.seconds,uniforms.night,uniforms.climate)
  let sky=conditions()
  let shadowLimit=16384
  const cycle=weatherCycle()
  const residue=rainHistory()
  const celebrate=festivities(exterior)
  let date='',holiday=false,midnight=false
  const foliage=new T.Color()
  let nextDrying=0
  // x = water remaining on the panes, y = rate of new impacts, z = time.
  const glass=new T.Vector3()
  function updateWeather(ms:number){
    const {cover,fog,rain,snow,wet,frost,glass:film,cumulus,convection,thunder}=cycle.sample(ms)
    if(cumulus>0 && !uniforms.cumulusField.value){
      const seed=Math.floor(state.cloudOffset.value.y*0x8000000)
      const banks:CloudBank[]=[]
      uniforms.cumulusField.value=cumulusShape(seed,banks)
      uniforms.summerMap.value=summerAtlas(uniforms.cumulusField.value,seed,banks)
    }
    uniforms.cumulus.value=cumulus
    uniforms.summerDrop.value=summerLowering(rain,sky.rainLowClouds)
    if(convection>0 && !uniforms.stormField.value){
      uniforms.stormField.value=stormShape(Math.floor(state.cloudOffset.value.x*0x8000000))
    }
    uniforms.convection.value.set(convection,thunder,0)
    selectClouds(skyMaterial,uniforms)
    const {water,damp}=residue(ms,rain,sky.autoWeather,wet,sky.weatherMemory)
    nextDrying=water>0?ms+(rain>0?1000:150):damp>0?ms+60000:Infinity
    if(cycle.settling(ms))nextDrying=Math.min(nextDrying,ms+250)
    const streetFrost=sky.streetSnow?frost:0
    uniforms.climate.value.set(cover,fog,water*(1-streetFrost),frost)
    uniforms.damp.value=damp*(1-streetFrost)
    uniforms.rainfall.value=rain
    uniforms.windStrength.value=sky.treeWind ? .22+.58*rain+.24*snow+.45*thunder : 0
    uniforms.streetSnow.value=sky.streetSnow
    precipitate(rain,snow)
    glass.x=sky.windowDrops?film:0
    glass.y=rain
  }
  const probe=skyProbe(uniforms,fragmentShader)
  panel.userData.disposeRoom=()=>{
    probe.dispose()
    air.dispose()
    shade.dispose()
    history.dispose()
    uniforms.shape.value.dispose()
    uniforms.stormField.value?.dispose()
    uniforms.cumulusField.value?.dispose()
    uniforms.summerMap.value?.dispose()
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
  const keyDirection=new T.Vector3()
  key.castShadow=true
  // All outdoor maps are sampled explicitly by streetSunlight.
  key.shadow.intensity=0
  key.target.position.set(0,0,-141)
  const radius=121*surveyScale
  Object.assign(key.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:356*surveyScale})
  key.shadow.bias=-.00012
  key.shadow.normalBias=.023*surveyScale
  key.shadow.autoUpdate=false
  key.shadow.camera.updateProjectionMatrix()
  exterior.add(key,key.target)
  const streets=streetShadows(exterior,uniforms.sunDir.value,uniforms.streetRadius)
  return {
    glass,
    walkFloor:mountain.walkFloor,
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
      const changing=cycle.active
      updateWeather(ms)
      // Drying changes material uniforms only, not the sun or shadow maps.
      return changing?'light':'surface'
    },
    radiance:uniforms.litOffices.value,
    prepareClouds,
    invalidate(){
      air.invalidate()
      shade.invalidate()
      probe.invalidate()
      history.invalidate()
      streets.invalidate()
      key.shadow.needsUpdate=true
    },
    prepare(renderer:T.WebGLRenderer,camera:T.Camera){
      camera.getWorldPosition(uniforms.shadowEye.value)
      drops.update(uniforms.seconds.value,camera,uniforms.rainfall.value,uniforms.climate.value.z)
      if(!sky.classicTrees)mountain.prepareTrees(camera,sky.contactShadows)
      drive(uniforms.seconds.value,sky.traffic,camera)
      walk(uniforms.seconds.value,sky.pedestrians,camera,sky.contactShadows)
      pass(uniforms.seconds.value,sky.aircraft,uniforms.night.value,uniforms.climate.value)
      prepareClouds(renderer,camera)
      shade.update(renderer,sky.cloudShadows,supportedCloudShadowSize(sky.cloudShadowSize,shadowLimit),sky.cloudShadowRate)
      probe.update(renderer)
      streets.update(renderer,camera)
      if(key.shadow.needsUpdate)renderer.shadowMap.needsUpdate=true
    },
    quality(level:number){
      uniforms.detail.value=level
    },
    shadows(size:number,limit=16384){
      shadowLimit=limit
      shadowSize(key,size)
      streets.resize(size,limit)
    },
    conditions(value:Conditions,instant=false){
      if(sky.classicTrees!==value.classicTrees){
        mountain.treeStyle(value.classicTrees)
        key.shadow.needsUpdate=true
        streets.invalidate()
      }
      sky=conditions(value)
      const ms=Date.now()
      cycle.set(sky,ms,instant)
      updateWeather(ms)
      uniforms.cloudPrecision.value=sky.cloudPrecision/100
      uniforms.mountainPrecision.value=sky.mountainPrecision/100
      uniforms.riverPrecision.value=sky.riverPrecision/100
      uniforms.shoreWaves.value=sky.shoreWaves
      uniforms.puddleReflections.value=sky.reflections
      key.shadow.radius=sky.softShadows?1.8:0
      streets.soften(sky.softShadows)
      streets.distance(sky.shadowDistance)
      uniforms.cloudPCSS.value=sky.cloudPCSS
      uniforms.objectPCSS.value=sky.objectPCSS
      shade.invalidate()
      uniforms.creamyClouds.value=sky.creamyClouds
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
      if(!keyDirection.equals(state.dir)){
        keyDirection.copy(state.dir)
        key.position.copy(key.target.position).addScaledVector(state.dir,178)
        key.shadow.needsUpdate=true
      }
      return state
    },
    move(seconds:number,read:number){
      exterior.visible=read<1
      uniforms.seconds.value=seconds
      // Soft, local sheet lightning. Reduced motion holds seconds at zero.
      const cell=uniforms.convection.value
      const phase=seconds%17
      cell.z=cell.y*(Math.exp(-((phase-5.4)**2)/.078)+.62*Math.exp(-((phase-14.1)**2)/.16))
      glass.z=seconds
      celebrate(seconds,uniforms.night.value,uniforms.climate.value.y,holiday && sky.festivals,midnight && sky.fireworks)
      sail(seconds,uniforms.night.value)
      revolve(seconds,uniforms.night.value)
    },
  }
}
