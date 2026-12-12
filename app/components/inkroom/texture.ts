import katex from 'katex/dist/katex.min.css?raw'
import paper from './paper.css?raw'

// SVG images cannot load external fonts. The edition supplies the embedded
// faces it uses, once per sheet rather than copying styles onto every span.
const math = katex.replace(/@font-face\s*\{[^}]*\}/g, '')

async function embedImage(img: HTMLImageElement, signal: AbortSignal) {
  if (img.src.startsWith('data:')) return
  try {
    const response = await fetch(img.src, { signal, mode: 'same-origin' })
    if (!response.ok) throw new Error('Missing book image')
    const blob = await response.blob()
    img.src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(reader.error)
      reader.onload = () => resolve(String(reader.result))
      reader.readAsDataURL(blob)
    })
  } catch {
    signal.throwIfAborted()
    img.replaceWith(img.alt || '图片请在原文查看')
  }
}

export async function paintPage(page: HTMLElement, width: number, height: number,
  ratio: number, fonts: string, signal: AbortSignal) {
  const copy = page.cloneNode(true) as HTMLElement
  const style = document.createElement('style')
  style.textContent = (copy.querySelector('.katex') ? fonts + math : '') + paper
  copy.append(style)
  // Keep the accessible MathML on the real page. Only the visual layer is
  // needed for the moving sheet.
  copy.querySelectorAll('.katex-mathml').forEach(node => node.remove())
  await Promise.all(Array.from(copy.querySelectorAll('img'), img => embedImage(img, signal)))
  signal.throwIfAborted()
  const xml = new XMLSerializer()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%">${xml.serializeToString(copy)}</foreignObject></svg>`
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await image.decode()
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fffdf7'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}
