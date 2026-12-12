import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createJiti } from 'jiti'
import { Window } from 'happy-dom'
import { labArtifacts } from '../lab-schema.mjs'
import rehypeInteractiveLab from './rehype-interactive-lab.mjs'

const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
const close = (actual, expected) => assert(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`)

async function checkProtocol() {
  const loader = createJiti(import.meta.url)
  const { compileLab, acceptsValue } = await loader.import('../../app/utils/interactive-lab.ts')
  const { compilePlotExpression } = await loader.import('../../app/utils/plot-expression.ts')
  const { plotPath } = await loader.import('../../app/utils/plot-path.ts')
  const steep = plotPath(x => ({ x, y: 100 + 800 * (x - 240.5) }), 200)
  assert.match(steep, /M240\.\d+ 0\.00L240\.\d+ 200\.00/, 'A line can cross the viewport between samples')
  const pole = plotPath(x => ({ x, y: 100 + 200 / (x - 240.5) }), 200)
  assert.equal(pole.match(/M/g)?.length, 2, 'Do not draw across a pole')
  assert.doesNotMatch(pole, /NaN|Infinity/)
  for (const [path, expected] of Object.entries(labArtifacts())) {
    assert.deepEqual(json(path), JSON.parse(JSON.stringify(expected)), 'Regenerate ' + path + ' with scripts/lab-schema.mjs --write')
  }
  const labs = new Map()
  for (const file of readdirSync('app/labs').filter(name => name.endsWith('.json'))) {
    try { labs.set(file, compileLab(json('app/labs/' + file))) }
    catch (error) { throw new Error(file + ': ' + error.message, { cause: error }) }
  }
  const circle = labs.get('circle.json')
  const changed = new Map(circle.initial).set('r', 3)
  close(circle.evaluate(changed).area, 9 * Math.PI)
  close(circle.evaluate(changed).perimeter, 6 * Math.PI)
  close(circle.evaluate(circle.initial).area, 4 * Math.PI)
  const values = circle.evaluate(circle.initial)
  circle.update(values, 'r', 3)
  circle.update(values, 'area', 0)
  circle.update(values, 'r', 2.01)
  assert.deepEqual(values, circle.evaluate(changed), 'Only valid input ticks can affect a lab')
  assert(!acceptsValue(circle.spec.state.r, 2.01))
  assert(!acceptsValue(circle.spec.state.r, Infinity))
  const sine = labs.get('sine.json')
  close(sine.evaluate(new Map(sine.initial).set('w', 2)).period, Math.PI)
  const ball = labs.get('norm-ball.json')
  for (const p of [1, 2, 4, 0]) {
    const vars = ball.evaluate(new Map([['p', p]]))
    const plots = ball.spec.layout.children.filter(n => n.type === 'plot' && vars[n.when.variable] === n.when.equals)
    assert.equal(plots.length, 1)
    const point = new Map([['p', p], ['t', Math.PI / 4]])
    for (const axis of ['x', 'y']) close(compilePlotExpression(plots[0][axis], new Set(point.keys()))(point), p ? 2 ** (-1/p) : 1)
  }
  const distribution = labs.get('binomial.json')
  for (const p of [0, .25, .5, 1]) {
    const { none, one, two, three, some } = distribution.evaluate(new Map(distribution.initial).set('p', p))
    close(none + one + two + three, 1)
    close(some, one + two + three)
  }
  const base = { protocol: 1, state: {}, layout: { type: 'text', text: 'ok' } }
  const chain = compileLab({ ...base, state: { a: { initial: 0, min: 0, max: 2 } },
    derived: { inverse: '1/bounded', bounded: 'min(1,a)' } })
  const live = chain.evaluate(chain.initial)
  assert(Number.isNaN(live.inverse))
  chain.update(live, 'a', 1)
  assert.equal(live.inverse, 1)
  const reads = []
  chain.update(new Proxy(live, { get(target, key) { reads.push(key); return target[key] } }), 'a', 2)
  assert(!reads.includes('inverse'), 'Unchanged intermediate results stop propagation')
  const plugin = rehypeInteractiveLab()
  const inline = spec => plugin({ tagName: 'interactive-lab', properties: { title: 'inline', ':spec': JSON.stringify(spec) } })
  await inline(base)
  await assert.rejects(inline({ ...base, protocol: 2 }), /protocol/)
  for (const layout of [
    { type: 'script' }, { type: 'reset', onclick: 'boom' }, { type: 'stack', children: [] },
    { type: 'slider', label: 'r', bind: 'area' }, { type: 'value', label: 'x', read: 'missing' },
  ]) assert.throws(() => compileLab({ ...base, derived: { area: '1' }, layout }))
  for (const expr of ['globalThis', 'window.alert(1)', '1;2', 'x', '1'.repeat(257)])
    assert.throws(() => compileLab({ ...base, derived: { result: expr } }))
  assert.throws(() => compileLab({ ...base, derived: { a: 'b', b: 'a' } }), /循环/)
  const domain = compileLab({ ...base, derived: { a: 'sqrt(-1)', b: '1/0' } }).evaluate(new Map())
  assert(Number.isNaN(domain.a) && Number.isNaN(domain.b))
}

export async function checkInteractiveLabs(stages) {
  if (stages.source) await checkProtocol()
  if (!stages.built) return
  const window = new Window()
  try {
    const html = readFileSync('.output/public/posts/component-gallery/index.html', 'utf8')
    // Keep Nuxt preload links detached so this SSR check never fetches page resources.
    const template = window.document.createElement('template')
    template.innerHTML = html
    const labs = [...template.content.querySelectorAll('.article-content .interactive-lab')]
    assert(labs.length >= 4, 'The gallery must render the four labs before hydration')
    for (const lab of labs.slice(0, 4)) assert(lab.querySelector('.prose-plot svg'), lab.getAttribute('aria-label'))
    assert.equal(labs[0].querySelector('.lab-value output').textContent.trim(), '12.566')
    assert.equal(labs[1].querySelector('.lab-value output').textContent.trim(), '6.283')
    assert.match(labs[2].textContent, /欧氏距离/)
    assert.equal(labs[3].querySelectorAll('.prose-plot svg rect').length, 4)
  } finally { await window.happyDOM.close() }
}
