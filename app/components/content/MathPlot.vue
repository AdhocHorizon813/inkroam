<script setup lang="ts">
import { compilePlotExpression, parsePlotExpression, validPlotParameter } from '~/utils/plot-expression'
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
const strokes = ['currentColor', '#ba705d', '#4387ac', '#9180b4']
// Sliding a control changes values but does not change the expression grammar.
const bindingNames = computed<string[]>((previous) => {
  const keys = Object.keys(props.bindings ?? {})
  return previous && previous.length === keys.length && keys.every((key, i) => previous[i] === key) ? previous : keys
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
        || ![p.min,p.max,p.step,p.value].every(Number.isFinite) || p.min >= p.max || p.step <= 0 || p.value < p.min || p.value > p.max)
        throw new Error('参数名称、范围、步长或初值无效。')
      names.add(p.name)
    }
    const metrics = props.metrics ?? []
    if (!Array.isArray(metrics) || metrics.length > 8) throw new Error('最多支持八个派生读数。')
    const readings = metrics.map(metric => {
      if (!metric?.label || typeof metric.expression !== 'string') throw new Error('每个读数需要名称和表达式。')
      return { label: metric.label, evaluate: compilePlotExpression(metric.expression, names) }
    })
    const parametric = props.xExpression !== undefined
    const variable = parametric ? 't' : 'x'
    if (names.has(variable)) throw new Error('参数名称与曲线自变量重复。')
    const domain = new Set([...names, variable])
    const from = parametric ? Number(props.tMin ?? 0) : xmin
    const to = parametric ? Number(props.tMax ?? 2 * Math.PI) : xmax
    if (!Number.isFinite(to - from) || to <= from) throw new Error('曲线参数范围须为递增的有限数值。')
    const dependencies = new Set<string>()
    const horizontal = props.xExpression === undefined ? undefined : parsePlotExpression(props.xExpression, domain, dependencies)
    const primary = parsePlotExpression(props.expression, domain, dependencies)
    if ((props.curves?.length ?? 0) > 3) throw new Error('每张图最多四条曲线。')
    const curves = [{ label: props.label || props.title, evaluate: primary.evaluate }, ...(props.curves ?? []).map(curve => ({
      label: curve.label, evaluate: parsePlotExpression(curve.expression, domain, dependencies).evaluate,
    }))]
    const bindings = bindingNames.value.filter(key => readings.length || dependencies.has(key))
    return { ok: true as const, xmin, xmax, ymin, ymax, from, to, variable, xAt: horizontal?.evaluate, xTex: horizontal?.tex, readings, curves, bindings, ...primary }
  } catch (error) { return { ok: false as const, error: error instanceof Error ? error.message : '绘图配置无效。' } }
})
const geometry = computed(() => {
  const c = config.value
  if (!c.ok) return
  const vars = new Map(props.parameters.map(p => [p.name, values.value.get(p.name) ?? p.value] as const))
  for (const name of c.bindings) vars.set(name, props.bindings?.[name] ?? NaN)
  const readings = c.readings.map(metric => {
    const value = metric.evaluate(vars)
    return { label: metric.label, value: Number.isFinite(value) ? String(Number(value.toPrecision(6))) : '未定义' }
  })
  const height = c.xAt ? 480 : 200
  const yScreen = (y: number) => height * ((c.ymax-y)/(c.ymax-c.ymin))
  const paths = c.curves.map(curve => {
    let path = '', connected = false
    let previousX = 0, previousY = 0
    for (let i = 0; i <= 480; i++) {
      const parameter = c.from + i / 480 * (c.to - c.from)
      vars.set(c.variable, parameter)
      const x = c.xAt ? 480 * ((c.xAt(vars) - c.xmin) / (c.xmax - c.xmin)) : i
      const y = yScreen(curve.evaluate(vars))
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < -1 || x > 481 || y < -1 || y > height + 1) { connected = false; continue }
      // Probe steep segments between samples so a pole cannot draw a vertical chord.
      if (connected && (Math.abs(x - previousX) > 24 || Math.abs(y - previousY) > 24)) {
        vars.set(c.variable, c.from + (i - .5) / 480 * (c.to - c.from))
        const midX = c.xAt ? 480 * ((c.xAt(vars) - c.xmin) / (c.xmax - c.xmin)) : i - .5
        const midY = yScreen(curve.evaluate(vars))
        connected = Math.abs(midX - (x + previousX) / 2) < 12 && Math.abs(midY - (y + previousY) / 2) < 12
      }
      path += (connected ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)
      previousX = x
      previousY = y
      connected = true
    }
    return { path, label: curve.label }
  })
  return { paths, readings, height, xAxis: yScreen(0), yAxis: 480 * (-c.xmin/(c.xmax-c.xmin)) }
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
          <path :d="`M0 ${geometry.xAxis}h480 M${geometry.yAxis} 0v${geometry.height}`" />
        </g>
        <path v-for="(curve,i) in geometry.paths" :key="i" :d="curve.path" fill="none" :stroke="strokes[i]" :stroke-dasharray="['none','7 3','2 2','8 2 2 2'][i]" stroke-width="2"><title>{{ curve.label }}</title></path>
        <text v-if="xLabel" x="475" :y="geometry.height - 4" text-anchor="end" fill="currentColor" font-size="12">{{ xLabel }}</text>
        <text v-if="yLabel" x="5" y="15" fill="currentColor" font-size="12">{{ yLabel }}</text>
      </svg>
      <div v-if="geometry.paths.length > 1" class="prose-chart-legend"><span v-for="(curve,i) in geometry.paths" :key="i"><i :style="{ background: strokes[i] }" />{{ curve.label }}</span></div>
      <small>x ∈ [{{ xMin }}, {{ xMax }}] · y ∈ [{{ yMin }}, {{ yMax }}]<template v-if="config.ok && config.xAt"> · t ∈ [{{ config.from }}, {{ Number(config.to.toPrecision(6)) }}]</template></small>
      <p v-if="!geometry.paths.some(curve => curve.path.includes('L'))" role="status">当前范围内没有可绘制的连续曲线。</p>
      <p v-for="(metric, i) in geometry.readings" :key="i">{{ metric.label }}：<output>{{ metric.value }}</output></p>
      <div v-for="p in parameters" :key="p.name" class="prose-plot-param">
        <span>{{ p.label || p.name }} = {{ values.get(p.name) ?? p.value }}</span>
        <GlassRange class="article-range"><input type="range" :min="p.min" :max="p.max" :step="p.step"
          :style="{ '--range-progress': ((values.get(p.name) ?? p.value) - p.min) / (p.max - p.min) * 100 + '%' }"
          :aria-label="(p.label || p.name) + '滑块'" :value="values.get(p.name) ?? p.value" @input="update(p,$event)" /></GlassRange>
        <input type="number" :min="p.min" :max="p.max" :step="p.step"
          :aria-label="(p.label || p.name) + '数值'" :value="values.get(p.name) ?? p.value" @input="update(p,$event)" />
      </div>
      <button v-if="parameters.length" type="button" class="text-link" @click="values = new Map()">重置参数</button>
      <ChartDownload :svg="svg" :title="title" />
    </template>
    <slot />
  </figure>
</template>
