<script setup lang="ts">
defineProps<{ title: string }>()
const slots = useSlots()
const cards = Object.keys(slots).filter(key => /^front-[1-9]\d*$/.test(key))
  .map(key => Number(key.slice(6))).sort((a, b) => a - b)
const position = ref(0)
const flipped = ref(false)
const ready = ref(false)
const uid = useId()
onMounted(() => { ready.value = true })

function move(index: number) {
  position.value = index
  flipped.value = false
}
</script>

<template>
  <section class="prose-insert prose-flashcards" :aria-label="title">
    <strong class="prose-insert__title">{{ title }}</strong>
    <section v-for="(card, index) in cards" :key="card" data-export-reveal :hidden="ready && index !== position">
      <div class="prose-card-face" data-export-reveal :hidden="ready && flipped">
        <small>第 {{ index + 1 }} 张 · 题面</small>
        <slot :name="'front-' + card" />
      </div>
      <div :id="uid + '-answer-' + index" class="prose-card-face" data-export-reveal :hidden="ready && !flipped">
        <small>第 {{ index + 1 }} 张 · 答案</small>
        <slot :name="'back-' + card" />
      </div>
    </section>
    <div v-if="ready && cards.length" class="prose-step-controls" data-export-omit>
      <button type="button" class="text-link" :aria-controls="uid + '-answer-' + position" :aria-expanded="flipped"
        @click="flipped = !flipped">{{ flipped ? '回看题面' : '翻看答案' }}</button>
      <template v-if="cards.length > 1">
        <button type="button" class="text-link" :disabled="position === 0" @click="move(position - 1)">上一张</button>
        <span role="status" aria-atomic="true">{{ position + 1 }} / {{ cards.length }}</span>
        <button type="button" class="text-link" :disabled="position === cards.length - 1" @click="move(position + 1)">下一张</button>
      </template>
    </div>
  </section>
</template>
