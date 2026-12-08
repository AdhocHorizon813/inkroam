<script setup lang="ts">
import { articleAssetUrl } from '~/utils/article-asset'
import NoteHotspots from './NoteHotspots.vue'
defineProps<{ title: string; src: string; alt: string; points?: { x: number; y: number; label: string }[]; attribution?: string }>()
const base = useRuntimeConfig().app.baseURL
</script>
<template>
  <NoteHotspots :title="title" :points="points || []">
    <template #image><img :src="articleAssetUrl(src, base)" :alt="alt" loading="lazy"></template>
    <template v-for="(_,i) in points" :key="i" #[`point-${i+1}`]><slot :name="'point-'+(i+1)" /></template>
    <slot /><small v-if="attribution">底图 · {{ attribution }}</small>
  </NoteHotspots>
</template>
