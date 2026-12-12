<script setup lang="ts">
import { quizGroupKey } from '~/utils/quiz-group'
defineProps<{ title: string }>()
const results = reactive(new Map<string, boolean | null>())
const submitted = ref(false)
provide(quizGroupKey, { results, submitted })
const graded = computed(() => [...results.values()].filter(result => result === true).length)
</script>
<template><section class="prose-insert prose-quiz-group"><strong class="prose-insert__title">{{ title }}</strong><slot />
  <div v-if="results.size" class="prose-step-controls" data-export-omit>
    <button class="text-link" type="button" @click="submitted=true">提交整组</button>
    <span v-if="submitted" role="status">答对 {{ graded }} / {{ results.size }} 题</span>
  </div>
</section></template>
