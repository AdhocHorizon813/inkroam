import { findHashTarget, resolvePageScroller, scrollPageTo } from './page-scroll'

// A reference sits inline, while its definition is a list item. Both should move
// the reading viewport, even when another ancestor also has scrollable overflow.
export function scrollToFootnote(hash: string, behavior: ScrollBehavior): boolean {
  const target = findHashTarget(hash)
  if (!target?.matches('[data-footnote-ref], .footnotes li[id], [data-footnotes] li[id]')) return false
  const scroller = resolvePageScroller()
  const viewportTop = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top + scroller.clientTop
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0
  scrollPageTo(scroller.scrollTop + target.getBoundingClientRect().top - viewportTop - margin, behavior)
  return true
}
