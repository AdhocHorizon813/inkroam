// These boundaries survive the removal of the article's UI classes. Keep
// plots with their legends, and never split through a formula or table row.
const boundaries = [
  '.prose-tab-panel + section', '.prose-stepper > section + section',
  '.prose-derivation li + li', '.prose-compare > div + div',
  '.prose-quiz + .prose-quiz', '.prose-gallery > :not(:first-child)',
  '.prose-hotspots li + li', '.tree-walk__status', '.tree-walk__status > p + p', '.tree-walk__hint',
  '.nsga-plot-wrap', 'pre code > .line[line] + .line[line]',
  '.prose-code-versions > section + section', '.prose-timeline li + li',
  '.algebra-controls', '.algebra-result', '.algebra-legend', '.nsga-plot-wrap + .nsga-hint', '.nsga-status', '.nsga-table-wrap',
  '.lab-layout > :is(figure,section,p,.lab-layout,.lab-radio,.lab-value,.lab-control)',
  '.prose-plot > :is(small,p,.prose-plot-metrics)', '.prose-chart-legend + small',
  '.prose-insert > p + p', '.prose-insert > section > p + p',
  '.prose-insert > dl > div + div', '.prose-insert > li + li',
  'details > p + p', 'details > table', 'tbody > tr + tr',
].join(',')

export function markBoundaries(copy: HTMLElement) {
  const merged = new Set(Array.from(copy.querySelectorAll('[rowspan]:not([rowspan="1"])'), cell => cell.closest('table')))
  for (const node of copy.querySelectorAll(boundaries)) {
    if (node.closest('svg,.katex,td,th')) continue
    if (node.matches('tr') && merged.has(node.closest('table'))) continue
    node.setAttribute('data-ir-break', '')
  }
}

// A square plot can often stay with its controls by giving up a little
// vertical space. Never squeeze the text or shrink an already small chart.
export function fitPlot(block: HTMLElement, capacity: number, height: number) {
  const svg = block.querySelector<SVGSVGElement>('[data-ir-insert] svg[role=img][viewBox]:not(.katex svg)')
  if (!svg) return height
  const bounds = svg.getBoundingClientRect()
  const top = block.getBoundingClientRect().top
  const padding = parseFloat(getComputedStyle(block).paddingBottom)
  const remaining = capacity - (bounds.top - top) - padding
  if (bounds.height < 240 || remaining < 208) return height
  let target = bounds.height - (height - capacity) - 2
  if (target < 208) {
    const after = Array.from(block.querySelectorAll<HTMLElement>('[data-ir-break]'))
      .find(node => node.getBoundingClientRect().top >= bounds.bottom)
    if (!after) return height
    const excess = after.getBoundingClientRect().top - top + padding - capacity
    if (excess <= 0) return height
    target = bounds.height - excess - 2
  }
  if (target < 208) return height
  svg.style.maxHeight = Math.floor(target) + 'px'
  return block.getBoundingClientRect().height
}

export function continueInsert(block: HTMLElement, space: number) {
  const top = block.getBoundingClientRect().top
  const limit = space - parseFloat(getComputedStyle(block).paddingBottom)
  let cut: HTMLElement | undefined
  for (const node of block.querySelectorAll<HTMLElement>('[data-ir-break]')) {
    const rect = node.getBoundingClientRect()
    const y = rect.top - top
    if (y > limit) break
    if (!rect.height || y < 82) continue
    // A row of inline readings or controls is a single typographic unit.
    const prev = node.previousElementSibling
    if (prev && prev.getBoundingClientRect().bottom > rect.top + 1) continue
    cut = node
  }
  if (!cut) return

  const title = block.querySelector('[data-ir-title]')?.textContent?.trim()
  const table = cut.matches('tr') ? cut.closest('table') : null
  const list = cut.parentElement
  const start = list instanceof HTMLOListElement ? list.start + Array.from(list.children).indexOf(cut) : 0
  const range = document.createRange()
  range.setStartBefore(cut)
  range.setEnd(block, block.childNodes.length)
  const rest = block.cloneNode(false) as HTMLElement
  rest.append(range.extractContents())
  // The same boundary must never be consumed twice, even with a tall header.
  cut.removeAttribute('data-ir-break')
  if (table) {
    const repeated = Array.from(table.querySelectorAll(':scope > colgroup,:scope > thead'), node => {
      const copy = node.cloneNode(true) as HTMLElement
      copy.removeAttribute('data-anchor')
      copy.querySelectorAll('[data-anchor]').forEach(n => n.removeAttribute('data-anchor'))
      return copy
    })
    cut.closest('table')?.prepend(...repeated)
  }
  if (cut.parentElement instanceof HTMLOListElement) cut.parentElement.start = start
  rest.dataset.irContinued = block.dataset.irContinued || (title && title.length <= 32 ? title + ' · 续' : '续')
  return { rest, count: Math.max(1, block.textContent?.length || 0) }
}
