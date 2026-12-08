<script setup lang="ts">
import { articleAssetUrl } from '~/utils/article-asset'
const props = defineProps<{ title: string; src: string; poster?: string; captions?: string; lang?: string }>()
const base = useRuntimeConfig().app.baseURL
function asset(path?: string) { return path ? articleAssetUrl(path, base) : undefined }
</script>
<template>
  <figure class="prose-insert">
    <figcaption class="prose-insert__title"><a :href="asset(src)">{{ title }}</a></figcaption>
    <video v-if="asset(src)" controls playsinline preload="none" :aria-label="title" :poster="asset(poster)" :src="asset(src)" data-export-omit style="width:100%">
      <track v-if="captions" kind="captions" :src="asset(captions)" :srclang="lang || 'zh'" :label="lang || '中文'" default />
    </video>
    <slot />
  </figure>
</template>
