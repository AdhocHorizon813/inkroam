<script setup lang="ts">
const props = defineProps<{ to: string; number?: string | number }>()
const valid = computed(() => /^(?:\/(?:posts|notes)\/[\w/-]+)?#[A-Za-z][\w-]*$/.test(props.to))
</script>

<template>
  <NuxtLink v-if="valid" :to="to.startsWith('#') ? { hash: to, query: $route.query } : to"><slot>{{ number == null ? '所引公式' : '式（' + number + '）' }}</slot></NuxtLink>
  <span v-else><slot>{{ number == null ? '所引公式' : '式（' + number + '）' }}</slot></span>
</template>
