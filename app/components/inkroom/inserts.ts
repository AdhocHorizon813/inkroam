// Adapt the current article snapshot, never the live controls. Preserve
// structural roles before pages.ts removes the site's classes and styles.
export function prepareInsert(copy: HTMLElement) {
  if (copy.matches('p,blockquote,ul,ol,h1,h2,h3,h4,pre') && !copy.querySelector('.prose-insert')) return
  prepareMedia(copy)
  for (const node of [copy, ...copy.querySelectorAll('.prose-insert')]) {
    const kind = Array.from(node.classList).find(c => c.startsWith('prose-') && c !== 'prose-insert')
    if (kind) node.setAttribute('data-ir-kind', kind.slice(6))
  }
  for (const panel of copy.querySelectorAll('.prose-tab-panel:not([hidden]),.prose-stepper > section:not([hidden]),.prose-derivation [aria-current=step]')) {
    panel.setAttribute('data-ir-current','')
  }
  for (const feedback of copy.querySelectorAll('.prose-quiz-actions [role=status]')) {
    if (feedback.textContent?.trim()) feedback.parentElement!.before(feedback)
  }
  if (copy.matches('.prose-insert,.tree-walk,.nsga-explorer,.algebra-explorer,.pdf-viewer')) {
    copy.dataset.irInsert = ''
  }
  for (const node of copy.querySelectorAll('.prose-insert__title,.pdf-viewer__header strong')) {
    node.setAttribute('data-ir-title','')
  }
  copy.querySelectorAll('noscript,.prose-tab-list,.article-range,.nsga-controls,.article-code-actions,.prose-image-slider,[data-export-omit]').forEach(node => node.remove())
  // Show the full exposition without exposing quiz solutions or card backs.
  copy.querySelectorAll('.prose-tab-panel,.prose-tab-panel > strong,.prose-stepper > section,.prose-chart-legend [data-export-reveal],.lab-layout > span[data-export-reveal],.lab-control [data-export-reveal],.lab-radio [data-export-reveal],.prose-plot-param [data-export-reveal]')
    .forEach(node => node.removeAttribute('hidden'))
  for (const section of copy.querySelectorAll('.prose-stepper > section')) {
    const label = document.createElement('small')
    label.textContent = section.getAttribute('aria-label')
    label.dataset.irStep = ''
    section.prepend(label)
  }
  for (const input of copy.querySelectorAll<HTMLInputElement>('.prose-quiz-answer')) {
    input.replaceWith('作答 · ' + (input.value.trim() || '未作答'))
  }
  for (const row of copy.querySelectorAll('.prose-plot-param')) {
    const label=row.firstElementChild
    if(label) row.replaceChildren(label)
    row.setAttribute('data-parameter','')
  }
  for (const label of copy.querySelectorAll('.prose-chart-legend > span')) {
    const series = label.querySelector(':scope > [data-export-reveal]')
    if (series) label.replaceChildren(series)
    else if (!label.querySelector(':scope > i')) { label.remove(); continue }
    label.setAttribute('data-series','')
    const ink=label.querySelector('i')?.style.background
    if(ink) label.setAttribute('data-swatch',ink)
  }
  for (const el of copy.querySelectorAll('.lab-value,.lab-control,.prose-plot-metrics > span,.algebra-controls label')) {
    el.setAttribute('data-ir-value','')
  }
  for (const gallery of copy.querySelectorAll('.prose-gallery')) {
    for (const img of gallery.querySelectorAll('img')) {
      const item = img.closest('p') || img
      if (img.closest('figure')?.parentElement === gallery || !img.alt || item.textContent?.trim()) continue
      const figure = document.createElement('figure')
      const caption = document.createElement('figcaption')
      caption.textContent = img.alt
      item.before(figure)
      figure.append(item, caption)
    }
  }
  for (const node of copy.querySelectorAll('.prose-image-pair,.prose-gallery')) {
    node.setAttribute('data-ir-pictures','')
    for (const part of node.querySelectorAll<HTMLElement>('[style]')) {
      if (part.style.filter === 'grayscale(1)') part.setAttribute('data-ir-grayscale','')
    }
  }
  for (const pair of copy.querySelectorAll<HTMLElement>('.prose-image-pair')) {
    const container = pair.parentElement!
    const split = container.style.getPropertyValue('--split').trim() || '50%'
    pair.dataset.irCompare = split
    pair.dataset.ratio = container.style.getPropertyValue('--compare-ratio')
    pair.dataset.align = container.style.getPropertyValue('--compare-align')
    pair.dataset.direction = container.dataset.direction || 'vertical'
    pair.dataset.detail = ''
    const caption = document.createElement('figcaption')
    const labels = Array.from(pair.querySelectorAll(':scope > figure > figcaption'), node => {
      node.remove()
      return node.textContent?.trim()
    })
    caption.textContent = [labels[0], split, labels[1]].join('　·　')
    pair.after(caption)
  }
  for (const image of copy.querySelectorAll('.prose-hotspots__image')) {
    image.setAttribute('data-detail','')
    image.setAttribute('data-ir-points','')
    for (const button of image.querySelectorAll('button')) {
      const pin=document.createElement('span')
      pin.dataset.irPin=''
      pin.dataset.x=button.style.left
      pin.dataset.y=button.style.top
      pin.textContent=button.textContent
      button.replaceWith(pin)
    }
  }
  if (copy.matches('.tree-walk')) {
    copy.querySelector('svg[role=img]')?.setAttribute('data-ir-tree','')
    const mode = copy.querySelector('button[aria-pressed=true]')?.textContent
    if (mode) copy.querySelector('figcaption')?.append(' · ' + mode)
  }
}

// Keep media identifiable even when the iframe or player hasn't mounted.
function prepareMedia(copy: HTMLElement) {
  const video = copy.querySelector<HTMLVideoElement>(':scope > video')
  const kind = copy.matches('.page-embed') ? '嵌入网页' : copy.matches('.pdf-viewer') ? 'PDF'
    : copy.matches('.prose-audio') ? '音频' : video ? '视频' : ''
  if (!kind) return
  const caption = copy.querySelector('figcaption,.pdf-viewer__header strong')
  const title = document.createElement('strong')
  title.dataset.irTitle = ''
  title.textContent = caption?.textContent?.replace(/\s*↗\s*$/, '').trim() || copy.getAttribute('aria-label') || '查看原件'
  copy.dataset.irInsert = ''
  copy.dataset.irMedia = kind
  if (kind === 'PDF') copy.replaceChildren(title)
  else {
    if (caption) caption.replaceWith(title)
    else copy.prepend(title)
    copy.querySelector(':scope.prose-audio > a.text-link')?.remove()
    if (video?.poster && URL.canParse(video.poster) && new URL(video.poster).origin === location.origin) {
      const poster = new Image()
      poster.alt = ''
      poster.src = video.poster
      video.before(poster)
    }
  }
}

// Keep hidden content outside both the measured flow and the page texture.
// The reader can open the sanitized copy without repaginating the book.
export function prepareDisclosures(block: HTMLElement, disclosures: HTMLElement[]) {
  for (const details of block.querySelectorAll('details')) {
    if (details.parentElement?.closest('details:not([open])')) continue
    const summary = details.querySelector(':scope > summary')
    const heading = document.createElement('strong')
    heading.dataset.irTitle = ''
    if (summary) {
      heading.append(...summary.childNodes)
      summary.remove()
    } else heading.textContent = '展开内容'
    const body = document.createElement('section')
    body.dataset.irInsert = ''
    if (details.dataset.anchor) body.dataset.anchor = details.dataset.anchor
    body.append(heading, ...details.childNodes)
    if (details.open) {
      details.replaceWith(body)
      continue
    }
    const trigger = document.createElement('button')
    trigger.type = 'button'
    trigger.dataset.irExpand = String(disclosures.push(body) - 1)
    trigger.setAttribute('aria-haspopup', 'dialog')
    if (details.dataset.anchor) trigger.dataset.anchor = details.dataset.anchor
    trigger.append(heading.cloneNode(true))
    details.replaceWith(trigger)
  }
}

// A lazy diagram may not have intersected the viewport yet. Store the light
// rendering as an image so Mermaid's stylesheet and IDs stay in its own SVG.
export async function diagramImage(block: HTMLElement, source: string, signal: AbortSignal) {
  const figure=block.firstElementChild
  if (!source || !figure) return
  try {
    const {renderDiagram}=await import('~/utils/mermaid')
    signal.throwIfAborted()
    const svg=await renderDiagram(source,false,'Arial, Microsoft YaHei, sans-serif')
    signal.throwIfAborted()
    const img=new Image()
    img.alt='流程图'
    img.dataset.detail=''
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
    figure.replaceChildren(img)
  } catch {
    signal.throwIfAborted()
    const code=document.createElement('pre')
    code.textContent=source
    figure.replaceChildren(code)
  }
}
