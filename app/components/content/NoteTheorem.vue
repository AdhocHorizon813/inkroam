<script setup lang="ts">
import NoteCallout from './NoteCallout.vue'
import NoteReveal from './NoteReveal.vue'
const props = withDefaults(defineProps<{ kind?: string; number?: string | number; title?: string }>(), { kind: '定理' })
const heading = computed(() => [props.kind, props.number].filter(value => value !== undefined).join(' ') + (props.title ? ' · ' + props.title : ''))
</script>

<template>
  <NoteCallout :title="heading">
    <div data-theorem-statement><slot name="statement"><slot /></slot></div>
    <NoteReveal v-if="$slots.proof" title="证明"><slot name="proof" /></NoteReveal>
  </NoteCallout>
</template>
