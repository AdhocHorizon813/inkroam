<script setup lang="ts">
import { articleAssetUrl } from '~/utils/article-asset'
const props = defineProps<{ layout?: 'grid'|'carousel'|'focus'; title?: string; ratio?: string; images?: { src: string; alt: string; caption?: string }[] }>()
const base = useRuntimeConfig().app.baseURL
const track = ref<HTMLElement | null>(null)
const count = ref(0), active = ref(0)
let stride = 0

// Carousel columns fill the rail. Only layout changes require measurement.
function sync() {
  const rail = track.value
  if (!rail || !stride) return
  active.value = Math.max(0, Math.min(count.value - 1, Math.round(rail.scrollLeft / stride)))
}
function move(index: number) {
  if (!stride || index < 0 || index >= count.value) return
  track.value?.scrollTo({ left: index * stride,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}

watch([track, () => props.layout], ([rail, layout], _, cleanup) => {
  if (!rail || (layout !== 'carousel' && layout !== 'focus')) return
  function measure() {
    if (!rail) return
    count.value = rail.childElementCount
    stride = count.value > 1 ? (rail.scrollWidth - rail.clientWidth) / (count.value - 1) : 0
    if (stride) sync()
    else active.value = 0
  }
  const resize = new ResizeObserver(measure)
  const slides = new MutationObserver(measure)
  resize.observe(rail)
  slides.observe(rail, { childList: true })
  measure()
  cleanup(() => {
    resize.disconnect()
    slides.disconnect()
    stride = 0
  })
}, { flush: 'post' })
</script>
<template>
  <section class="prose-insert" :aria-label="title">
    <strong v-if="title" class="prose-insert__title">{{ title }}</strong>
    <div ref="track" class="prose-gallery" :data-layout="layout" :style="{ '--gallery-ratio': ratio }" @scroll.passive="sync">
      <figure v-for="(image,i) in images" :key="i"><img :src="articleAssetUrl(image.src,base)" :alt="image.alt" :loading="i ? 'lazy' : 'eager'">
        <figcaption>图 {{ i+1 }}<template v-if="image.caption"> · {{ image.caption }}</template></figcaption>
      </figure><slot />
    </div>
    <div v-if="layout && layout !== 'grid' && count > 1" class="prose-step-controls" data-export-omit>
      <button class="text-link" type="button" :disabled="active === 0" @click="move(active-1)">上一张</button>
      <span role="status">{{ active+1 }} / {{ count }}</span>
      <button class="text-link" type="button" :disabled="active === count-1" @click="move(active+1)">下一张</button>
    </div>
  </section>
</template>
