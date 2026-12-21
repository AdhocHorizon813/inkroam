import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { conditions, precisionLabels, precisions, toggleEffect } from '../app/components/inkroom/bay/conditions.ts'

assert.deepEqual(precisions, [25, 50, 75, 100])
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
for (let i = 0; i < data.length; i += 16) materials.add(data[i + 1])
for (const id of [40, 41, 42]) assert.ok(materials.has(id), 'Missing glass material ' + id)
console.log('PASS: InkRoom cloud precision, weather combinations, restored preferences and bay glass assets.')
