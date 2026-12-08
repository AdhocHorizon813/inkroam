<script setup lang="ts">
const props = defineProps<{ labels: string }>()
const names = computed(() => props.labels.split(',').map(label => label.trim()))
const uid = useId()
const active = ref(0)
const ready = ref(false)
onMounted(() => { ready.value = true })

function navigate(event: KeyboardEvent, index: number) {
  const length = names.value.length
  let target: number
  switch (event.key) {
    case 'ArrowLeft': target = (index + length - 1) % length; break
    case 'ArrowRight': target = (index + 1) % length; break
    case 'Home': target = 0; break
    case 'End': target = length - 1; break
    default: return
  }
  event.preventDefault()
  active.value = target
  document.getElementById(`${uid}-tab-${target}`)?.focus()
}
</script>

<template>
  <div class="prose-insert prose-tabs">
    <div v-if="ready" class="prose-tab-list" role="tablist" aria-label="内容视图">
      <button v-for="(label, i) in names" :id="`${uid}-tab-${i}`" :key="i" type="button" role="tab"
        :aria-controls="`${uid}-panel-${i}`" :aria-selected="active === i" :tabindex="active === i ? 0 : -1"
        @click="active = i" @keydown="navigate($event, i)">{{ label }}</button>
    </div>
    <section v-for="(label, i) in names" :id="`${uid}-panel-${i}`" :key="i" class="prose-tab-panel"
      :role="ready ? 'tabpanel' : undefined" :aria-label="label" :tabindex="ready ? 0 : undefined" :hidden="ready && active !== i">
      <strong class="prose-insert__title" :hidden="ready">{{ label }}</strong>
      <slot :name="`tab-${i + 1}`" />
    </section>
  </div>
</template>
