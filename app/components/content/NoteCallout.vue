<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <aside class="prose-insert prose-callout" :aria-label="title">
    <strong class="prose-insert__title">{{ title }}</strong>
    <div class="prose-insert__body"><slot /></div>
  </aside>
</template>
