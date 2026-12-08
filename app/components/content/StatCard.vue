<script setup lang="ts">
defineProps<{
  label: string
  value: string | number
  unit?: string
  baseline?: string
  caption?: string
  source?: string
}>()
</script>

<template>
  <figure class="prose-insert prose-stat">
    <figcaption class="prose-insert__title">{{ label }}</figcaption>
    <div class="prose-stat__value">{{ value }}<small v-if="unit">{{ unit }}</small></div>
    <p v-if="baseline">对比基准 · {{ baseline }}</p>
    <p v-if="caption">{{ caption }}</p>
    <slot />
    <small v-if="source">来源 · {{ source }}</small>
  </figure>
</template>
