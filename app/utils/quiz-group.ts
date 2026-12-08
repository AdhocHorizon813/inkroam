import type { InjectionKey, Ref } from 'vue'
export const quizGroupKey: InjectionKey<{
  submitted: Ref<boolean>
  results: Map<string, boolean | null>
}> = Symbol('quiz-group')
