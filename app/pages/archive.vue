<script setup lang="ts">
import folderTitles from '~/data/archive-folders.json'
import { buildArchiveDirectory } from '~/utils/archive-folders'
import { entrySummaryFields } from '~/utils/entry-summary'

definePageMeta({
  middleware(to) {
    // Preserve bookmarks from the first version, which used translated top-level names.
    for (const [path, title] of Object.entries(folderTitles)) {
      if (!path.includes('/') && to.query.folder === title && title !== path && !Object.hasOwn(folderTitles, title)) {
        return navigateTo({ path: to.path, query: { ...to.query, folder: path }, hash: to.hash }, { replace: true })
      }
    }
  },
})

const route = useRoute()
const { data: posts } = await useAsyncData('archive-posts', () =>
  queryCollection('posts').select(...entrySummaryFields, 'archiveFolder').where('draft', '=', false).order('date', 'DESC').all(),
)
const titles = new Map(Object.entries(folderTitles))
const archive = computed(() => buildArchiveDirectory(posts.value || [], titles))
const browsing = computed(() => route.query.folder !== undefined)
const current = computed(() => {
  const path = route.query.folder
  return Array.isArray(path) ? undefined : archive.value.folders.get(path || '')
})
const parent = computed(() => {
  const path = current.value?.path
  if (!path) return undefined
  return archive.value.folders.get(path.substring(0, path.lastIndexOf('/')))
})
const folderLink = (path: string) => ({ path: '/archive', query: { folder: path || null } })
const title = computed(() => browsing.value ? current.value?.title ?? '未找到文件夹' : '文章归档')
useSeoMeta({ title, description: '纸上漫游的全部文章与学习笔记，按时间排列。' })
</script>

<template>
  <main class="standard-page">
    <header class="page-intro">
      <NuxtLink v-if="browsing" class="back-link" :to="parent ? folderLink(parent.path) : '/archive'">
        ← {{ parent?.title ?? '全部归档' }}
      </NuxtLink>
      <p class="eyebrow">THE ARCHIVE</p>
      <h1>{{ title }}</h1>
      <template v-if="!browsing">
        <p>按时间回望文章与学习笔记。观点会变化，诚实的记录会留下来。</p>
        <div class="archive-actions">
          <NuxtLink class="text-link" to="/tags">按话题浏览 <span aria-hidden="true">↗</span></NuxtLink>
          <RoamLink :entries="posts || []" />
          <NuxtLink v-if="archive.root.children.length" class="text-link" :to="folderLink('')">
            按文件夹浏览 <span aria-hidden="true">↗</span>
          </NuxtLink>
        </div>
      </template>
    </header>

    <nav v-if="browsing && current?.children.length" class="course-directory archive-directory" aria-label="文件夹">
      <DirectoryEntry v-for="child in current.children" :key="child.path" :to="folderLink(child.path)"
        :title="child.title" :count="child.count" />
    </nav>
    <!-- The root timeline lists every published post, foldered or not: browsing
         by folder is an extra view, not an exclusion from the archive. -->
    <TimelineArchive v-if="!browsing" :posts="posts || []" />
    <TimelineArchive v-else-if="current?.path && current.entries.length" :posts="current.entries" />
    <p v-else-if="current && !current.children.length" class="section-empty">此目录为空。</p>
  </main>
</template>

<style scoped>
.archive-actions { display: flex; flex-wrap: wrap; align-items: baseline; gap: 16px 28px; }
.archive-directory :deep(.course-link) { min-height: 52px; padding-block: 12px; }
</style>
