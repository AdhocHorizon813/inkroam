<script setup lang="ts">
import { parsePlotExpression, validPlotParameter } from '~/utils/plot-expression'
import { plotPath, plotWidth } from '~/utils/plot-path'
import InlineFormula from '~/components/InlineFormula.vue'

interface Parameter { name: string; label?: string; min: number; max: number; step: number; value: number }
const props = withDefaults(defineProps<{
  title: string; expression: string; parameters?: Parameter[]; bindings?: Record<string, number>
  curves?: { label: string; expression: string }[]; label?: string; grid?: boolean; xLabel?: string; yLabel?: string
  xExpression?: string; tMin?: number | string; tMax?: number | string
  metrics?: { label: string; expression: string }[]
  xMin?: number | string; xMax?: number | string; yMin?: number | string; yMax?: number | string
}>(), { parameters: () => [], xMin: -6, xMax: 6, yMin: -2, yMax: 2 })
const values = ref(new Map<string, number>())
const svg = ref<SVGSVGElement | null>(null)
const strokes = ['currentColor', 'var(--plot-rust, #af5035)', 'var(--plot-blue, #28698d)', 'var(--plot-violet, #765199)']
// Sliding a control changes values but does not change the expression grammar.
const bindingNames = computed<string[]>((previous) => {
  const keys = Object.keys(props.bindings ?? {})
  return previous && previous.length === keys.length && keys.every((key, i) => previous[i] === key) ? previous : keys
})
// A legend can interpolate live values without changing the plotted expressions.
const curveExpressions = computed<string[] | null>((previous) => {
  const extra = props.curves ?? []
  if (!Array.isArray(extra) || extra.length > 3) return null
  const expressions = extra.map(item => item?.expression)
  return previous && previous.length === expressions.length && expressions.every((term, i) => previous[i] === term)
    ? previous : expressions
})
watch(() => props.parameters, () => { values.value = new Map() }, { deep: true })
const config = computed(() => {
  try {
    const [xmin, xmax, ymin, ymax] = [Number(props.xMin), Number(props.xMax), Number(props.yMin), Number(props.yMax)] as [number, number, number, number]
    if (![xmin, xmax, ymin, ymax, xmax-xmin, ymax-ymin].every(Number.isFinite) || xmin >= xmax || ymin >= ymax) throw new Error('坐标范围须为递增的有限数值。')
    if (!Array.isArray(props.parameters) || props.parameters.length > 8) throw new Error('最多支持八个参数。')
    const names = new Set(bindingNames.value)
    if ([...names].some(name => !validPlotParameter(name))) throw new Error('曲线绑定名称无效。')
    for (const p of props.parameters) {
      if (!p || typeof p.name !== 'string' || !validPlotParameter(p.name) || names.has(p.name)
        || ![p.min,p.max,p.step,p.value,p.max-p.min].every(Number.isFinite) || p.min >= p.max || p.step <= 0 || p.value < p.min || p.value > p.max)
        throw new Error('参数名称、范围、步长或初值无效。')
      names.add(p.name)
    }
    const metrics = props.metrics ?? []
    if (!Array.isArray(metrics) || metrics.length > 8) throw new Error('最多支持八个派生读数。')
    const readings = metrics.map(metric => {
      if (!metric?.label || typeof metric.expression !== 'string') throw new Error('每个读数需要名称和表达式。')
      const dependencies = new Set<string>()
      const { evaluate } = parsePlotExpression(metric.expression, names, dependencies)
      return computed(() => {
        const value = evaluate(scope(dependencies))
        return { label: metric.label, value: Number.isFinite(value) ? String(Number(value.toPrecision(6))) : '未定义' }
      })
    })
    const parametric = props.xExpression !== undefined
    const variable = parametric ? 't' : 'x'
    if (names.has(variable)) throw new Error('参数名称与曲线自变量重复。')
    const domain = new Set([...names, variable])
    const from = parametric ? Number(props.tMin ?? 0) : xmin
    const to = parametric ? Number(props.tMax ?? 2 * Math.PI) : xmax
    if (!Number.isFinite(to - from) || to <= from) throw new Error('曲线参数范围须为递增的有限数值。')
    const shared = new Set<string>()
    const horizontal = props.xExpression === undefined ? undefined : parsePlotExpression(props.xExpression, domain, shared)
    const height = parametric ? plotWidth : 200
    const xScreen = (x: number) => plotWidth * ((x - xmin) / (xmax - xmin))
    const yScreen = (y: number) => height * ((ymax - y) / (ymax - ymin))
    function curve(expression: string) {
      const dependencies = new Set(shared)
      const term = parsePlotExpression(expression, domain, dependencies)
      dependencies.delete(variable)
      const path = computed(() => {
        const vars = scope(dependencies)
        return plotPath(index => {
          vars.set(variable, from + index / plotWidth * (to - from))
          const x = horizontal ? xScreen(horizontal.evaluate(vars)) : index
          return { x, y: yScreen(term.evaluate(vars)) }
        }, height)
      })
      return { path, tex: term.tex }
    }
    const extra = curveExpressions.value
    if (!extra) throw new Error('每张图最多四条曲线。')
    const primary = curve(props.expression)
    const curves = [primary, ...extra.map(curve)]
    const axes = [
      ymin <= 0 && ymax >= 0 ? 'M0 ' + yScreen(0) + 'h480' : '',
      xmin <= 0 && xmax >= 0 ? 'M' + xScreen(0) + ' 0v' + height : '',
    ].join(' ')
    return { ok: true as const, from, to, height, axes, readings, curves, tex: primary.tex, xTex: horizontal?.tex }
  } catch (error) { return { ok: false as const, error: error instanceof Error ? error.message : '绘图配置无效。' } }
})

// Only the variables read by a curve or metric should invalidate its computed value.
function scope(dependencies: Set<string>) {
  const vars = new Map<string, number>()
  for (const name of dependencies) {
    const initial = props.parameters.find(p => p.name === name)?.value
    vars.set(name, initial === undefined ? props.bindings?.[name] ?? NaN : values.value.get(name) ?? initial)
  }
  return vars
}
const geometry = computed(() => {
  const c = config.value
  if (!c.ok) return
  const paths = c.curves.map((curve, index) => ({
    path: curve.path.value,
    label: index === 0 ? props.label || props.title : props.curves?.[index - 1]?.label,
  }))
  return { paths, height: c.height, axes: c.axes, readings: c.readings.map(metric => metric.value) }
})
function update(p: Parameter, event: Event) {
  const input = event.target as HTMLInputElement
  if (input.validity.valid && Number.isFinite(input.valueAsNumber)) values.value.set(p.name, input.valueAsNumber)
}
</script>

<template>
  <figure class="prose-insert prose-plot">
    <figcaption>
      <strong class="prose-insert__title">{{ title }}</strong>
      <InlineFormula v-if="!$slots.formula && config.ok && config.tex" :tex="config.xTex ? '(x,y)=\\left(' + config.xTex + ',' + config.tex + '\\right)' : 'y=' + config.tex" />
      <template v-else>
        <slot name="formula"><code>y = {{ expression }}</code></slot>
      </template>
    </figcaption>
    <p v-if="!config.ok">{{ config.error }}</p>
    <template v-else-if="geometry">
      <svg ref="svg" :viewBox="'0 0 480 ' + geometry.height" width="480" :height="geometry.height" role="img" :aria-label="title">
        <g v-if="grid" stroke="currentColor" opacity=".14">
          <path v-for="i in 9" :key="i" :d="`M${48*i} 0v${geometry.height} M0 ${geometry.height*i/10}h480`" />
        </g>
        <g stroke="currentColor" opacity=".35">
          <path :d="geometry.axes" />
        </g>
        <path v-for="(curve,i) in geometry.paths" :key="i" :d="curve.path" fill="none" :stroke="strokes[i]" :stroke-dasharray="['none','7 3','2 2','8 2 2 2'][i]" stroke-width="2"><title>{{ curve.label }}</title></path>
        <text v-if="xLabel" x="475" :y="geometry.height - 4" text-anchor="end" fill="currentColor" font-size="12">{{ xLabel }}</text>
        <text v-if="yLabel" x="5" y="15" fill="currentColor" font-size="12">{{ yLabel }}</text>
      </svg>
      <div v-if="geometry.paths.length > 1" class="prose-chart-legend"><span v-for="(curve,i) in geometry.paths" :key="i"><i :style="{ background: strokes[i] }" />{{ curve.label }}</span></div>
      <small>x ∈ [{{ xMin }}, {{ xMax }}] · y ∈ [{{ yMin }}, {{ yMax }}]<template v-if="config.ok && config.xTex"> · t ∈ [{{ config.from }}, {{ Number(config.to.toPrecision(6)) }}]</template></small>
      <p v-if="!geometry.paths.some(curve => curve.path.includes('L'))" role="status">当前范围内没有可绘制的连续曲线。</p>
      <div v-if="geometry.readings.length" class="prose-plot-metrics">
        <span v-for="(metric, i) in geometry.readings" :key="i">{{ metric.label }} <output>{{ metric.value }}</output></span>
      </div>
      <div v-for="p in parameters" :key="p.name" class="prose-plot-param">
        <span>{{ p.label || p.name }}<span hidden data-export-reveal> = {{ values.get(p.name) ?? p.value }}</span></span>
        <GlassRange class="article-range" data-export-omit><input type="range" :min="p.min" :max="p.max" :step="p.step"
          :style="{ '--range-progress': ((values.get(p.name) ?? p.value) - p.min) / (p.max - p.min) * 100 + '%' }"
          :aria-label="(p.label || p.name) + '滑块'" :value="values.get(p.name) ?? p.value" @input="update(p,$event)" /></GlassRange>
        <ArticleNumberInput :min="p.min" :max="p.max" :step="p.step"
          :aria-label="(p.label || p.name) + '数值'" :model-value="values.get(p.name) ?? p.value"
          @update:model-value="values.set(p.name, $event)" />
      </div>
      <ChartDownload :svg="svg" :title="title">
        <button v-if="parameters.length" type="button" class="text-link" @click="values = new Map()">重置参数</button>
      </ChartDownload>
    </template>
    <slot />
  </figure>
</template>
