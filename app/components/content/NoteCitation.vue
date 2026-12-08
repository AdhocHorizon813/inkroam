<script setup lang="ts">
const props = defineProps<{ author: string; year: number | string; title: string; url?: string }>()
const source = computed(() => /^https?:\/\//i.test(props.url || '') ? props.url : undefined)
</script>

<template>
  <div class="prose-insert prose-citation">
    {{ author }} ({{ year }}).
    <cite><a v-if="source" :href="source">{{ title }}</a><template v-else>{{ title }}</template></cite>.
    <slot />
  </div>
</template>
