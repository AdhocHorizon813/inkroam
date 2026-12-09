<script setup lang="ts">
import { quizGroupKey } from '~/utils/quiz-group'
const props = defineProps<{ title: string; options?: string[]; answer: string | string[]; feedback?: 'submit' | 'instant'; explanations?: Record<string,string>; choice?: number }>()
const emit = defineEmits<{ 'update:choice': [value: number] }>()
const group = inject(quizGroupKey, null)
const id = useId()
const ready = ref(false)
const submitted = ref(false)
const local = ref('')
const single = computed({
  get: () => props.choice === undefined ? local.value : props.options?.[props.choice - 1] ?? '',
  set(value: string) {
    local.value = value
    if (props.choice !== undefined && props.options) emit('update:choice', props.options.indexOf(value) + 1)
  },
})
watch(() => props.choice, edit)
const selected = ref<string[]>([])
const multiple = computed(() => !!props.options?.length && Array.isArray(props.answer))
const expected = computed(() => Array.isArray(props.answer) ? props.answer : [props.answer])
const entered = computed(() => multiple.value ? selected.value : single.value.trim() ? [single.value.trim()] : [])
const correct = computed(() => !props.options?.length ? expected.value.includes(single.value.trim()) : entered.value.length === expected.value.length && expected.value.every(value => entered.value.includes(value)))
const visible = computed(() => group ? group.submitted.value : submitted.value || (props.feedback === 'instant' && entered.value.length > 0))
onMounted(() => {
  ready.value = true
  if (group) watchEffect(() => group.results.set(id, entered.value.length ? correct.value : null))
})
onBeforeUnmount(() => group?.results.delete(id))
function edit() { submitted.value = false; if (group) group.submitted.value = false }
</script>

<template>
  <section class="prose-insert prose-quiz">
    <form @submit.prevent="submitted = true" @input="edit">
      <fieldset>
        <legend class="prose-insert__title">{{ title }}</legend>
        <slot name="question" />
        <label v-for="option in options" :key="option" class="prose-quiz-option" :class="{ 'reading-checkbox': multiple }">
          <input v-if="multiple" v-model="selected" type="checkbox" :value="option" :disabled="!ready">
          <input v-else v-model="single" type="radio" :name="id" :value="option" :disabled="!ready">
          <span v-if="multiple" class="reading-checkbox__box" aria-hidden="true" />
          {{ option }}
        </label>
        <template v-if="!options?.length">
          <label class="visually-hidden" :for="id + '-answer'">{{ title }} · 答案</label>
          <input :id="id + '-answer'" v-model.trim="single" class="article-text-field prose-quiz-answer" type="text" placeholder="输入答案" :disabled="!ready">
        </template>
      </fieldset>
      <button v-if="ready && !group && feedback !== 'instant'" type="submit" class="text-link" :disabled="!entered.length">核对答案</button>
      <span role="status" data-export-omit>{{ visible ? (correct ? '回答正确' : '再看一下解析') : '' }}</span>
    </form>
    <NoteReveal title="答案与解析" :open="visible" :hidden="ready && !visible" data-export-reveal>
      <p>{{ expected.join('、') }}</p>
      <template v-for="choice in entered" :key="choice"><p v-if="!correct && explanations?.[choice]">{{ explanations?.[choice] }}</p></template>
      <slot name="explanation" />
    </NoteReveal>
  </section>
</template>
