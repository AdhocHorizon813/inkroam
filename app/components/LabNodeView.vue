<script setup lang="ts">
import type { LabNode, LabSpec } from '~/utils/interactive-lab-schema'
import InlineFormula from './InlineFormula.vue'
import MathPlot from './content/MathPlot.vue'
import NoteQuiz from './content/NoteQuiz.vue'
import NoteStepper from './content/NoteStepper.vue'
import DataChart from './content/DataChart.vue'

const props = defineProps<{
  node: LabNode; state: LabSpec['state']; values: Record<string, number>; ready: boolean; revision: number
  update: (key: string, value: number) => void; reset: () => void
}>()
const control = computed(() => 'bind' in props.node ? props.state[props.node.bind] : undefined)
const current = computed(() => 'bind' in props.node ? props.values[props.node.bind] ?? 0 : 0)
const selected = computed(() => control.value?.options?.find(o => o.value === current.value)?.label)
const label = computed(() => 'label' in props.node ? interpolate(props.node.label) : '')
const formula = computed(() => props.node.type === 'plot' && props.node.formula ? interpolate(props.node.formula) : '')
const explanation = computed(() => props.node.type === 'quiz' && props.node.explanation ? interpolate(props.node.explanation) : '')
const axisLabels = computed(() => {
  const node = props.node
  if (node.type !== 'plot' && node.type !== 'chart') return {}
  return { xLabel: node.xLabel && interpolate(node.xLabel), yLabel: node.yLabel && interpolate(node.yLabel) }
})
const curves = computed(() => props.node.type === 'plot'
  ? props.node.curves?.map(curve => ({ ...curve, label: interpolate(curve.label) }))
  : undefined)
const options = computed(() => control.value?.options?.map(o => ({ value: String(o.value), label: o.label })) ?? [])
const nextValue = computed(() => {
  const node = props.node
  if (node.type !== 'button') return
  if (node.action === 'set') return node.value
  const variable = props.state[node.target]!
  const step = variable.step ?? 1
  const value = props.values[node.target]!
  const index = Math.round((value - variable.min) / step) + (node.action === 'increment' ? 1 : -1)
  if (index < 0 || index > Math.round((variable.max - variable.min) / step)) return
  return Math.min(variable.max, Number((variable.min + index * step).toPrecision(15)))
})
function runAction() {
  if (props.node.type === 'button' && nextValue.value !== undefined) props.update(props.node.target, nextValue.value)
}
function choose(index: number) {
  const node = props.node
  if (node.type === 'steps' && node.position) props.update(node.position, index)
  if (node.type === 'quiz' && node.choice) props.update(node.choice, index)
}
const rows = computed(() => {
  if (props.node.type !== 'chart') return []
  return props.node.rows.map(row => row.map(cell => {
    if (cell === null || typeof cell === 'number') return cell
    const value = props.values[cell.read]
    return value !== undefined && Number.isFinite(value) ? value : null
  }))
})
function select(value: string | number) {
  if ('bind' in props.node) props.update(props.node.bind, Number(value))
}
function interpolate(text: string) {
  return text.replace(/@\{(\w+)\}/g, (_, key: string) => {
    const value = props.values[key]
    return value !== undefined && Number.isFinite(value) ? String(Number(value.toPrecision(7))) : '未定义'
  })
}
const id = useId()
function input(event: Event) {
  const field = event.target as HTMLInputElement
  if ('bind' in props.node && field.validity.valid) props.update(props.node.bind, field.valueAsNumber)
}
function format(value: number | undefined, precision: number) {
  return value !== undefined && Number.isFinite(value) ? value.toFixed(precision) : '未定义'
}
</script>

<template>
  <template v-if="!node.when || values[node.when.variable] === node.when.equals">
    <div v-if="'children' in node" class="lab-layout" :class="{ 'lab-grid': node.type === 'grid' }"
      :style="node.type === 'grid' ? { '--lab-columns': node.columns ?? 2 } : undefined">
      <LabNodeView v-for="(child, i) in node.children" :key="i" :node="child" :state="state" :values="values"
        :ready="ready" :revision="revision" :update="update" :reset="reset" />
    </div>
    <p v-else-if="node.type === 'text'">{{ interpolate(node.text) }}</p>
    <InlineFormula v-else-if="node.type === 'math'" :tex="interpolate(node.tex)" />
    <fieldset v-else-if="node.type === 'radio'" class="lab-radio">
      <legend>{{ label }}</legend>
      <span hidden data-export-reveal>{{ selected }}</span>
      <label v-for="option in control?.options" :key="option.value" class="prose-quiz-option" data-export-omit>
        <input type="radio" :name="id" :checked="current === option.value" :disabled="!ready" @change="select(String(option.value))">
        {{ option.label }}
      </label>
    </fieldset>
    <div v-else-if="node.type === 'toggle'">
      <label class="reading-checkbox lab-toggle" data-export-omit>
        <input type="checkbox" :checked="current === 1" :disabled="!ready" @change="select(current ? '0' : '1')">
        <span class="reading-checkbox__box" aria-hidden="true" />{{ label }}
      </label>
      <span hidden data-export-reveal>{{ label }} · {{ current ? '开启' : '关闭' }}</span>
    </div>
    <div v-else-if="'bind' in node && control" class="lab-control">
      <label :for="id" v-if="node.type !== 'select'">{{ label }}<span :hidden="node.type === 'number'" data-export-reveal>{{ current }}</span></label>
      <GlassRange v-if="node.type === 'slider'" class="article-range" data-export-omit>
        <input :id="id" type="range" :min="control.min" :max="control.max" :step="control.step ?? 1"
          :style="{ '--range-progress': ((current - control.min) / (control.max - control.min)) * 100 + '%' }"
          :value="values[node.bind]" :disabled="!ready" @input="input">
      </GlassRange>
      <ArticleNumberInput v-else-if="node.type === 'number'" :id="id" :key="revision"
        :min="control.min" :max="control.max" :step="control.step ?? 1" :model-value="current" :disabled="!ready" @update:model-value="select" />
      <template v-else>
        <span :hidden="ready" data-export-reveal>{{ label }} · {{ selected }}</span>
        <SearchFilterSelect v-if="ready" :label="label" class="lab-select" data-export-omit
          :enabled="ready" :model-value="String(values[node.bind])"
          :options="options"
          @update:model-value="select" />
      </template>
    </div>
    <div v-else-if="node.type === 'value'" class="lab-value">
      <span>{{ label }}</span><output>{{ format(values[node.read], node.precision ?? 3) }}</output>
    </div>
    <div v-else-if="node.type === 'progress'" class="lab-control">
      <label :for="id">{{ label }}<output>{{ interpolate('@{' + node.read + '}') }} / {{ node.max }}</output></label>
      <progress v-if="Number.isFinite(values[node.read])" :id="id" :value="values[node.read]" :max="node.max" />
    </div>
    <button v-else-if="node.type === 'button'" type="button" class="text-link" data-export-omit
      :disabled="!ready || nextValue === undefined" @click="runAction">{{ label }}</button>
    <button v-else-if="node.type === 'reset'" type="button" class="text-link" data-export-omit :disabled="!ready" @click="reset">重置参数</button>
    <MathPlot v-else-if="node.type === 'plot'" :title="label" :expression="node.y" :x-expression="node.x" :curves="curves"
      :x-min="node.xRange[0]" :x-max="node.xRange[1]" :y-min="node.yRange[0]" :y-max="node.yRange[1]"
      :t-min="node.domain?.[0]" :t-max="node.domain?.[1]" :bindings="values" v-bind="axisLabels" grid>
      <template v-if="formula" #formula><InlineFormula :tex="formula" /></template>
    </MathPlot>
    <NoteQuiz v-else-if="node.type === 'quiz'" :key="'quiz' + revision" :title="label" :options="node.options" :answer="node.answer"
      :choice="node.choice ? values[node.choice] : undefined" @update:choice="choose">
      <template #explanation>{{ explanation }}</template>
    </NoteQuiz>
    <NoteStepper v-else-if="node.type === 'steps'" :key="'steps' + revision" :title="label"
      :position="node.position ? values[node.position] : undefined" :cumulative="node.cumulative" @update:position="choose">
      <template v-for="(step, i) in node.steps" :key="i" #[`step-${i+1}`]>{{ interpolate(step) }}</template>
    </NoteStepper>
    <DataChart v-else-if="node.type === 'chart'" :key="'chart' + revision" :title="label" :rows="rows" :columns="node.columns"
      :mode="node.mode" v-bind="axisLabels" :source="node.source" />
  </template>
</template>

<style scoped>
.lab-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--insert-gap); align-items: start; }
.lab-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, max(12rem, (100% + 1em) / var(--lab-columns, 2) - 1em)), 1fr)); }
.lab-layout > * { min-width: 0; }
.interactive-lab .lab-layout > p { margin-block: 0; }
.lab-layout > button { justify-self: start; }
.lab-control > label { display: flex; justify-content: space-between; gap: 1em; align-items: baseline; margin-bottom: .5em; }
.lab-control > label span { font-weight: 600; font-variant-numeric: tabular-nums; }
.lab-control > .article-range { display: flex; align-items: center; min-height: 40px; }
.lab-control progress { display: block; width: 100%; height: .55em; accent-color: var(--accent); }
.lab-radio { margin: 0; padding: 0; border: 0; min-width: 0; }
.lab-radio legend { padding: 0; margin-bottom: .4em; }
.lab-toggle { display: inline-flex; align-items: center; gap: .7em; position: relative; cursor: pointer; }
.lab-value { display: grid; gap: .2em; border-inline-start: 2px solid var(--accent); padding-inline-start: .9em; }
.lab-value > span { font-size: var(--insert-caption-size); color: var(--insert-quiet); }
.lab-select :deep(.filter-label) { font: inherit; color: inherit; }
.lab-value > output { font: 600 1.55em/1.35 var(--sans); letter-spacing: -.025em; }
.lab-control input[type="number"], .lab-select { width: min(100%, 22rem); }
.lab-layout output { font-variant-numeric: tabular-nums; font-weight: 600; }
@media print { [data-export-reveal][hidden] { display: block; } }
</style>
