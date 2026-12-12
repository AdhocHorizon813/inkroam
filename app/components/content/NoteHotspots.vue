<script setup lang="ts">
const props = defineProps<{ title: string; points: { x: number; y: number; label: string }[] }>()
// Slot numbers refer to the author's list, even when a marker is invalid.
const points = computed(() => Array.isArray(props.points) ? props.points.flatMap((point, i) =>
  typeof point?.label === 'string' && point.label.trim() && [point.x, point.y].every(n => Number.isFinite(n) && n >= 0 && n <= 100)
    ? [{ ...point, slot: 'point-' + (i + 1) }] : []
) : [])
const active = ref(0)
watch(points, () => { active.value = 0 })
const ready = ref(false)
const uid = useId()
onMounted(() => { ready.value = true })
</script>

<template>
  <figure class="prose-insert prose-hotspots">
    <figcaption class="prose-insert__title">{{ title }}</figcaption>
    <div class="prose-hotspots__image">
      <slot name="image" />
      <button v-for="(point, i) in points" :key="i" type="button"
        :style="{ left: point.x + '%', top: point.y + '%' }" :disabled="!ready"
        :aria-label="(i + 1) + ' · ' + point.label" :aria-pressed="active === i"
        :aria-controls="uid" @click="active = i">{{ i + 1 }}</button>
    </div>
    <div v-if="ready && points.length > 1" class="prose-step-controls" data-export-omit>
      <button type="button" class="text-link" :disabled="active === 0" @click="active--">上一处</button>
      <span role="status">{{ active+1 }} / {{ points.length }}</span>
      <button type="button" class="text-link" :disabled="active === points.length-1" @click="active++">下一处</button>
    </div>
    <ol :id="uid">
      <li v-for="(point, i) in points" :key="i" :value="i + 1" :aria-current="ready && active === i ? 'location' : undefined">
        {{ point.label }}<slot :name="point.slot" />
      </li>
    </ol>
    <slot />
  </figure>
</template>
