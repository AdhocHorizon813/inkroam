<script setup lang="ts">
import NoteInfobox from './NoteInfobox.vue'
defineProps<{ name: string; portrait?: string; fields?: { label: string; value: string | number }[] }>()
</script>
<template><NoteInfobox :title="name" :fields="fields || []" :cover="portrait"><slot /></NoteInfobox></template>
