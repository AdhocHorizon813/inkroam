const exportCss = `
html,body{margin:0;background:#fff!important;color:#202124!important;color-scheme:light}
body{padding:32px;font:16px/1.9 system-ui,"Microsoft YaHei",sans-serif}
.export-content{width:760px;max-width:100%;margin:auto;padding:24px;box-sizing:border-box;overflow-wrap:anywhere}
h1{font-size:32px;line-height:1.4}h2{font-size:24px;margin-top:2em}h3{font-size:20px}
img,svg{max-width:100%;height:auto}a{color:#315c88}pre{white-space:pre-wrap!important;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:8px;text-align:left}
blockquote{border-left:2px solid #aaa;padding-left:16px;margin-left:0;color:#555}
.katex-mathml{position:absolute;clip:rect(1px,1px,1px,1px);width:1px;height:1px;overflow:hidden}
.article-code{background:#f5f5f3;border:1px solid #ddd;padding:12px;margin:1.5em 0}
.article-code pre{margin:0}.article-code span{color:var(--shiki-light,inherit)!important}
.article-table,.article-diagram__viewport{overflow:visible!important;max-height:none!important}
.article-diagram__svg svg{width:100%!important;min-width:0!important}
.interactive-lab{margin:1.5em 0}
.lab-layout{display:grid;gap:.75em}
.lab-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,max(12rem,(100% + 1em) / var(--lab-columns,2) - 1em)),1fr))}
.lab-layout>*{min-width:0;margin:0}
.lab-control label,.lab-value{display:flex;align-items:baseline;gap:.65em}
.prose-quiz-option{display:block}
.prose-quiz-option[data-selected]{font-weight:bold}
.prose-plot>svg,.chart-viewport>svg{display:block;width:100%;height:auto}
.prose-plot-metrics>span{display:inline-block;margin-right:1em}
.prose-plot-param,.prose-plot-metrics{font-variant-numeric:tabular-nums}
.prose-chart-legend>span{margin-right:1em}
.prose-chart-legend i{display:inline-block;width:.8em;height:.2em;margin-right:.35em;vertical-align:middle;print-color-adjust:exact}
.prose-hotspots__image{position:relative}
.prose-hotspots__image :is(p,img){margin:0}
.prose-hotspots__image img{display:block;width:100%}
.export-hotspot{position:absolute;transform:translate(-50%,-50%);border:1px solid #222;border-radius:50%;min-width:1.6em;text-align:center;background:white;color:#222;font:600 14px/1.6 system-ui}
button,input,select,textarea,.article-code-actions,.article-diagram__toggle,.article-diagram__panel,.back-link{display:none!important}
pre,table,figure,img,svg{break-inside:avoid}h1,h2,h3{break-after:avoid}
.export-source{font-size:12px;color:#666;border-top:1px solid #ddd;margin-top:32px;padding-top:12px}
@page{size:A4;margin:16mm}@media print{body{padding:0}.export-content{width:auto}}
`

export function exportFilename(title: string) {
  return title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim().slice(0, 90) || 'Inkroam'
}

// Only clone content: no live state, event handlers, scripts or site chrome.
export async function cloneArticleBody(body: HTMLElement, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const clone = body.cloneNode(true) as HTMLElement
  for (const option of clone.querySelectorAll('.prose-quiz .prose-quiz-option')) {
    const input = option.querySelector('input')
    if (!input) continue
    option.toggleAttribute('data-selected', input.checked)
    const marks = input.type === 'checkbox' ? ['☐', '☑'] : ['○', '◉']
    option.prepend(marks[Number(input.checked)] + ' ')
  }
  for (const input of clone.querySelectorAll<HTMLInputElement>('.prose-quiz-answer')) {
    const label = input.previousElementSibling
    if (label?.matches('label.visually-hidden')) label.remove()
    const response = document.createElement('p')
    response.textContent = '作答 · ' + (input.value.trim() || '未作答')
    input.replaceWith(response)
  }
  clone.querySelectorAll('.prose-tab-list, .prose-image-slider, [data-export-omit]').forEach(control => control.remove())
  clone.querySelectorAll('.prose-tab-panel, .prose-tab-panel > strong, [data-export-reveal]').forEach(node => node.removeAttribute('hidden'))
  clone.querySelectorAll('.prose-image-compare.is-interactive').forEach(node => node.classList.remove('is-interactive'))
  // Keep the caption's standalone link in static exports.
  clone.querySelectorAll('.page-embed__stage').forEach(stage => stage.remove())
  clone.querySelectorAll<HTMLDetailsElement>('details.prose-reveal').forEach(reveal => { reveal.open = true })
  // Render from source even when the article's IntersectionObserver has not
  // loaded the figure. Use a light diagram for the white export surface.
  for (const diagram of clone.querySelectorAll('.article-diagram')) {
    const source = diagram.querySelector('.article-diagram__panel code')?.textContent
    if (!source) throw new Error('未能取得图表源码，无法完整导出。')
    const { renderDiagram } = await import('~/utils/mermaid')
    signal?.throwIfAborted()
    const image = document.createElement('div')
    image.className = 'article-diagram__image'
    image.innerHTML = await renderDiagram(source, false, 'Arial, Microsoft YaHei, sans-serif')
    signal?.throwIfAborted()
    diagram.replaceChildren(image)
  }
  clone.querySelectorAll<HTMLButtonElement>('.prose-hotspots__image > button').forEach(button => {
    const marker = document.createElement('span')
    marker.className = 'export-hotspot'
    marker.style.left = button.style.left
    marker.style.top = button.style.top
    marker.textContent = button.textContent
    button.replaceWith(marker)
  })
  clone.querySelectorAll('script,button,input,select,textarea,.article-code-actions,.article-diagram__toggle,.article-diagram__panel').forEach(node => node.remove())
  clone.querySelectorAll('style').forEach(node => { if (!node.closest('svg')) node.remove() })
  // Embedded PDFs have independent documents; export their download link, not a blank frame.
  clone.querySelectorAll('object,iframe,canvas').forEach(node => {
    const original = node.closest('.pdf-viewer')?.querySelector<HTMLAnchorElement>('a[href]')
    const note = document.createElement('p')
    note.textContent = 'PDF / 画布内容请在原页面查看。'
    if (original) { const link = original.cloneNode(true) as HTMLAnchorElement; link.href = original.href; note.append(' ', link) }
    node.replaceWith(note)
  })
  clone.querySelectorAll<HTMLImageElement>('img').forEach(image => { image.src = image.currentSrc || image.src; image.loading = 'eager'; image.removeAttribute('srcset') })
  const includedIds = new Set(Array.from(clone.querySelectorAll('[id]'), node => node.id))
  clone.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(link => {
    let url: URL
    try { url = new URL(link.href) } catch { return }
    let id = url.hash.slice(1)
    try { id = decodeURIComponent(id) } catch { /* Use the literal author-provided fragment. */ }
    link.setAttribute('href', url.origin === location.origin && url.pathname === location.pathname &&
      url.search === location.search && includedIds.has(id) ? url.hash : url.href)
  })
  // Preserve SVG IDs, styles and marker references (Mermaid uses all three).
  return clone
}

function populateExportFrame(doc: Document, title: string, clone: HTMLElement) {
  const style = doc.createElement('style'); style.textContent = exportCss
  // Only KaTeX's font/layout rules are needed; site theme and wallpaper stay out.
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = Array.from(sheet.cssRules).filter(rule => /katex|KaTeX/.test(rule.cssText)).map(rule => rule.cssText).join('\n')
      if (rules) { const fonts = doc.createElement('style'); fonts.textContent = rules.replace(/url\((['"]?)([^)'"\s]+)\1\)/g, (_m, _q, url) => `url("${new URL(url, sheet.href || location.href).href}")`); doc.head.append(fonts) }
    } catch { /* Cross-origin sheets cannot be inspected. Local KaTeX CSS is bundled. */ }
  }
  doc.head.append(style)
  doc.title = title
  const content = doc.createElement('div'); content.className = 'export-content'
  const heading = doc.createElement('h1'); heading.textContent = title
  content.append(heading, doc.importNode(clone, true))
  const source = doc.createElement('p'); source.className = 'export-source'; source.textContent = `纸上漫游 · ${location.href.split('#')[0]}`
  content.append(source); doc.body.append(content)
  return content
}

export async function createExportFrame(title: string, body: HTMLElement, signal: AbortSignal) {
  const clone = await cloneArticleBody(body, signal)
  signal.throwIfAborted()
  const frame = document.createElement('iframe')
  frame.title = '正文导出预览'
  frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:840px;height:1000px;border:0;pointer-events:none'
  frame.setAttribute('aria-hidden', 'true')
  document.body.append(frame)
  let timer: ReturnType<typeof setTimeout> | undefined
  let onAbort: (() => void) | undefined
  try {
    const doc = frame.contentDocument!
    const content = populateExportFrame(doc, title, clone)
    await Promise.race([
      Promise.all([doc.fonts.ready, ...Array.from(doc.images, image => image.decode())]),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(signal.reason)
        signal.addEventListener('abort', onAbort, { once: true })
        timer = setTimeout(() => reject(new Error('图片或字体加载超时，请稍后重试。')), 20000)
      }),
    ])
    signal.throwIfAborted()
    return { frame, content }
  } catch (error) {
    frame.remove()
    throw error
  } finally {
    clearTimeout(timer)
    if (onAbort) signal.removeEventListener('abort', onAbort)
  }
}

export function articleSections(body: HTMLElement) {
  const result: { title: string; body: HTMLElement }[] = []
  let section = document.createElement('div')
  let title = '引言'
  // ContentRenderer may add an outer wrapper. Headings and paragraphs share its parent.
  const heading = Array.from(body.querySelectorAll('h2')).find(node => !node.closest('.prose-insert'))
  const parent = heading?.parentElement || (body.children.length === 1 && body.firstElementChild?.tagName === 'DIV' ? body.firstElementChild : body)
  for (const node of Array.from(parent.childNodes)) {
    if (node instanceof HTMLElement && node.tagName === 'H2') {
      if (section.textContent?.trim() || section.querySelector('img,svg')) result.push({ title, body: section })
      section = document.createElement('div'); title = node.textContent || '小节'
    }
    section.append(node.cloneNode(true))
  }
  if (section.childNodes.length) result.push({ title, body: section })
  return result
}
