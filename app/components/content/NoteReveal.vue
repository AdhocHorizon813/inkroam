<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <details class="prose-insert prose-reveal">
    <summary class="prose-insert__title">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 3.5 11 8l-6 4.5z" fill="currentColor" /></svg>
      {{ title }}
    </summary>
    <div class="prose-reveal__clip"><div class="prose-insert__body"><slot /></div></div>
  </details>
</template>
