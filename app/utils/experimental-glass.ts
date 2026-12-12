import type { GlassController } from '../vendor/liquidglass/liquid-glass.js'
import { glassSurfaces, GLASS_SURFACES_CHANGED } from './glass-surfaces'
import { glassOptics } from './glass-optics'
import { attachGlassControl } from './glass-controls'
import { currentGlassQuality } from './glass-quality-dom'
import { attachGlassContent, GLASS_CONTENT_SELECTOR } from './glass-content'
import { glassSurfaceEnabled, effectiveGlassPreference } from './glass-settings'

type EngineModule = typeof import('../vendor/liquidglass/liquid-glass.js')
type Surface = { setDormant?: (value: boolean) => void; destroy: () => void; refreshQuality?: () => void; refreshLayout?: () => void }

// One owner for docks and explicitly registered floating surfaces. No DOM cloning.
// This function is called only after the app and its persistent docks have mounted.
export function mountExperimentalGlass() {
  const root = document.documentElement
  const reduceTransparency = matchMedia('(prefers-reduced-transparency: reduce)')
  const surfaces = new Map<HTMLElement, Surface>()
  const qualityStamps = new WeakMap<HTMLElement, string>()
  let modulePromise: Promise<EngineModule> | undefined
  let sequence = 0
  let layoutDirty = true
  let disposed = false
  const wantsGlass = () => root.dataset.experimentalLiquidGlass === 'on'
    && root.dataset.visual === 'modern' && !reduceTransparency.matches

  const candidates = () => [...document.querySelectorAll<HTMLElement>(
    `.appearance-trigger, .music-pill.music-surface, .music-pill.is-unplayed > .music-trigger.music-surface, ${GLASS_CONTENT_SELECTOR}`,
  ), ...glassSurfaces].filter(host => host.isConnected && glassSurfaceEnabled(host, root.dataset)
    // inert controls interaction, not painting: outgoing and modal-background
    // surfaces remain optical until their animated owner is actually closed.
    && !host.closest?.('[data-glass-presence="closed"]')
    && !(root.dataset.displayMode === 'focus'
      && (host.dataset.glassModule === 'navbar' || host.closest?.('.site-header'))))

  function detachAll() {
    surfaces.forEach(surface => surface.destroy())
    surfaces.clear()
  }

  function attach(host: HTMLElement, engine: EngineModule): Surface {
    if (host.matches?.(GLASS_CONTENT_SELECTOR)) return attachGlassContent(host, engine)
    if (host.dataset.glassModule === 'indicator' || host.dataset.glassModule === 'thumb') {
      return attachGlassControl(host, engine)
    }
    const panel = Boolean(host.dataset.glassModule)
    // All surfaces use their own backdrop. A dock child at z-index:-1 was trapped
    // by the host's backdrop root and could sample an empty/incorrect surface.
    // No injected flex item, no filtering or duplicating the label itself.
    const lens = host
    let controller: GlassController | undefined
    let sleepingFilter = ''
    let ready = false
    let destroyed = false
    let timeout = 0
    let geometry: ResizeObserver | undefined
    const original = ['filter', 'backdrop-filter', '-webkit-backdrop-filter'].map(property => ({
      property, value: host.style.getPropertyValue(property), priority: host.style.getPropertyPriority(property),
    }))
    const originalReady = host.getAttribute('data-liquid-glass-active')
    const preload = host.hasAttribute('data-glass-preload')

    function destroy() {
      if (destroyed) return
      destroyed = true
      clearTimeout(timeout)
      readiness.disconnect()
      geometry?.disconnect()
      controller?.destroy()
      if (preload) host.removeAttribute('data-glass-pending')
      host.removeAttribute('data-liquid-glass-dormant')
      if (originalReady === null) host.removeAttribute('data-liquid-glass-active')
      else host.setAttribute('data-liquid-glass-active', originalReady)
      for (const { property, value, priority } of original) {
        if (value) host.style.setProperty(property, value, priority)
        else host.style.removeProperty(property)
      }
    }

    const readiness = new MutationObserver(() => {
      if (destroyed || !lens.style.backdropFilter.includes('url(')) return
      if (ready) return
      // Upstream sets the URL only after its map has decoded. Until then the
      // original host material stays visible; the decorative layer is hidden.
      ready = true
      clearTimeout(timeout)
      host.setAttribute('data-liquid-glass-active', '')
      if (preload) host.removeAttribute('data-glass-pending')
      readiness.disconnect()
    })
    readiness.observe(lens, { attributes: true, attributeFilter: ['style'] })

    function measure() {
      if (destroyed || host.hasAttribute('data-liquid-glass-dormant')) return
      const radius = panel ? parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0 : 999
      controller?.update({ radius, ...currentGlassQuality(host.offsetWidth, host.offsetHeight, host.dataset.glassTheme, host) })
    }
    try {
      controller = engine.createGlass(lens, {
        mode: 'backdrop', fit: true,
        // Both dock controls are capsules. Upstream clamps this radius against
        // the live half-height/half-width, including desktop/mobile resizing.
        radius: 999,
        ...glassOptics(host.dataset.glassModule), ...currentGlassQuality(host.offsetWidth, host.offsetHeight, host.dataset.glassTheme, host),
      })
      measure()
      if (preload) {
        host.setAttribute('data-glass-pending', '')
        controller.flush()
      }
      geometry = new ResizeObserver(measure)
      geometry.observe(host)
      // Failure must leave a usable old-material control, never a blank surface.
      timeout = window.setTimeout(() => {
        if (!ready) { destroy(); surfaces.delete(host) }
      }, 4000)
    } catch (error) {
      destroy()
      throw error
    }
    return { destroy, refreshQuality: measure, setDormant(value) {
      if (value) {
        sleepingFilter = host.style.backdropFilter
        host.setAttribute('data-liquid-glass-dormant', '')
      }
      controller?.update({ hidden: value })
      controller?.flush()
      if (!value) {
        // A v-show page may still have a zero cached ResizeObserver box. Restore
        // its decoded URL synchronously; the next geometry flush refits the map.
        if (!host.style.backdropFilter && sleepingFilter) host.style.backdropFilter = sleepingFilter
        host.removeAttribute('data-liquid-glass-dormant'); measure()
      }
    } }
  }

  async function sync(reason?: Event | 'quality') {
    if (reason !== 'quality') layoutDirty = true
    const current = ++sequence
    if (disposed || !wantsGlass()) { detachAll(); return }
    try {
      if (!modulePromise) {
        if (!candidates().length) return
        modulePromise = import('../vendor/liquidglass/liquid-glass.js')
      }
      const engine = await modulePromise
      if (disposed || current !== sequence || !wantsGlass()) return
      // Do not replace existing materials with the library's fallback blur.
      if (engine.engine !== 'blink') { detachAll(); return }
      const targets = new Set(candidates())
      if (!targets.size) { detachAll(); return }
      for (const [host, surface] of surfaces) {
        if (targets.has(host)) {
          if (host.hasAttribute('data-liquid-glass-dormant')) surface.setDormant?.(false)
          continue
        }
        // Reuse only previously visited, decoded optics. Closed owners do not
        // paint/filter a backdrop, and never-created hidden controls stay lazy.
        if (host.isConnected && glassSurfaceEnabled(host, root.dataset)
          && host.closest?.('[data-glass-presence="closed"]')
          && host.hasAttribute('data-liquid-glass-active') && surface.setDormant) {
          if (!host.hasAttribute('data-liquid-glass-dormant')) surface.setDormant(true)
        } else { surface.destroy(); surfaces.delete(host) }
      }
      for (const host of targets) if (!surfaces.has(host)) surfaces.set(host, attach(host, engine))
      // Retained visible controls refresh layout; closing controls keep their
      // spring geometry and only align escaped optics to the animated owner.
      if (layoutDirty) {
        layoutDirty = false
        for (const host of targets) surfaces.get(host)?.refreshLayout?.()
      }
      // A slider in one group must not refresh every other control's filter.
      const stamps = new Map<object, string>()
      surfaces.forEach((surface, host) => {
        if (host.hasAttribute('data-liquid-glass-dormant')) return
        const preference = effectiveGlassPreference(host, root.dataset)
        let stamp = stamps.get(preference)
        if (!stamp) {
          stamp = JSON.stringify([root.dataset.colorMode, window.devicePixelRatio, preference])
          stamps.set(preference, stamp)
        }
        if (qualityStamps.get(host) === stamp) return
        qualityStamps.set(host, stamp)
        surface.refreshQuality?.()
      })
    } catch (error) {
      if (disposed || current !== sequence) return
      detachAll()
      modulePromise = undefined
      console.warn('[Inkroam] Experimental glass unavailable; original material retained.', error)
    }
  }

  const opticalAttributes = ['data-glass-clarity', 'data-glass-antialias', 'data-glass-components', 'data-glass-global']
  const preferences = new MutationObserver(records => {
    // Applying appearance writes several unchanged root attributes as well.
    // Reconcile enabled surfaces, but leave live control springs alone for optics edits.
    const changes = records.filter(record => record.attributeName && root.getAttribute(record.attributeName) !== record.oldValue)
    if (changes.length) void sync(changes.every(record => opticalAttributes.includes(record.attributeName!)) ? 'quality' : undefined)
  })
  preferences.observe(root, { attributes: true, attributeOldValue: true, attributeFilter: ['data-experimental-liquid-glass', 'data-visual', 'data-display-mode', ...opticalAttributes, 'data-nav-material', 'data-music-material', 'data-material', 'data-dropdown-material', 'data-color-mode'] })
  const music = new MutationObserver(() => { void sync() })
  const pill = document.querySelector('.music-pill')
  // Playback transfers surface ownership from the idle button to the whole pill.
  if (pill) music.observe(pill, { attributes: true, attributeFilter: ['class'] })
  reduceTransparency.addEventListener('change', sync)
  window.addEventListener(GLASS_SURFACES_CHANGED, sync)
  void sync()
  return () => {
    disposed = true
    sequence++
    preferences.disconnect()
    music.disconnect()
    reduceTransparency.removeEventListener('change', sync)
    window.removeEventListener(GLASS_SURFACES_CHANGED, sync)
    detachAll()
  }
}
