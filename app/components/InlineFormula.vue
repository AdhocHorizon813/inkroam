<script setup lang="ts">
import katex from 'katex'

const props = defineProps<{ tex: string }>()
const html = computed(() => katex.renderToString(props.tex, {
  displayMode: false, trust: false, throwOnError: false, maxExpand: 1000,
}))
</script>

<template>
  <span class="inline-formula" v-html="html" />
</template>

<style scoped>
.inline-formula { display: inline-block; vertical-align: middle; max-width: 100%; overflow-x: auto; padding-block: .2em; }
</style>
