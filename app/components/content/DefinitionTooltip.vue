<script setup lang="ts">
const props = defineProps<{ to: string; label?: string; description?: string }>()
const valid = computed(() => /^(?:\/(?:posts|notes)\/[\w/-]+)?#[A-Za-z][\w-]*$/.test(props.to))
</script>
<template><NuxtLink v-if="valid" :to="to" data-definition-ref :data-preview="description"><slot>{{ label || to }}</slot></NuxtLink>
<span v-else><slot>{{ label }}</slot></span></template>
