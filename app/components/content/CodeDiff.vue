<script setup lang="ts">
const ready = ref(false)
const view = ref('auto')
const options = [
  { value: 'auto', label: '自适应' },
  { value: 'versions', label: '完整版本' },
  { value: 'patch', label: '统一差异' },
]
onMounted(() => { ready.value = true })
</script>

<template>
  <div class="prose-insert prose-code-diff" :data-view="$slots.default ? view : 'versions'">
    <SearchFilterSelect v-if="ready && $slots.default" v-model="view" class="prose-diff-select" label="代码视图" :options="options" enabled data-export-omit />
    <div v-if="$slots.default" class="prose-code-patch" data-export-omit><slot /></div>
    <div class="prose-code-versions">
      <section><strong class="prose-insert__title">修改前</strong><slot name="before" /></section>
      <section><strong class="prose-insert__title">修改后</strong><slot name="after" /></section>
    </div>
  </div>
</template>
