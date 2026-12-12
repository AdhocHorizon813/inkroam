function viewportRect(svg: SVGSVGElement) {
  const first = Array.from(svg.children).find(el => !el.matches('defs,title,desc,style,metadata'))
  if (!(first instanceof SVGRectElement) || first.hasAttribute('transform')) return
  const box = svg.viewBox.baseVal
  const w = box.width || parseFloat(svg.getAttribute('width') || '')
  const h = box.height || parseFloat(svg.getAttribute('height') || '')
  const full = (value: string | null, length: number) =>
    value === '100%' || (!!value && !value.endsWith('%') && parseFloat(value) === length)
  if (Number(first.getAttribute('x')) === box.x && Number(first.getAttribute('y')) === box.y
    && full(first.getAttribute('width'), w) && full(first.getAttribute('height'), h)) return first
}

// Matplotlib writes rectangular backgrounds as M x y L x y L x y L x y z.
// An axes group can start with a data patch when its frame is disabled.
function isPanel(path: SVGPathElement) {
  if (path.hasAttribute('clip-path') || path.hasAttribute('transform')) return false
  const d = path.getAttribute('d')?.trim()
  if (!d || !/^M[^a-zA-Z]+L[^a-zA-Z]+L[^a-zA-Z]+L[^a-zA-Z]+[zZ]$/.test(d)) return false
  const points = d.slice(1,-1).trim().split(/[\s,L]+/).map(Number)
  if (points.length !== 8 || !points.every(Number.isFinite)) return false
  const [x1,y1,x2,y2,x3,y3,x4,y4] = points
  return x1===x4 && y1===y2 && x2===x3 && y3===y4
}

function* backdrops(svg: SVGSVGElement) {
  const rect = viewportRect(svg)
  if (rect) yield rect
  for (const figure of svg.querySelectorAll(':scope > g[id^="figure_"]')) {
    // 3D plots place a panel before each set of projected panes.
    for (const patch of figure.querySelectorAll(':scope > g[id^="patch_"]')) {
      if (patch !== figure.firstElementChild && !patch.nextElementSibling?.matches('g[id^="pane3d_"],g[id^="axes_"]')) continue
      const path = patch.firstElementChild
      if (path instanceof SVGPathElement && isPanel(path)) yield path
    }
    for (const group of figure.querySelectorAll('g[id^="axes_"],g[id^="legend_"]')) {
      const patch = group.firstElementChild
      if (!patch?.matches('g[id^="patch_"]')) continue
      const path = patch.firstElementChild
      // Legends have rounded corners. Keep their border and all line samples.
      if (path instanceof SVGPathElement && (group.id.startsWith('legend_') || isPanel(path))) yield path
    }
  }
}

// Keep standalone SVGs in an image context. Never mount downloaded markup
// in the article or the reading overlay.
async function transparentImage(src: string, signal: AbortSignal) {
  const response = await fetch(src, { signal, mode: 'same-origin' })
  if (!response.ok) return src
  const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement
  if (!(svg instanceof SVGSVGElement)) return src
  svg.style.setProperty('background', 'none', 'important')
  for (const layer of backdrops(svg)) layer.style.setProperty('fill', 'none', 'important')
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
}

export function illustrationBackground(stage: HTMLElement, signal: AbortSignal) {
  const figures = Array.from(stage.querySelectorAll<SVGSVGElement>('.ir-block svg:not(.katex svg,svg svg)'))
  const images = Array.from(stage.querySelectorAll<HTMLImageElement>('.ir-block img'))
    .filter(img => /^data:image\/svg\+xml/i.test(img.src) || /\.svg$/i.test(new URL(img.src).pathname))
    .map(img => ({ img, src:img.src }))
  const clear = new Map<string, Promise<string>>()
  for (const svg of figures) {
    for (const layer of backdrops(svg)) layer.setAttribute('data-ir-backdrop','')
  }
  return async (visible: boolean) => {
    for (const svg of figures) svg.dataset.irSvg = visible ? 'on' : 'off'
    await Promise.all(images.map(async ({img,src}) => {
      img.dataset.irSvg = visible ? 'on' : 'off'
      if (!visible && !clear.has(src)) clear.set(src, transparentImage(src,signal).catch(() => src))
      const next = visible ? src : await clear.get(src)!
      signal.throwIfAborted()
      if (img.src === next) return
      img.src=next
      try { await img.decode() } catch { img.src=src }
    }))
    signal.throwIfAborted()
    return !!(figures.length || images.length)
  }
}
