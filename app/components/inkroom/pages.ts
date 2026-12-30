import { continueInsert, fitPlot, markBoundaries } from './continuations'
import { readingLine } from '~/utils/page-scroll'
import { getFontEmbedCSS } from 'html-to-image'
import { paintPage } from './texture'
import { illustrationBackground } from './illustrations'
import { diagramImage, prepareInsert, prepareDisclosures } from './inserts'

export const WIDTH = 460, HEIGHT = 650
export type Place = { block: number; offset: number }
type Leaf = { node: HTMLElement; place: Place }
const capacity = 538

function el(tag: string, cls = '', text = '') {
  const node = document.createElement(tag)
  node.className = cls
  node.textContent = text
  return node
}

function sourceBlocks(body: HTMLElement) {
  let root = body
  // Nuxt can hydrate the ContentRenderer wrapper with an empty class attribute.
  // In that case [class] still matches and the whole chapter becomes one block.
  while (root.children.length === 1) {
    const child = root.firstElementChild
    if (!(child instanceof HTMLDivElement) || (child.classList.length && !child.matches('.mdc,.prose'))) break
    root = child
  }
  return Array.from(root.children).filter((n): n is HTMLElement =>
    n instanceof HTMLElement && !n.matches('script,style,[hidden],button') && !!n.getClientRects().length)
}

// Keep the live article intact. In particular, never start a second nested
// WebGL context, iframe or media player just to measure a page.
function printBlock(source: HTMLElement, index: number, disclosures: HTMLElement[]) {
  const wrapper = el('div', 'ir-block')
  wrapper.dataset.source = String(index)
  const code = source.matches('.article-code') ? source.querySelector('pre') : null
  const copy = source.matches('canvas,iframe,object,audio,video,embed')
    ? el('p', '', source.title || '嵌入内容') : (code || source).cloneNode(true) as HTMLElement
  const interactive = !code && (source.matches('.pdf-viewer,.page-embed,.article-diagram,.interactive-lab,details,canvas,iframe,object,audio,video,embed')
    || source.querySelector('iframe,object,canvas,button,input,details,video,audio'))
  prepareInsert(copy)
  if (!copy.matches('p,blockquote,ul,ol,h1,h2,h3,h4')) markBoundaries(copy)
  copy.querySelectorAll('svg[aria-hidden=true]:not(.katex svg),.article-code-toolbar').forEach(n=>n.remove())
  if (copy.matches('pre')) copy.removeAttribute('style')
  for (const a of copy.querySelectorAll('a[href]')) {
    if (a instanceof HTMLAnchorElement && a.hash && a.pathname === location.pathname && a.origin === location.origin) {
      try { a.dataset.jump = decodeURIComponent(a.hash.slice(1)) } catch { a.dataset.jump = a.hash.slice(1) }
      if (a.matches('[data-footnote-ref],[data-footnote-backref],.footnote-backref,.data-footnote-backref,sup a')) {
        a.dataset.irReference = ''
        if (!a.textContent?.trim() && !a.querySelector('svg:not([aria-hidden=true])')) a.textContent = '↩'
      }
    } else if (!a.closest('svg')) (a as HTMLElement).dataset.original = String(index)
    a.removeAttribute('href')
    if (!a.closest('svg')) { a.setAttribute('role','link'); a.setAttribute('data-book-link','') }
  }
  for (const i of copy.querySelectorAll('input')) {
    if (i.type==='password' || i.type==='file' || i.type==='hidden') { i.remove();continue }
    i.replaceWith(i.type === 'radio' || i.type === 'checkbox' ? (i.checked ? '● ' : '○ ') : i.value)
  }
  copy.querySelectorAll('script,style,link,embed,source,template,button,select,textarea,object,iframe,video,audio,canvas,[hidden],.article-code-actions,.glass-range__thumb,.page-embed__stage,.article-diagram__panel,.article-code-header,.visually-hidden')
    .forEach(n => n.remove())
  copy.querySelectorAll('img').forEach(img => {
    img.loading = 'eager'
    img.removeAttribute('srcset')
    if (!img.src || (new URL(img.src).origin !== location.origin && !img.src.startsWith('data:'))) img.replaceWith(img.alt || '原文图片')
  })
  for (const n of [copy, ...copy.querySelectorAll('*')]) {
    for (const attr of Array.from(n.attributes)) if (/^on/i.test(attr.name)) n.removeAttribute(attr.name)
    n.removeAttribute('tabindex')
    n.removeAttribute('autofocus')
    if (n.closest('svg')) continue
    if (n.id) { n.setAttribute('data-anchor', n.id); n.removeAttribute('id') }
    if (!n.closest('.katex,pre') && !n.matches('.katex-display')) {
      n.removeAttribute('class')
      n.removeAttribute('style')
    }
  }
  for(const label of copy.querySelectorAll<HTMLElement>('[data-swatch]')) label.style.setProperty('--swatch',label.dataset.swatch!)
  for(const pin of copy.querySelectorAll<HTMLElement>('[data-ir-pin]')) {
    pin.style.left=pin.dataset.x!
    pin.style.top=pin.dataset.y!
  }
  for(const img of copy.querySelectorAll('img')) img.dataset.detail=''
  for(const svg of copy.querySelectorAll('svg[role=img]')) svg.setAttribute('data-detail','')
  for (const pair of copy.querySelectorAll<HTMLElement>('[data-ir-compare]')) {
    pair.style.setProperty('--split', pair.dataset.irCompare!)
    if (pair.dataset.ratio) pair.style.setProperty('--ratio', pair.dataset.ratio)
    if (pair.dataset.align) pair.style.setProperty('--align', pair.dataset.align)
  }
  wrapper.append(copy)
  prepareDisclosures(wrapper, disclosures)
  if (interactive || (!copy.textContent?.trim() && !copy.querySelector('img,svg'))) {
    const link = el('button', 'ir-original', '回原文查看 ↗')
    link.dataset.original = String(index)
    wrapper.append(link)
  }
  return wrapper
}

export function textAt(root: Node, offset: number) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (offset <= node.length) return { node, offset }
    offset -= node.length
  }
}

function caret(root: Node, offset: number) {
  const hit = textAt(root, offset)
  if (!hit) return
  const range = document.createRange()
  range.setStart(hit.node, hit.offset)
  range.collapse(true)
  return range
}

export function originOf(body: HTMLElement): Place {
  const blocks = sourceBlocks(body)
  const line = readingLine()
  const index = blocks.findIndex(b => b.getBoundingClientRect().bottom > line)
  const block = blocks[index]
  if (!block) return { block: blocks.length - 1, offset: 0 }
  if (block.getBoundingClientRect().top > line && index === 0) return { block: -1, offset: 0 }
  let low = 0, high = block.textContent?.length || 0
  if (block.matches('p,pre,blockquote,ul,ol')) {
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      const rect = caret(block, mid)?.getBoundingClientRect()
      if (rect && rect.bottom < line) low = mid + 1
      else high = mid
    }
  }
  return { block: index, offset: low }
}

export function locate(body: HTMLElement, place: Place) {
  const block = sourceBlocks(body)[place.block]
  if (!block) return body.closest('main')?.querySelector('h1') || body
  return place.offset && block.matches('p,pre,blockquote,ul,ol') ? caret(block, place.offset) || block : block
}

// Use the browser's actual line boxes. Keep each KaTeX expression intact.
function splitBlock(block: HTMLElement, space: number) {
  const p = block.firstElementChild
  if (!p?.matches('p,pre,blockquote,ul,ol') || space < 56 || p.querySelector('[data-ir-break]')) return
  const top = block.getBoundingClientRect().top
  const css=getComputedStyle(block)
  const limit=space-parseFloat(css.paddingBottom)-parseFloat(css.lineHeight)*.18
  const range = document.createRange()
  range.selectNodeContents(p)
  const length = p.textContent?.length || 0
  let low = 0, high = length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    const hit = textAt(p, mid)
    if (!hit) break
    range.setEnd(hit.node, hit.offset)
    if (range.getBoundingClientRect().bottom - top < limit) low = mid
    else high = mid - 1
  }
  if (!low || low === length) return
  const hit = textAt(p, low)!
  const unit = hit.node.parentElement?.closest('.katex-display') || hit.node.parentElement?.closest('.katex,svg,sup,sub,ruby')
  if (unit && p.contains(unit)) {
    if (unit.getBoundingClientRect().bottom - top < limit) range.setEndAfter(unit)
    else range.setEndBefore(unit)
  }
  else range.setEnd(hit.node, hit.offset)
  const count = range.toString().length
  if (!count || count >= length) return
  const rest = block.cloneNode(false) as HTMLElement
  const tail = p.cloneNode(false) as HTMLElement
  tail.removeAttribute('data-anchor')
  tail.classList.add('ir-continuation')
  if (p instanceof HTMLOListElement && tail instanceof HTMLOListElement) {
    const li = hit.node.parentElement?.closest('li')
    if (li) tail.start = p.start + Array.from(p.children).indexOf(li)
  }
  const original = p.cloneNode(true)
  const head = range.extractContents()
  while (p.firstChild) tail.append(p.firstChild)
  p.append(head)
  // A line can grow after the split, e.g. a fraction or a list item at the break.
  if (block.getBoundingClientRect().height > space + .5) {
    p.replaceWith(original)
    return
  }
  rest.append(tail)
  while (p.nextSibling) rest.append(p.nextSibling)
  return { rest, count }
}

export async function paginate(body: HTMLElement, title: string, date: string, size: number, stage: HTMLElement, signal: AbortSignal, svgBackground=true, textures=true) {
  const originals = sourceBlocks(body)
  const tree = el('div', 'ir-page')
  tree.lang = body.closest('[lang]')?.getAttribute('lang') || 'zh-CN'
  tree.style.fontSize = size + 'px'
  const probe = el('div', 'ir-flow')
  tree.append(probe)
  const disclosures: HTMLElement[] = []
  const blocks:HTMLElement[] = []
  let lastYield=performance.now()
  async function yieldFrame(){
    await new Promise(resolve=>setTimeout(resolve,0))
    signal.throwIfAborted()
    lastYield=performance.now()
  }
  for (const [index,source] of originals.entries()) {
    if(performance.now()-lastYield>12)await yieldFrame()
    blocks.push(printBlock(source,index,disclosures))
    if (!source.matches('.article-diagram')) continue
    const code=source.querySelector('.article-diagram__panel code')?.textContent
    if (code) await diagramImage(blocks[index]!,code,signal)
  }
  const opener = el('div', 'ir-block ir-opener')
  opener.append(el('small', '', 'INKROOM   /   纸上漫游'), el('h1', '', title), el('time', '', date))
  blocks.unshift(opener)
  probe.append(...blocks)
  stage.append(tree)
  const images=tree.querySelectorAll('img')
  let pending=0
  async function decode(){
    while(pending<images.length){
      signal.throwIfAborted()
      const img=images[pending++]!
      try { await img.decode() } catch { img.replaceWith(img.alt || '图片请在原文查看') }
    }
  }
  await Promise.all(Array.from({length:Math.min(images.length,4)},decode))
  signal.throwIfAborted()
  void tree.offsetHeight
  await document.fonts.ready
  signal.throwIfAborted()
  // Font discovery needs computed styles while the probe is still attached.
  const fontEmbedCSS = textures && tree.querySelector('.katex')
    ? await getFontEmbedCSS(tree, { preferredFontFormat: 'woff2' }).catch(() => '') : ''
  signal.throwIfAborted()
  const columnWidth = probe.clientWidth
  const oversized=Array.from(tree.querySelectorAll<HTMLElement>('.katex-display,table,pre'),
    eq=>({eq,width:eq.scrollWidth})).filter(item=>item.width>columnWidth)
  for(const {eq,width} of oversized){
    eq.style.zoom=String((columnWidth-4)/width)
    eq.dataset.detail=''
  }
  // All regular blocks are flow roots at the final column width. Measure
  // together, then read layout only when splitting or resizing an insert.
  const heights=blocks.map(block=>block.getBoundingClientRect().height)
  tree.remove()
  const pages: Leaf[] = []
  const anchors = new Map<string, number>()
  const chapters: { text: string; page: number }[] = []
  function add(place: Place) {
    const page = tree.cloneNode(false) as HTMLElement
    const flow = el('div', 'ir-flow')
    const header = el('div', 'ir-running')
    header.append(el('span', '', title), el('b', '', 'INKROOM'))
    page.append(header, flow, el('div', 'ir-folio', String(pages.length + 1).padStart(2, '0')))
    stage.append(page)
    pages.push({ node: page, place })
    return flow
  }
  let flow = add({ block: -1, offset: 0 })
  let usedHeight=0
  lastYield = performance.now()
  for (let i = 0; i < blocks.length; i++) {
    const block = i - 1
    let offset = 0
    let part = blocks[i]!
    while (true) {
      signal.throwIfAborted()
      if(performance.now()-lastYield>12)await yieldFrame()
      const heading = part.firstElementChild?.matches('h1,h2,h3,h4')
      part.dataset.irOffset=String(offset)
      flow.append(part)
      const y = flow.children.length===1 ? 0 : usedHeight
      const room = capacity - y
      const measured = part===blocks[i] ? heights[i]! : part.getBoundingClientRect().height
      usedHeight=y+measured+(part===opener?size:0)
      const height = measured > capacity && flow.children.length === 1
        ? fitPlot(part, capacity, measured) : measured
      if (height + (heading ? size * 3.6 : 0) > room + .5) {
        const split = height > room && (height > capacity || height - room > size * 1.8)
          ? splitBlock(part, room) : undefined
        if (split) {
          offset += split.count
          part = split.rest
          flow = add({ block, offset })
          continue
        }
        // Use the previous page's remaining space for a full unit when
        // the insert would need multiple pages even on a fresh sheet.
        const partial = height > capacity && room >= capacity / 2 && flow.children.length > 1
          ? continueInsert(part, room) : undefined
        if (!partial && flow.children.length > 1) {
          part.remove()
          flow = add({ block, offset })
          continue
        }
        const next = partial || (height > capacity ? continueInsert(part, capacity) : undefined)
        const used = next ? part.getBoundingClientRect().height : height
        if (used > room) {
          // Keep the layout width fixed while zooming. Otherwise SVGs and
          // fluid images expand to fill the column and push the caption out.
          part.style.width = columnWidth + 'px'
          part.style.marginInline = 'auto'
          let zoom = (room - 4) / used
          for(let attempt=0;attempt<3;attempt++) {
            part.style.zoom = String(zoom)
            const measured=part.getBoundingClientRect().height
            if(measured<=room) break
            zoom *= (room-5)/measured
          }
          part.dataset.detail = ''
        }
        if (next) {
          offset += next.count
          part = next.rest
          flow = add({ block, offset })
          continue
        }
        usedHeight=flow.getBoundingClientRect().height
      }
      if (heading) chapters.push({ text: originals[block]?.textContent?.trim() || title, page: pages.length - 1 })
      break
    }
  }
  pages.forEach(({ node }, index) => {
    node.querySelectorAll<HTMLElement>('[data-anchor]').forEach(n => {
      if (!anchors.has(n.dataset.anchor!)) anchors.set(n.dataset.anchor!, index)
    })
  })
  signal.throwIfAborted()
  const background = illustrationBackground(stage, signal)
  await background(svgBackground)
  return {
    pages, chapters, anchors, background, disclosures,
    find(place: Place) {
      let index = 0
      for (const page of pages) {
        if (page.place.block > place.block || (page.place.block === place.block && page.place.offset > place.offset)) break
        index++
      }
      return Math.max(0, index - 1)
    },
    async paint(index: number, ratio: number) {
      const leaf = pages[index]
      if (!leaf) return
      signal.throwIfAborted()
      return paintPage(leaf.node, WIDTH, HEIGHT, ratio, fontEmbedCSS, signal)
    },
  }
}
export type Edition = Awaited<ReturnType<typeof paginate>>
