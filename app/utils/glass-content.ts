import type { GlassController } from '../vendor/liquidglass/liquid-glass.js'
import { currentGlassQuality } from './glass-quality-dom'
import { onPageScroll } from './page-scroll'

export const GLASS_CONTENT_SELECTOR = '.hero, .latest-section, .manifesto, .standard-page, .article-page'
const TILE_GUTTER = 96

// Mirror sticky's bounds only to identify which edges need a real bezel.
// Positioning must never wait for a scroll event or a main-thread frame.
export function contentGlassSlice(top: number, height: number, viewport: number) {
  const extent = Math.min(height, Math.max(1, viewport) + 2 * TILE_GUTTER)
  const y = Math.max(0, Math.min(height - extent, -top - TILE_GUTTER))
  return { height: extent, bleedTop: y > 0 ? 64 : 0,
    bleedBottom: y + extent < height - .5 ? 64 : 0 }
}

export function attachGlassContent(host: HTMLElement, engine: typeof import('../vendor/liquidglass/liquid-glass.js')) {
  const frame = document.createElement('div'), lens = document.createElement('div')
  frame.className = 'experimental-content-glass'
  lens.className = 'experimental-content-glass__lens'
  lens.style.top = `-${TILE_GUTTER}px`
  frame.setAttribute('aria-hidden', 'true')
  frame.appendChild(lens)
  const original = ['position', 'z-index'].map(name => [name, host.style.getPropertyValue(name), host.style.getPropertyPriority(name)] as const)
  const style = getComputedStyle(host)
  if (style.position === 'static') host.style.position = 'relative'
  if (style.zIndex === 'auto') host.style.zIndex = '0'
  host.appendChild(frame)
  let controller: GlassController | undefined, disposed = false, raf = 0
  let handoffFrame = 0
  let radius = parseFloat(style.borderTopLeftRadius) || 0
  // Hand the tint over in a single frame. This is the exact moment the card's
  // background flips from the preview tint to transparent, and background-color
  // is transitioned by the material recipes: left alone, the old tint fades out
  // over ~215ms *below* the already-tinted frame, so the panel briefly
  // double-tints (tint + tint) and flashes brighter right after a route change.
  // Suppressing the property for this one assignment keeps the swap atomic and
  // leaves every other transition (theme, material, route motion) untouched.
  function commit() {
    host.setAttribute('data-glass-tint-handoff', '')
    host.setAttribute('data-liquid-glass-content', '')
    void host.offsetWidth // flush the pending style change without a transition
    handoffFrame = requestAnimationFrame(() => {
      handoffFrame = 0
      host.removeAttribute('data-glass-tint-handoff')
    })
  }
  const decoded = new MutationObserver(() => {
    if (disposed || !lens.style.backdropFilter.includes('url(')) return
    commit()
    decoded.disconnect()
  })
  decoded.observe(lens, { attributes: true, attributeFilter: ['style'] })

  let previous: ReturnType<typeof contentGlassSlice> | undefined
  let dirty = true
  function measure() {
    raf = 0
    if (disposed) return
    const top = host.getBoundingClientRect().top + host.clientTop
    const height = host.clientHeight
    const viewport = window.innerHeight
    // Defer distant cards once. Removing a decoded filter offscreen would
    // leave a bare card when the compositor scrolls back before JS catches up.
    if (!controller && (top > viewport + TILE_GUTTER || top + height < -TILE_GUTTER)) return
    const slice = contentGlassSlice(top, height, viewport)
    const last = previous
    previous = slice
    if (!dirty && last && last.height === slice.height &&
      last.bleedTop === slice.bleedTop && last.bleedBottom === slice.bleedBottom) return
    dirty = false
    if (last?.height !== slice.height) lens.style.height = `${slice.height}px`
    // Only the true top/bottom of the card has rounded corners. The moving tile
    // is rectangular in the middle; the stationary frame clips the real card.
    lens.style.borderRadius = `${slice.bleedTop ? 0 : radius}px ${slice.bleedTop ? 0 : radius}px ${slice.bleedBottom ? 0 : radius}px ${slice.bleedBottom ? 0 : radius}px`
    const options = { radius, bleedTop: slice.bleedTop, bleedBottom: slice.bleedBottom,
      ...currentGlassQuality(host.clientWidth, slice.height + slice.bleedTop + slice.bleedBottom, undefined, host) }
    if (controller) controller.update(options)
    else controller = engine.createGlass(lens, { mode: 'backdrop', fit: true,
      refraction: 14, bezel: .3, curvature: 4, chroma: 0, specularWidth: 1, ...options })
  }
  function schedule() { if (!raf && !disposed) raf = requestAnimationFrame(measure) }
  function refreshQuality() { dirty = true; schedule() }
  const resize = new ResizeObserver(() => { radius = parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0; refreshQuality() })
  resize.observe(host)
  const stopScroll = onPageScroll(() => {
    // A card that fits in one tile never changes its bezels on scroll.
    if (!previous || previous.bleedTop || previous.bleedBottom) schedule()
  })
  window.addEventListener('resize', refreshQuality, { passive: true })
  function destroy() {
    if (disposed) return
    disposed = true
    if (raf) cancelAnimationFrame(raf)
    if (handoffFrame) cancelAnimationFrame(handoffFrame)
    stopScroll(); window.removeEventListener('resize', refreshQuality)
    resize.disconnect(); decoded.disconnect(); controller?.destroy(); frame.remove()
    host.removeAttribute('data-liquid-glass-content')
    host.removeAttribute('data-glass-tint-handoff')
    for (const [name, value, priority] of original) {
      if (value) host.style.setProperty(name, value, priority)
      else host.style.removeProperty(name)
    }
  }
  try { measure() } catch (error) { destroy(); throw error }
  return { destroy, refreshQuality }
}
