<script setup lang="ts">
defineProps<{ id: string; number: string | number }>()
</script>

<template>
  <figure :id="id" class="prose-insert prose-equation">
    <div class="prose-equation__body"><slot /></div>
    <figcaption>
      <NuxtLink :to="{ hash: '#' + id, query: $route.query }" :aria-label="'公式 ' + number + ' 的固定链接'">({{ number }})</NuxtLink>
    </figcaption>
  </figure>
</template>
