<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <details class="prose-insert prose-reveal">
    <summary class="prose-insert__title">{{ title }}</summary>
    <div class="prose-insert__body"><slot /></div>
  </details>
</template>
