<script setup lang="ts">
import { findHashTarget, scrollToHashWhenReady } from '~/utils/page-scroll'
import { scrollToFootnote } from '~/utils/footnote-scroll'
import { vExperimentalGlass } from '~/utils/glass-surfaces'

const props = defineProps<{ article: HTMLElement | null }>()
const router = useRouter()
const id = useId()
type Preview = {
  key: number
  content: DocumentFragment
  touch: boolean
  element?: HTMLElement
}
const previews = shallowRef<Preview[]>([])
const active = shallowRef<Preview>()
const bySource = new Map<string | Element, Preview>()
const byTouchSource = new Map<string | Element, Preview>()
const bubble = computed(() => active.value?.element)
const anchor = shallowRef<HTMLAnchorElement>()
const tappedAnchor = shallowRef<HTMLAnchorElement | null>(null)
const position = ref<{ left: string; top: string }>()
let previewKey = 0
let timer: ReturnType<typeof setTimeout> | undefined

function cancelDismiss() { clearTimeout(timer) }
function dismiss() {
  cancelDismiss()
  const link = anchor.value
  if (link) {
    const ids = (link.getAttribute('aria-describedby') || '').split(/\s+/).filter(value => value && value !== id)
    if (ids.length) link.setAttribute('aria-describedby', ids.join(' '))
    else link.removeAttribute('aria-describedby')
  }
  anchor.value = undefined
  active.value = undefined
  position.value = undefined
  tappedAnchor.value = null
}
function scheduleDismiss() {
  cancelDismiss()
  timer = setTimeout(dismiss, 160)
}
function place() {
  if (!anchor.value || !bubble.value) return
  const rect = anchor.value.getBoundingClientRect()
  const { width, height } = bubble.value.getBoundingClientRect()
  const left = Math.max(8, Math.min(rect.left + (rect.width - width) / 2, document.documentElement.clientWidth - width - 8))
  const top = rect.bottom + height + 14 <= window.innerHeight ? rect.bottom + 6 : Math.max(8, rect.top - height - 6)
  position.value = { left: left + 'px', top: top + 'px' }
}
function linkAt(target: EventTarget | null) {
  if (!(target instanceof Element)) return null
  return target.closest<HTMLAnchorElement>('a[href]') ?? target.closest('sup')?.querySelector<HTMLAnchorElement>('a[href]')
}
const referenceSelector = 'a[data-definition-ref], a[data-footnote-ref], sup a[href]'
function prepare(link: HTMLAnchorElement, touch: boolean) {
  if (!link.hash) return
  const definition = link.hasAttribute('data-definition-ref')
  const target = link.pathname === location.pathname ? findHashTarget(link.hash) : null
  const note = target?.querySelector('[data-theorem-statement]') ?? target
  const description = definition && link.dataset.preview
  if (!description && (!note || !props.article?.contains(note))) return
  if (!definition && !note?.closest('[data-footnotes], .footnotes') && !/^(?:user-content-)?fn[-:\d]/i.test(note?.id || '')) return
  const source = description || note
  if (!source) return
  const cache = touch ? byTouchSource : bySource
  const existing = cache.get(source)
  if (existing) return existing
  const content = document.createDocumentFragment()
  function append(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) content.append(node.textContent ?? '')
    if (!(node instanceof Element) || node.matches('[data-footnote-backref], .footnote-backref, .data-footnote-backref, script, style')) return
    if (node.matches('.katex-display, .katex')) {
      content.append(node.cloneNode(true))
      return
    }
    node.childNodes.forEach(append)
    if (node.matches('br, p, li')) content.append(' ')
  }
  if (typeof source === 'string') content.append(source)
  else source.childNodes.forEach(append)
  const preview: Preview = { key: ++previewKey, content, touch }
  cache.set(source, preview)
  return preview
}

// Populate the measured surface before its glass directive mounts.
const vPreviewContent = {
  beforeMount(el: HTMLElement, { value }: { value: Preview }) {
    el.replaceChildren(value.content)
  },
}
function show(event: Event, tapped = false) {
  if (!tapped && event instanceof PointerEvent && event.pointerType === 'touch') return
  const link = linkAt(event.target)
  if (!link?.matches(referenceSelector)) return
  const preview = prepare(link, tapped)
  if (!preview) return
  cancelDismiss()
  if (anchor.value === link && active.value === preview) return
  dismiss()
  anchor.value = link
  active.value = preview
  link.setAttribute('aria-describedby', [link.getAttribute('aria-describedby'), id].filter(Boolean).join(' '))
  if (preview.element) {
    preview.element.querySelector('.footnote-preview__surface')?.scrollTo(0, 0)
    place()
  } else {
    // References may also arrive after the article mounts, e.g. inside a step.
    previews.value = [...bySource.values(), ...byTouchSource.values()]
    nextTick(place)
  }
}
function leave(event: MouseEvent | FocusEvent) {
  const link = anchor.value
  if (link && (tappedAnchor.value === link || (event.relatedTarget instanceof Node && bubble.value?.contains(event.relatedTarget)))) return
  if (!link || linkAt(event.target) !== link || linkAt(event.relatedTarget) === link) return
  scheduleDismiss()
}
let touchTarget: HTMLAnchorElement | null | undefined
function rememberTouch(event: PointerEvent) { touchTarget = event.pointerType === 'touch' ? linkAt(event.target) : null }
function followPreview() {
  const link = anchor.value
  dismiss()
  link?.click()
}
function navigate(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = linkAt(event.target)
  if (link && touchTarget === link && link.matches('[data-footnote-ref],sup a,[data-definition-ref]') && !(anchor.value === link && tappedAnchor.value === link)) {
    touchTarget = null
    show(event,true)
    if (anchor.value === link) { tappedAnchor.value = link; event.preventDefault(); event.stopPropagation(); return }
  }
  touchTarget = null
  dismiss()
  if (!link?.hash || !link.matches('[data-footnote-ref], [data-footnote-backref], .footnote-backref, sup a')) return
  if (link.origin !== location.origin || link.pathname !== location.pathname || link.search !== location.search) return
  const target = findHashTarget(link.hash)
  if (!target || !props.article?.contains(target)) return
  event.preventDefault()
  event.stopPropagation()
  const current = router.currentRoute.value
  if (findHashTarget(current.hash) === target) {
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    if (!scrollToFootnote(link.hash, behavior)) scrollToHashWhenReady(link.hash, behavior)
  } else {
    void router.push({ path: current.path, query: current.query, hash: '#' + target.id })
  }
}
function keydown(event: KeyboardEvent) { if (event.key === 'Escape') dismiss() }
watch(() => props.article, (article, _, onCleanup) => {
  if (!article) return
  const touch = matchMedia('(any-pointer: coarse)').matches
  for (const link of article.querySelectorAll<HTMLAnchorElement>(referenceSelector)) {
    prepare(link, false)
    if (touch) prepare(link, true)
  }
  previews.value = [...bySource.values(), ...byTouchSource.values()]
  const controller = new AbortController()
  const options = { signal: controller.signal, capture: true }
  article.addEventListener('pointerover', show, options)
  article.addEventListener('pointerdown', rememberTouch, options)
  article.addEventListener('pointerout', leave, options)
  article.addEventListener('focusin', show, options)
  article.addEventListener('focusout', leave, options)
  article.addEventListener('click', navigate, options)
  document.addEventListener('keydown', keydown, options)
  document.addEventListener('pointerdown', event => {
    if (tappedAnchor.value && event.target instanceof Node && !bubble.value?.contains(event.target) && !tappedAnchor.value.contains(event.target)) dismiss()
  }, options)
  window.addEventListener('resize', dismiss, options)
  window.addEventListener('scroll', event => {
    if (anchor.value && !(event.target instanceof Node && bubble.value?.contains(event.target))) dismiss()
  }, { ...options, capture: true, passive: true })
  onCleanup(() => {
    controller.abort()
    dismiss()
    bySource.clear()
    byTouchSource.clear()
    previews.value = []
  })
}, { immediate: true, flush: 'post' })
const route = useRoute()
watch(() => route.fullPath, dismiss)
</script>

<template>
  <Teleport to="#teleports">
    <div v-for="preview in previews" :key="preview.key" :id="active === preview ? id : undefined"
      :ref="el => { preview.element = el as HTMLElement | undefined }"
      class="footnote-preview" :role="preview.touch ? 'dialog' : 'tooltip'" :aria-label="preview.touch ? '注释预览' : undefined"
      :style="active === preview && position ? position : { visibility: 'hidden', left: '0', top: '0' }"
      @pointerenter="cancelDismiss" @pointerleave="!tappedAnchor && scheduleDismiss()">
      <div v-experimental-glass="true" data-glass-preload data-glass-module="tools" class="footnote-preview__surface dropdown-surface">
        <div v-preview-content="preview" />
        <a v-if="preview.touch" class="text-link" :href="active === preview ? anchor?.href : undefined" @click.prevent="followPreview">跳到原文</a>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.footnote-preview {
  position: fixed; z-index: 100; width: max-content; max-width: min(28rem, calc(100vw - 16px));
  color: var(--ink); font: 400 .875rem/1.65 var(--sans);
}
.footnote-preview__surface[data-glass-pending] { visibility: hidden; }
.footnote-preview__surface {
  max-height: 40dvh; overflow: auto; overflow-wrap: anywhere; padding: .7em 1em;
  border: 1px solid var(--line); border-radius: 12px; background: var(--paper);
}
@media print { .footnote-preview { display: none; } }
</style>
