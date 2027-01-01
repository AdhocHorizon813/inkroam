import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { createJiti } from 'jiti'
import * as T from 'three'
import { conditions, intensities, visibilities, precisionLabels, precisions, toggleEffect, shadowResolution, shadowSizes, cloudShadowSizes, supportedCloudShadowSize } from '../app/components/inkroom/bay/conditions.ts'
import { weatherAt, weatherCycle, rainHistory, summerLowering } from '../app/components/inkroom/bay/weather.ts'
import { jacketStyle, publicShelf, shelfLayout } from '../app/components/inkroom/bay/catalogue.ts'

const entries = [
  { path: '/posts/story' },
  { path: '/notes/course/lesson' },
  { path: '/notes/course/private', encryptedDocument: 'hidden' },
  { path: '/archive' },
]
assert.deepEqual(publicShelf(entries), entries.slice(0, 2))
assert.equal(jacketStyle({path:'/notes/algebra/a',title:'矩阵'}),'geometry')
assert.equal(jacketStyle({path:'/posts/story',title:'平行宇宙'}),'stars')
assert.equal(jacketStyle({path:'/posts/diary',title:'夏天'}),'hills')
for (const [w,h,slots] of [[1280,720,12],[390,820,6],[844,390,12],[320,568,6]]) {
  const layout = shelfLayout(w,h)
  assert.equal(layout.slots,slots)
  assert.ok(layout.slots * layout.pitch * layout.scale < w)
  assert.ok(.92 * layout.scale < h - 120)
}

assert.equal(conditions().autoWeather, false)
assert.equal(conditions().windowDrops, true)
assert.equal(conditions({shadowSize:1234}).shadowSize,0)
assert.equal(conditions({shadowSize:17408}).shadowSize,0)
assert.equal(conditions({shadowDistance:-5}).shadowDistance,80)
assert.equal(conditions({shadowDistance:300}).shadowDistance,300)
assert.equal(conditions().cloudShadows,false)
assert.equal(conditions().cloudPCSS,false)
assert.equal(conditions().objectPCSS,false)
for(const cloudPCSS of [true,false])for(const objectPCSS of [true,false]){
  const filters=conditions(JSON.parse(JSON.stringify({cloudPCSS,objectPCSS,softShadows:false})))
  assert.equal(filters.cloudPCSS,cloudPCSS)
  assert.equal(filters.objectPCSS,objectPCSS)
  assert.equal(filters.softShadows,false)
}
const cloudFilter=conditions({cloudPCSS:true,cloudShadows:true,softShadows:false})
cloudFilter.cloudShadows=false
assert.deepEqual(conditions(JSON.parse(JSON.stringify(cloudFilter))),cloudFilter)
assert.equal(conditions().cloudShadowSize,0)
assert.equal(conditions().cloudShadowRate,'auto')
assert.equal(conditions({cloudShadowRate:0}).cloudShadowRate,'auto')
for(const cloudShadowRate of ['auto',1,24,120,'frame']){
  const saved=JSON.parse(JSON.stringify(conditions({cloudShadowRate})))
  assert.equal(conditions(saved).cloudShadowRate,cloudShadowRate)
}
assert.equal(conditions({cloudShadowSize:999}).cloudShadowSize,0)
assert.equal(supportedCloudShadowSize(16384,8192),8192)
assert.equal(supportedCloudShadowSize(16384,10240),8192)
assert.equal(supportedCloudShadowSize(0,4096),0)
for(const size of cloudShadowSizes)assert.equal(conditions({cloudShadowSize:size}).cloudShadowSize,size)
assert.equal(conditions(JSON.parse(JSON.stringify(conditions({cloudShadowSize:1024})))).cloudShadowSize,1024)
assert.equal(conditions(JSON.parse(JSON.stringify(conditions({cloudShadows:true})))).cloudShadows,true)
for(const key of ['treeWind','lensDrops','streetSnow']){
  assert.equal(conditions()[key],true)
  assert.equal(conditions({[key]:false})[key],false)
}
assert.deepEqual(shadowSizes,Array.from({length:17},(_,k)=>k*1024))
for(const shadowSize of shadowSizes){
  const state=conditions({shadowSize})
  assert.equal(conditions(JSON.parse(JSON.stringify(state))).shadowSize,shadowSize)
  for(const level of [0,1,2]){
    assert.equal(shadowResolution(shadowSize,level,true,16384),shadowSize||1024*2**level)
    assert.equal(shadowResolution(shadowSize,level,false,16384),shadowSize||512*2**level)
  }
}
assert.equal(shadowResolution(8192,2,true,4096),4096)
assert.equal(shadowResolution(16384,1,true,8192),8192)
const saved = conditions({ autoWeather: true, windowDrops: false, rain: true, pedestrians:false, aircraft:false, shoreWaves:false, steam:false })
assert.ok(!saved.pedestrians && !saved.aircraft && !saved.shoreWaves && !saved.steam)
assert.deepEqual(conditions(JSON.parse(JSON.stringify(saved))), saved)

// The same real-world instant has the same weather after reopening the room.
const winter = Date.UTC(2026, 11, 18)
const summer = Date.UTC(2026, 6, 18)
const fair = conditions({cumulus:true})
assert.equal(fair.rainLowClouds,false)
assert.equal(summerLowering(1,fair.rainLowClouds),summerLowering(0))
toggleEffect(fair,'rainLowClouds')
assert.ok(fair.rainLowClouds && fair.cumulus && !fair.rain)
assert.ok(conditions({autoWeather:true,rainLowClouds:true}).rainLowClouds)
assert.equal(fair.creamyClouds,false)
toggleEffect(fair,'creamyClouds')
assert.ok(fair.creamyClouds && fair.cumulus)
assert.deepEqual(conditions(JSON.parse(JSON.stringify(fair))),fair)
assert.ok(conditions({autoWeather:true,creamyClouds:true}).creamyClouds)
for(const effect of ['cumulonimbus','thunderhead','snow','clearingSnow']){
  toggleEffect(fair,effect)
  assert.equal(fair.cumulus,false)
  toggleEffect(fair,'cumulus')
  assert.equal(fair[effect],false)
}
const fronts = Array.from({length:24},(_,slot)=>summer+slot*600000)
const sunnyFront = fronts.find(ms=>{
  const {cumulus,rain,convection}=weatherAt(ms+200000).frame
  return cumulus===1 && rain===0 && convection===0
})
assert.ok(sunnyFront)
assert.equal(weatherAt(sunnyFront).frame.cumulus,0)
assert.equal(weatherAt(sunnyFront+599999).frame.cumulus,0)
for(let t=0;t<600000;t+=5000){
  const frame=weatherAt(sunnyFront+t).frame
  assert.equal(frame.rain+frame.thunder+frame.convection,0)
}
const growing=fronts.find(ms=>weatherAt(ms+200000).frame.thunder>0)
assert.ok(growing)
const early=weatherAt(growing+60000).frame
assert.ok(early.cumulus>0 && early.convection>0 && early.convection<1)
const shower=weatherAt(growing+200000).frame
assert.ok(shower.cumulus===1 && shower.rain>0)
assert.ok(summerLowering(0)>0 && summerLowering(1,true)<1)
for(let i=1;i<intensities.length;i++)
  assert.ok(summerLowering(intensities[i].rate,true)>summerLowering(intensities[i-1].rate,true))
const seen = new Set()
for (let slot = 0; slot < 24; slot++) {
  const start = winter + slot * 600000
  assert.deepEqual(weatherAt(start), weatherAt(start + 599999))
  for (let delta = 0; delta < 600000; delta += 5000) {
    const { frame, label } = weatherAt(start + delta)
    for (const value of Object.values(frame)) assert.ok(value >= 0 && value <= 1)
    assert.equal(frame.rain * frame.snow, 0)
    assert.equal(weatherAt(summer + slot * 600000 + delta).frame.snow, 0)
    if (!frame.rain && frame.glass && frame.wet) seen.add('残留水珠')
    seen.add(label)
  }
}
for (const label of ['晴天', '雾天', '阵雨', '飘雪', '雨后初晴', '雪后初晴', '残留水珠']) {
  assert.ok(seen.has(label), label)
}
const cycle = weatherCycle()
const winterCycle=weatherCycle()
winterCycle.set(conditions({snow:true}),0,true)
const initialSnow=winterCycle.sample(0).frost
const fullSnow=winterCycle.sample(45000).frost
assert.ok(fullSnow>initialSnow && initialSnow>0)
winterCycle.set(conditions({clearingSnow:true}),45000,true)
assert.equal(winterCycle.sample(45000).frost,fullSnow)
assert.ok(winterCycle.sample(225000).frost<fullSnow)
assert.ok(winterCycle.sample(225000).wet>0)
assert.equal(winterCycle.sample(405000).frost,0)
cycle.set(conditions(), 0)
cycle.set(conditions({ rain: true }), 1000)
assert.equal(cycle.sample(2600).rain, conditions().rainIntensity/2)
cycle.set(conditions({ rain: true, windowDrops: false }), 2600)
assert.equal(cycle.sample(4200).rain, conditions().rainIntensity)
assert.equal(cycle.active, false)
cycle.set(saved, winter)
assert.deepEqual(cycle.sample(winter + 3200), weatherAt(winter + 3200).frame)
cycle.set({ ...saved, autoWeather: false }, winter + 4000)
assert.equal(cycle.sample(winter + 7200).rain, saved.rainIntensity)
assert.equal(cycle.active, false)
cycle.set(fair,winter+8000)
assert.equal(cycle.sample(winter+9600).cumulus,.5)
assert.equal(cycle.sample(winter+11200).cumulus,1)

assert.deepEqual(intensities.map(i=>i.label),['微小','小','中','大','暴','大暴'])
assert.deepEqual(conditions({rainIntensity:-1,snowIntensity:3,visibility:0}),conditions())
for(const kind of ['rain','snow']){
  let lastRate=0
  for(const {rate} of intensities){
    const manual=conditions({[kind]:true,[kind+'Intensity']:rate,fog:true,visibility:500})
    assert.deepEqual(conditions(JSON.parse(JSON.stringify(manual))),manual)
    cycle.set(manual,0,true)
    assert.equal(cycle.sample(0)[kind],rate)
    assert.ok(rate>lastRate)
    lastRate=rate
  }
}
for(const visibility of visibilities){
  cycle.set(conditions({fog:true,visibility}),0)
  assert.ok(Math.abs(Math.exp(-cycle.sample(3200).fog*visibility/10)-.05)<.001)
}

assert.deepEqual(precisions, [25, 50, 75, 100])
assert.equal(conditions({ cloudPrecision: 25 }).contactShadows, true)
assert.equal(conditions().traffic, true)
assert.equal(conditions(JSON.parse(JSON.stringify(conditions({traffic:false})))).traffic, false)
const withoutContact = conditions({ contactShadows: false })
toggleEffect(withoutContact, 'rain')
assert.equal(conditions(JSON.parse(JSON.stringify(withoutContact))).contactShadows, false)
assert.equal(conditions({ cloudPrecision: 50 }).mountainPrecision, 50)
for (const key of Object.keys(precisionLabels)) {
  for (const value of [undefined, null, '25', 0, 10, 120, NaN]) {
    assert.equal(conditions({ [key]: value })[key], 100)
  }
  for (const value of precisions) {
    const state = { ...conditions(), [key]: value }
    assert.deepEqual(conditions(JSON.parse(JSON.stringify(state))), state)
  }
}
for (const cloudPrecision of precisions) {
  const state = conditions({ cloudPrecision, mountainPrecision: 25, riverPrecision: 75 })
  assert.ok(state.air && state.linked)
  toggleEffect(state, 'fog')
  toggleEffect(state, 'blue')
  const exclusive = ['rain', 'snow', 'clearingRain', 'clearingSnow']
  for (const effect of exclusive) {
    toggleEffect(state, effect)
    assert.deepEqual(exclusive.filter(key => state[key]), [effect])
    assert.ok(state.fog && state.blue)
  }
  toggleEffect(state, 'cloudy')
  assert.ok(state.cloudy && !state.clearingSnow)
  toggleEffect(state, 'air')
  toggleEffect(state, 'linked')
  assert.equal(state.cloudPrecision, cloudPrecision)
  assert.deepEqual(conditions(JSON.parse(JSON.stringify(state))), state)
}

// The browser consumes the compressed Blender survey in eight-int16 records.
const data = inflateSync(readFileSync(new URL('../app/components/inkroom/bay/district.bin', import.meta.url)))
assert.equal(data.length % 16, 0)
const materials = new Set()
let buildings = 0, openFace = false, faces = 0
for (let i = 0; i < data.length; i += 16) {
  materials.add(data[i + 1])
  const kind = data[i]
  if (kind === 5) {
    assert.ok(!openFace && (!buildings || faces > 0), 'Incomplete Blender model')
    buildings++
    faces = 0
  } else if (kind === 6) {
    const flag = data.readInt16LE(i + 14)
    assert.ok(buildings && (openFace ? flag === 0 || flag === -1 : flag === 1), 'Invalid local face pair')
    openFace = !openFace
    if (!openFace) faces++
  }
}
assert.ok(!openFace && faces > 0)
assert.equal(buildings, 7, 'Missing Skydive buildings')
for (const id of [40, 41, 42]) assert.ok(materials.has(id), 'Missing glass material ' + id)

const loader = createJiti(import.meta.url)
const {streetShadows}=await loader.import('../app/components/inkroom/bay/shadows.ts')
const closeGroup=new T.Group(),streetRadius={value:0}
const streetMap=streetShadows(closeGroup,new T.Vector3(0,1,1).normalize(),streetRadius)
streetMap.resize(4096)
const closeShadow=closeGroup.children[0].shadow
const oldBias=closeShadow.normalBias
const streetLayers=closeGroup.children.filter(light=>light.isDirectionalLight)
streetMap.soften(false)
assert.ok(streetLayers.every(light=>light.shadow.radius===0 && light.shadow.intensity===0))
streetMap.soften(true)
assert.ok(streetLayers.every(light=>light.shadow.radius>0))
for(const [distance,count] of [[20,1],[80,2],[300,3],[30,2],[20,1]]){
  streetMap.distance(distance)
  assert.equal(streetRadius.value,distance/10)
  assert.equal(streetLayers.filter(light=>light.visible).length,count)
  assert.equal(closeShadow.camera.right,3.2*24)
  assert.equal(closeShadow.normalBias,oldBias)
}
streetMap.distance(300)
assert.deepEqual(streetLayers.map(light=>light.shadow.mapSize.width),[2048,4096,8192])
streetMap.resize(4096,4096)
assert.deepEqual(streetLayers.map(light=>light.shadow.mapSize.width),[2048,4096,4096])
assert.equal(closeShadow.camera.left,-closeShadow.camera.right)
assert.equal(closeShadow.mapSize.width,2048)
assert.equal(closeShadow.needsUpdate,true)
// A floor crossing the near plane only reads the lower half of the
// mirror, plus blur padding. Looking up should reject it altogether.
const { reflectionBand } = await loader.import('../app/components/inkroom/bay/reflection-band.ts')
const mirrorPlane=new T.Mesh(new T.PlaneGeometry(30,60))
mirrorPlane.rotation.x=-Math.PI/2
mirrorPlane.updateMatrixWorld()
const mirrorEye=new T.PerspectiveCamera(60,2,.1,1000)
mirrorEye.position.y=2
mirrorEye.updateMatrixWorld()
const mirrorTarget=new T.WebGLRenderTarget(1000,500)
const band=reflectionBand(mirrorPlane,mirrorTarget)
assert.ok(band(mirrorEye,.18))
assert.ok(mirrorTarget.scissorTest && mirrorTarget.scissor.y===0)
assert.ok(mirrorTarget.scissor.w>300 && mirrorTarget.scissor.w<350)
mirrorEye.rotation.x=1
mirrorEye.updateMatrixWorld()
assert.equal(band(mirrorEye,.18),false)
mirrorTarget.dispose()
mirrorPlane.geometry.dispose()

// The water plane extends beneath the far promenade. A view inland can
// contain the buried overlap without seeing any part of the river.
const {riverVisibility}=await loader.import('../app/components/inkroom/bay/river.ts')
const seesRiver=riverVisibility()
const cityEye=new T.PerspectiveCamera(54,1.88,.2,42000)
const surveyMatrix=new T.Matrix4().makeScale(24,24,24).setPosition(0,-48,-874)
function fromQuay(yaw,x=3.7,y=-4.65,z=-158.6){
  cityEye.position.set(x,y,z).applyMatrix4(surveyMatrix)
  cityEye.rotation.set(.045,yaw,0,'YXZ')
  cityEye.updateMatrixWorld()
  return seesRiver(cityEye,surveyMatrix)
}
assert.equal(fromQuay(0),false)
assert.equal(fromQuay(.18),false)
assert.equal(fromQuay(Math.PI),true)
assert.equal(fromQuay(1.2),true,'A corner of the view points across the water')
assert.equal(fromQuay(0,239),true,'Keep the uncovered ends beyond the city')
assert.equal(fromQuay(0,0,-5.2),true,'Free cameras below the apron still see the water')
assert.equal(fromQuay(0,0,2,-120),true,'Bridge views retain the reflection')
mirrorPlane.material.dispose()

// Check the packed texture as sampled by massHeight(), including its
// vertical end points and the periodic boundary in both wind directions.
const { cloudNoise } = await loader.import('../app/components/inkroom/bay/atmosphere.ts')
const { cloudShape } = await loader.import('../app/components/inkroom/bay/cloud-shape.ts')
const weather = cloudNoise(124)
const shape = cloudShape(weather)
assert.equal(shape.format, T.RGFormat)
assert.equal(shape.wrapS, T.RepeatWrapping)
assert.equal(shape.wrapT, T.RepeatWrapping)
assert.equal(shape.wrapR, T.ClampToEdgeWrapping)
assert.equal(shape.minFilter, T.LinearFilter)
assert.equal(shape.magFilter, T.LinearFilter)
const {width, height, depth, data: volume} = shape.image
assert.equal(volume.byteLength, width * height * depth * 2)
assert.ok(volume.byteLength <= 2 * 1024 * 1024)
const stride = width * height * 2
let dense = 0, empty = 0
for (let i = 0; i < stride; i += 2) {
  assert.equal(volume[i + 1], 0)
  assert.equal(volume[i + 1 + (depth - 1) * stride], 255)
  for (let j = i + stride; j < volume.length; j += stride) {
    assert.ok(volume[j + 1] >= volume[j + 1 - stride])
    if (volume[j] > 175) dense++
    if (volume[j] < 85) empty++
  }
}
assert.ok(dense > 1000 && empty > 1000)
assert.deepEqual(cloudShape(weather).image.data, volume)
console.log('PASS: InkRoom cloud volume, coverage, vertical profile and texture sampling.')

const { stormShape } = await loader.import('../app/components/inkroom/bay/storm-shape.ts')
const storm = stormShape(124)
const { width: sx, height: sy, depth: sz, data: field } = storm.image
assert.equal(storm.format, T.RGBAFormat)
assert.equal(field.byteLength, 1152 * 1024)
assert.deepEqual(stormShape(124).image.data, field)
assert.notDeepEqual(stormShape(125).image.data, field)
let sheltered = 0
for (let z=0; z<sz; z++) for (let x=0; x<sx; x++) {
  let above = 255
  for (let y=sy-1; y>=0; y--) {
    const i = 4*((z*sy+y)*sx+x)
    assert.ok(field[i]>=field[i+2] && field[i+1]<=field[i+3])
    if (!x || !z || x===sx-1 || z===sz-1) assert.ok(field[i]<66, 'Storm touches lateral boundary')
    assert.ok(field[i+1] <= above, 'Skylight should diminish under the canopy')
    above = field[i+1]
    if (field[i]>160 && above<80) sheltered++
  }
}
assert.ok(sheltered>1000)
storm.dispose()
console.log('PASS: InkRoom storm relief, seeded variation and skylight.')

const { cumulusShape, summerAtlas } = await loader.import('../app/components/inkroom/bay/cumulus.ts')
const banks=[]
const fairTile = cumulusShape(124,banks)
const atlas=summerAtlas(fairTile,124,banks)
const relief=fairTile.image.data, map=atlas.image.data
assert.equal(atlas.image.depth,8)
const columns=atlas.image.width*atlas.image.height
const highest=new Int16Array(columns).fill(-1)
for(let i=0;i<relief.length;i+=2){
  if(relief[i]>=87)highest[(i/2)%columns]=Math.floor(i/(2*columns))
}
let overflight=0
for(let layer=0;layer<atlas.image.depth;layer++){
  const first=Math.max(0,layer*fairTile.image.depth/atlas.image.depth-1)
  for(let i=0;i<columns;i++){
    const j=4*(columns*layer+i)
    if(highest[i]>=first)assert.equal(map[j],0,'Clearance must include the interpolation neighbour')
    if(layer)assert.ok(map[j]>=map[j-4*columns])
    if(highest[i]>=0 && map[j]>8)overflight++
  }
}
assert.ok(overflight>0,'Rising rays can skip space above low banks')
atlas.dispose()
assert.equal(fairTile.wrapS,T.RepeatWrapping)
assert.equal(fairTile.wrapT,T.RepeatWrapping)
assert.equal(fairTile.wrapR,T.ClampToEdgeWrapping)
assert.equal(fairTile.image.data.byteLength, 192*192*32*2)
const fairData = fairTile.image.data
const occupied = slice => fairData.subarray(slice*192*192*2,(slice+1)*192*192*2)
  .filter((d,i)=>i%2===0 && d>128).length
assert.ok(occupied(3)>occupied(12) && occupied(12)>0)
assert.equal(occupied(31),0)
fairTile.dispose()
console.log('PASS: InkRoom fair-weather cumulus, development and cloud presets.')

// Exercise history lifetime and invalidation with the production pass and
// a renderer spy. Browser rendering is covered by bench-inkroom-clouds.
const { cloudHistory } = await loader.import('../app/components/inkroom/bay/cloud-history.ts')
const { bayDaylight } = await loader.import('../app/components/inkroom/bay/daylight.ts')
const daylight = bayDaylight()
daylight.time(750)
const skyState = {
  ...daylight.uniforms, summerDrop:{value:summerLowering(0)}, creamyClouds:{value:false}, cumulus: {value: 0}, convection: {value: new T.Vector3()}, airDepth: {value: 1}, climate: {value: new T.Vector4()},
  detail: {value: 0}, cloudPrecision: {value: .25}, seconds: {value: 20},
}
const history = cloudHistory(skyState)
const {selectClouds}=await loader.import('../app/components/inkroom/bay/valley-clouds.ts')
const cloudProgram=new T.ShaderMaterial()
selectClouds(cloudProgram,skyState)
const calmVersion=cloudProgram.version
for(const amount of [.01,.5,1,.99,0]){
  skyState.cumulus.value=amount
  selectClouds(cloudProgram,skyState)
  assert.equal(cloudProgram.version,calmVersion,'Summer transitions reuse the active program')
}
skyState.convection.value.x=1
selectClouds(cloudProgram,skyState)
assert.equal(cloudProgram.defines.NO_STORM,false)
assert.equal(cloudProgram.defines.NO_SUMMER,true)
skyState.convection.value.x=0
cloudProgram.dispose()
const mainEye = new T.PerspectiveCamera(48, 2, .2, 42000)
const screen = new T.Vector2(800, 400)
const savedTarget = new T.WebGLRenderTarget()
let bound = savedTarget
const {skyScattering}=await loader.import('../app/components/inkroom/bay/atmosphere.ts')
const air=skyScattering(skyState)
let tables=0, floatTarget=false
const airRenderer={
  extensions:{has(){return floatTarget}},
  getRenderTarget(){return bound},
  setRenderTarget(target){bound=target},
  render(){tables++},
}
air.update(airRenderer)
assert.equal(air.uniforms.useAirTable.value,false)
floatTarget=true
air.update(airRenderer)
air.update(airRenderer)
assert.equal(tables,1,'Multiple views reuse the same atmosphere')
assert.equal(bound,savedTarget)
daylight.time(820)
air.update(airRenderer)
assert.equal(tables,2)
skyState.detail.value=2
air.update(airRenderer)
assert.equal(tables,3)
air.invalidate()
assert.equal(air.uniforms.airTable.value,null)
air.update(airRenderer)
assert.equal(tables,4)
air.dispose()
skyState.detail.value=0
daylight.time(750)
const {cloudShadows}=await loader.import('../app/components/inkroom/bay/cloud-shadows.ts')
const projected=cloudShadows(skyState)
let projections=0
const projector={
  getRenderTarget(){return bound},
  setRenderTarget(target){bound=target},
  render(){projections++},
}
projected.update(projector,false)
assert.equal(projections,0)
projected.update(projector,true)
projected.update(projector,true)
assert.equal(projections,1,'Main and mirror views share the cloud shadow map')
assert.equal(projected.uniforms.cloudTransmission.value.image.width,256)
assert.ok(projected.uniforms.cloudTransmission.value.generateMipmaps)
assert.equal(projected.uniforms.cloudTransmission.value.minFilter,T.LinearMipmapLinearFilter)
assert.equal(bound,savedTarget)
const slope=projected.uniforms.cloudSlope.value
assert.ok(slope.z>0)
assert.equal(slope.x,skyState.solar.value.x/skyState.solar.value.y)
skyState.seconds.value+=.2
projected.update(projector,true)
assert.equal(projections,2)
daylight.time(0)
projected.update(projector,true)
assert.equal(projections,2)
assert.equal(slope.z,0)
assert.equal(projected.uniforms.cloudTransmission.value,null)
daylight.time(750)
skyState.seconds.value=20
// Renderer spy only. No large GPU allocation in the source suite.
for(const size of [3072,4096,6144,8192,12288,16384]){
  projected.update(projector,true,size)
  assert.equal(projected.uniforms.cloudTransmission.value.image.width,size)
}
projected.update(projector,true,1024)
assert.equal(projected.uniforms.cloudTransmission.value.image.width,1024)
skyState.detail.value=2
projected.update(projector,true,1024)
assert.equal(projected.uniforms.cloudTransmission.value.image.width,1024)
projected.update(projector,true,0)
assert.equal(projected.uniforms.cloudTransmission.value.image.width,512)
skyState.detail.value=1
projected.update(projector,true,0)
assert.equal(projected.uniforms.cloudTransmission.value.image.width,384)
const beforeRate=projections
function projectAt(ms,rate=24){
  skyState.seconds.value=20+ms/1000
  projected.update(projector,true,0,rate,ms)
}
for(let frame=0;frame<60;frame++)projectAt(frame*1000/60)
assert.equal(projections-beforeRate,24,'24 FPS on a 60 FPS scene without cumulative drift')
projectAt(5000)
projectAt(5010)
assert.equal(projections-beforeRate,25,'No catch-up burst after a pause')
projectAt(5020,'frame')
projectAt(5030,'frame')
projectAt(5030,'frame')
assert.equal(projections-beforeRate,27,'Per-frame maps are shared across views')
projectAt(5040,1)
projectAt(5990,1)
assert.equal(projections-beforeRate,28)
projected.invalidate()
projectAt(5990,1)
assert.equal(projections-beforeRate,29,'Invalidation overrides the refresh interval')
skyState.seconds.value=20
skyState.detail.value=0
projected.update(projector,false)
assert.equal(projected.uniforms.cloudTransmission.value,null)
projected.dispose()
const passes = []
const renderer = {
  getDrawingBufferSize(size) { return size.copy(screen) },
  getRenderTarget() { return bound },
  setRenderTarget(target) { bound = target },
  render(quad) {
    const { previousCloud, previousDepth, elapsed } = quad.material.uniforms
    assert.equal(bound.textures[1].format,T.RedFormat)
    assert.equal(!!previousCloud.value,!!previousDepth.value)
    assert.notEqual(previousDepth.value,bound.textures[1])
    assert.notEqual(previousCloud.value, bound.texture)
    passes.push({ source: previousCloud.value, target: bound.texture, dt: elapsed.value })
  },
}
function nextCloudFrame(dt=.025) {
  skyState.seconds.value += dt
  history.update(renderer, mainEye)
  assert.equal(bound, savedTarget)
  history.select(mainEye)
  return passes.at(-1)
}
const first = nextCloudFrame()
assert.equal(first.source, null)
assert.equal(first.target.image.width, 400)
assert.ok(history.uniforms.useCloudBuffer.value)
history.select(mainEye.clone())
assert.equal(history.uniforms.useCloudBuffer.value, false)
mainEye.rotation.y += .01
const second = nextCloudFrame()
assert.equal(second.source, first.target)
assert.ok(second.dt > 0)
nextCloudFrame(0)
assert.equal(passes.length, 2)
assert.equal(nextCloudFrame().target, first.target)
skyState.creamyClouds.value=true
assert.equal(nextCloudFrame(0).source,null)
assert.ok(nextCloudFrame().source)
mainEye.rotation.y += .7
assert.equal(nextCloudFrame().source, null)
mainEye.position.x += 200
assert.equal(nextCloudFrame().source, null)
screen.x = 900
assert.equal(nextCloudFrame().source, null)
assert.equal(nextCloudFrame(.3).source, null)
skyState.climate.value.x = .8
assert.equal(nextCloudFrame().source, null)
daylight.time(1270)
assert.equal(nextCloudFrame().source, null)
skyState.cloudPrecision.value = .5
assert.equal(nextCloudFrame().source, null)
skyState.detail.value = 2
skyState.cloudPrecision.value = 1
nextCloudFrame()
assert.equal(history.uniforms.useCloudBuffer.value, false)
assert.equal(history.uniforms.cloudBuffer.value, null)
skyState.detail.value = 1
assert.equal(nextCloudFrame().source, null)
skyState.cumulus.value = 1
assert.equal(nextCloudFrame(0).source, null)
assert.ok(nextCloudFrame().source)
skyState.summerDrop.value=summerLowering(1,true)
assert.equal(nextCloudFrame().source,null)
skyState.cumulus.value = 0
assert.equal(nextCloudFrame().source, null)
skyState.convection.value.set(1,1,0)
assert.equal(nextCloudFrame().source, null)
skyState.convection.value.z = .9
assert.ok(nextCloudFrame().source, 'Local lightning should preserve history outside the cell')
skyState.convection.value.z = 0
assert.ok(nextCloudFrame().source)
history.dispose()
savedTarget.dispose()
console.log('PASS: InkRoom cloud reprojection, camera cuts, reflections and quality changes.')

const { retention, catchments } = await loader.import('../app/components/inkroom/bay/puddles.ts')
// A low outlet between the basin and the drain sets the spill level.
const basin = new Uint8Array(49).fill(18)
basin[0]=0
basin[8]=4
basin[16]=10
basin[24]=3
basin[25]=7
const water=retention(basin,7,[0])
assert.equal(water[24],7)
assert.equal(water[25],3)
assert.equal(water[16],0)
assert.equal(water[0],0)
assert.ok(retention(basin,7,[0,24]).every(n=>n===0))
const seam=new Uint8Array(25).fill(23)
seam[0]=0;seam[24]=6
assert.equal(retention(seam,5,[0])[24],0,'Drain across a corner of the repeating relief')
const patch=catchments()
assert.deepEqual(patch,catchments(),'Puddles must stay fixed between scene loads')
const covered=patch.filter(v=>v>4).length/patch.length
assert.ok(covered>.12 && covered<.42)
for(const memory of [true,false]){
  for(const {rate} of intensities){
    const history=rainHistory(),front=weatherCycle()
    front.set(conditions({rain:true,rainIntensity:rate}),winter)
    const waterAt=seconds=>{
      const t=winter+seconds*1000
      const {rain,wet}=front.sample(t)
      return history(t,rain,false,wet,memory)
    }
    const full=waterAt(0).water
    front.set(conditions(),winter)
    const end=waterAt(3.2).water
    assert.ok(end<full && end>full-.02,'The sky clears faster than the water drains')
    let previous=end
    for(const seconds of [15,30,60,90,120,150,180,210,240]){
      const current=waterAt(seconds).water
      assert.ok(previous===0?current===0:current<previous,'No plateau after rain')
      previous=current
    }
    assert.equal(previous,0)
    assert.equal(waterAt(6*3600).damp>0,memory)
    assert.equal(waterAt(19*3600).damp,0)
  }
}
const clearing=weatherCycle()
clearing.set(conditions({clearingRain:true}),winter)
assert.equal(clearing.sample(winter).wet,.84)
clearing.set(conditions({clearingRain:true,shadowSize:4096}),winter+60000)
assert.ok(clearing.sample(winter+120000).wet<.5)
assert.equal(clearing.sample(winter+240000).wet,0)
console.log('PASS: InkRoom spill levels, wrapping, stable puddles and gradual drying.')
// Trace every new ring back to the previous frame's actual streak buffer.
// Straddle the seawall so a single run covers both hit planes and dry land.
const { rainField, rainSurface } = await loader.import('../app/components/inkroom/bay/rainfall.ts')
const { puddleMap } = await loader.import('../app/components/inkroom/bay/puddles.ts')
puddleMap().dispose()
const rainTest=rainField()
const airborne=new Map()
let riverHits=0,poolHits=0,afterStop=0
for(let frame=0;frame<=50;frame++){
  const now=frame/20,prev=(frame-1)/20
  const count=rainTest.step(now,158+now,280,now<1.4?1:0,1)
  const { hits,streaks }=rainTest
  for(let i=0;i<hits.length;i+=4){
    const stamp=hits[i+2],power=hits[i+3]
    if(!power || stamp<=prev)continue
    assert.ok(stamp<=now && stamp>=.55)
    const x=hits[i],z=hits[i+1],dt=stamp-prev
    const y=rainSurface(x,z)
    assert.equal(y===0,power<0)
    const prior=airborne.get(Math.abs(power))
    assert.ok(prior?.some(([px,py,pz])=>Math.hypot(px+1.19*dt-x,py-9.4*dt-y,pz+.74*dt-z)<.0001),
      'Impact has no matching falling particle')
    if(power<0)riverHits++
    else poolHits++
    if(stamp>1.4)afterStop++
  }
  airborne.clear()
  for(let i=0;i<count*4;i+=4){
    const power=streaks[i+3]
    if(!airborne.has(power))airborne.set(power,[])
    airborne.get(power).push([streaks[i]*10,(streaks[i+1]+5.6)*10,streaks[i+2]*10])
  }
}
assert.ok(riverHits && poolHits && afterStop && !airborne.size)
assert.equal(rainTest.step(2.55,0,-500,1,1),0)
assert.ok(rainTest.hits.every((v,i)=>i%4!==3 || !v),'No rings carried across a camera jump')
console.log(`PASS: matched ${riverHits} river and ${poolHits} pavement impacts to falling drops.`)
const { advanceDay } = await loader.import('../app/components/inkroom/clock.ts')
const { calendar } = await loader.import('../app/components/inkroom/bay/calendar.ts')
assert.deepEqual(advanceDay('2026-12-31',1442),{day:'2027-01-01',minutes:2})
assert.ok(calendar('2027-01-01',2).midnight)
assert.equal(calendar('2027-01-01',10).midnight,false)
assert.equal(calendar('2027-01-07',2).holiday,false)
const { furnishings } = await loader.import('../app/components/inkroom/decor.ts')
const preset= furnishings({desk:2,chair:10,lamp:'1',clock:false,memo:'x'.repeat(55)})
assert.deepEqual([preset.desk,preset.chair,preset.lamp,preset.clock,preset.memo.length],[2,0,0,false,48])
const { recordReading, monthCells, loadDays } = await loader.import('../app/components/inkroom/readingLog.ts')
const midnight = new Date(2028,2,1).getTime()
const days = {}
assert.equal(recordReading(days,midnight-9000,midnight+7000,12000),0)
assert.deepEqual(days,{'2028-02-29':{read:9000,focus:9000},'2028-03-01':{read:7000,focus:3000}})
assert.deepEqual(loadDays(JSON.stringify(days)),days)
assert.deepEqual(loadDays('{"2026-12-27":{"read":1,"focus":2}}'),{})
assert.equal(monthCells(new Date(2028,1,1)).filter(Boolean).length,29)
assert.equal(monthCells(new Date(2027,1,1))[0],'2027-02-01')
console.log('PASS: InkRoom clock, room finishes, midnight focus split and leap month calendar.')
// Exercise the baked road widths, the graded mountain and the moving meshes
// together. A changed Blender export must not silently remove a carriageway.
const { hinterland } = await loader.import('../app/components/inkroom/bay/highlands.ts')
const { trafficLanes } = await loader.import('../app/components/inkroom/bay/lanes.ts')
const { traffic } = await loader.import('../app/components/inkroom/bay/traffic.ts')
const model = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
// Match every baked crown to a trunk. Exercise both directions of the
// transition, including a quality change without moving the camera.
const {streetTrees,treeRecord} = await loader.import('../app/components/inkroom/bay/street-trees.ts')
const surveyRecords=new Int16Array(model),sites=[]
let crowns=0
for(let i=0;i<surveyRecords.length;i+=8){
  if(treeRecord(surveyRecords,i))sites.push(i)
  if((surveyRecords[i]&255)===4)crowns++
}
assert.ok(sites.length>0)
assert.equal(sites.length*3,crowns)
const grove=new T.Group(),treeEye=new T.PerspectiveCamera(),treeLevel={value:2}
const prepareTrees=streetTrees(grove,surveyRecords,sites,{...skyState,detail:treeLevel})
const [trunks,twigs,roots]=grove.children
const trunkPose=new T.Matrix4()
trunks.getMatrixAt(0,trunkPose)
treeEye.position.setFromMatrixPosition(trunkPose)
prepareTrees(treeEye,true)
assert.equal(trunks.count,sites.length)
assert.ok(trunks.castShadow && !twigs.castShadow)
assert.ok(twigs.count>0 && twigs.count<sites.length)
assert.equal(twigs.instanceColor.getX(0),1)
assert.equal(roots.count,twigs.count)
assert.equal(roots.instanceMatrix,twigs.instanceMatrix)
prepareTrees(treeEye,false)
assert.equal(roots.visible,false)
treeEye.position.y+=13
prepareTrees(treeEye,true)
assert.ok(twigs.instanceColor.getX(0)>0 && twigs.instanceColor.getX(0)<1)
treeLevel.value=0
prepareTrees(treeEye,true)
assert.equal(twigs.count,0)
assert.equal(roots.count,0)
treeEye.position.y-=13
prepareTrees(treeEye,true)
assert.ok(roots.visible && roots.count>0)
console.log('PASS: InkRoom street trees, distance transitions and root shadows.')
const hills = new T.Group()
const mountainPrecision = {value: .5}
const valleyHeights = {value: null}
const mountain = hinterland(hills, {...skyState, valleyHeights, shape: {value: shape}, weather: {value: weather},
  cloudPrecision: {value: 1}, mountainPrecision})
assert.ok(valleyHeights.value?.isDataTexture)
const volumePasses = hills.children.filter(m => m.material?.uniforms?.shape)
const layer = volumePasses.find(m => m.material.uniforms.terrainDepth)
assert.ok(volumePasses.some(m => m.isPoints) && layer)
const surfaces = hills.children.find(m => m.isGroup)
// Check both graded and ungraded banks against the rendered grid.
const terrainGrids=surfaces.children.filter(m=>m.geometry?.type==='PlaneGeometry')
assert.equal(terrainGrids.length,2)
for(const bank of terrainGrids){
  const p=bank.geometry.getAttribute('position')
  const mid=Math.floor(p.count/2)
  assert.ok(Math.abs(mountain.terrain(p.getX(mid),p.getZ(mid))-p.getY(mid))<.001)
}
assert.equal(mountain.terrain(0,-60),-Infinity)
assert.ok(surfaces.children.some(m => m.isInstancedMesh))
assert.ok(surfaces.children.every(m => !m.material.fragmentShader.includes('mountainAir(')))
let current = savedTarget
const terrainRenderer = {
  autoClear:true,
  getCurrentViewport(v) { v.set(0,0,800,400) },
  getRenderTarget() { return current },
  setRenderTarget(target) { current=target },
  render(group) {
    assert.equal(group,surfaces)
    assert.equal(group.visible,true)
    assert.equal(current.depthTexture,layer.material.uniforms.terrainDepth.value)
    assert.equal(current.texture,layer.material.uniforms.terrainColor.value)
    assert.equal(current.width,800)
    assert.equal(current.height,400)
  },
}
layer.onBeforeRender(terrainRenderer,null,mainEye)
assert.equal(surfaces.visible,false)
assert.equal(current,savedTarget)
for (const mesh of volumePasses) {
  const uniforms = mesh.material.uniforms
  assert.equal(uniforms.valleyHeights, valleyHeights)
  assert.equal(uniforms.shape.value, shape)
  assert.equal(uniforms.weather.value, weather)
  assert.equal(uniforms.cloudPrecision, mountainPrecision)
}
const lanes = trafficLanes(model, mountain)
assert.equal(lanes.length, 18)
assert.equal(lanes.filter(lane => lane.surface).length, 2)
const crossings = lanes.filter(lane => lane.path.getPoints(20).some(p => p.y > -1 && p.z > -140))
assert.equal(crossings.length, 4)
assert.equal(crossings.filter(lane => lane.path.getTangentAt(.5).z > 0).length, 2)
const group = new T.Group(), camera = new T.PerspectiveCamera()
const drive = traffic(group, model, mountain, {})
const [near, far, lights] = group.children
drive(0, true, camera)
assert.equal(near.count + far.count, lights.count)
const previous = lights.instanceMatrix.array.slice()
drive(1, true, camera)
assert.ok(lights.instanceMatrix.array.every(Number.isFinite))
assert.notDeepEqual(lights.instanceMatrix.array, previous)
camera.position.setFromMatrixPosition(new T.Matrix4().fromArray(lights.instanceMatrix.array))
drive(1, true, camera)
assert.ok(near.count > 0 && far.count > 0)
assert.equal(near.count + far.count, lights.count)
drive(2, false, camera)
assert.ok(group.children.every(mesh => !mesh.visible))
const { ferryService, firstArrival, dwell } = await loader.import('../app/components/inkroom/bay/ferry.ts')
const { landingX, landingZ, shoreline } = await loader.import('../app/components/inkroom/bay/survey.ts')
const service = ferryService(8.5, -5.2)
const berthed = service.sample(firstArrival)
assert.equal(berthed.x, landingX)
assert.equal(berthed.power, 0)
assert.deepEqual(service.sample(firstArrival + dwell / 2), berthed)
assert.ok(service.sample(firstArrival + dwell + 2).power > 0)
let last = service.sample(0)
for (let t = .25; t <= service.period + .5; t += .25) {
  const p = service.sample(t)
  assert.ok(Math.hypot(p.x-last.x,p.z-last.z) < .135, 'Ferry jumped or exceeded cruising speed')
  assert.ok(Math.cos(p.yaw-last.yaw) > .99, 'Heading jumped near the landing')
  for (const offset of [-1.6,0,1.6]) {
    const x = p.x + offset * Math.cos(p.yaw)
    const z = p.z - offset * Math.sin(p.yaw)
    assert.ok(z > shoreline(x) + .425, 'Hull touched the quay')
    if (Math.abs(x-landingX) < 3.8) assert.ok(z > landingZ + .425, 'Hull touched the pier at ' + t)
  }
  last = p
}
const { promenade } = await loader.import('../app/components/inkroom/bay/promenade.ts')
const { airTraffic } = await loader.import('../app/components/inkroom/bay/aircraft.ts')
const waterfront = new T.Group()
const walk = promenade(waterfront,{})
const fly = airTraffic(waterfront)
camera.position.set(14,-4,29)
walk(1,true,camera,true)
const [crowd,feet,plane] = waterfront.children
assert.ok(feet.visible && feet.count > 0)
assert.ok(crowd.count > 0 && crowd.count <= crowd.instanceMatrix.count)
const frame = crowd.instanceMatrix.array.slice()
walk(1.5,true,camera,false)
assert.ok(!feet.visible)
assert.notDeepEqual(crowd.instanceMatrix.array, frame)
assert.ok(crowd.instanceMatrix.array.every(Number.isFinite))
fly(38,true,.9,new T.Vector4())
assert.equal(plane.visible,true)
fly(100,true,.9,new T.Vector4())
assert.equal(plane.visible,false)
walk(2,false,camera)
fly(38,false,.9,new T.Vector4())
assert.ok(waterfront.children.every(mesh => !mesh.visible))
console.log('PASS: InkRoom weather, preferences, bay glass assets, traffic and waterfront animation.')
