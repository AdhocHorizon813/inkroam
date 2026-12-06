<script setup lang="ts">
const props = defineProps<{
  src: string
  title: string
  width?: number | string
  height?: number | string
  viewportWidth?: number | string
  viewportHeight?: number | string
}>()

const base = useRuntimeConfig().app.baseURL.replace(/\/$/, '')
const router = useRouter()
const source = computed(() => {
  const src = props.src?.trim()
  if (!src || /[\\\u0000-\u001f]/.test(src)) return
  try {
    if (/^https:\/\//i.test(src)) {
      return { url: new URL(src).href, sitePage: false }
    }
    if (!src.startsWith('/') || src.startsWith('//')) return
    const { pathname, search, hash } = new URL(src, 'https://inkroam.invalid')
    if (pathname.startsWith('//')) return
    const sitePage = !/\.[^/]+$/.test(pathname) &&
      router.resolve(pathname).matched.some(record => !record.path.includes('(.*)'))
    return { url: base + pathname + search + hash, sitePage }
  } catch { return }
})
const nested = ref(false)
onMounted(() => { nested.value = window.self !== window.top })
function pixels(value: string | number | undefined, fallback: number) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 1 ? Math.min(8192, Math.round(n)) : fallback
}
const width = computed(() => pixels(props.width, 800))
const height = computed(() => pixels(props.height, 500))
const stage = ref<HTMLElement>()
const available = ref(0)
const activated = ref(false)
watch(stage, (element, _, onCleanup) => {
  activated.value = false
  if (!element) return
  const observer = new ResizeObserver(([entry]) => { if (entry) available.value = entry.contentRect.width })
  observer.observe(element)
  // Start navigation only in the visible article, after Nuxt has placed its
  // route subtree. Keep the browsing context alive when it leaves the viewport.
  const visibility = new IntersectionObserver(entries => {
    if (stage.value !== element || !entries.some(entry => entry.isIntersecting)) return
    available.value = element.clientWidth
    activated.value = true
    visibility.disconnect()
  })
  visibility.observe(element)
  onCleanup(() => { observer.disconnect(); visibility.disconnect() })
}, { flush: 'post' })
const frameStyle = computed(() => {
  const w = pixels(props.viewportWidth, 0)
  const h = pixels(props.viewportHeight, 0)
  if (!w || !h || !available.value) return
  const scale = Math.min(available.value / w, height.value / h)
  return { width: w + 'px', height: h + 'px', transform: `translate(-50%, -50%) scale(${scale})` }
})
</script>

<template>
  <figure v-if="source" class="page-embed" :style="{ maxWidth: width + 'px' }">
    <div v-if="!source.sitePage || !nested" ref="stage" class="page-embed__stage" :style="{ height: height + 'px' }">
      <iframe v-if="activated" :key="source.url" :src="source.url" :title="title" :style="frameStyle"
        :sandbox="source.sitePage ? 'allow-scripts allow-same-origin' : 'allow-scripts'" allow="fullscreen *" allowfullscreen referrerpolicy="no-referrer" />
    </div>
    <figcaption><a :href="source.url" target="_blank" rel="noopener noreferrer">{{ title }} ↗</a></figcaption>
  </figure>
  <p v-else>嵌入页面路径无效。</p>
</template>

<style scoped>
.page-embed { width: 100%; margin: 1.5em auto; }
.page-embed__stage { position: relative; overflow: hidden; border-radius: 10px; background: var(--paper); }
.page-embed iframe { position: absolute; top: 50%; left: 50%; width: 100%; height: 100%; border: 0; transform: translate(-50%, -50%); }
.page-embed figcaption { margin-top: .5em; font-size: .85em; }
</style>
