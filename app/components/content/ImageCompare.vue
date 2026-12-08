<script setup lang="ts">
const props = defineProps<{ before: string; after: string; afterFilter?: 'grayscale'; initial?: number|string; direction?: 'vertical'|'horizontal'; ratio?: string; align?: string }>()
const split = ref(Math.min(100,Math.max(0, Number.isFinite(Number(props.initial)) ? Number(props.initial) : 50)))
const pair = ref<HTMLElement | null>(null)
const originals = ref<string[]>([])
const ready = ref(false)
onMounted(() => {
  ready.value = true
  originals.value = Array.from(pair.value?.querySelectorAll('img') || [], img => img.currentSrc || img.src)
})
</script>

<template>
  <figure class="prose-insert prose-image-compare" :data-direction="direction" :class="{ 'is-interactive': ready }" :style="{ '--split': split + '%', '--compare-ratio':ratio, '--compare-align':align }">
    <div ref="pair" class="prose-image-pair">
      <figure><slot name="before" /><figcaption>{{ props.before }}</figcaption></figure>
      <figure>
        <div :style="{ filter: afterFilter === 'grayscale' ? 'grayscale(1)' : undefined }">
          <slot name="after"><slot name="before" /></slot>
        </div>
        <figcaption>{{ props.after }}</figcaption>
      </figure>
    </div>
    <label v-if="ready" class="prose-image-slider">
      <span>{{ before }}</span>
      <GlassRange class="article-range"><input v-model.number="split" type="range" min="0" max="100" :style="{ '--range-progress': split + '%' }"
        :aria-label="`${before}与${after}的分界位置`" :aria-valuetext="`${before}占 ${split}%`"></GlassRange>
      <span>{{ after }}</span>
    </label>
    <div v-if="originals.length" class="prose-step-controls" data-export-omit>
      <a class="text-link" :href="originals[0]">打开{{ before }}原图</a>
      <a v-if="originals[1] && originals[1] !== originals[0]" class="text-link" :href="originals[1]">打开{{ after }}原图</a>
    </div>
  </figure>
</template>
