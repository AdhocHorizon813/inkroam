<script setup lang="ts">
const props = defineProps<{ modelValue: number; min: number; max: number; step: number }>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

function edit(event: Event) {
  const field = event.target as HTMLInputElement
  if (field.validity.valid && Number.isFinite(field.valueAsNumber)) {
    emit('update:modelValue', field.valueAsNumber)
  }
}

function restore(event: Event) {
  const field = event.target as HTMLInputElement
  field.value = String(props.modelValue)
}
</script>

<template>
  <input type="number" class="article-text-field" data-export-omit
    :min="min" :max="max" :step="step" :value="modelValue"
    @input="edit" @blur="restore" @keydown.enter.prevent="restore" @keydown.esc="restore">
</template>

<style scoped>
input { appearance: textfield; font-variant-numeric: tabular-nums; }
input::-webkit-inner-spin-button, input::-webkit-outer-spin-button { appearance: none; margin: 0; }
</style>
