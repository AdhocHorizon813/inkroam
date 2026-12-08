<script setup lang="ts">
defineProps<{ title: string }>()
const steps = Object.keys(useSlots()).filter(key => /^step-[1-9]\d*$/.test(key)).sort((a,b) => Number(a.slice(5))-Number(b.slice(5)))
const current = ref(0)
const ready = ref(false)
onMounted(() => { ready.value = true })
</script>
<template><section class="prose-insert prose-derivation">
  <strong class="prose-insert__title">{{ title }}</strong>
  <ol><li v-for="(step,i) in steps" :key="step" :aria-current="ready && i === current ? 'step' : undefined">
    <slot :name="step" /><div><slot :name="step.replace('step-', 'reason-')" /></div>
  </li></ol>
  <div v-if="ready" class="prose-step-controls" data-export-omit>
    <button type="button" class="text-link" :disabled="current===0" @click="current--">上一步</button>
    <button type="button" class="text-link" :disabled="current>=steps.length-1" @click="current++">下一步</button>
  </div>
</section></template>
