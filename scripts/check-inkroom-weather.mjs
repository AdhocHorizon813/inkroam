import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { createJiti } from 'jiti'
import * as T from 'three'
import { conditions, precisionLabels, precisions, toggleEffect } from '../app/components/inkroom/bay/conditions.ts'
import { weatherAt, weatherCycle } from '../app/components/inkroom/bay/weather.ts'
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
const saved = conditions({ autoWeather: true, windowDrops: false, rain: true })
assert.deepEqual(conditions(JSON.parse(JSON.stringify(saved))), saved)

// The same real-world instant has the same weather after reopening the room.
const winter = Date.UTC(2026, 11, 18)
const summer = Date.UTC(2026, 6, 18)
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
cycle.set(conditions(), 0)
cycle.set(conditions({ rain: true }), 1000)
assert.equal(cycle.sample(2600).rain, .5)
cycle.set(conditions({ rain: true, windowDrops: false }), 2600)
assert.equal(cycle.sample(4200).rain, 1)
assert.equal(cycle.active, false)
cycle.set(saved, winter)
assert.deepEqual(cycle.sample(winter + 3200), weatherAt(winter + 3200).frame)
cycle.set({ ...saved, autoWeather: false }, winter + 4000)
assert.equal(cycle.sample(winter + 7200).rain, 1)
assert.equal(cycle.active, false)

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

// Exercise the baked road widths, the graded mountain and the moving meshes
// together. A changed Blender export must not silently remove a carriageway.
const loader = createJiti(import.meta.url)
const { hinterland } = await loader.import('../app/components/inkroom/bay/highlands.ts')
const { trafficLanes } = await loader.import('../app/components/inkroom/bay/lanes.ts')
const { traffic } = await loader.import('../app/components/inkroom/bay/traffic.ts')
const model = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
const mountain = hinterland(new T.Group(), {})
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
console.log('PASS: InkRoom weather, preferences, bay glass assets and traffic.')
