<script setup lang="ts">
import { articleAssetUrl } from '~/utils/article-asset'
defineProps<{ title: string; fields: { label: string; value: string | number }[]; cover?: string; coverAlt?: string; float?: boolean }>()
const base = useRuntimeConfig().app.baseURL
</script>

<template>
  <aside class="prose-insert prose-infobox" :class="{ 'is-floating': float }" :aria-label="title">
    <img v-if="cover" :src="articleAssetUrl(cover,base)" :alt="coverAlt || ''" loading="lazy">
    <strong class="prose-insert__title">{{ title }}</strong>
    <dl>
      <div v-for="field in fields" :key="field.label">
        <dt>{{ field.label }}</dt><dd>{{ field.value }}</dd>
      </div>
    </dl>
    <slot />
  </aside>
</template>
