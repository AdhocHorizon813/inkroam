import { Window } from 'happy-dom'
import { vmSource } from './lib/vm-source.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { glassQuality } from '../app/utils/glass-quality.ts'

// Real control adapter with deterministic DOM/engine boundaries. It verifies
// motion inputs and cleanup, not rendered pixels or a browser performance claim.
// Happy DOM resolves the production selectors and dispatches bubbling events.
// Supply geometry and animation state because this environment has no layout engine.
const source = vmSource(fs.readFileSync('app/utils/glass-controls.ts', 'utf8'))
const compiled = ts.transpile(source, { target: ts.ScriptTarget.ES2022 })

function sizedElement(document, tag = 'span') {
  const el = document.createElement(tag)
  for (const [name, value] of Object.entries({ offsetLeft: 0, offsetTop: 4, offsetWidth: 80, offsetHeight: 32, clientWidth: 240, clientLeft: 0, clientTop: 0 })) {
    Object.defineProperty(el, name, { configurable: true, writable: true, value })
  }
  Object.defineProperty(el, 'offsetParent', { get: () => el.parentElement })
  el.getBoundingClientRect = () => ({ left: 0, width: el.clientWidth })
  el.getAnimations = () => el.animations ?? []
  return el
}
function fixture({ slider, portaled, nativeAnchors, withSubpage, withDock, withReveal, musicPanel, startAnimating, articleToolbar } = {}) {
  const window = new Window()
  const document = window.document
  const element = tag => sizedElement(document, tag)
  const host = element(), group = element('div')
  window.innerWidth = 1000; window.innerHeight = 800
  host.dataset.glassModule = slider ? 'thumb' : 'indicator'
  group.classList.add(slider ? 'glass-range' : portaled ? 'segmented-control' : 'main-nav')
  if (!slider) group.offsetHeight = 40
  const first = element(slider ? 'INPUT' : 'A'), second = element('A')
  first.offsetLeft = 4; second.offsetLeft = 89
  if (slider) { first.type = 'range'; first.min = '0'; first.max = '100'; first.value = '50'; first.offsetHeight = 20 }
  else first.setAttribute('aria-current', 'page')
  if (slider) {
    const decoy = element('input')
    decoy.type = 'hidden'
    group.appendChild(decoy)
  }
  group.appendChild(host); group.appendChild(first); if (!slider) group.appendChild(second)
  const panel = element('SECTION'), scroller = element('DIV'), subpages = element('DIV'), page = element('DIV'), dock = element('DIV')
  const reveal = element('DIV')
  const body = document.body, pageScroll = element('DIV')
  if (articleToolbar) {
    group.classList.remove('main-nav'); group.classList.add('article-tools__actions')
    pageScroll.classList.add('page-scroll'); body.appendChild(pageScroll); pageScroll.appendChild(dock)
    pageScroll.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800 })
    dock.classList.add('article-page')
  }
  if (startAnimating) panel.animations = [{ playState: 'running' }]
  if (withDock) {
    dock.classList.add(musicPanel ? 'music-dock' : 'appearance-dock'); dock.appendChild(panel)
    dock.getBoundingClientRect = () => ({ left: 360, top: 740, right: 450, bottom: 784, width: 90, height: 44 })
    dock.offsetWidth = 90; dock.offsetHeight = 44
  }
  if (withDock && !portaled) {
    panel.classList.add(articleToolbar ? 'article-tools' : 'site-header'); panel.appendChild(group); panel.zIndex = articleToolbar ? '24' : '30'
    panel.getBoundingClientRect = () => ({ left: 100, top: 100, right: 450, bottom: 200, width: 350, height: 100 })
    host.getBoundingClientRect = () => ({ left: 125, top: 150, right: 205, bottom: 182, width: 80, height: 32 })
  }
  if (articleToolbar) dock.getBoundingClientRect = () => ({ left: 100, top: 100, right: 700, bottom: 900, width: 600, height: 800 })
  if (portaled) {
    panel.classList.add(musicPanel ? 'music-panel' : 'appearance-panel'); scroller.classList.add(musicPanel ? 'music-scroll' : 'appearance-panel__scroll')
    panel.appendChild(scroller)
    if (withSubpage) {
      subpages.classList.add('appearance-subpages')
      scroller.appendChild(subpages); subpages.appendChild(page)
      if (withReveal) {
        reveal.classList.add('glass-settings__reveal'); page.appendChild(reveal); reveal.appendChild(group)
      } else page.appendChild(group)
    } else scroller.appendChild(group)
    panel.clientLeft = panel.clientTop = 1; panel.offsetWidth = 350; panel.offsetHeight = 600
    panel.getBoundingClientRect = () => ({ left: 100, top: 100, right: 450, bottom: 700, width: 350, height: 600 })
    scroller.getBoundingClientRect = () => ({ left: 101, top: 101, right: 449, bottom: 699 })
    subpages.getBoundingClientRect = scroller.getBoundingClientRect
    if (withReveal) {
      subpages.getBoundingClientRect = () => ({ left: 125, top: 120, right: 365, bottom: 650 })
      reveal.getBoundingClientRect = () => ({ left: 127, top: 140, right: 363, bottom: 240 })
    }
    host.getBoundingClientRect = () => ({ left: 125, top: 150, right: 205, bottom: 182, width: 80, height: 32 })
    group.getBoundingClientRect = () => ({ left: 125, top: 150, right: 365, bottom: 190, width: 240, height: 40 })
  }
  if (!group.isConnected) {
    let ancestor = group
    while (ancestor.parentElement) ancestor = ancestor.parentElement
    body.appendChild(ancestor)
  }
  second.addEventListener('click', () => { second.clicks = (second.clicks ?? 0) + 1 })
  const observers = [], springs = [], calls = [], timers = new Map(), frames = new Map()
  let frameId = 0
  let direction = 'ltr'
  let articleTrackDeform = true
  class Observer {
    constructor(fn) { this.fn = fn; this.targets = []; observers.push(this) }
    observe(el) { this.targets.push(el) }
    disconnect() { this.targets = [] }
  }
  const engine = {
    createSpring(value, fn, config) {
      const spring = { value, config, stopped: false, set(next, opts) { this.target = next; this.immediate = opts?.immediate; fn(next, 0) },
        tick(value, velocity) { fn(value, velocity) }, stop() { this.stopped = true } }
      springs.push(spring); return spring
    },
    createGlass(el, options) { const call = { el, options, updates: [], destroyed: false,
      update(o) { this.updates.push(o) }, flush() {}, destroy() { this.destroyed = true } }; calls.push(call); return call },
  }
  window.setTimeout = fn => { timers.set(1, fn); return 1 }
  const createElement = tag => {
    const el = element(tag.toUpperCase())
    // The headless CSS parser drops anchor() lengths. Keep their declarations
    // for the geometry simulator when the fixture advertises anchor support.
    if (nativeAnchors) {
      const style = el.style
      const set = style.setProperty.bind(style)
      const get = style.getPropertyValue.bind(style)
      const remove = style.removeProperty.bind(style)
      style.getPropertyValue = name => get('--fixture-' + name) || get(name)
      style.removeProperty = name => { remove('--fixture-' + name); return remove(name) }
      style.setProperty = (name, value, priority) => {
        if (/^anchor(?:-size)?\(/.test(value)) {
          set('--fixture-' + name, value)
        } else { remove('--fixture-' + name); set(name, value, priority) }
      }
    }
    el.getBoundingClientRect = () => {
      const anchored = el.style.left === 'anchor(left)'
      const source = (el.style.getPropertyValue('position-anchor') === host.style.getPropertyValue('anchor-name') ? host : group).getBoundingClientRect()
      const left = anchored ? source.left : parseFloat(el.style.left) || 0
      const top = anchored ? source.top : parseFloat(el.style.top) || 0
      const width = anchored ? source.width : parseFloat(el.style.width) || el.offsetWidth
      const height = anchored ? source.height : parseFloat(el.style.height) || el.offsetHeight
      return { left, top, width, height, right: left + width, bottom: top + height }
    }
    return el
  }
  const context = vm.createContext({ HTMLElement: window.HTMLElement, document: { createElement, body },
    window, MutationObserver: Observer, ResizeObserver: Observer, clearTimeout: id => timers.delete(id),
    cancelAnimationFrame: id => frames.delete(id), requestAnimationFrame(fn) { frames.set(++frameId, fn); return frameId },
    CSS: { supports: () => nativeAnchors },
    currentGlassQuality: (_w, _h, _theme, el) => ({ ...glassQuality(86, false), ior: 1.33,
      ...(articleToolbar && el === group ? { deform: articleTrackDeform } : {}) }),
    getComputedStyle: el => ({ opacity: el.opacity ?? '1', zIndex: el.zIndex ?? 'auto', direction, font: '500 12px sans-serif', letterSpacing: '0px', columnGap: '4px', padding: '0px', textTransform: 'none' }) })
  vm.runInContext(compiled + '\nglobalThis.attach = attachGlassControl;', context)
  const cleanup = context.attach(host, engine)
  const decode = () => { calls.forEach((call, i) => { call.el.style.backdropFilter = `url(#lens-${i})` }); observers[0].fn() }
  const event = (el, name, { target = el, ...values } = {}) => {
    const e = new window.Event(name, { bubbles: target !== el, cancelable: true })
    for (const [k, v] of Object.entries(values)) Object.defineProperty(e, k, { value: v })
    target.dispatchEvent(e)
  }
  return { host, group, first, second, panel, scroller, page, dock, body, pageScroll, reveal, window, springs, calls, observers, timers, frames, cleanup, decode, event,
    flushFrame: () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn(0)) },
    rtl: () => { direction = 'rtl' },
    trackDeform: enabled => { articleTrackDeform = enabled } }
}

const nav = fixture()
assert.equal(nav.calls[0].options.mode, 'backdrop')
assert.equal(nav.calls[0].el, nav.host, 'Inline lens samples original text; no duplicate labels')
assert.equal(nav.calls.length, 1, 'Navbar has only the indicator, never an extra optical track')
assert.equal(nav.group.children.length, 3)
assert.equal(nav.springs[0].config.stiffness, 1000)
assert.equal(nav.calls[0].options.opticalProfile, 'circular')
assert.equal(nav.calls[0].options.blur, 0, 'Indicator starts fully clear independently of clarity')
assert.equal(nav.calls[0].options.ior, 1.33)
assert.equal(nav.calls[0].updates.at(-1).blur, 0, 'Indicator stays clear on refresh')
assert.equal(nav.calls[0].updates.at(-1).rimOpacity, 0, 'Idle indicator has no raised optical rim')
assert.equal(nav.host.getAttribute('data-liquid-glass-active'), null, 'No visual override before decode')
nav.decode()
assert.equal(nav.host.getAttribute('data-liquid-glass-control'), '')
nav.event(nav.second, 'pointerenter', { pointerType: 'mouse' })
assert.equal(nav.springs[0].target, 44, 'Hover never moves the selected indicator center')
const beforeTick = nav.calls[0].updates.length
nav.springs[0].config.clock.request(() => nav.springs[0].tick(50, 500))
nav.springs[1].config.clock.request(() => nav.springs[1].tick(0, 0))
nav.flushFrame()
assert.equal(nav.calls[0].updates.length, beforeTick + 1, 'Two spring axes share one paint')
assert(nav.calls[0].updates.at(-1).width > 80, 'Velocity stretches lens width')
assert(nav.calls[0].updates.at(-1).height < 32, 'Velocity squashes height')
nav.event(nav.group, 'pointerleave')
assert.equal(nav.springs[0].target, 44, 'Leaving returns to actual selection center')
nav.second.offsetWidth = 40
// The velocity left by line 113 would add its (bounded) stretch term to the
// pressed width. Navbar growth is asserted at rest: 12px of fixed-pixel lift,
// never a multiple of the label width.
nav.springs[0].tick(44, 0)
nav.event(nav.group, 'pointerdown', { button: 0, pointerId: 1, clientX: 40, clientY: 20, target: nav.first })
assert.equal(nav.springs[5].target, 78 / 56, 'Press lifts the lens on a dedicated X spring')
assert.equal(nav.springs[6].target, 78 / 56, 'Y inflation has its own damping')
assert.equal(nav.calls[0].updates.at(-1).rimOpacity, 1)
const pressedNav = nav.calls[0].updates.at(-1)
assert(pressedNav.height > nav.first.offsetHeight && pressedNav.height <= nav.group.offsetHeight,
  'Pressed navbar lens lifts gently without exceeding its 40px rail')
assert.equal(nav.calls[0].updates.at(-1).width, 92, 'Navbar width grows by 12px rather than multiplying the label width')
assert(Math.abs(pressedNav.refractionHeight - Math.min(pressedNav.width, pressedNav.height) * .22) < 1e-9,
  'Refraction dome scales to the actual compact indicator height')
assert(Math.abs(pressedNav.refraction - Math.min(pressedNav.width, pressedNav.height) * .26) < 1e-9,
  'Refraction strength scales to the actual compact indicator height')
nav.event(nav.group, 'pointermove', { pointerId: 1, clientX: 125, clientY: 20 })
assert.equal(nav.springs[2].target, 80, 'Crossing a narrow candidate never changes drag width')
nav.event(nav.group, 'pointermove', { pointerId: 1, clientX: 400, clientY: 20 })
assert.equal(nav.springs[0].target, 109, 'Farthest drag position aligns centers, not right edges')
nav.event(nav.window, 'pointerup', { pointerId: 1 })
assert.equal(nav.second.clicks, 1, 'Drop commits through the original button')
assert.equal(nav.springs[2].target, 40, 'Only dropping starts the target width spring')
assert.equal(nav.springs[2].immediate, false, 'Width morph uses spring instead of a jump')
nav.event(nav.group, 'pointerdown', { button: 0, pointerId: 2, clientX: 40, clientY: 20, target: nav.first })
nav.event(nav.group, 'pointermove', { pointerId: 2, clientX: 125, clientY: 20 })
nav.event(nav.window, 'pointercancel', { pointerId: 2 })
assert.equal(nav.second.clicks, 1, 'Cancelled drag never selects')
nav.cleanup.destroy()
assert(nav.calls[0].destroyed && nav.springs.every(s => s.stopped))
assert(nav.observers.every(o => o.targets.length === 0))
assert.equal(nav.timers.size, 0)
assert.equal(nav.host.getAttribute('data-liquid-glass-active'), null)
assert.equal(nav.group.children.length, 3, 'Decorative copy removed; original controls retained')
assert.equal(nav.host.style.getPropertyValue('transform'), '', 'Restore original CSS movement')
nav.springs[0].target = -1
nav.event(nav.second, 'pointerenter', { pointerType: 'mouse' })
assert.equal(nav.springs[0].target, -1, 'Listeners removed')

// Navbar search is intrinsically narrower than two-Hanzi labels. During
// Selected inflation it must expand to the actual responsive two-Hanzi width,
// regardless of which link was previously active. At rest it keeps its own
// narrow width. Resizing the reference link updates the pressed target.
const widthNav = fixture()
widthNav.second.offsetWidth = 40
widthNav.first.removeAttribute('aria-current')
widthNav.second.setAttribute('aria-current', 'page')
widthNav.observers.find(observer => observer.targets.includes(widthNav.second))?.fn()
widthNav.springs[2].tick(40, 0)
widthNav.springs[0].tick(109, 0)
widthNav.springs[5].tick(78 / 56, 0)
assert.equal(widthNav.calls[0].updates.at(-1).width, 92,
  'Pressed search matches the responsive two-Hanzi tab width plus 12px inflation')
widthNav.springs[5].tick(1, 0)
assert.equal(widthNav.calls[0].updates.at(-1).width, 40,
  'Unpressed search retains its own compact width')
widthNav.first.offsetWidth = 60
widthNav.cleanup.refreshLayout()
widthNav.springs[5].tick(78 / 56, 0)
assert.equal(widthNav.calls[0].updates.at(-1).width, 72,
  'Responsive two-Hanzi width is remeasured instead of hardcoding desktop pixels')
widthNav.cleanup.destroy()

// Route changes update the active navbar link, then page:finish synchronizes
// glass surfaces. A quality/layout refresh must not snap the already-running
// selection spring to its final position (other controls keep their existing
// immediate geometry alignment).
const routeNav = fixture()
routeNav.first.removeAttribute('aria-current')
routeNav.second.setAttribute('aria-current', 'page')
routeNav.observers.find(observer => observer.targets.includes(routeNav.second))?.fn()
assert.equal(routeNav.springs[0].target, 129, 'Router selection updates the navbar spring target')
assert.equal(routeNav.springs[0].immediate, false, 'Route selection begins a spring transition')
routeNav.cleanup.refreshLayout()
assert.equal(routeNav.springs[0].target, 129, 'Page-finish keeps the new navbar destination')
assert.equal(routeNav.springs[0].immediate, false, 'Page-finish must not jump the navbar to its destination')
routeNav.cleanup.destroy()

const resizeNav = fixture()
resizeNav.cleanup.refreshLayout()
assert.equal(resizeNav.springs[0].immediate, false, 'Navbar layout refresh preserves spring motion')
resizeNav.cleanup.destroy()

// The submenu accordion clips its children horizontally. Reserve enough
// native-input runway for the larger optical thumb at both extreme values.
// These geometry checks also cover press + spring stretch (28 + 14 + 10px).
const submenuSource = fs.readFileSync('app/components/GlassSettings.vue', 'utf8')
const submenuPadding = submenuSource.match(/\.glass-settings__parameters\s+:deep\(\.glass-range\)\s*\{[^}]*padding-inline:\s*(\d+)px/)
assert(submenuPadding, 'Submenu glass ranges must provide symmetric end clearance')
const rangeInset = Number(submenuPadding[1])
const glassThumbMax = 28 + 14 + 10, nativeThumb = 16, bodyPadding = 2
for (const rangeWidth of [220, 280, 600]) {
  for (const fraction of [0, 1]) {
    const center = rangeInset + nativeThumb / 2 + fraction * (rangeWidth - 2 * rangeInset - nativeThumb)
    assert(center - glassThumbMax / 2 + bodyPadding >= 0, 'Left-end glass thumb must not be clipped')
    assert(center + glassThumbMax / 2 <= rangeWidth + bodyPadding, 'Right-end glass thumb must not be clipped')
  }
}

const range = fixture({ slider: true })
range.decode()
assert.equal(range.calls[0].el, range.host, 'Sample actual rail; never duplicate/tint its right endpoint')
assert.equal(range.calls[0].options.mode, 'backdrop')
assert.equal(range.calls[0].options.opticalProfile, 'circular', 'Thumb and indicator share a rounded-boundary profile')
assert(range.calls[0].options.blur > 0, 'Range thumbs retain their clarity-driven frosting')
assert.equal(range.springs[0].config.stiffness, 900)
range.first.disabled = true
range.event(range.first, 'input')
assert.equal(range.host.dataset.disabled, 'true')
range.first.disabled = false
range.first.value = '100'; range.event(range.first, 'input')
assert.equal(range.host.dataset.disabled, 'false')
assert.equal(range.springs[0].target, 236, 'Native half-thumb inset at maximum')
range.rtl(); range.event(range.first, 'input')
assert.equal(range.springs[0].target, 12, 'RTL reverses travel')
range.first.value = '25'; range.event(range.group, 'inkroam:range-update')
assert.equal(range.springs[0].target, 180, 'Property-only updates resync')
range.springs[1].tick(1, 0)
const pressedThumb = range.calls[0].updates.at(-1)
assert.equal(pressedThumb.refraction, 6, 'Press must not increase the thumb bend into an exaggerated rim copy')
assert.equal(pressedThumb.ior, 1.33)
assert.equal(range.calls[0].updates.at(-1).width, 42, 'Press expands thumb')
assert.equal(range.calls[0].updates.at(-1).height, 28)
assert.equal(range.calls[0].updates.at(-1).refractionHeight, 28 * .45, 'Pressed thumb keeps a proportional refractive band')
range.event(range.window, 'blur')
assert.equal(range.springs[1].target, 0, 'Window blur releases pressure')
range.cleanup.destroy()
assert.equal(range.group.children.length, 3)
assert(range.springs.every(s => s.stopped))

const failed = fixture({ slider: true })
failed.timers.get(1)()
assert(failed.calls[0].destroyed)
assert.equal(failed.host.getAttribute('data-liquid-glass-control'), null)
assert.equal(failed.group.children.length, 3, 'Decode timeout retains original native input')
// Regression contract: the optical portal must follow only the arriving
// appearance subpage, not every hidden control across both retained pages.
const controlsSource = fs.readFileSync('app/utils/glass-controls.ts', 'utf8')
const managerSource = fs.readFileSync('app/utils/experimental-glass.ts', 'utf8')
assert.match(controlsSource, /const movingLens = movingPortaled/, 'Moving controls get an independent optical lens')
assert.match(controlsSource, /opticalDock!\.appendChild\(movingLens\)/, 'Moving lens escapes the panel backdrop root')
assert.match(controlsSource, /engine\.createGlass\(opticalTarget,/, 'Indicator refraction uses escaped lens')
assert.match(controlsSource, /host\.style\.setProperty\('anchor-name', anchor\)/, 'Moving optics follows real host via compositor CSS anchor')
assert.match(controlsSource, /movingLens\?\.remove\(\)/, 'Destroy removes the escaped optical lens')

assert.match(controlsSource, /const panelMotions = new WeakMap/, 'One scheduler per appearance panel')
assert.match(controlsSource, /state\.owners\.get\(owner\)/, 'Scheduler updates only moving owners')
assert.match(controlsSource, /getAnimations/, 'Scheduler ends with actual animations')
assert.doesNotMatch(controlsSource, /dataset\.glassPageHidden === 'true'/, 'Closing intent cannot hide a visible lens')
assert.match(managerSource, /surfaces\.get\(host\)\?\.refreshLayout\?\.\(\)/)
// On supporting Chromium builds, the real control is a CSS anchor. The
// portaled lens follows its compositor scroll and transform without delayed
// scroll listeners or geometry polling. The fallback path is tested below.
const tethered = fixture({ portaled: true, nativeAnchors: true })
tethered.decode()
const tether = tethered.calls[1].el
assert.match(tethered.group.style.getPropertyValue('anchor-name'), /^--inkroam-optic-\d+$/)
assert.equal(tether.style.getPropertyValue('position-anchor'),
  tethered.group.style.getPropertyValue('anchor-name'))
assert.equal(tether.style.left, 'anchor(left)')
assert.equal(tether.style.top, 'anchor(top)')
assert.equal(tether.style.width, 'anchor-size(width)')
assert.equal(tether.style.height, 'anchor-size(height)')
assert.equal(tether.style.getPropertyValue('position-visibility'), 'anchors-visible')
assert.equal(tether.style.borderRadius, '14px', 'Track keeps its own rounded silhouette')
tethered.springs[0].tick(50, 500)
assert.equal(tether.style.borderRadius, '14px', 'Track radius is independent of indicator deformation')
tethered.event(tethered.scroller, 'scroll') // no JS rAF read/scroll follower
tethered.cleanup.destroy()
assert.equal(tethered.group.style.getPropertyValue('anchor-name'), '', 'Restore original anchor-name on unmount')

// The phone panel is fixed to the viewport while the dock remains a small
// bottom-right box. Both native anchors and measured fallback must use a
// viewport-positioned optical sibling; dock coordinates cannot reach its source.
for (const anchored of [false, true]) {
  const escaped = fixture({ portaled: true, nativeAnchors: anchored, withSubpage: true, withDock: true })
  escaped.decode()
  const optic = escaped.calls[0].el
  assert.notEqual(optic, escaped.host, 'Exercise the real escaped indicator path')
  assert.equal(optic.parentElement, escaped.dock)
  assert.equal(optic.style.position, 'fixed', 'Viewport positioning keeps phone anchors in the containing-block chain')
  if (anchored) {
    assert.equal(optic.style.getPropertyValue('position-anchor'), escaped.host.style.getPropertyValue('anchor-name'))
    assert.equal(optic.style.left, 'anchor(left)')
    assert.equal(optic.style.width, 'anchor-size(width)')
  } else {
    assert.equal(optic.style.left, '125px', 'Fallback uses viewport X, not the bottom-right dock X')
    assert.equal(optic.style.top, '150px', 'Fallback uses viewport Y, not the bottom-right dock Y')
    assert.equal(optic.style.width, '80px')
    assert.equal(optic.style.height, '32px')
  }
  escaped.page.dataset.glassPresence = 'closing'; escaped.page.opacity = '.4'
  escaped.cleanup.refreshLayout()
  assert.equal(optic.style.opacity, '0.4', 'Escaped indicator follows outgoing subpage opacity')
  escaped.page.dataset.glassPresence = 'closed'
  escaped.cleanup.setDormant(true)
  assert.equal(optic.style.visibility, 'hidden')
  escaped.page.dataset.glassPresence = 'opening'; escaped.page.opacity = '1'
  escaped.cleanup.setDormant(false)
  assert.notEqual(optic.style.visibility, 'hidden', 'Fixed optical sibling wakes with its retained subpage')
  escaped.cleanup.destroy()
  assert.equal(escaped.dock.children.length, 1, 'Destroy removes only the optical sibling')
}

// Expanded endpoints may cross the accordion AND subpage content edges. Only
// the actual panel/scroll viewport should clip them horizontally; vertical
// reveal clipping must continue to hide optics as the accordion collapses.
for (const anchored of [false, true]) {
  const expanded = fixture({ portaled: true, nativeAnchors: anchored, withSubpage: true, withDock: true, withReveal: true })
  expanded.decode()
  const optic = expanded.calls[0].el
  let rect = { left: 119, top: 150, right: 219, bottom: 190, width: 100, height: 40 }
  expanded.host.getBoundingClientRect = () => rect
  expanded.cleanup.refreshLayout()
  assert.equal(optic.style.clipPath, '', 'Left endpoint grows past content edges inside the panel viewport')
  rect = { ...rect, left: 273, right: 373 }
  expanded.cleanup.refreshLayout()
  assert.equal(optic.style.clipPath, '', 'Right endpoint grows past content edges inside the panel viewport')
  rect = { ...rect, top: 130, bottom: 170 }
  expanded.cleanup.refreshLayout()
  assert.equal(optic.style.clipPath, 'inset(10px 0px 0px 0px round 10px)', 'Accordion still clips the upper reveal edge')
  rect = { ...rect, top: 220, bottom: 260 }
  expanded.cleanup.refreshLayout()
  assert.equal(optic.style.clipPath, 'inset(0px 0px 20px 0px round 10px)', 'Accordion still clips the lower reveal edge')
  rect = { ...rect, left: 95, right: 195, top: 150, bottom: 190 }
  expanded.cleanup.refreshLayout()
  assert.equal(optic.style.clipPath, 'inset(0px 0px 0px 6px round 10px)', 'Actual viewport still clips the outer left edge')
  rect = { ...rect, left: 355, right: 455 }
  expanded.cleanup.refreshLayout()
  assert.equal(optic.style.clipPath, 'inset(0px 6px 0px 0px round 10px)', 'Actual viewport still clips the outer right edge')
  // During a reveal the panel and scroll viewport can clip different edges.
  // Both projections must follow the current geometry on each alignment.
  expanded.page.dataset.glassPresence = 'opening'
  let panelReads = 0
  let panelTop = 160
  expanded.panel.getBoundingClientRect = () => {
    panelReads++
    return { left: 100, top: panelTop, right: 450, bottom: panelTop + 600, width: 350, height: 600 }
  }
  function scrollFrame() {
    expanded.event(expanded.scroller, 'scroll')
    expanded.flushFrame()
  }
  scrollFrame()
  assert.equal(optic.style.clipPath, 'inset(10px 6px 0px 0px round 10px)')
  panelTop = 165
  scrollFrame()
  assert.equal(optic.style.clipPath, 'inset(15px 6px 0px 0px round 10px)')
  assert.equal(panelReads, 2, 'Track and indicator share one panel read per alignment')
  expanded.page.dataset.glassPresence = 'closed'
  scrollFrame()
  assert.equal(panelReads, 2, 'Closed projections skip geometry reads')
  assert.equal(optic.style.visibility, 'hidden')
  expanded.cleanup.destroy()
}

const masked = fixture({ portaled: true })
assert(masked.group.hasAttribute('data-glass-track-presentation'), 'Track CSS presentation is ready before either filter decodes')
assert(masked.calls[1].el.hasAttribute('data-glass-track-presentation'), 'Undecoded rail already owns its final shadow and tint')
assert(!masked.group.hasAttribute('data-glass-track-active'), 'Presentation does not falsely mark optics as decoded')
masked.decode()
assert.equal(masked.calls[0].el, masked.host, 'Indicator stays inline to sample actual glyphs')
assert.equal(masked.calls[1].el.parentElement, masked.panel, 'Track escapes the masked scroll backdrop root')
assert.equal(masked.panel.firstChild, masked.calls[1].el, 'Track paints before labels, indicator paints above them')
assert.equal(masked.calls[1].options.refraction, 12, 'Track refracts even with no press')
assert.equal(masked.calls[1].options.ior, 1.33)
assert.equal(masked.calls[0].options.blur, 0, 'Moving pill never blurs the sampled labels')
assert.equal(masked.calls[0].updates.at(-1).blur, 0, 'Moving pill remains clear after geometry updates')
assert(masked.calls[1].options.blur > 0, 'Track keeps clarity-driven frost')
assert(masked.calls[1].updates.at(-1).blur > 0, 'Track refresh preserves frost')
const railCss = fs.readFileSync('app/components/ExperimentalGlass.client.vue', 'utf8')
assert.match(railCss, /--glass-track-tint-strength, 100%/, 'Rail tint alpha is driven by optical clarity')
assert.match(controlsSource, /const trackQuality = currentGlassQuality\(gw, gh, host\.dataset\.glassTheme, host\)/,
  'Track computes its own quality instead of reusing the pill quality')
assert.match(controlsSource, /trackQuality\.blur \/ 24/, 'Rail tint follows clarity-derived diffusion')
assert.match(controlsSource, /trackController\.update\(\{ width: gw, height: gh,[\s\S]*?\.\.\.trackQuality/,
  'Track glass receives the same quality that drives its tint')
assert.equal(masked.calls[1].el.style.getPropertyValue('--glass-track-tint-strength'), '16.6%',
  'At the fixture default 86% clarity, the rail retains a low frosting tint')
assert.equal(masked.calls[1].el.style.left, '24px', 'Portal maps viewport coordinates to panel padding box')
assert.equal(masked.calls[1].el.style.top, '49px')
assert.equal(masked.group.children.length, 3, 'Original labels/hit targets stay in masked scroller')
masked.event(masked.group, 'pointerdown', { button: 0, pointerId: 1, clientX: 140, clientY: 160, target: masked.first })
const pressedSegment = masked.calls[0].updates.at(-1)
assert(pressedSegment.height > masked.group.offsetHeight
  && pressedSegment.height <= masked.group.offsetHeight * 1.1,
  'Pressed segmented indicator rises slightly above the rail, never excessively')
masked.cleanup.destroy()
assert(!masked.group.hasAttribute('data-glass-track-presentation'), 'Disable removes early presentation and restores the original rail')
assert.equal(masked.panel.children.length, 1, 'Portal removed on disable/unmount')
console.log('PASS: no label copies, center-clamped drag, release-only size morph, range endpoints/RTL/property updates and cleanup. No visual claim.')
assert.equal(glassQuality(100, false).blur, 0)
assert.equal(glassQuality(0, false).blur, 24)
assert(glassQuality(20, false).blur > glassQuality(80, false).blur)
assert.equal(glassQuality(86, true, 80, 32).mapScale, 1)
assert.equal(glassQuality(86, false, 80, 32).mapScale, 1)
assert.equal(glassQuality(86, true, 4096, 2048).mapScale, 1)
assert.equal(glassQuality(86, true).edgeSoftness, .8)
for (const [w, h] of [[80, 32], [350, 720], [1920, 1080]]) {
  const off = glassQuality(86, false, w, h, false, 2)
  const on = glassQuality(86, true, w, h, false, 2)
  assert.equal(on.mapScale, off.mapScale, 'AA cannot increase texture area')
  assert(on.mapScale >= 1 && on.mapScale <= 2, 'No sub-CSS-pixel displacement map')
}
assert.equal(glassQuality(86, false, 80, 32, false, 2).mapScale, 2, 'HiDPI clarity without enabling AA')
assert.equal(glassQuality(86, false).edgeSoftness, 0)
assert(glassQuality(86, false, 80, 32, true).specular > glassQuality(86, false, 80, 32, false).specular)
assert(glassQuality(86, false, 80, 32, true).specularAmbient < glassQuality(86, false, 80, 32, false).specularAmbient)
assert.equal(nav.calls[0].updates.at(-1).radius, 9, 'Navbar keeps compact corners')
console.log('PASS: clarity controls diffusion; DPR sampling independent of AA; light/dark rim tint differs.')

// Inspect actual map alpha, not just a settings flag or a mocked engine call.
const core = vmSource(fs.readFileSync('app/vendor/liquidglass/liquid-glass.js', 'utf8'))
const pixels = vm.createContext({ navigator: { userAgent: 'Chrome/154' },
  window: { matchMedia: () => ({ matches: false }) },
  document: { createElement: () => {
    const canvas = { getContext: () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: image => { canvas.data = image.data },
    }) }; return canvas
  } },
})
vm.runInContext(core + '\nglobalThis.renderMap = renderLensMap;', pixels)
assert.equal(pixels.indexBend(1), 0)
assert.equal(pixels.indexBend(1.5), 1)
assert(pixels.indexBend(1.33) < 1 && pixels.indexBend(2) > 1)
const wide = pixels.renderMap({ width: 301, height: 131, radius: 11, boundedBezel: true }, 1).canvas.data
const sample = (x, y) => wide.slice((y * 301 + x) * 4, (y * 301 + x + 1) * 4)
assert.deepEqual(sample(150, 0), sample(11, 0), 'Straight top rim keeps its lighting across the copied span')
assert.deepEqual(sample(0, 65), sample(0, 11), 'Straight left rim keeps its bend across copied rows')
assert.deepEqual([...sample(150, 65)], [128, 128, 128, 255], 'Center of an odd-sized panel stays neutral')
const shape = { width: 80, height: 32, radius: 9 }
const original = pixels.renderMap(shape, 2).canvas.data
const softened = pixels.renderMap({ ...shape, edgeSoftness: 1.25 }, 2).canvas.data
const topMiddleAlpha = (80 * 4) + 3
assert.equal(original[topMiddleAlpha], 255)
assert(softened[topMiddleAlpha] > 0 && softened[topMiddleAlpha] < 255, 'AA actually feathers boundary coverage')
const center = (32 * 160 + 80) * 4
assert.deepEqual(softened.slice(center, center + 4), original.slice(center, center + 4), 'No center/content blur from AA')
assert.deepEqual(pixels.renderMap({ ...shape, edgeSoftness: 0 }, 2).canvas.data, original, 'Off preserves upstream map pixels')
console.log('PASS: actual lens-map boundary alpha changes, interior pixels unchanged, AA-off retains upstream output.')

// Follow the sampled background, not just the existence/direction of G.
// SVG first composites the lens map over neutral grey, then displaces the
// source. Central labels/rails must not be pulled into a second copy at the
// upper/lower rims. Ambient background access is covered by the portal checks.
// Disable highlights so this guard measures sampled content only.
function centralDetailAtRims(options, detailHeight) {
  const shape = { ...options, width: Math.round(options.width), height: Math.round(options.height),
    edgeSoftness: .8, specular: 0 }
  const map = pixels.renderMap(shape, 1)
  const middle = Math.floor(map.width / 2)
  const inkTop = shape.height / 2 - detailHeight / 2
  const inkBottom = shape.height / 2 + detailHeight / 2
  const hit = { top: 0, bottom: 0 }
  for (let row = 0; row < map.height; row++) {
    const y = row + .5, at = (row * map.width + middle) * 4
    const alpha = map.canvas.data[at + 3] / 255
    const green = 128 + (map.canvas.data[at + 1] - 128) * alpha
    const sourceY = y + 2 * shape.refraction * (green / 255 - .5)
    if (sourceY < inkTop || sourceY >= inkBottom) continue
    if (y < shape.height / 4) hit.top += alpha
    if (y > shape.height * .75) hit.bottom += alpha
  }
  return hit
}
for (const [name, options, detailHeight] of [
  ['slider', pressedThumb, 4],
  ['indicator', pressedSegment, 12],
]) {
  const current = centralDetailAtRims(options, detailHeight)
  const excessive = centralDetailAtRims({ ...options,
    refraction: Math.min(options.width, options.height) * .85 }, detailHeight)
  assert.equal(current.top, 0, `${name}: central detail must not duplicate at the upper rim`)
  assert.equal(current.bottom, 0, `${name}: central detail must not duplicate at the lower rim`)
  assert(excessive.top >= 1 && excessive.bottom >= 1,
    `${name}: the rejected 0.85h strength reproduces duplicate rim content`)
}
console.log('PASS: restrained refraction avoids duplicate central labels/rails at the rims; rejected 0.85h strength reproduces the defect.')

// A broad bezel must not reach the medial-axis discontinuity inside a tight
// corner. These are actual generated map pixels, not a source-string assertion.
const wideShape = { width: 350, height: 600, radius: 12, bezel: .3, specular: 0, boundedBezel: true }
const bounded = pixels.renderMap(wideShape, 1).canvas.data
for (const [x, y] of [[13, 14], [14, 13], [16, 16], [175, 300]]) {
  const at = (y * 350 + x) * 4
  assert.equal(bounded[at], 128, 'No horizontal displacement across inner corner seam')
  assert.equal(bounded[at + 1], 128, 'No vertical displacement across inner corner seam')
}
const rimOnly = pixels.renderMap({ ...wideShape, specular: 1, specularWidth: 1, rimGlow: 0 }, 2).canvas.data
const innerTop = (6 * 700 + 350) * 4
assert.equal(rimOnly[innerTop + 2], 128, 'No broad inward white wash: highlight stays on geometric rim')
console.log('PASS: bounded bevel removes diagonal corner seam; rim-only highlight leaves inner surface untinted.')

const outgoing = fixture({ portaled: true, withSubpage: true })
outgoing.decode()
assert.equal(outgoing.calls[1].el.style.clipPath, 'inset(-49px -84px -509px -24px)',
  'Rail shadow is clipped to the viewport, not its own border box during subpage motion')
const entering = fixture({ portaled: true, nativeAnchors: true, withSubpage: true })
entering.page.dataset.glassPresence = 'opening'
entering.cleanup.refreshLayout()
assert.equal(entering.calls[1].el.style.clipPath, 'inset(-49px -84px -509px -24px)',
  'Native anchored rail retains outer shadow before decode during submenu entry')
entering.decode()
entering.page.dataset.glassPresence = 'open'
entering.cleanup.refreshLayout()
assert.equal(entering.calls[1].el.style.clipPath, '', 'Stable native anchors release the temporary viewport clip')
entering.cleanup.destroy()
outgoing.page.dataset.glassPresence = 'closing'
outgoing.page.dataset.glassPageHidden = 'true'
outgoing.page.setAttribute('inert', '')
outgoing.page.opacity = '.4'
outgoing.cleanup.refreshLayout()
assert.equal(outgoing.calls[1].el.style.opacity, '0.4', 'Escaped track multiplies outgoing page opacity')
assert.notEqual(outgoing.calls[1].el.style.visibility, 'hidden', 'Inert outgoing page keeps its track until fully closed')
outgoing.page.dataset.glassPresence = 'closed'
outgoing.cleanup.setDormant(true)
assert.equal(outgoing.calls[1].el.style.visibility, 'hidden')
assert.equal(outgoing.calls[0].el.getAttribute('data-liquid-glass-dormant'), '')
outgoing.page.dataset.glassPresence = 'opening'
outgoing.page.opacity = '1'
outgoing.cleanup.setDormant(false)
assert.equal(outgoing.calls[0].el.getAttribute('data-liquid-glass-dormant'), null)
assert.equal(outgoing.calls.length, 2, 'Dormancy reuses both decoded optical stages')
outgoing.cleanup.destroy()
console.log('PASS outgoing inert subpage retains optics/opacity, then sleeps and reopens without rebuilding')

// A panel's masked viewport paints its rail after the external optical portal.
// Thumbs must remain above their own rail in the original DOM paint order.
for (const anchored of [false, true]) {
  const inline = fixture({ slider: true, portaled: true, nativeAnchors: anchored })
  inline.decode()
  assert.equal(inline.calls[0].el, inline.host, 'Panel slider samples its own rail on the original thumb')
  assert.equal(inline.panel.children.length, 1, 'No optical thumb underneath the scroll viewport')
  assert.equal(inline.host.style.getPropertyValue('anchor-name'), '', 'Inline thumb needs no external anchor')
  inline.springs[1].tick(1, 0)
  assert.equal(inline.calls[0].updates.at(-1).width, 42)
  assert.equal(inline.calls[0].updates.at(-1).radius, 14)
  inline.cleanup.setDormant(true)
  assert.equal(inline.calls[0].updates.at(-1).hidden, true)
  inline.cleanup.setDormant(false)
  assert.equal(inline.calls[0].el, inline.host, 'Wake preserves the original inline optical target')
  assert.notEqual(inline.host.style.visibility, 'hidden', 'Sleeping inline slider becomes visible on reopen')
  assert.equal(inline.calls.length, 1)
  inline.cleanup.destroy()
}
console.log('PASS panel slider optics stay above their own rail, preserve press geometry and reuse the inline controller after sleep')

// The real thumb/cap stays inline. A cap-free projection samples the finished
// panel outside its backdrop root and has no independent entry motion.
for (const anchored of [false, true]) for (const music of [false, true]) {
  const inline = fixture({ slider: true, portaled: true, nativeAnchors: anchored, withSubpage: true, withDock: true, withReveal: true, musicPanel: music, startAnimating: true })
  const optic = inline.calls[0].el
  assert.notEqual(optic, inline.host, 'Sampling must escape the filtered/masked panel')
  assert.equal(optic.parentElement, inline.dock)
  assert.equal(inline.host.parentElement, inline.group, 'The actual thumb and white cap stay on the rail')
  assert.equal(optic.dataset.glassModule, 'thumb-optics', 'Projection cannot match the white-thumb cap selector')
  assert.equal(optic.style.transition, 'none', 'No independent vertical entry transition')
  assert.equal(optic.style.opacity, '0', 'No extra glass shape is visible during loading')
  assert.equal(optic.style.top, '150px', 'Projection starts at the source position, never below the rail')
  inline.decode()
  assert(inline.host.hasAttribute('data-liquid-glass-active'))
  assert.equal(optic.style.opacity, '0', 'Decoding alone cannot reveal an external capsule')
  inline.springs[1].tick(1, 0)
  assert.equal(optic.style.opacity, '1')
  assert.equal(optic.style.getPropertyValue('--glass-press'), '1')
  assert.equal(inline.calls[0].updates.at(-1).refraction, 6)
  inline.host.getBoundingClientRect = () => ({ left: 130, top: 174, right: 172, bottom: 202, width: 42, height: 28 })
  inline.cleanup.refreshLayout()
  assert.equal(optic.style.top, '174px', 'Projection copies the current source position without a Y spring')
  assert.equal(optic.style.height, '28px')
  inline.page.dataset.glassPresence = 'closing'
  inline.cleanup.refreshLayout()
  assert.equal(inline.host.parentElement, inline.group, 'Closing keeps the painted cap within the panel')
  inline.page.dataset.glassPresence = 'closed'
  inline.cleanup.refreshLayout()
  assert.equal(optic.style.visibility, 'hidden', 'No projected glass survives a closed subpage')
  inline.cleanup.setDormant(true)
  assert.equal(optic.style.visibility, 'hidden')
  inline.page.dataset.glassPresence = 'opening'
  inline.cleanup.setDormant(false)
  assert.equal(inline.calls.length, 1, 'Reopen reuses the decoded projection')
  assert.equal(optic.style.opacity, '0', 'Reopen does not expose a stale pressed projection')
  inline.cleanup.destroy()
  assert.equal(inline.dock.children.length, 1, 'No cap is left outside a closing panel')
  assert.equal(inline.frames.size, 0)
}
assert.match(railCss, /\[data-glass-module='thumb'\]::after/,
  'Only the inline thumb paints the white cap')
console.log('PASS: range caps remain inline; cap-free refraction samples outside the panel, starts aligned and follows closing/dormancy.')

const delayedTrack = fixture({ portaled: true, nativeAnchors: true, withSubpage: true, withDock: true })
delayedTrack.calls[0].el.style.backdropFilter = 'url(#indicator-first)'
delayedTrack.observers[0].fn()
assert(!delayedTrack.group.hasAttribute('data-glass-track-active'))
delayedTrack.calls[1].el.style.backdropFilter = 'url(#track-later)'
delayedTrack.observers[0].fn()
assert(delayedTrack.group.hasAttribute('data-glass-track-active'), 'A later rail decode still completes indicator readiness')
delayedTrack.cleanup.destroy()

// A glass toolbar already owns its border and background. Its indicator must
// sample outside that backdrop root, without adding another full-row rail.
const article = fixture({ nativeAnchors: true, withDock: true, articleToolbar: true })
article.decode()
const articleOptic = article.calls[0].el
assert.equal(article.calls.length, 1, 'Article toolbar must not get a duplicate track filter/bottom rim')
assert.equal(article.group.children.length, 3, 'Keep only the original indicator and controls in the toolbar')
assert.equal(articleOptic.parentElement, article.body, 'Sample toolbar, card and image outside card containment')
assert.equal(articleOptic.style.zIndex, '25', 'Moving lens follows the sticky toolbar stacking level')
assert.equal(articleOptic.style.top, '150px', 'Document-level lens uses viewport coordinates')
const articleOrigin = article.springs[0].target
article.event(article.group, 'pointerdown', { button: 0, pointerId: 9, target: article.first })
article.springs[1].tick(1, 0)
article.event(article.group, 'pointermove', { pointerId: 9, clientX: 125, clientY: 0 })
article.springs[0].tick(articleOrigin + 40, 0)
const shiftRight = parseFloat(article.group.style.getPropertyValue('translate'))
assert(shiftRight > 0 && shiftRight <= 4, 'Existing article track follows a rightward drag without another optical track')
article.springs[0].tick(articleOrigin - 40, 0)
assert(parseFloat(article.group.style.getPropertyValue('translate')) < 0, 'Article track follows a leftward drag')
article.trackDeform(false)
article.cleanup.refreshQuality()
assert.equal(parseFloat(article.group.style.getPropertyValue('translate')), 0, 'Article track obeys its independent deformation setting')
article.trackDeform(true)
article.springs[1].tick(0, 0)
assert.equal(parseFloat(article.group.style.getPropertyValue('translate')), 0, 'Track returns to its resting position on release')
article.event(article.group, 'pointerup', { pointerId: 9 })
article.springs[0].tick(articleOrigin, 0)
assert.equal(article.calls.length, 1, 'Restoring track motion must not restore the duplicate bottom rail')
article.host.getBoundingClientRect = () => ({ left: 125, top: 140, right: 225, bottom: 200, width: 100, height: 60 })
article.cleanup.refreshLayout()
assert.equal(articleOptic.style.clipPath, '', 'The full upper/lower rounded rim can extend beyond the row')
article.host.getBoundingClientRect = () => ({ left: 180, top: 130, right: 280, bottom: 190, width: 100, height: 60 })
article.event(article.pageScroll, 'scroll')
assert.equal(articleOptic.style.left, '180px', 'Sticky movement aligns during the scroll event without a queued-frame offset')
assert.equal(articleOptic.style.top, '130px')
assert.equal(article.calls[0].updates.at(-1).blur, 0, 'Indicator glyphs remain clear')
article.cleanup.destroy()
assert.equal(article.group.style.getPropertyValue('translate'), '', 'Teardown restores the original toolbar position')
assert.equal(article.body.children.length, 1, 'Remove the document-level optical surface on teardown')
console.log('PASS: article indicator samples outside toolbar/card roots, retains upper/lower rims and adds no duplicate bottom rail.')

// Dropping onto a different article tool must transfer focus before activating
// it, just like a pointer click. HTMLElement.click() alone leaves the old tool
// focused, even after its expanded/selected presentation has changed.
{
  const tools = fixture({ nativeAnchors: true, withDock: true, articleToolbar: true })
  tools.first.removeAttribute('aria-current')
  tools.first.setAttribute('aria-expanded', 'true')
  tools.second.setAttribute('aria-expanded', 'false')
  let focused = tools.first
  const events = []
  for (const [button, name] of [[tools.first, 'find'], [tools.second, 'export']]) {
    button.focus = options => {
      assert.equal(options.preventScroll, true, 'Switching tools must not jump the article')
      focused = button; events.push(`focus:${name}`)
    }
    button.click = () => {
      assert.equal(focused === button, true, 'Focus must move before the original activation handler runs')
      tools.first.setAttribute('aria-expanded', String(button === tools.first))
      tools.second.setAttribute('aria-expanded', String(button === tools.second))
      events.push(`click:${name}`)
    }
  }
  const drag = (from, to, pointerId, cancel = false) => {
    tools.event(tools.group, 'pointerdown', { button: 0, pointerId, clientX: from.offsetLeft + 40, clientY: 20, target: from })
    tools.event(tools.group, 'pointermove', { pointerId, clientX: to.offsetLeft + 40, clientY: 20 })
    tools.event(tools.window, cancel ? 'pointercancel' : 'pointerup', { pointerId })
  }
  drag(tools.first, tools.second, 31)
  assert.equal(focused === tools.second, true, 'Dropped article tool must receive focus')
  assert.equal(tools.first.getAttribute('aria-expanded'), 'false')
  assert.equal(tools.second.getAttribute('aria-expanded'), 'true')
  assert.deepEqual(events, ['focus:export', 'click:export'])

  // Copy is a nested action, rather than one of the two panel triggers.
  const document = tools.body.ownerDocument
  const wrapper = tools.group.appendChild(document.createElement('div'))
  const copy = wrapper.appendChild(document.createElement('button'))
  const copyIcon = copy.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
  let copies = 0
  tools.group.addEventListener('click', event => {
    if (event.target === copy && !event.defaultPrevented) copies++
  })
  for (const [pointerType, pointerId] of [['mouse', 41], ['touch', 42]]) {
    tools.flushFrame()
    const updates = tools.calls[0].updates.length
    tools.event(tools.group, 'pointerdown', { button: 0, pointerId, pointerType, clientX: 215, clientY: 20, target: copyIcon })
    tools.event(tools.group, 'focusout', { target: tools.second, relatedTarget: copy })
    tools.event(tools.group, 'pointermove', { pointerId, pointerType, clientX: 216, clientY: 20 })
    tools.event(tools.window, 'pointerup', { pointerId, pointerType })
    tools.event(tools.group, 'click', { target: copy, isTrusted: true })
    tools.flushFrame()
    assert.equal(tools.calls[0].updates.length, updates, 'Pressing Copy must leave the indicator still')
    assert.equal(tools.second.getAttribute('aria-expanded'), 'true')
  }
  assert.equal(copies, 2, 'A fresh Copy press works even immediately after an indicator drag')
  events.length = 0
  drag(tools.second, tools.first, 32, true)
  assert.equal(focused === tools.second, true, 'A cancelled drag retains the active tool and focus')
  assert.equal(tools.second.getAttribute('aria-expanded'), 'true')
  assert.deepEqual(events, [])
  drag(tools.second, tools.first, 33)
  assert.equal(focused === tools.first, true, 'Reverse drag must focus the new article tool')
  assert.equal(tools.first.getAttribute('aria-expanded'), 'true')
  assert.equal(tools.second.getAttribute('aria-expanded'), 'false')
  assert.deepEqual(events, ['focus:find', 'click:find'])
  tools.flushFrame()
  const updates = tools.calls[0].updates.length
  tools.event(tools.group, 'keydown', { target: copy, key: 'Enter' })
  tools.event(tools.group, 'click', { target: copy, isTrusted: true })
  tools.event(tools.group, 'keyup', { target: copy, key: 'Enter' })
  tools.flushFrame()
  assert.equal(copies, 3, 'Keyboard Copy is independent of the preceding drag')
  assert.equal(tools.calls[0].updates.length, updates, 'Keyboard Copy must leave the indicator still')
  tools.cleanup.destroy()
}

for (const anchored of [false, true]) {
  const header = fixture({ nativeAnchors: anchored, withDock: true })
  header.decode()
  const optic = header.calls[0].el
  assert.equal(optic.parentElement, header.dock, 'Navbar lens escapes the filtered header to sample page/cards')
  assert.equal(optic.style.zIndex, '31', 'Ambient optics paints above the header stacking context')
  assert.equal(header.host.parentElement, header.group, 'Original navigation remains in place')
  if (!anchored) {
    assert.equal(optic.style.left, '125px')
    assert.equal(optic.style.top, '150px')
  }
  header.cleanup.destroy()
  assert.equal(header.dock.children.length, 1)
}

