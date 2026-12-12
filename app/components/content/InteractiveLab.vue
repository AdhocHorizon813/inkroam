<script setup lang="ts">
import { compileLab } from '~/utils/interactive-lab'
import LabNodeView from '~/components/LabNodeView.vue'

const props = defineProps<{ title: string; src?: string; spec?: unknown }>()
const files = import.meta.glob('../../labs/*.json', { import: 'default' })
const { data: resource } = await useAsyncData(() => 'interactive-lab:' + (props.src ?? ''), async () => {
  if (!props.src) return { raw: null, error: '' }
  const load = files['../../labs/' + props.src + '.json']
  if (!load) return { raw: null, error: '找不到实验配置：' + props.src }
  try { return { raw: await load(), error: '' } }
  catch { return { raw: null, error: '无法载入实验配置：' + props.src } }
})
const result = computed(() => {
  try {
    if (props.src && props.spec !== undefined) throw new Error('src 和 spec 只能填写一项。')
    if (props.src && resource.value?.error) throw new Error(resource.value.error)
    const raw = props.src ? resource.value?.raw : props.spec
    return { lab: compileLab(typeof raw === 'string' ? JSON.parse(raw) : raw) }
  } catch (error) { return { error: error instanceof Error ? error.message : '配置无效。' } }
})
const values = shallowReactive<Record<string, number>>({})
const revision = ref(0)
function reset() {
  const lab = result.value.lab
  if (lab) Object.assign(values, lab.evaluate(lab.initial))
  revision.value++
}
watch(result, () => {
  for (const key of Object.keys(values)) delete values[key]
  reset()
}, { immediate: true })
const ready = ref(false)
onMounted(() => { ready.value = true })
function update(key: string, value: number) {
  result.value.lab?.update(values, key, value)
}
</script>

<template>
  <section class="prose-insert interactive-lab" :aria-label="title">
    <strong class="prose-insert__title">{{ title }}</strong>
    <slot />
    <LabNodeView v-if="result.lab" :node="result.lab.spec.layout" :state="result.lab.spec.state" :revision="revision"
      :values="values" :ready="ready" :update="update" :reset="reset" />
    <p v-else role="status">{{ result.error }}</p>
  </section>
</template>

<style scoped>
.interactive-lab > strong.prose-insert__title { margin-block-end: var(--insert-gap); }
</style>
