<script setup lang="ts">
defineProps<{ layout?: 'vertical'|'horizontal'; events?: { date: string; end?: string; title: string; description?: string }[] }>()
</script>
<template>
  <div class="prose-insert prose-timeline" :data-layout="layout">
    <ol v-if="events?.length"><li v-for="(event,i) in events" :key="i">
      <small>{{ event.date }}{{ event.end ? ' — '+event.end : '' }}</small>
      <div><strong>{{ event.title }}</strong></div><slot :name="'event-'+(i+1)">{{ event.description }}</slot>
    </li></ol><slot />
  </div>
</template>
