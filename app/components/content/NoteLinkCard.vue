<script setup lang="ts">
import { courseForPath } from '~/utils/courses'
import { articleAssetUrl } from '~/utils/article-asset'
const base = useRuntimeConfig().app.baseURL
const props = defineProps<{ to: string; title?: string; description?: string; layout?: 'compact'|'summary'; cover?: string }>()
const internal = computed(() => /^\/(?!\/)/.test(props.to) && !/[\\\s]/.test(props.to))
const external = computed(() => /^https?:\/\//i.test(props.to))
const path = computed(() => props.to.split(/[?#]/)[0] || '/')
const { data } = await useAsyncData(() => 'link-card:' + props.to, async () => ({
  entry: internal.value && /^\/(posts|notes)\//.test(path.value)
    ? await queryCollection('posts').path(path.value).where('draft', '=', false).select('title', 'description', 'date', 'readingTime').first()
    : null,
}))
const entry = computed(() => data.value?.entry)
</script>

<template>
  <aside class="prose-insert prose-link-card">
    <img v-if="cover && layout !== 'compact'" :src="/^https:\/\//i.test(cover) ? cover : articleAssetUrl(cover,base)" alt="" loading="lazy">
    <NuxtLink v-if="internal || external" :to="to" class="prose-insert__title">{{ title || entry?.title || to }} <span aria-hidden="true">↗</span></NuxtLink>
    <strong v-else>{{ title || to }}</strong>
    <small v-if="entry?.readingTime">{{ entry.readingTime }}</small>
    <small v-if="entry && layout !== 'compact'">{{ [entry.date,courseForPath(path)?.name].filter(Boolean).join(' · ') }}</small>
    <div v-if="layout !== 'compact' && ($slots.default || description || entry?.description)" class="prose-insert__body"><slot>{{ description || entry?.description }}</slot></div>
  </aside>
</template>
