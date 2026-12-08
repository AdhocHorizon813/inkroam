<script setup lang="ts">
import { articleAssetUrl } from '~/utils/article-asset'
const props = defineProps<{ src: string; title: string; type?: string; bytes?: string | number }>()
const size = computed(() => {
  const n = Number(props.bytes)
  if (!Number.isFinite(n) || n < 0) return
  return n < 1024 ? n+' B' : n < 1048576 ? (n/1024).toFixed(1)+' KiB' : (n/1048576).toFixed(1)+' MiB'
})
const base = useRuntimeConfig().app.baseURL
const href = computed(() => articleAssetUrl(props.src, base))
</script>

<template>
  <aside class="prose-insert prose-link-card">
    <a v-if="href" :href="href" download>{{ title }} <small>{{ [type,size].filter(Boolean).join(' · ') }}</small></a>
    <strong v-else>{{ title }}</strong>
    <slot />
  </aside>
</template>
