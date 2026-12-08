<script setup lang="ts">
import { articleAssetUrl } from '~/utils/article-asset'
defineProps<{ layout?: 'grid'|'carousel'|'focus'; title?: string; ratio?: string; images?: { src: string; alt: string; caption?: string }[] }>()
const base = useRuntimeConfig().app.baseURL
const track = ref<HTMLElement | null>(null)
const count = ref(0), active = ref(0)
function sync() {
  if (!track.value) return
  const slides = Array.from(track.value.children)
  count.value = slides.length
  const left = track.value.getBoundingClientRect().left
  const index = slides.findIndex(el => el.getBoundingClientRect().right > left+track.value!.clientWidth/2)
  active.value = Math.max(0,index)
}
function move(index: number) {
  const rail = track.value, item = rail?.children[index]
  if (rail && item) rail.scrollBy({ left: item.getBoundingClientRect().left - rail.getBoundingClientRect().left,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}
let observer: ResizeObserver | undefined
onMounted(() => { if (track.value) { observer = new ResizeObserver(sync); observer.observe(track.value); sync() } })
onBeforeUnmount(() => observer?.disconnect())
</script>
<template>
  <section class="prose-insert" :aria-label="title">
    <strong v-if="title" class="prose-insert__title">{{ title }}</strong>
    <div ref="track" class="prose-gallery" :data-layout="layout" :style="{ '--gallery-ratio': ratio }" @scroll.passive="sync">
      <figure v-for="(image,i) in images" :key="image.src"><img :src="articleAssetUrl(image.src,base)" :alt="image.alt" :loading="i ? 'lazy' : 'eager'">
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
