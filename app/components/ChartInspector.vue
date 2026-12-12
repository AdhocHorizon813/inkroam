<script setup lang="ts">
const props = defineProps<{
  title: string
  samples: { x: number; text: string }[]
}>()
const index = ref<number>()
const sample = computed(() => index.value === undefined ? undefined : props.samples[index.value])
watch(() => props.samples, () => { index.value = undefined })

function inspect(event: PointerEvent) {
  if (!props.samples.length) return
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
  if (!bounds.width) return
  const x = (event.clientX - bounds.left) / bounds.width * 480
  let low = 0
  let high = props.samples.length - 1
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const boundary = (props.samples[mid]!.x + props.samples[mid + 1]!.x) / 2
    if (x > boundary) low = mid + 1
    else high = mid
  }
  index.value = low
}

function navigate(event: KeyboardEvent) {
  const last = props.samples.length - 1
  if (last < 0) return
  const current = index.value ?? 0
  switch (event.key) {
    case 'ArrowRight': case 'ArrowUp': index.value = Math.min(last, current + 1); break
    case 'ArrowLeft': case 'ArrowDown': index.value = Math.max(0, current - 1); break
    case 'Home': index.value = 0; break
    case 'End': index.value = last; break
    case 'Escape': index.value = undefined; break
    default: return
  }
  event.preventDefault()
}
</script>

<template>
  <div class="chart-viewport">
    <slot />
    <div v-if="samples.length" class="chart-inspector" role="slider" tabindex="0" data-export-omit
      :aria-label="title + '，逐点读数'" :aria-valuemin="1" :aria-valuemax="samples.length"
      :aria-valuenow="(index ?? 0) + 1" :aria-valuetext="(sample ?? samples[0])?.text"
      @pointermove="inspect" @pointerdown="inspect" @pointerleave="$event.pointerType === 'mouse' && (index = undefined)"
      @pointercancel="index = undefined" @focus="index ??= 0" @blur="index = undefined" @keydown="navigate">
      <template v-if="sample">
        <span class="chart-guide" :style="{ left: sample.x / 480 * 100 + '%' }" />
        <span class="chart-reading" :class="{ 'is-left': sample.x > 240 }">{{ sample.text }}</span>
      </template>
    </div>
  </div>
</template>

<style scoped>
.chart-viewport { position: relative; container-type: inline-size; }
.chart-inspector { position: absolute; inset: 0; cursor: crosshair; touch-action: pan-y pinch-zoom; }
.chart-inspector:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.chart-guide { position: absolute; inset-block: 8% 14%; border-inline-start: 1px dashed currentColor; opacity: .55; }
.chart-reading {
  position: absolute; top: .3em; right: .3em; max-width: 48%; padding: .45em .75em;
  font: var(--insert-caption-size)/1.5 var(--sans); font-variant-numeric: tabular-nums;
  color: var(--ink); background: var(--paper);
  box-shadow: 0 4px 18px rgb(0 0 0 / .09);
  border: 1px solid var(--insert-stroke); border-radius: min(var(--insert-radius), 10px);
  white-space: pre-line; overflow-wrap: anywhere; pointer-events: none; z-index: 1;
}
:root[data-visual='modern'] .chart-reading { background: rgb(20 26 38 / .94); }
:root[data-visual='modern'][data-color-mode='light'] .chart-reading { background: rgb(250 251 254 / .96); }
.chart-reading.is-left { left: .3em; right: auto; }
@container (max-width: 23rem) {
  .chart-reading { top: auto; bottom: 100%; max-width: calc(100% - .6em); box-sizing: border-box; }
}
</style>
