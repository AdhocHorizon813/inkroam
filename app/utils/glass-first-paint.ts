import { appearanceDefaults, LEGACY_DEFAULTS, type AppearanceDefaults } from './appearance-defaults'
import { glassBlur } from './glass-quality'

function canvasDefaults({ contentMaterial, backgroundMaterial, backgroundBlur, backgroundOverlay }: AppearanceDefaults) {
  return { contentMaterial, backgroundMaterial, backgroundBlur, backgroundOverlay }
}

// Rendered inline in <head>. Only build-time constants are inlined. Visitor
// preferences stay in the browser and are never interpreted as code.
export const glassFirstPaint = String.raw`(() => {
  try {
    const saved = JSON.parse(localStorage.getItem('paper-trail-appearance-v5')
      || localStorage.getItem('paper-trail-appearance-v4') || 'null')
    if (saved?.experimentalLiquidGlass !== true || (saved.visual ?? 'modern') !== 'modern') return
    if (matchMedia('(prefers-reduced-transparency: reduce)').matches) return
    if (!/Chrome\//.test(navigator.userAgent)
      && !navigator.userAgentData?.brands?.some(b => /Chromium/.test(b.brand))) return

    const dark = saved.colorMode === 'dark' || ((saved.colorMode ?? 'auto') === 'auto'
      && matchMedia('(prefers-color-scheme: dark)').matches)
    const defaults = saved.defaultSettings === true
    const style = defaults
      ? (dark ? ${JSON.stringify(canvasDefaults(appearanceDefaults('dark')))} : ${JSON.stringify(canvasDefaults(appearanceDefaults('light')))})
      : { ...${JSON.stringify(canvasDefaults(LEGACY_DEFAULTS))}, ...saved }
    const override = saved.glassGlobal?.enabled === true
    const glass = override ? saved.glassGlobal.settings : saved.glassComponents?.content
    if (style.contentMaterial !== 'liquid' || glass?.enabled === false) return

    const clarity = Number.isFinite(glass?.clarity) ? glass.clarity
      : !override && Number.isFinite(saved.glassClarity) ? Math.round(saved.glassClarity) : 86
    const blur = (${glassBlur.toString()})(clarity)
    const root = document.documentElement
    root.style.setProperty('--glass-preview-blur', blur + 'px')
    root.dataset.glassContentPreview = 'on'
    root.dataset.colorMode = dark ? 'dark' : 'light'
    root.dataset.material = 'liquid'

    // Start fetching the backdrop that the glass will sample on mount.
    const bg = !defaults && (saved.background !== 'art' || saved.backgroundPicked) && saved.background
    root.dataset.background = ['flat', 'theme', 'aurora', 'art', 'dusk', 'custom'].includes(bg)
      ? bg : dark ? 'art' : 'dusk'
    if (['liquid', 'acrylic', 'mica'].includes(style.backgroundMaterial))
      root.dataset.backgroundMaterial = style.backgroundMaterial
    if (Number.isFinite(style.backgroundBlur)) root.style.setProperty('--background-blur', style.backgroundBlur + 'px')
    if (Number.isFinite(style.backgroundOverlay)) root.style.setProperty('--background-overlay-opacity', String(style.backgroundOverlay / 100))
    if (bg === 'custom') {
      const image = localStorage.getItem('paper-trail-custom-background')
      if (image?.startsWith('data:image/')) root.style.setProperty('--custom-background', 'url(' + JSON.stringify(image) + ')')
    }
  } catch { /* Unavailable or malformed storage leaves the SSR defaults intact. */ }
})()`
