<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

defineProps<{ to: RouteLocationRaw; title: string; english?: string; count: number }>()
</script>

<template>
  <NuxtLink :to="to" class="course-link">
    <span class="course-name">
      <span class="course-title">{{ title }}</span>
      <small v-if="english" lang="en">{{ english }}</small>
    </span>
    <span class="course-count">{{ count }} 篇</span>
    <span class="course-arrow" aria-hidden="true">↗</span>
  </NuxtLink>
</template>
