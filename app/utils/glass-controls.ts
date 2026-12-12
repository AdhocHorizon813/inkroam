import type { GlassController } from '../vendor/liquidglass/liquid-glass.js'
import { currentGlassQuality } from './glass-quality-dom'

type Engine = typeof import('../vendor/liquidglass/liquid-glass.js')

type PanelBounds = { frame: DOMRect; view: DOMRect; revealBox?: DOMRect }

// Portaled optics share one scheduler per panel. It runs only while an
// animated subpage/accordion owns motion; incoming AND outgoing lenses follow.
type PanelMotion = {
  owners: Map<HTMLElement, Set<() => void>>
  moving: Set<HTMLElement>
  frame: number
  tick: () => void
  onStart: EventListener
  onEnd: EventListener
}
const panelMotions = new WeakMap<HTMLElement, PanelMotion>()
let nextOpticAnchor = 0

function findAppearanceSubpage(host: HTMLElement, panel: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = host
  while (node && node !== panel) {
    if (node.parentElement?.classList.contains('appearance-subpages')) return node
    node = node.parentElement
  }
  return null
}

function followOpticalMotion(panel: HTMLElement, owners: HTMLElement[], align: () => void) {
  let motion = panelMotions.get(panel)
  if (!motion) {
    const state: PanelMotion = { owners: new Map(), moving: new Set(), frame: 0, tick: () => {},
      onStart: () => {}, onEnd: () => {} }
    const alignMoving = () => {
      const callbacks = new Set<() => void>()
      for (const owner of state.moving) {
        for (const callback of state.owners.get(owner) ?? []) callbacks.add(callback)
      }
      callbacks.forEach(callback => callback())
    }
    const tick = () => {
      state.frame = 0
      alignMoving()
      for (const owner of state.moving) {
        if (!owner.isConnected || !(owner.getAnimations?.() ?? []).some(animation =>
          animation.playState === 'running' || animation.pending)) state.moving.delete(owner)
      }
      if (state.moving.size) state.frame = requestAnimationFrame(tick)
    }
    state.tick = tick
    state.onStart = event => {
      const owner = event.target as HTMLElement
      if (!state.owners.has(owner)) return
      state.moving.add(owner)
      alignMoving()
      if (!state.frame) state.frame = requestAnimationFrame(tick)
    }
    state.onEnd = event => {
      if (!state.moving.has(event.target as HTMLElement)) return
      // Multiple properties can end independently; the next frame checks the
      // browser's remaining animations, including cancelled/reversed motion.
      alignMoving()
      if (!state.frame) state.frame = requestAnimationFrame(tick)
    }
    for (const name of ['transitionrun', 'transitionstart', 'animationstart']) panel.addEventListener(name, state.onStart)
    for (const name of ['transitionend', 'transitioncancel', 'animationend', 'animationcancel']) panel.addEventListener(name, state.onEnd)
    panelMotions.set(panel, state)
    motion = state
  }
  for (const owner of owners) {
    let callbacks = motion.owners.get(owner)
    if (!callbacks) { callbacks = new Set(); motion.owners.set(owner, callbacks) }
    callbacks.add(align)
    // Lazy glass can attach after transitionstart, including a running WAAPI
    // panel morph. Seed the shared follower instead of waiting for a new event.
    if ((owner.getAnimations?.() ?? []).some(animation =>
      animation.playState === 'running' || animation.pending)) motion.moving.add(owner)
  }
  if (motion.moving.size && !motion.frame) motion.frame = requestAnimationFrame(motion.tick)
  return () => {
    const state = panelMotions.get(panel)
    if (!state) return
    for (const owner of owners) {
      const callbacks = state.owners.get(owner)
      callbacks?.delete(align)
      if (!callbacks?.size) { state.owners.delete(owner); state.moving.delete(owner) }
    }
    if (state.owners.size) return
    cancelAnimationFrame(state.frame)
    for (const name of ['transitionrun', 'transitionstart', 'animationstart']) panel.removeEventListener(name, state.onStart)
    for (const name of ['transitionend', 'transitioncancel', 'animationend', 'animationcancel']) panel.removeEventListener(name, state.onEnd)
    panelMotions.delete(panel)
  }
}

// Adapted from gentpan/liquidglass LgSegmented/LgNavbar/LgSlider (MIT, pinned
// 068ad226). Original controls keep all text and hit targets. Moving lenses
// escape filtered panels/headers so their backdrop includes the completed
// owner, real controls and underlying page instead of isolated glyphs/rails.
export function attachGlassControl(host: HTMLElement, engine: Engine) {
  const slider = host.dataset.glassModule === 'thumb'
  const group = slider ? host.closest<HTMLElement>('.glass-range, .music-progress') : host.parentElement
  if (!group) return { destroy() {} }
  const input = slider ? group.querySelector<HTMLInputElement>('input[type="range"]') : null
  const musicProgress = group.classList.contains('music-progress')
  const navbar = group.classList.contains('main-nav')
  const articleToolbar = group.classList.contains('article-tools__actions')
  // These owners already paint their own glass. A second full-size rail adds
  // another refractive/shadow edge below the toolbar's existing bottom edge.
  const hasTrack = !slider && !navbar && !articleToolbar
  const buttons = slider ? [] : Array.from(group.children).filter((child): child is HTMLElement =>
    child instanceof HTMLElement && (child.tagName === 'BUTTON' || child.tagName === 'A')
    && !child.classList.contains('theme-toggle'))
  if (slider ? !input : !buttons.length) return { destroy() {} }

  const oldStyles = ['left', 'top', 'width', 'height', 'transform', 'margin-left', 'border-radius', 'transition', 'filter', 'backdrop-filter', '-webkit-backdrop-filter', 'anchor-name', 'visibility']
    .map(name => [name, host.style.getPropertyValue(name), host.style.getPropertyPriority(name)] as const)
  const oldGroupStyles = ['anchor-name', 'translate'].map(name =>
    [name, group.style.getPropertyValue(name), group.style.getPropertyPriority(name)] as const)
  // The rail paints below the controls; the moving optical stage samples
  // above the completed owner without moving labels or native hit targets.
  const panel = host.closest<HTMLElement>('.appearance-panel, .music-panel')
  const navbarSurface = navbar ? host.closest<HTMLElement>('.site-header') : null
  const opticalOwner = panel ?? navbarSurface ?? (articleToolbar ? group : null)
  const scroller = panel ? host.closest<HTMLElement>('.appearance-panel__scroll, .music-scroll')
    : articleToolbar ? host.closest<HTMLElement>('.page-scroll') : null
  const opticalScroller = scroller ?? navbarSurface?.closest<HTMLElement>('.page-scroll')
  const reveal = host.closest<HTMLElement>('.glass-settings__reveal')
  const subpage = panel ? findAppearanceSubpage(host, panel) : null
  // A moving indicator inside the filtered appearance panel cannot see the
  // ambient page: both the panel backdrop-filter and scroll mask isolate it.
  // A viewport-positioned sibling of the panel samples the finished panel,
  // track and page without copying background images or moving the real buttons.
  // The phone panel is fixed, so a dock-relative absolute sibling cannot resolve
  // its anchors across that containing-block boundary.
  // Article cards can establish a fixed containing block via contain:layout.
  // Put their moving lens at the document root so viewport coordinates and
  // the backdrop include the finished toolbar, card and page image together.
  const opticalDock = articleToolbar ? document.body
    : panel?.closest<HTMLElement>('.appearance-dock, .music-dock')
      ?? navbarSurface?.parentElement ?? null
  // The real thumb and its white cap remain on the rail. Only its transparent
  // optical projection escapes the panel's backdrop root; it must never paint
  // a second cap or run an independent position/entry animation.
  const portaled = Boolean(panel && scroller && hasTrack)
  const movingPortaled = Boolean(opticalDock && (scroller || navbarSurface || articleToolbar))
  // A JavaScript scroll handler + rAF follows one composited frame behind touch
  // scrolling. On Blink, CSS anchor positioning lets the compositor tether an
  // out-of-scroller indicator lens directly to its real source.
  // Keep the measured-position path for browsers without native anchors.
  const nativeAnchored = !slider && !articleToolbar && (portaled || movingPortaled) && typeof CSS !== 'undefined'
    && CSS.supports('anchor-name: --inkroam-optic-probe')
    && CSS.supports('position-anchor: --inkroam-optic-probe')
    && CSS.supports('top: anchor(top)')
    && CSS.supports('position-visibility: anchors-visible')
  const lens = hasTrack ? document.createElement('span') : host
  if (hasTrack) {
    lens.className = 'glass-control-optics glass-track-optics'
    lens.dataset.glassModule = 'track'
    lens.setAttribute('aria-hidden', 'true')
    if (nativeAnchored) {
      const anchor = `--inkroam-optic-${++nextOpticAnchor}`
      group.style.setProperty('anchor-name', anchor)
      lens.style.setProperty('position-anchor', anchor)
      lens.style.setProperty('left', 'anchor(left)')
      lens.style.setProperty('top', 'anchor(top)')
      lens.style.setProperty('width', 'anchor-size(width)')
      lens.style.setProperty('height', 'anchor-size(height)')
      lens.style.setProperty('position-visibility', 'anchors-visible')
    }
    if (portaled) panel!.insertBefore(lens, panel!.firstChild)
    else group.insertBefore(lens, group.firstChild)
  }
  const movingLens = movingPortaled ? document.createElement('span') : null
  if (movingLens) {
    movingLens.className = `glass-control-optics ${slider ? 'glass-thumb-optics' : 'glass-indicator-optics'}`
    movingLens.style.position = 'fixed'
    movingLens.style.transition = 'none'
    if (slider) movingLens.style.opacity = '0'
    const stackingOwner = articleToolbar ? group.closest<HTMLElement>('.article-tools') ?? group : opticalOwner!
    movingLens.style.zIndex = String((Number(getComputedStyle(stackingOwner).zIndex) || 0) + 1)
    // Deliberately distinct from thumb: the white ::after belongs exclusively
    // to the original inline element, never this sampling projection.
    movingLens.dataset.glassModule = slider ? 'thumb-optics' : 'indicator'
    movingLens.setAttribute('aria-hidden', 'true')
    if (nativeAnchored) {
      const anchor = `--inkroam-optic-${++nextOpticAnchor}`
      host.style.setProperty('anchor-name', anchor)
      movingLens.style.setProperty('position-anchor', anchor)
      movingLens.style.setProperty('left', 'anchor(left)')
      movingLens.style.setProperty('top', 'anchor(top)')
      movingLens.style.setProperty('width', 'anchor-size(width)')
      movingLens.style.setProperty('height', 'anchor-size(height)')
      movingLens.style.setProperty('position-visibility', 'anchors-visible')
    }
    opticalDock!.appendChild(movingLens)
  }
  const opticalTarget = movingLens ?? host

  let controller: GlassController | undefined
  let trackController: GlassController | undefined
  let sleepingFilter = '', sleepingTrackFilter = ''
  let trackOrigin = 0
  let ready = false, disposed = false, initialized = false
  let x = 0, velocity = 0, press = 0, targetWidth = 0, targetHeight = 0, targetY = 0
  // The first Navbar link is the two-Hanzi "文章" tab. Its rendered width
  // follows the responsive CSS, so it defines the pressed width on every layout.
  let navbarReferenceWidth = navbar ? buttons[0]!.offsetWidth : 0
  function syncNavbarReferenceWidth() {
    if (navbar && buttons[0]!.offsetWidth > 0) navbarReferenceWidth = buttons[0]!.offsetWidth
  }
  let pressedPointer: number | null = null
  let dragStartX = 0, dragStartY = 0, dragged = false, suppressClick = false
  let clickTimer = 0
  let dragChoice: HTMLElement | null = null
  let releasePending = false, releaseFrame = 0
  let inflationX = 1, inflationY = 1
  let quality = currentGlassQuality(host.offsetWidth, host.offsetHeight, host.dataset.glassTheme, host)
  let timeout = 0
  let resize: ResizeObserver | undefined
  let state: MutationObserver | undefined
  const cleanups: (() => void)[] = []
  const listen = (el: EventTarget, name: string, fn: EventListener) => {
    el.addEventListener(name, fn)
    cleanups.push(() => el.removeEventListener(name, fn))
  }
  // One clock per control: integrate every moving axis before measuring or
  // writing the lens. Immediate assignments still finish in the current task.
  let motionFrame = 0, ticket = 0, batching = false, needsPaint = false
  const steps = new Map<number, FrameRequestCallback>()
  function batchMotion(change: () => void) {
    if (batching) { change(); return }
    batching = true
    try { change() } finally { batching = false }
    if (needsPaint) { needsPaint = false; render() }
  }
  const clock = {
    request(step: FrameRequestCallback) {
      steps.set(++ticket, step)
      if (!motionFrame) motionFrame = requestAnimationFrame(now => {
        motionFrame = 0
        const end = ticket
        batchMotion(() => {
          for (const [id, advance] of steps) {
            if (id > end) break
            steps.delete(id)
            advance(now)
          }
        })
      })
      return ticket
    },
    cancel(id: number) {
      steps.delete(id)
      if (!steps.size && motionFrame) {
        cancelAnimationFrame(motionFrame)
        motionFrame = 0
      }
    },
  }
  function spring(initial: number, change: (value: number, speed: number) => void, config: { stiffness: number; damping: number }) {
    return engine.createSpring(initial, (value, speed) => {
      change(value, speed)
      if (batching) needsPaint = true
      else render()
    }, { ...config, clock })
  }
  const position = spring(0, (value, speed) => { x = value; velocity = speed; finishRelease() },
    { stiffness: slider ? 900 : 1000, damping: slider ? 50 : 2 * Math.sqrt(1000) })
  const pressure = spring(0, value => { press = value },
    { stiffness: slider ? 520 : 1000, damping: slider ? 32 : 2 * Math.sqrt(1000) })
  const widthSpring = spring(0, value => { targetWidth = value }, { stiffness: 380, damping: 32 })
  const heightSpring = spring(0, value => { targetHeight = value }, { stiffness: 380, damping: 32 })
  const verticalSpring = spring(0, value => { targetY = value }, { stiffness: 380, damping: 32 })
  // Separate underdamped axes reproduce the lifted, soft lens
  // DampedDragAnimation. Stiffness/damping ratios converted to unit-mass springs.
  const inflationSpringX = spring(1, value => { inflationX = value }, { stiffness: 250, damping: 2 * .6 * Math.sqrt(250) })
  const inflationSpringY = spring(1, value => { inflationY = value }, { stiffness: 250, damping: 2 * .7 * Math.sqrt(250) })
  function pressIndicator() {
    if (pressedPointer === null || press < .01) trackOrigin = x
    releasePending = false
    pressure.set(1)
    if (!slider) { inflationSpringX.set(78 / 56); inflationSpringY.set(78 / 56) }
  }
  function finishRelease() {
    if (!releasePending || disposed || pressedPointer !== null) return
    const centers = buttons.map(button => button.offsetLeft + button.offsetWidth / 2)
    const threshold = Math.max(1, (Math.max(...centers) - Math.min(...centers)) * .025)
    if (Math.abs(x - position.target) > threshold) return
    releasePending = false
    pressure.set(0)
    inflationSpringX.set(1); inflationSpringY.set(1)
  }
  let alignFrame = 0
  function alignTrackOptics(bounds?: PanelBounds) {
    // Native anchors transfer bounds, not paint geometry. Without the same
    // CSS radius, Blink composites a pale rectangular backdrop outside the
    // rounded source even though the SVG displacement map itself is rounded.
    const trackRadius = parseFloat(getComputedStyle(group!).borderTopLeftRadius) || 14
    lens.style.borderRadius = `${trackRadius}px`
    // Portals inherit panel opacity/transform, but not subpage/reveal opacity.
    // Multiply just the escaped ancestors, so parent fading is applied once.
    let opacity = 1
    for (const node of [subpage, reveal]) {
      if (node) opacity *= Number(getComputedStyle(node).opacity || 1)
    }
    lens.style.opacity = String(opacity)
    if (!bounds) {
      // Do not pin visibility to an old scroll rect: Blink follows the anchor
      // asynchronously. JS clipping is needed only during escaped owner motion.
      lens.style.visibility = ''
      lens.style.clipPath = ''
      return
    }
    const box = group!.getBoundingClientRect()
    // Portaled optics must follow the accordion's clipping as it opens/closes.
    const { frame, view, revealBox } = bounds
    const viewTop = Math.max(view.top, revealBox?.top ?? view.top)
    const viewBottom = Math.min(view.bottom, revealBox?.bottom ?? view.bottom)
    const sx = frame.width / Math.max(1, panel!.offsetWidth)
    const sy = frame.height / Math.max(1, panel!.offsetHeight)
    if (!nativeAnchored) {
      lens.style.left = `${(box.left - frame.left) / sx - panel!.clientLeft}px`
      lens.style.top = `${(box.top - frame.top) / sy - panel!.clientTop}px`
      lens.style.width = `${group!.clientWidth}px`
      lens.style.height = `${group!.offsetHeight}px`
    }
    // `v-show` keeps the other appearance subpage mounted but not rendered, so a
    // lens that was visible a moment ago must not keep painting at its stale rect.
    const rendered = box.width >= 1 && box.height >= 1
    lens.style.visibility = !rendered || box.bottom <= viewTop || box.top >= viewBottom ? 'hidden' : ''
    // Clip to the VIEWPORT, not the rail's own rounded border box. Zero-clamping
    // these insets cut off every outer shadow during subpage motion; removing
    // the clip after entry then made the shadow pop in. Negative insets retain
    // its visible overflow while still clipping at the real viewport/reveal.
    lens.style.clipPath = `inset(${(viewTop - box.top) / sy}px ${(box.right - view.right) / sx}px ${(box.bottom - viewBottom) / sy}px ${(view.left - box.left) / sx}px)`
  }
  function alignMovingOptics(bounds?: PanelBounds) {
    if (!movingLens || !opticalDock || !opticalOwner) return
    const source = host.getBoundingClientRect()
    const view = bounds?.view ?? scroller?.getBoundingClientRect()
      ?? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
    // A raised article indicator extends above/below the row. Clipping it to
    // that row cuts off exactly the curved rim that must refract other layers.
    const frame = articleToolbar
      ? host.closest<HTMLElement>('.article-page, .standard-page')?.getBoundingClientRect() ?? view
      : bounds?.frame ?? opticalOwner.getBoundingClientRect()
    const revealBox = bounds?.revealBox ?? reveal?.getBoundingClientRect()
    // Accordion/subpage bounds clip vertically during reveal and page motion.
    // Their content width is not the horizontal viewport: a pressed endpoint
    // grows beyond that width and must retain its full rounded optical edge.
    const subpageBox = subpage?.parentElement?.getBoundingClientRect()
    const verticalBounds = [view, frame, revealBox, subpageBox].filter((box): box is DOMRect => Boolean(box))
    const left = Math.max(view.left, frame.left)
    const top = Math.max(...verticalBounds.map(box => box.top))
    const right = Math.min(view.right, frame.right)
    const bottom = Math.min(...verticalBounds.map(box => box.bottom))
    if (!nativeAnchored) {
      // Match the fixed lens's viewport coordinate system, including animated
      // source transforms. The dock only owns stacking/lifetime, not geometry.
      movingLens.style.left = `${source.left}px`
      movingLens.style.top = `${source.top}px`
      movingLens.style.width = `${source.width}px`
      movingLens.style.height = `${source.height}px`
    }
    if (source.width < 1 || source.height < 1
      || source.right <= left || source.left >= right || source.bottom <= top || source.top >= bottom) {
      movingLens.style.visibility = 'hidden'
      return
    }
    // Follow every escaped ancestor, including disabled groups, only once.
    // The dock's own opacity is inherited by the sibling lens already.
    let opacity = 1
    for (let owner: HTMLElement | null = host; owner && owner !== opticalDock; owner = owner.parentElement) {
      opacity *= Number(getComputedStyle(owner).opacity || 1)
    }
    movingLens.style.opacity = String(opacity * (slider ? Math.max(0, Math.min(1, press)) : 1))
    movingLens.style.visibility = ''
    const insetTop = Math.max(0, top - source.top)
    const insetRight = Math.max(0, source.right - right)
    const insetBottom = Math.max(0, source.bottom - bottom)
    const insetLeft = Math.max(0, left - source.left)
    const radius = parseFloat(host.style.borderRadius) || 10
    movingLens.style.clipPath = (insetTop || insetRight || insetBottom || insetLeft)
      ? `inset(${insetTop}px ${insetRight}px ${insetBottom}px ${insetLeft}px round ${radius}px)`
      : ''
  }
  function alignAllOptics() {
    if (disposed || (!portaled && !movingLens)) return
    // Outgoing pages stay visible while inert. Hide both projections only
    // after the source actually leaves layout or its close animation ends.
    if (host.closest('[data-glass-presence="closed"]') || host.offsetParent === null) {
      if (portaled) lens.style.visibility = 'hidden'
      if (movingLens) movingLens.style.visibility = 'hidden'
      return
    }
    const clipTrack = portaled && (!nativeAnchored || [subpage, reveal].some(owner =>
      owner?.dataset.glassPresence === 'opening' || owner?.dataset.glassPresence === 'closing'))
    // Both lenses are out of flow. Snapshot their common ancestors before
    // positioning either lens; a later scroll or spring tick measures anew.
    const bounds = clipTrack && panel && scroller ? {
      frame: panel.getBoundingClientRect(),
      view: scroller.getBoundingClientRect(),
      revealBox: reveal?.getBoundingClientRect(),
    } : undefined
    if (portaled) alignTrackOptics(bounds)
    alignMovingOptics(bounds)
  }
  const queueAlign = () => {
    if (!alignFrame) alignFrame = requestAnimationFrame(() => { alignFrame = 0; alignAllOptics() })
  }
  if (opticalScroller && (movingLens || (portaled && !nativeAnchored))) {
    // Native CSS anchors follow scrolling without a JS position follower.
    // The escaped indicator still needs a scroll-time CLIP update.
    // One article indicator follows the sticky row before the next paint;
    // other controls retain native anchors and the shared queued clip update.
    listen(opticalScroller, 'scroll', articleToolbar ? alignAllOptics : queueAlign)
  }
  if (articleToolbar && movingLens) listen(window, 'resize', queueAlign)
  if (portaled || movingLens) cleanups.push(followOpticalMotion(opticalOwner!,
    [movingLens ? opticalOwner : null, subpage, reveal].filter((owner): owner is HTMLElement => Boolean(owner)),
    alignAllOptics))
  function render() {
    if (!controller || disposed || host.hasAttribute('data-liquid-glass-dormant')) return
    // Motion stretches the lens, never the original text or hit targets.
    const stretch = quality.deform === false || (!slider && dragged) ? 0 : Math.min(slider ? 10 : 14, Math.abs(velocity) * .02)
    const deformation = quality.deform !== false ? press : 0
    const progress = Math.max(0, Math.min(1, press))
    const gw = group!.clientWidth, gh = group!.offsetHeight
    const trackRadius = trackController ? parseFloat(getComputedStyle(group!).borderTopLeftRadius) || 14 : 0
    const speed = velocity / Math.max(1, gw) / 10
    const clampSpeed = (v: number) => Math.max(-.2, Math.min(.2, v))
    // Lift slightly past the rail, without a fixed 24px vertical expansion.
    // Use fixed-pixel
    // horizontal growth so wide labels do not create an excessively wide lens.
    const liftX = (inflationX - 1) / (78 / 56 - 1)
    const liftY = (inflationY - 1) / (78 / 56 - 1)
    // Navbar retains the responsive two-Hanzi Selected baseline, but its
    // pressed width needs less extra padding than larger tool indicators.
    const pressWidth = navbar ? 12 : 20
    const extraWidth = quality.deform === false ? 0 : Math.max(-2, Math.min(26,
      pressWidth * liftX + 16 * clampSpeed(speed * .75)))
    const verticalLift = navbar ? targetHeight * .22 : Math.min(targetHeight * .34,
      Math.max(targetHeight * .22, gh - targetHeight + 4))
    const extraHeight = quality.deform === false ? 0 : verticalLift * liftY
    const sy = quality.deform === false ? 1 : 1 - clampSpeed(speed * .25)
    // Only while the Navbar lens inflates, morph its base width toward a
    // two-Hanzi tab. Search stays narrow at rest, but its fully pressed size
    // matches the text tabs (including responsive breakpoint differences).
    const navWidthLift = navbar && quality.deform !== false && navbarReferenceWidth > 0
      ? (navbarReferenceWidth - targetWidth) * Math.max(0, Math.min(1, liftX))
      : 0
    const w = slider ? 28 + deformation * 14 + stretch : Math.max(1, targetWidth + navWidthLift + extraWidth)
    const h = slider ? 18 + deformation * 10 - stretch * .2 : Math.max(16, (targetHeight + extraHeight) * sy)
    const left = x - w / 2
    const top = targetY - h / 2
    // Navbar uses Inkroam's existing compact 9px corner, not a half-height pill.
    const radius = slider ? h / 2 : Math.min(navbar ? 9 : 10, h / 2)
    quality = currentGlassQuality(w, h, host.dataset.glassTheme, host)
    // A sliding indicator refracts button labels as part of its backdrop.
    // Keep those glyphs legible at every clarity: the pill never frosts.
    // The separate rail (and actual range thumbs) still follow their clarity.
    controller.update({ x: 0, y: 0, width: w, height: h, radius,
      blur: slider ? quality.blur : 0, mapScale: quality.mapScale, ior: quality.ior,
      maxFps: quality.maxFps, settleDelay: quality.settleDelay,
      edgeSoftness: quality.edgeSoftness, rimGlow: 0, boundedBezel: true,
      // Both controls bend along the actual rounded silhouette. Keep the
      // slider's existing 0.9 * half-height band, with a circular falloff so
      // the whole curved rim participates instead of a steep, narrow fringe.
      opticalProfile: 'circular' as const,
      refractionHeight: slider ? Math.min(w, h) * .45
        : Math.max(.5, Math.min(w, h) * .22 * progress),
      // Keep the original restrained optical reach. Ambient page sampling is
      // fixed by the escaped backdrop layer, not by dragging central labels
      // or the rail into the outer rim and producing duplicate content.
      refraction: slider ? 6 : Math.min(w, h) * .26 * progress,
      specular: slider ? quality.specular : .5,
      specularAmbient: quality.specularAmbient,
      ...(!slider ? {
        rimOpacity: progress,
      } : {}) })
    // Transform on the old host is replaced only while the experiment owns it.
    // Positioning still uses its original containing block (music ball is nested).
    const nested = musicProgress
    host.style.left = `${nested ? 0 : left}px`
    host.style.top = nested ? '50%' : `${top}px`
    host.style.width = `${w}px`
    host.style.height = `${h}px`
    host.style.borderRadius = `${radius}px`
    host.style.transform = nested ? 'translate(-50%, -50%)' : 'none'
    host.style.marginLeft = '0'
    host.style.transition = 'none'
    host.style.setProperty('--glass-press', String(progress))
    if (movingLens) {
      movingLens.style.borderRadius = `${radius}px`
      movingLens.style.setProperty('--glass-press', String(progress))
    }
    // Track motion does not require a second optical surface. The article
    // toolbar already owns its glass, but still follows the dragged indicator.
    if (trackController || articleToolbar) {
      const trackDeform = articleToolbar
        ? currentGlassQuality(gw, gh, group!.dataset.glassTheme, group!).deform
        : quality.deform
      const fraction = Math.max(-1, Math.min(1, (x - trackOrigin) / Math.max(1, gw)))
      const shift = trackDeform === false ? 0 : Math.sign(fraction) * 4 * (1 - (1 - Math.abs(fraction)) ** 3) * progress
      group!.style.setProperty('translate', `${shift}px 0`)
    }
    if (trackController) {
      const growth = quality.deform === false ? 0 : 2 * progress
      // A small lift of the whole rail, independent of the selected tab width.
      lens.style.transform = `scale(${1 + growth / Math.max(1, gw)}, ${1 + growth / Math.max(1, gh)})`
      if (!portaled) {
        lens.style.left = '0'; lens.style.top = '0'
        lens.style.width = `${gw}px`; lens.style.height = `${gh}px`
        lens.style.borderRadius = `${trackRadius}px`
      }
      const trackQuality = currentGlassQuality(gw, gh, host.dataset.glassTheme, host)
      // The previous fixed light tint stayed hazy even at 100% clarity.
      // Blur controls diffusion; this complementary low-alpha tint controls
      // the rail's visible frosting without changing the displacement map.
      // At 0% clarity keep the original tint; at 100% retain only 12% of it.
      const frost = Math.max(0, Math.min(1, trackQuality.blur / 24))
      const tintStrength = `${Math.round((.12 + .88 * frost) * 1000) / 10}%`
      if (lens.style.getPropertyValue('--glass-track-tint-strength') !== tintStrength) {
        lens.style.setProperty('--glass-track-tint-strength', tintStrength)
      }
      trackController.update({ width: gw, height: gh,
        radius: trackRadius,
        ...trackQuality,
      })
    }
    alignAllOptics()
  }

  // Only the row's mode buttons own the pill. Copy-link and the slotted sidebar
  // toggle both wear `.article-copy-action`: they are one-shot actions whose
  // aria-expanded belongs to another panel, so they must never drag the
  // indicator past 导出正文.
  const actionsOnly = Boolean(group!.classList.contains('article-tools__actions'))
  const ownsIndicator = (b: HTMLElement) => !actionsOnly || !b.classList.contains('article-copy-action')
  function selected() {
    return buttons.find(b => ownsIndicator(b)
      && (b.getAttribute('aria-expanded') === 'true'
      || b.getAttribute('aria-current') === 'page'
      || b.getAttribute('aria-pressed') === 'true' || b.classList.contains('active')
      || b.classList.contains('router-link-active'))) ?? buttons[0]!
  }
  function target(button: HTMLElement, immediate = false) {
    // A spring can render immediately. Measure the chosen button before
    // starting any spring so all four targets use the same layout.
    const width = button.offsetWidth
    const height = button.offsetHeight
    const center = button.offsetLeft + width / 2
    const centerY = button.offsetTop + height / 2
    if (!slider && initialized && !immediate && Math.abs(center - position.target) > .5) {
      pressIndicator()
      releasePending = pressedPointer === null
    }
    batchMotion(() => {
      widthSpring.set(width, { immediate })
      heightSpring.set(height, { immediate })
      verticalSpring.set(centerY, { immediate })
      position.set(center, { immediate })
    })
  }
  function readRange(immediate = false) {
    if (!input || host.hasAttribute('data-liquid-glass-dormant')) return
    const min = Number(input.min || 0), max = Number(input.max || 100)
    let ratio = max > min ? (Number(input.value) - min) / (max - min) : 0
    if (musicProgress) ratio = Number(group!.style.getPropertyValue('--music-progress') || ratio)
    ratio = Math.max(0, Math.min(1, ratio))
    const nativeSize = musicProgress ? 0 : input.classList.contains('music-range') ? 11 : 16
    const rtl = getComputedStyle(input).direction === 'rtl'
    const fraction = rtl ? 1 - ratio : ratio
    const travel = Math.max(0, input.clientWidth - nativeSize)
    const center = input.offsetLeft + nativeSize / 2 + fraction * travel
    targetY = input.offsetTop + input.offsetHeight / 2
    host.dataset.disabled = String(input.matches(':disabled'))
    position.set(center, { immediate: immediate || (musicProgress && pressedPointer === null) })
  }
  function refresh() {
    if (disposed || host.hasAttribute('data-liquid-glass-dormant')) return
    syncNavbarReferenceWidth()
    if (slider) readRange(!initialized)
    else if (!dragged) target(selected(), !initialized)
    initialized = true
  }
  function release() {
    if (pressedPointer !== null && group!.hasPointerCapture?.(pressedPointer)) group!.releasePointerCapture(pressedPointer)
    pressedPointer = null; dragged = false; dragChoice = null
    if (disposed) return
    if (slider) pressure.set(0)
    else {
      releasePending = true
      cancelAnimationFrame(releaseFrame)
      // Native click selection lands after pointerup. Wait one frame before
      // checking arrival; do not deflate while still travelling to the new tab.
      releaseFrame = requestAnimationFrame(() => { releaseFrame = 0; finishRelease() })
    }
  }
  function refreshQuality() {
    if (host.hasAttribute('data-liquid-glass-dormant')) return
    quality = currentGlassQuality(host.offsetWidth, host.offsetHeight, host.dataset.glassTheme, host)
    render()
  }

  function activateDecodedControl() {
    if (disposed || (ready && !hasTrack) || !opticalTarget.style.backdropFilter.includes('url(')) return
    // Geometry must already match the inline source on the first visible
    // frame. A decoded filter must not reveal a stale/default fixed position.
    alignAllOptics()
    ready = true
    clearTimeout(timeout)
    host.setAttribute('data-liquid-glass-control', '')
    host.setAttribute('data-liquid-glass-active', '')
    if (movingLens) {
      movingLens.setAttribute('data-liquid-glass-control', '')
      movingLens.setAttribute('data-liquid-glass-active', '')
    }
    if (hasTrack && lens.style.backdropFilter.includes('url(')) {
      lens.setAttribute('data-liquid-glass-control', '')
      lens.setAttribute('data-liquid-glass-active', '')
      group!.setAttribute('data-glass-track-active', '')
    }

    if (!hasTrack || lens.style.backdropFilter.includes('url(')) decoded.disconnect()
  }
  const decoded = new MutationObserver(activateDecodedControl)
  decoded.observe(opticalTarget, { attributes: true, attributeFilter: ['style'] })
  if (hasTrack) decoded.observe(lens, { attributes: true, attributeFilter: ['style'] })
  // The sampling projection sees the completed panel, rail and page. The
  // inline range thumb alone owns its hit target, white cap and motion.
  try {
    controller = engine.createGlass(opticalTarget, { mode: 'backdrop', refraction: slider ? 6 : navbar ? 8 : 5,
      bezel: slider ? .9 : navbar ? .6 : .35, curvature: slider || navbar ? 3 : 4,
      chroma: 0, specular: slider ? quality.specular : .5, specularAmbient: quality.specularAmbient, specularWidth: 1,
      opticalProfile: 'circular', refractionHeight: slider ? 18 * .45 : .5,
      ...(!slider ? { lightAngle: 45, refraction: 0, rimOpacity: 0 } : {}),
      rimGlow: 0, boundedBezel: true,
      blur: slider ? quality.blur : 0, mapScale: quality.mapScale, edgeSoftness: quality.edgeSoftness, ior: quality.ior,
      maxFps: quality.maxFps, settleDelay: quality.settleDelay })
    if (hasTrack) trackController = engine.createGlass(lens, {
      mode: 'backdrop', opticalProfile: 'circular', refractionHeight: 8,
      refraction: 12, chroma: 0, lightAngle: 45,
      // quality already supplies rimGlow: 0 and boundedBezel: true.
      ...quality,
    })
  } catch (error) { destroy(); throw error }
  resize = new ResizeObserver(() => { refresh(); queueAlign() })
  resize.observe(group)
  if (reveal) resize.observe(reveal)
  if (portaled || movingLens) resize.observe(opticalOwner!)
  buttons.forEach(button => resize.observe(button))
  state = new MutationObserver(refresh)
  if (input) {
    state.observe(input, { attributes: true, attributeFilter: ['value', 'min', 'max', 'style', 'disabled'] })
    // Existing player RAF writes the fractional progress here. No second clock.
    if (musicProgress) state.observe(group, { attributes: true, attributeFilter: ['style'] })
    listen(input, 'input', () => readRange())
    listen(input, 'change', () => readRange())
    // Vue may update only the .value property; GlassRange signals its update hook.
    listen(group, 'inkroam:range-update', () => readRange())
  } else {
    // Only the mode buttons drive the pill. A copy/sidebar action flips its own
    // attributes; observing them made every sidebar toggle re-target and re-press
    // the indicator — the "slider wakes up" the copy link never caused.
    buttons.filter(ownsIndicator).forEach(button => {
      state!.observe(button, { attributes: true, childList: true, subtree: true,
        attributeFilter: ['aria-current', 'aria-pressed', 'aria-expanded', 'class', 'disabled'] })
    })
  }
  listen(group, 'pointerdown', e => {
    const event = e as PointerEvent
    const control = (event.target as Element)?.closest('input, button, a')
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !control || control.matches(':disabled')) return
    // Parity with the copy link: actions that never own the pill must not raise
    // its pressure either.
    if (!slider && !ownsIndicator(control as HTMLElement)) return
    suppressClick = false
    // The copy action shares the article row but does not select a panel.
    if (articleToolbar && !buttons.includes(control as HTMLElement)) return
    pressedPointer = event.pointerId; pressIndicator()
    if (!slider && buttons.includes(control as HTMLElement)) {
      dragStartX = event.clientX; dragStartY = event.clientY; dragged = false
    }
  })
  listen(group, 'pointermove', e => {
    const event = e as PointerEvent
    if (slider || event.pointerId !== pressedPointer) return
    const dx = event.clientX - dragStartX, dy = event.clientY - dragStartY
    if (!dragged && (Math.abs(dx) < 6 || Math.abs(dy) > Math.abs(dx))) return
    if (!dragged) {
      group!.setPointerCapture?.(event.pointerId)
      widthSpring.stop(); heightSpring.stop(); verticalSpring.stop()
    }
    dragged = true
    event.preventDefault()
    const box = group!.getBoundingClientRect()
    const local = (event.clientX - box.left) * group!.clientWidth / Math.max(1, box.width)
    let nearest: HTMLElement | null = null
    let distance = Infinity, minCenter = Infinity, maxCenter = -Infinity
    for (const button of buttons) {
      if (!ownsIndicator(button) || button.matches(':disabled') || button.getAttribute('aria-disabled') === 'true') continue
      const center = button.offsetLeft + button.offsetWidth / 2
      const delta = Math.abs(center - local)
      if (delta < distance) {
        nearest = button
        distance = delta
      }
      minCenter = Math.min(minCenter, center)
      maxCenter = Math.max(maxCenter, center)
    }
    dragChoice = nearest
    if (!nearest) return
    // Do not resize when crossing a different-width candidate. Morph to its
    // actual dimensions only after release (target() drives size springs).
    position.set(Math.max(minCenter, Math.min(maxCenter, local)))
  })
  // Only completed drags synthesize selection. Taps retain the original click,
  // links retain modifiers, and vertical touch gestures can still scroll.
  const endPointer: EventListener = e => {
    if ((e as PointerEvent).pointerId !== pressedPointer) return
    const choice = dragChoice, commit = dragged && e.type === 'pointerup'
    if (dragged) {
      suppressClick = true
      clearTimeout(clickTimer)
      clickTimer = window.setTimeout(() => { suppressClick = false }, 400)
    }
    release()
    if (commit && choice && choice !== selected()) {
      // Synthetic clicks do not transfer focus like pointer clicks do. Keep the
      // article tools' previous trigger from retaining its interaction state.
      if (articleToolbar) choice.focus({ preventScroll: true })
      choice.click()
      if (!disposed) target(choice)
    } else if (!slider) target(selected())
  }
  const cancelClick: EventListener = e => {
    if (suppressClick && e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation() }
  }
  group.addEventListener('click', cancelClick, true)
  cleanups.push(() => group.removeEventListener('click', cancelClick, true))
  listen(window, 'pointerup', endPointer)
  listen(window, 'pointercancel', endPointer)
  listen(group, 'dragstart', e => { if (pressedPointer !== null && !slider) e.preventDefault() })
  listen(window, 'blur', () => { release(); if (!slider) target(selected()) })
  listen(group, 'keydown', e => {
    const control = e.target as HTMLElement
    if (![' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes((e as KeyboardEvent).key)
      || control.matches(':disabled')) return
    if (articleToolbar && !buttons.includes(control)) {
      suppressClick = false
      return
    }
    pressIndicator()
  })
  listen(group, 'keyup', e => {
    if (!articleToolbar || buttons.includes(e.target as HTMLElement)) release()
  })
  listen(group, 'focusout', () => {
    // The window already handles pointer release. Only a held tool key
    // needs a focus-loss release, so tabbing to Copy leaves the lens alone.
    if (articleToolbar && (pressedPointer !== null || releasePending || pressure.target !== 1)) return
    release()
  })
  refresh()
  refreshQuality()
  // Track tint/shadow are ordinary CSS presentation, not decoded optics.
  // Reveal them after initial geometry is aligned, in the same task as attach.
  // Waiting for both SVG maps made menu entry finish before its shadow appeared.
  if (hasTrack) {
    lens.setAttribute('data-glass-track-presentation', '')
    group.setAttribute('data-glass-track-presentation', '')
  }
  // A subpage attached while hidden has a zero-size box, so its lens cannot
  // flush and decode yet. Keep waiting instead of killing a surface that the
  // next switch needs; only a *rendered* control that still failed is broken.
  const armWatchdog = () => {
    clearTimeout(timeout)
    timeout = window.setTimeout(() => {
      if (ready || disposed) return
      if (host.offsetParent === null) { armWatchdog(); return }
      destroy()
    }, 4000)
  }
  armWatchdog()

  function destroy() {
    if (disposed) return
    disposed = true
    clearTimeout(timeout)
    clearTimeout(clickTimer)
    release()
    position.stop(); pressure.stop(); widthSpring.stop(); heightSpring.stop(); verticalSpring.stop()
    inflationSpringX.stop(); inflationSpringY.stop(); cancelAnimationFrame(releaseFrame)
    if (alignFrame) cancelAnimationFrame(alignFrame)
    resize?.disconnect(); state?.disconnect(); decoded.disconnect()
    cleanups.forEach(cleanup => cleanup())
    controller?.destroy()
    trackController?.destroy()
    movingLens?.remove()
    if (hasTrack) lens.remove()
    group!.removeAttribute('data-glass-track-active')
    group!.removeAttribute('data-glass-track-presentation')
    for (const [name, value, priority] of oldGroupStyles) {
      if (value) group!.style.setProperty(name, value, priority)
      else group!.style.removeProperty(name)
    }

    host.removeAttribute('data-liquid-glass-dormant')
    host.removeAttribute('data-liquid-glass-active')
    host.removeAttribute('data-liquid-glass-control')
    host.style.removeProperty('--glass-press')
    for (const [name, value, priority] of oldStyles) {
      if (value) host.style.setProperty(name, value, priority)
      else host.style.removeProperty(name)
    }
  }
  function refreshLayout() {
    if (disposed) return
    if (host.closest('[data-glass-presence="closed"]')) {
      if (portaled) lens.style.visibility = 'hidden'
      if (movingLens) movingLens.style.visibility = 'hidden'
      return
    }
    if (host.closest('[data-glass-presence="closing"]')) { alignAllOptics(); return }
    syncNavbarReferenceWidth()
    batchMotion(() => {
      if (slider) readRange(true)
      // Preserve navbar selection motion across page-finish notifications.
      else if (!dragged) target(selected(), !navbar)
      needsPaint = true
    })
  }
  function setDormant(value: boolean) {
    if (value) {
      sleepingFilter = opticalTarget.style.backdropFilter
      sleepingTrackFilter = lens.style.backdropFilter
      position.stop(); pressure.stop(); widthSpring.stop(); heightSpring.stop(); verticalSpring.stop()
      inflationSpringX.stop(); inflationSpringY.stop(); cancelAnimationFrame(releaseFrame)
      releasePending = false
    }
    controller?.update({ hidden: value })
    controller?.flush()
    trackController?.update({ hidden: value }); trackController?.flush()
    if (!value && !opticalTarget.style.backdropFilter && sleepingFilter) opticalTarget.style.backdropFilter = sleepingFilter
    if (!value && !lens.style.backdropFilter && sleepingTrackFilter) lens.style.backdropFilter = sleepingTrackFilter
    for (const element of new Set([host, lens, movingLens].filter((el): el is HTMLElement => Boolean(el)))) {
      if (value) element.setAttribute('data-liquid-glass-dormant', '')
      else element.removeAttribute('data-liquid-glass-dormant')
    }
    if (value) {
      lens.style.visibility = 'hidden'
      if (movingLens) movingLens.style.visibility = 'hidden'
      velocity = 0
      pressure.set(0, { immediate: true })
      inflationSpringX.set(1, { immediate: true }); inflationSpringY.set(1, { immediate: true })
    }
    else {
      const originalVisibility = hasTrack ? undefined : oldStyles.find(([name]) => name === 'visibility')
      if (originalVisibility?.[1]) lens.style.setProperty('visibility', originalVisibility[1], originalVisibility[2])
      else lens.style.removeProperty('visibility')
      if (movingLens) movingLens.style.removeProperty('visibility')
      refreshLayout()
    }
  }
  return { destroy, refreshQuality, refreshLayout, setDormant }
}

