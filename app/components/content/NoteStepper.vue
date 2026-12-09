<script setup lang="ts">
const props = defineProps<{ title: string; cumulative?: boolean; position?: number }>()
const emit = defineEmits<{ 'update:position': [value: number] }>()
const slots = useSlots()
const steps = Object.keys(slots).filter(key => /^step-[1-9]\d*$/.test(key))
  .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
const local = ref(0)
const current = computed({
  get: () => props.position === undefined ? local.value : props.position - 1,
  set(index: number) {
    local.value = index
    emit('update:position', index + 1)
  },
})
const options = steps.map((_, i) => ({ value: String(i), label: `第 ${i + 1} / ${steps.length} 步` }))
const ready = ref(false)
onMounted(() => { ready.value = true })
</script>

<template>
  <section class="prose-insert prose-stepper" :aria-label="title">
    <strong class="prose-insert__title">{{ title }}</strong>
    <div v-if="ready && steps.length > 1" class="prose-step-controls" data-export-omit>
      <button type="button" class="text-link" :disabled="current === 0" @click="current--">上一步</button>
      <SearchFilterSelect class="prose-step-select" label="跳到步骤" :options="options" :enabled="ready"
        :model-value="String(current)" @update:model-value="current = Number($event)" />
      <button type="button" class="text-link" :disabled="current === steps.length - 1" @click="current++">下一步</button>
      <button type="button" class="text-link" :disabled="current === 0" @click="current = 0">从头开始</button>
    </div>
    <section v-for="(step, i) in steps" :key="step" data-export-reveal
      :hidden="ready && (cumulative ? i > current : i !== current)" :aria-label="'第 ' + (i + 1) + ' 步'">
      <slot :name="step" />
    </section>
  </section>
</template>
