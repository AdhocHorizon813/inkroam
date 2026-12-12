// Adapt the current article snapshot, never the live controls. Preserve
// structural roles before pages.ts removes the site's classes and styles.
export function prepareInsert(copy: HTMLElement) {
  if (copy.matches('.prose-insert,.tree-walk,.nsga-explorer,.algebra-explorer,.pdf-viewer')) {
    copy.dataset.irInsert = ''
  }
  for (const node of copy.querySelectorAll('.prose-insert__title,.pdf-viewer__header strong')) {
    node.setAttribute('data-ir-title','')
  }
  copy.querySelectorAll('noscript,.prose-tab-list,.article-range,.nsga-controls,.article-code-actions,.prose-image-slider,[data-export-omit]').forEach(node => node.remove())
  // Show the full exposition without exposing quiz solutions or card backs.
  copy.querySelectorAll('.prose-tab-panel,.prose-tab-panel > strong,.prose-stepper > section,.prose-chart-legend [data-export-reveal],.interactive-lab [data-export-reveal],.prose-plot-param [data-export-reveal]')
    .forEach(node => node.removeAttribute('hidden'))
  for (const section of copy.querySelectorAll('.prose-stepper > section')) {
    const label = document.createElement('small')
    label.textContent = section.getAttribute('aria-label')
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
  for (const label of copy.querySelectorAll('.prose-chart-legend span')) {
    label.setAttribute('data-series','')
    const ink=label.querySelector('i')?.style.background
    if(ink) label.setAttribute('data-swatch',ink)
  }
  for (const el of copy.querySelectorAll('.lab-value,.lab-control,.prose-plot-metrics > span,.algebra-controls label')) {
    el.setAttribute('data-ir-value','')
  }
  for (const node of copy.querySelectorAll('.prose-image-pair,.prose-gallery')) {
    node.setAttribute('data-ir-pictures','')
    for (const part of node.querySelectorAll<HTMLElement>('[style]')) {
      if (part.style.filter === 'grayscale(1)') part.setAttribute('data-ir-grayscale','')
    }
  }
  for (const image of copy.querySelectorAll('.prose-hotspots__image')) {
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
  if (copy.matches('.tree-walk')) copy.querySelector('svg[role=img]')?.setAttribute('data-ir-tree','')
  if (copy.matches('.pdf-viewer')) {
    const header=copy.querySelector('header')
    if(header) copy.replaceChildren(header)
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
