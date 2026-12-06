<script setup lang="ts">
defineProps<{ left: string; right: string }>()
</script>

<template>
  <div class="prose-insert prose-compare">
    <div>
      <strong class="prose-insert__title">{{ left }}</strong>
      <div class="prose-insert__body"><slot name="left" /></div>
    </div>
    <div>
      <strong class="prose-insert__title">{{ right }}</strong>
      <div class="prose-insert__body"><slot name="right" /></div>
    </div>
  </div>
</template>
