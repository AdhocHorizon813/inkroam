<script setup lang="ts">
import { acceptsValue, compileLab } from '~/utils/interactive-lab'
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
    return { lab: compileLab(props.src ? resource.value?.raw : props.spec) }
  } catch (error) { return { error: error instanceof Error ? error.message : '配置无效。' } }
})
let inputs = new Map<string, number>()
const values = shallowReactive<Record<string, number>>({})
const revision = ref(0)
function reset() {
  const lab = result.value.lab
  inputs = new Map(lab?.initial)
  for (const key of Object.keys(values)) delete values[key]
  if (lab) Object.assign(values, lab.evaluate(inputs))
  revision.value++
}
watch(result, reset, { immediate: true })
const ready = ref(false)
onMounted(() => { ready.value = true })
function update(key: string, value: number) {
  const lab = result.value.lab
  const v = lab?.spec.state[key]
  if (!lab || !v || !acceptsValue(v, value) || inputs.get(key) === value) return
  inputs.set(key, value)
  Object.assign(values, lab.evaluate(inputs))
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
.interactive-lab { border-block: 1px solid var(--line); padding-block: 1em; }
.interactive-lab > strong { display: block; margin-block-end: .7em; }
</style>
