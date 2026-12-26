<script setup lang="ts">
import MusicPlayer from '~/components/MusicPlayer.vue'
import { roomDocumentKey, type RoomDocument } from '~/components/inkroom/document'
import { musicPlayerKey, type PlayerControls } from '~/utils/music-player'
import { vExperimentalGlass } from '~/utils/glass-surfaces'
import { usePageScrollable } from '~/composables/usePageScrollable'
import { leaveReadingPosition, onPageScroll, pageScrollTop, rememberScrollPosition, resolvePageScroller, scrollPageTo } from '~/utils/page-scroll'
/* Explicit import on purpose: this environment cannot rewrite the .nuxt cache, so Nuxt's
   auto-import component manifest stays stale and <DepthReceivers /> resolves to nothing
   ("Failed to resolve component" + a hydration mismatch), leaving the whole receiver
   layer unrendered. Importing it here removes the dependency on that manifest. */
import DepthReceivers from '~/components/DepthReceivers.vue'
import QuickRadialMenu from '~/components/QuickRadialMenu.vue'
import NavDepthLight from '~/components/NavDepthLight.vue'
import ExperimentalGlass from '~/components/ExperimentalGlass.client.vue'

const musicPlayer = useTemplateRef<PlayerControls>('musicPlayer')
provide(musicPlayerKey, musicPlayer)
// Keep the renderer alive while Nuxt exchanges article pages under the dialog.
const roomDocument=shallowRef<RoomDocument>()
provide(roomDocumentKey,roomDocument)
const InkRoom=defineAsyncComponent(()=>import('~/components/inkroom/InkRoom.vue'))

// Start the opt-in import alongside hydration. The adapter reuses this module
// and remains the sole owner of DOM work and engine error handling.
if (import.meta.client && document.documentElement.dataset.glassContentPreview === 'on'
  && !window.matchMedia('(prefers-reduced-transparency: reduce)').matches) {
  void import('./vendor/liquidglass/liquid-glass.js').catch(() => {})
}

const config = useRuntimeConfig()
const route = useRoute()
function onBrandClick(event: MouseEvent) {
  // Preserve navigation from other pages and modified/new-tab clicks.
  if (route.path !== '/' || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  scrollPageTo(0, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
}
const routeFrame = ref<HTMLElement | null>(null)
const pageScroll = ref<HTMLElement | null>(null)
usePageScrollable(pageScroll)
let stopScrollListener: (() => void) | undefined
let stopNavigationGuard: (() => void) | undefined

// An archive folder is a new reading view even though its URL path stays the same.
watch([() => route.path, () => route.name === 'archive' ? route.query.folder : undefined], async (_, __, onCleanup) => {
  if (!import.meta.client) return
  let cancelled = false
  let pendingFrame = 0
  let targets: HTMLElement[] = []
  const animations: Animation[] = []
  onCleanup(() => {
    cancelled = true
    cancelAnimationFrame(pendingFrame)
    targets.forEach(target => target.removeAttribute('data-route-enter-pending'))
    animations.forEach(animation => animation.cancel())
  })
  await nextTick()

  const frame = routeFrame.value
  if (cancelled || !frame || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const surfaces = frame.querySelectorAll<HTMLElement>(
    '.hero, .latest-section, .manifesto, .standard-page, .article-page',
  )
  targets = Array.from(surfaces).flatMap(surface => {
    // The search card already inherits the same preview-tint/atomic handoff
    // as other .standard-page surfaces. Animate only its readable contents:
    // moving the two section wrappers also moves their borders and makes the
    // whole card appear to rise while the glass backdrop is settling.
    const elements = surface.matches('.search-page')
      ? surface.querySelectorAll<HTMLElement>(
        ':scope > .page-intro > *, :scope > .search-results > .search-results__heading > *, :scope > .search-results > .search-group > .search-result > *, :scope > .search-results > .search-empty',
      )
      : surface.children
    return Array.from(elements).filter((element): element is HTMLElement =>
      element instanceof HTMLElement && !element.classList.contains('experimental-content-glass'))
  })

  targets.forEach(target => target.setAttribute('data-route-enter-pending', ''))
  pendingFrame = requestAnimationFrame(() => {
    pendingFrame = requestAnimationFrame(startAnimations)
  })
  function startAnimations() {
    pendingFrame = 0
    targets.forEach((target, index) => {
      const animation = target.animate([
        { opacity: 0, transform: 'translate3d(0, 10px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ], {
        duration: 620,
        delay: Math.min(index * 18, 108),
        easing: 'cubic-bezier(.16, 1, .3, 1)',
        fill: 'both',
      })
      target.removeAttribute('data-route-enter-pending')
      animation.onfinish = () => animation.cancel()
      animations.push(animation)
    })
    targets = []
  }
}, { flush: 'post' })

/* Sticky header: when the page scrolls, the header expands into a full-bleed
   rail (driven by the CSS [data-scrolled] state) with a non-linear settle.
   滚动位置一律问 app/utils/page-scroll.ts：桌面在 .page-scroll 里滚，手机上仍滚文档，
   直接读 window 的滚动量只对后者有效。 */
function syncScrollState() {
  const root = document.documentElement
  if (pageScrollTop() > 8) {
    if (root.dataset.scrolled !== 'true') root.dataset.scrolled = 'true'
  } else {
    if (root.dataset.scrolled !== undefined) delete root.dataset.scrolled
  }
}
onMounted(() => {
  syncScrollState()
  stopScrollListener = onPageScroll(syncScrollState)
})
onBeforeUnmount(() => stopScrollListener?.())

/* Markdown 标题里的锚点是普通 `<a href="#id">`，不是 NuxtLink，因此绕开了路由：
   modern 主题把 scroll-behavior 设为 auto，点下去就是瞬跳；而用 NuxtLink 的文章
   目录反而是平滑滚动。这里统一交给路由，让页内锚点与目录走同一条
   `scrollBehaviorType: 'smooth'` 的路径。 */
const router = useRouter()

function isCurrentHash(hash: string) {
  /* route.hash 是百分号编码形式，普通锚点的 href 是原始形式，比较前先解码。 */
  try {
    return decodeURIComponent(route.hash) === hash
  } catch {
    return route.hash === hash
  }
}

function onDocumentClick(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const target = event.target
  if (!(target instanceof Element)) return

  const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]')
  if (!anchor || anchor.target || anchor.hasAttribute('download')) return

  /* 只能用原始 href：中文 id 在 HTML 属性里是未编码的，而 anchor.hash 返回的是
     百分号编码形式，交给 router.push 会被二次编码（% 变成 %25），Nuxt 的
     scrollBehavior 随即找不到元素——表现就是「点了完全不动」。 */
  const hash = anchor.getAttribute('href') || ''
  const id = hash.slice(1)
  const destination = document.getElementById(id)
  if (!id || !destination) return

  event.preventDefault()
  if (isCurrentHash(hash)) {
    /* 同一个目标：路由会判为重复导航直接跳过，这里补一次滚动，
       避免「已经跳过去之后再点同一个标题没反应」。 */
    destination.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    })
    return
  }
  router.push({ hash })
}
onMounted(() => document.addEventListener('click', onDocumentClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))

// Save once scrolling settles, and flush immediately if the reader leaves sooner.
let saveTimer: number | undefined
function queueReadingPosition(event: Event) {
  if (event.target !== document && event.target !== pageScroll.value) return
  const scroller = resolvePageScroller()
  if (event.target !== (scroller === document.scrollingElement ? document : scroller)) return
  clearTimeout(saveTimer)
  const path = router.currentRoute.value.fullPath
  saveTimer = window.setTimeout(() => {
    if (router.currentRoute.value.fullPath === path) rememberScrollPosition(path)
  }, 120)
}

onMounted(() => {
  stopNavigationGuard = router.beforeEach((to, from) => {
    if (to.fullPath === from.fullPath) return
    clearTimeout(saveTimer)
    leaveReadingPosition(from.fullPath)
  })
  window.addEventListener('scroll', queueReadingPosition, { passive: true, capture: true })
  window.addEventListener('pagehide', saveReadingPosition)
  document.addEventListener('visibilitychange', onVisibilityChange)
})
onBeforeUnmount(() => {
  clearTimeout(saveTimer)
  window.removeEventListener('scroll', queueReadingPosition, { capture: true })
  window.removeEventListener('pagehide', saveReadingPosition)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  stopNavigationGuard?.()
})

function saveReadingPosition() {
  clearTimeout(saveTimer)
  rememberScrollPosition(router.currentRoute.value.fullPath)
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') saveReadingPosition()
}

/* siteUrl 由 CI 通过 NUXT_PUBLIC_SITE_URL 注入（含 GitHub Pages 子路径），
   本地开发回落到 http://localhost:3000。去掉尾部斜杠，避免拼出 //。 */
const siteBase = computed(() => config.public.siteUrl.replace(/\/+$/, ''))

/* 静态站点的规范地址统一为目录形式（带尾斜杠），与 GitHub Pages 的解析一致。 */
const canonicalUrl = computed(() => {
  const path = route.path === '/' ? '/' : `${route.path.replace(/\/+$/, '')}/`
  return `${siteBase.value}${path}`
})

useSeoMeta({
  ogSiteName: '纸上漫游',
  ogTitle: '纸上漫游',
  ogDescription: '写下那些不该被遗忘的想法。',
  ogImage: () => `${siteBase.value}/og.png`,
  ogUrl: () => canonicalUrl.value,
  twitterCard: 'summary_large_image',
  twitterTitle: '纸上漫游',
  twitterDescription: '写下那些不该被遗忘的想法。',
  twitterImage: () => `${siteBase.value}/og.png`,
})

useHead(() => ({
  link: [{ rel: 'canonical', href: canonicalUrl.value }],
}))
</script>

<template>
  <div class="ambient-backdrop" aria-hidden="true">
    <div class="ambient-source">
      <div class="ambient-image" />
      <div class="ambient-aurora" />
    </div>
    <div class="ambient-vignette" />
  </div>
  <div ref="pageScroll" class="page-scroll">
    <div class="site-shell">
      <header v-experimental-glass="true" data-glass-module="navbar" class="site-header">
        <NuxtLink class="brand" to="/" :aria-label="route.path === '/' ? '纸上漫游，回到顶部' : '纸上漫游首页'" @click.capture="onBrandClick">
          <span class="brand-mark">纸</span>
          <span>纸上漫游</span>
        </NuxtLink>
        <SlidingNav />
        <NavDepthLight />
      </header>
      <DepthReceivers />
      <div ref="routeFrame" class="route-frame">
        <NuxtPage :transition="false" />
      </div>
      <footer class="site-footer">
        <span>一些想法，一些记录。</span>
        <span>© {{ new Date().getFullYear() }} 纸上漫游</span>
      </footer>
    </div>
    <PageScrollbar />
  </div>
  <AppearancePanel />
  <MusicPlayer ref="musicPlayer" />
  <Teleport v-if="roomDocument && route.query.view==='inkroom'" to="body">
    <InkRoom :key="roomDocument.privateNote ? roomDocument.path : 'public'" v-bind="roomDocument" @close="roomDocument.leave()" />
  </Teleport>
  <QuickRadialMenu />
  <ExperimentalGlass />
</template>
