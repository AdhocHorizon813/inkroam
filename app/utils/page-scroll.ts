/* 页面滚动容器与阅读位置。
   经典滚动条的槽位落在文档绘制区之外：fixed 图层、自绘轨道都盖不到它，那里只显示 canvas
   （body 的背景色），紧挨一张底图时就是右边缘那条白边。桌面因此把滚动从 html 搬到
   .page-scroll（见 page-scroll.css 的同一条媒体查询）：槽位进入绘制区后，透明轨道下面就是氛围层，
   和文章目录的滑条同一套机制。手机上滚动条是覆盖式的，不需要搬运，仍然是文档滚动——
   所以下面每个读写操作都要先问一次"现在是谁在滚"。
   这些函数都直接碰 DOM，只在客户端调用。 */

/* 必须与 page-scroll.css 里把滚动搬进 .page-scroll 的媒体查询保持一致。 */
export const PAGE_SCROLL_QUERY = '(hover: hover) and (pointer: fine)'
/* 滚动容器的状态属性：内容不够长时写 'false'，CSS 只把滑条透明度转到 0。
   元素、轨道、槽位全程都在（overflow-y: scroll），所以显隐不会挪动布局。
   名字同时出现在 page-scroll.css 与 scripts/check-page-scroll.mjs 里。 */
export const PAGE_SCROLLABLE_ATTRIBUTE = 'data-scrollable'
/* 「这次显隐要不要等一会儿」的开关：'false' 是挂载后的第一帧（立刻到位），
   两帧之后翻成 'true'，之后的每次变更才带淡出延迟。
   只有首帧不带延迟——短页面不该先画出一条滑条再等 300ms 收起来。 */
export const PAGE_SCROLLABLE_SETTLED_ATTRIBUTE = 'data-scrollable-settled'
/* 自绘拇指读的两个变量（app/components/PageScrollbar.vue）：像素高度与纵向位移，
   由 usePageScrollable 在尺寸/滚动变化时写入。原生拇指在容器不再可滚的一瞬间就被
   浏览器撤掉，淡出只能自己画，见 docs/scrollbar.md。 */
export const PAGE_SCROLLBAR_SIZE_PROPERTY = '--page-scrollbar-thumb-size'
export const PAGE_SCROLLBAR_OFFSET_PROPERTY = '--page-scrollbar-thumb-offset'
const POSITION_KEY = 'paper-trail-scroll-positions'
/* 刷新/回退时要还原的位置。vue-router 自带的记录读的是 window 的滚动量，
   搬进容器后恒为 0，所以自己按 fullPath 记一份。 */
const POSITION_LIMIT = 60

// Older sessions only stored the absolute scroll position.
type ReadingPosition = { top: number; section: number; distance: number }
type Positions = Record<string, number | ReadingPosition>

let memoryPositions: Positions | undefined
let restoringKey: string | undefined
let cancelRestore: (() => void) | undefined

// Same-origin embeds share the tab's sessionStorage, even during pagehide.
function positionStorageKey() {
  return window.self === window.top ? POSITION_KEY : POSITION_KEY + ':embedded'
}

function positionKey(fullPath: string) {
  const hashStart = fullPath.indexOf('#')
  const path = hashStart < 0 ? fullPath : fullPath.slice(0, hashStart)
  const normalized = path.replace(/^([^?]+)\/(?=\?|$)/, '$1')
  return hashStart < 0 ? normalized : normalized + '#' + decodeHash(fullPath.slice(hashStart + 1))
}

function storedPosition(fullPath: string) {
  const saved = readPositions()
  return saved[positionKey(fullPath)] ?? saved[fullPath]
}

function readPositions(): Positions {
  if (memoryPositions) return memoryPositions
  // Other frames may have saved their positions since this document mounted.
  try {
    const stored = sessionStorage.getItem(positionStorageKey())
    return stored ? JSON.parse(stored) as Positions : {}
  } catch {
    return {}
  }
}

export function readingLine() {
  const scroller = resolvePageScroller()
  const origin = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top
  const root = document.documentElement
  const offset = root.dataset.displayMode === 'focus' ? 0 : parseFloat(getComputedStyle(root).getPropertyValue('--anchor-offset')) || 0
  return origin + offset
}

const sectionSelector = 'h2[id], h3[id], h4[id]'

function capturePosition(): number | ReadingPosition {
  const top = pageScrollTop()
  const article = document.querySelector('.article-content')
  if (!article || top <= 0) return top
  const line = readingLine()
  const bounds = article.getBoundingClientRect()
  if (line < bounds.top || line >= bounds.bottom) return top
  // Store a section index rather than heading text or IDs from private notes.
  let section = -1
  let distance = line - bounds.top
  const headings = article.querySelectorAll(sectionSelector)
  for (const [index, heading] of headings.entries()) {
    const rect = heading.getBoundingClientRect()
    if (!rect.height) continue
    if (rect.top > line + 1) break
    section = index
    distance = line - rect.top
  }
  return { top, section, distance }
}

export function rememberScrollPosition(fullPath: string) {
  const key = positionKey(fullPath)
  if (restoringKey === key) return
  const position = capturePosition()
  const saved = readPositions()
  delete saved[key]
  saved[key] = position
  const keys = Object.keys(saved)
  while (keys.length > POSITION_LIMIT) delete saved[keys.shift()!]
  try {
    sessionStorage.setItem(positionStorageKey(), JSON.stringify(saved))
    memoryPositions = undefined
  } catch {
    memoryPositions = saved
  }
}

export function savedScrollTop(key: string): number | undefined {
  const saved = storedPosition(key)
  const value = typeof saved === 'number' ? saved : saved?.top
  return typeof value === 'number' && value > 0 ? value : undefined
}

export function restoreReadingPosition(key: string, behavior: ScrollBehavior): boolean {
  const saved = storedPosition(key)
  if (saved === undefined) return false
  cancelRestore?.()
  restoringKey = positionKey(key)
  const article = typeof saved === 'number' ? null : document.querySelector('.article-content')
  const shell = document.querySelector('.site-shell')
  let lastTarget: number | undefined
  const restore = () => {
    const current = pageScrollTop()
    let top = typeof saved === 'number' ? saved : saved.top
    if (article && typeof saved !== 'number') {
      const section = saved.section < 0 ? article : article.querySelectorAll(sectionSelector)[saved.section]
      const rect = section?.getBoundingClientRect()
      if (rect?.height) top = current + rect.top + saved.distance - readingLine()
    }
    // Compare destinations, not animation progress. ResizeObserver also fires on first observation.
    const target = Math.max(0, Math.min(top, pageMaxScroll()))
    if (lastTarget !== undefined && Math.abs(lastTarget - target) <= 1) return
    if (lastTarget !== undefined || Math.abs(current - target) > 1) scrollPageTo(target, behavior)
    lastTarget = target
  }
  restore()
  // Hydration can resize content above the reader. Stop correcting on user input.
  const observer = new ResizeObserver(restore)
  if (article) observer.observe(article)
  if (shell) observer.observe(shell)
  const controller = new AbortController()
  const stop = () => {
    restoringKey = undefined
    cancelRestore = undefined
    observer.disconnect()
    controller.abort()
    clearTimeout(timer)
  }
  cancelRestore = stop
  const timer = window.setTimeout(stop, 1200)
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'popstate', 'hashchange']) {
    window.addEventListener(event, stop, { signal: controller.signal, passive: true, capture: true })
  }
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) stop()
  }, { signal: controller.signal, capture: true })
  return true
}

export function leaveReadingPosition(fullPath: string) {
  rememberScrollPosition(fullPath)
  cancelRestore?.()
}

/* 本页锚点 > 自己记的阅读位置 > vue-router 给的历史位置 > 顶部。 */
export function resolveDestinationTop(fullPath: string, savedPositionTop?: number | null): number {
  return savedScrollTop(fullPath) ?? savedPositionTop ?? 0
}

/* route.hash 是百分号编码形式，而 Markdown 标题锚点在 HTML 属性里是未编码的
   （`#收件人是下一个我`），两种写法都要试一次。 */
export function findHashTarget(hash: string): HTMLElement | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  for (const id of [raw, decodeHash(raw)]) {
    const element = id ? document.getElementById(id) : null
    if (element) return element
  }
  return null
}

function decodeHash(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function resolvePageScroller(): HTMLElement {
  const root = (document.scrollingElement as HTMLElement | null) ?? document.documentElement
  const wrapper = document.querySelector<HTMLElement>('.page-scroll')
  return wrapper && window.matchMedia(PAGE_SCROLL_QUERY).matches ? wrapper : root
}

export function pageScrollTop(): number {
  return resolvePageScroller().scrollTop
}

export function pageMaxScroll(): number {
  const scroller = resolvePageScroller()
  return Math.max(0, scroller.scrollHeight - scroller.clientHeight)
}

/* 还滚不滚得动：留 1px 容差，子像素舍入不该让滑条闪一下。 */
export function pageNeedsScroll(scroller: { scrollHeight: number; clientHeight: number }): boolean {
  return scroller.scrollHeight - scroller.clientHeight > 1
}

export function scrollPageTo(top: number, behavior: ScrollBehavior = 'auto') {
  const scroller = resolvePageScroller()
  /* 文档滚动统一走 window：Safari 上直接写 documentElement.scrollTop 不生效。 */
  if (scroller === document.scrollingElement) window.scrollTo({ top, behavior })
  else scroller.scrollTo({ top, behavior })
}

/* scroll 事件不冒泡，只有捕获阶段才能在 window 上收到滚动容器内部的滚动。 */
export function onPageScroll(handler: () => void) {
  window.addEventListener('scroll', handler, { passive: true, capture: true })
  return () => window.removeEventListener('scroll', handler, { capture: true })
}

/* 内容还在流式渲染时，目标位置会被当下高度夹住，等它能滚到为止（最多 1.2s）。
   只用于即时滚动：平滑滚动进行中反复重试会把动画打断。 */
export function scrollPageToWhenReady(top: number, timeout = 1200) {
  const startedAt = Date.now()
  const attempt = () => {
    scrollPageTo(top)
    if (top - pageScrollTop() <= 2 || Date.now() - startedAt > timeout) return
    requestAnimationFrame(attempt)
  }
  attempt()
}

/* 跨页跳 #hash 时目标元素可能还没渲染出来，等到它出现为止（最多 1.2s）。 */
export function scrollToHashWhenReady(hash: string, behavior: ScrollBehavior, timeout = 1200) {
  const startedAt = Date.now()
  const attempt = (): void => {
    const target = findHashTarget(hash)
    if (target) {
      target.scrollIntoView({ block: 'start', behavior })
      return
    }
    if (Date.now() - startedAt > timeout) return
    requestAnimationFrame(attempt)
  }
  attempt()
}
