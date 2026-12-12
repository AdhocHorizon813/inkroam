<script setup lang="ts">
const props = withDefaults(defineProps<{
  title: string; columns?: string[]; rows?: (number | null)[][]; mode?: 'line' | 'scatter' | 'bar' | 'histogram'
  samples?: number[]; bins?: number | string; sortX?: boolean; xLabel?: string; yLabel?: string; source?: string
  xMin?: number | string; xMax?: number | string; yMin?: number | string; yMax?: number | string
}>(), { mode: 'line', bins: 10 })
const svg = ref<SVGSVGElement | null>(null)
const hidden = ref<number[]>([])
const zoom = ref(1)
const clipId = 'chart-' + useId()
const mounted = ref(false)
onMounted(() => { mounted.value = true })
const histogram = computed(() => {
  const samples = props.samples
  const count = Number(props.bins)
  if (props.mode !== 'histogram' || !Array.isArray(samples) || !samples.length || !samples.every(Number.isFinite) || !Number.isInteger(count) || count < 1 || count > 100) return
  const min = samples.reduce((a,b) => Math.min(a,b)), max = samples.reduce((a,b) => Math.max(a,b))
  const width = max === min ? 1 : (max-min)/count
  if (!Number.isFinite(width) || width <= 0) return
  const start = max === min ? min - .5 : min
  const rows = Array.from({ length: max === min ? 1 : count }, (_, i) => [start + (i + .5)*width, 0] as [number,number])
  for (const sample of samples) rows[Math.min(rows.length - 1, Math.floor((sample-start)/width))]![1]++
  return { rows, width }
})
const rows = computed(() => props.mode === 'histogram' ? histogram.value?.rows : props.rows)
const columns = computed(() => props.mode === 'histogram' ? [props.xLabel || '组中值', '频数'] : props.columns)
watch([() => props.mode, () => props.columns], () => {
  hidden.value = []
  zoom.value = 1
})
function toggle(i: number) {
  hidden.value = hidden.value.includes(i) ? hidden.value.filter(index => index !== i) : [...hidden.value, i]
}
const colors = ['var(--plot-blue, #28698d)', 'var(--plot-rust, #af5035)', 'var(--plot-green, #337453)', 'var(--plot-violet, #765199)']
const leftEdge = 48, rightEdge = 456, plotWidth = rightEdge - leftEdge

function tickLabel(value: number) {
  const text = String(Number(value.toPrecision(5)))
  return text.length > 6 ? value.toExponential(2).replace('e+', 'e') : text
}
const data = computed(() => {
  const bars = props.mode === 'bar' || props.mode === 'histogram'
  const columnsList = columns.value, rowsList = rows.value
  if (!Array.isArray(columnsList) || !columnsList.every(c => typeof c === 'string' && c.trim()) || columnsList.length < 2 || columnsList.length > 5 || !Array.isArray(rowsList) || !rowsList.length || rowsList.length > 1000 ||
    !rowsList.every(r => Array.isArray(r) && r.length === columnsList.length && Number.isFinite(r[0]) && r.slice(1).every(v => v === null || Number.isFinite(v)))) return
  const ordered = props.sortX ? [...rowsList].sort((a,b) => a[0]! - b[0]!) : rowsList
  const xs = ordered.map(r => r[0]!)
  const ys = ordered.flatMap(r => r.slice(1)).filter((y): y is number => y !== null)
  if (!ys.length) return
  const unique = [...new Set(xs)].sort((a,b) => a-b)
  const spacing = histogram.value?.width ?? (unique.length > 1 ? Math.min(...unique.slice(1).map((x,i) => x-unique[i]!)) : 1)
  const left = Number(props.xMin ?? unique[0]! - (bars ? spacing / 2 : 0))
  const right = Number(props.xMax ?? unique[unique.length - 1]! + (bars ? spacing / 2 : 0))
  const ymin = Number(props.yMin ?? (bars ? Math.min(0, ...ys) : Math.min(...ys)))
  const ymax = Number(props.yMax ?? (bars ? Math.max(0, ...ys) : Math.max(...ys)))
  if (![left, right, ymin, ymax, right - left, ymax - ymin].every(Number.isFinite)
    || left > right || ymin > ymax || (bars && left === right)) return
  return { ordered, names: columnsList.slice(1), left, right, ymin, ymax, bars, spacing, unique }
})

function scale(value: number, lo: number, hi: number) {
  return hi === lo ? .5 : (value - lo) / (hi - lo)
}

const chart = computed(() => {
  if (!data.value) return
  const { ordered, names, left, right, ymin, ymax, bars, spacing, unique } = data.value
  const inset = (right - left) * (1 - 1 / zoom.value) / 2
  const xmin = left + inset
  const xmax = right - inset
  if (bars && xmin === xmax) return
  const barWidth = bars ? plotWidth * (spacing / (xmax - xmin)) * (props.mode === 'bar' ? .76 : 1) / names.length : 0
  if (!Number.isFinite(barWidth)) return
  const xScreen = (value: number) => leftEdge + plotWidth * scale(value, xmin, xmax)
  const yScreen = (value: number) => 194 - 176 * scale(value, ymin, ymax)
  const zero = yScreen(Math.min(ymax, Math.max(ymin, 0)))
  // Use real observations when they fit. Never invent fractional categories for bars.
  const xTicks: { x: number; label: string }[] = []
  for (const value of unique) {
    if (value < xmin || value > xmax) continue
    const x = xScreen(value)
    const previous = xTicks.at(-1)
    if (!previous || x - previous.x >= 64) xTicks.push({ x, label: tickLabel(value) })
  }
  const yTicks = (ymin === ymax ? [ymin] : [ymin, ymin + (ymax - ymin) / 2, ymax])
    .map(value => ({ y: yScreen(value), label: tickLabel(value) }))
  const series = names.map((name, i) => {
    let connected = false
    let path = ''
    const points: { x: number; y: number; label: string }[] = []
    for (const row of ordered) {
      const v = row[i + 1]
      if (v == null) { connected = false; continue }
      const x = xScreen(row[0]!)
      const y = yScreen(v)
      if (!Number.isFinite(x) || !Number.isFinite(y)) { connected = false; continue }
      if (props.mode === 'line') {
        path += (connected ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)
        connected = true
      }
      const extra = bars ? barWidth * names.length / 2 : 0
      if (x < leftEdge - extra || x > rightEdge + extra || (!bars && (y < 18 || y > 194))) continue
      points.push({ x, y, label: name + ' (' + row[0] + ', ' + v + ')' })
    }
    return { name, path, points, color: colors[i] }
  })
  return { series, xmin, xmax, ymin, ymax, bars, barWidth, zero, xScreen, xTicks, yTicks }
})

const inspectionPoints = computed(() => {
  const view = chart.value
  if (!mounted.value || !data.value || !view) return []
  const { ordered, names } = data.value
  return ordered.filter(row => row[0]! >= view.xmin && row[0]! <= view.xmax).map(row => ({
    x: view.xScreen(row[0]!),
    get text() {
      const lines = [(props.xLabel || columns.value?.[0]) + ' · ' + row[0]]
      names.forEach((name, i) => {
        if (!hidden.value.includes(i)) lines.push(name + ' · ' + (row[i + 1] ?? '—'))
      })
      return lines.join('\n')
    },
  })).sort((a, b) => a.x - b.x)
})
</script>

<template>
  <figure class="prose-insert prose-plot">
    <figcaption class="prose-insert__title">{{ title }}</figcaption>
    <template v-if="chart">
      <ChartInspector :title="title" :samples="inspectionPoints">
        <svg ref="svg" width="480" height="226" viewBox="0 0 480 226" role="img" :aria-label="title">
          <defs><clipPath :id="clipId"><path :d="`M${leftEdge} 18H${rightEdge}V194H${leftEdge}Z`" /></clipPath></defs>
          <g class="plot-ticks" fill="currentColor" font-family="sans-serif" font-size="13">
            <g v-for="(tick, i) in chart.yTicks" :key="i">
              <path :d="`M${leftEdge} ${tick.y}H${rightEdge}`" stroke="currentColor" opacity=".16" stroke-dasharray="3 4" />
              <text :x="leftEdge - 7" :y="tick.y + 4" text-anchor="end" opacity=".83"
                :textLength="tick.label.length > 4 ? 37 : undefined" lengthAdjust="spacingAndGlyphs">{{ tick.label }}</text>
            </g>
            <text v-for="(tick, i) in chart.xTicks" :key="'x' + i" :x="Math.min(tick.x, 449)" y="214" text-anchor="middle" opacity=".83"
              :textLength="tick.label.length > 6 ? 52 : undefined" lengthAdjust="spacingAndGlyphs">{{ tick.label }}</text>
          </g>
          <path :d="`M${leftEdge} 18V194H${rightEdge}`" fill="none" stroke="currentColor" opacity=".35" />
          <path v-if="chart.ymin < 0 && chart.ymax > 0" :d="`M${leftEdge} ${chart.zero}H${rightEdge}`" stroke="currentColor" opacity=".35" />
          <g v-for="(s, i) in chart.series" :key="i" :display="hidden.includes(i) ? 'none' : undefined">
            <path v-if="mode === 'line'" :clip-path="'url(#' + clipId + ')'" :d="s.path" :stroke="s.color"
              :stroke-dasharray="['none','6 3','2 3','8 2 2 2'][i]" stroke-width="2" fill="none" />
            <template v-for="(point, j) in s.points" :key="j">
              <rect v-if="chart.bars" :clip-path="'url(#' + clipId + ')'"
                :x="point.x + (i-chart.series.length/2)*chart.barWidth" :y="Math.min(chart.zero,point.y)"
                :width="chart.barWidth" :height="Math.abs(chart.zero-point.y)" :fill="s.color"><title>{{ point.label }}</title></rect>
              <circle v-else :cx="point.x" :cy="point.y" r="2.5" :fill="s.color"><title>{{ point.label }}</title></circle>
            </template>
          </g>
        </svg>
      </ChartInspector>
      <div class="prose-chart-legend"><span v-for="(s,i) in chart.series" :key="i">
        <button v-if="mounted && chart.series.length > 1" type="button" :aria-pressed="!hidden.includes(i)"
          :disabled="!hidden.includes(i) && hidden.length === chart.series.length - 1" @click="toggle(i)">
          <i :style="{ background: s.color }" />{{ s.name }}
        </button>
        <span v-if="!hidden.includes(i)" :hidden="mounted && chart.series.length > 1" data-export-reveal><i :style="{ background: s.color }" />{{ s.name }}</span>
      </span></div>
      <small>{{ xLabel || columns?.[0] }} ∈ [{{ chart.xmin }}, {{ chart.xmax }}] · {{ yLabel || '纵轴' }} [{{ chart.ymin }}, {{ chart.ymax }}]</small>
      <ChartDownload :svg="svg" :title="title">
        <template v-if="zoom > 1 || chart.xmin < chart.xmax">
          <button class="text-link" type="button" :disabled="zoom>=8" @click="zoom*=2">放大横轴</button>
          <button class="text-link" type="button" :disabled="zoom===1" @click="zoom/=2">缩小横轴</button>
        </template>
      </ChartDownload>
      <p v-if="source">来源 · {{ source }}</p>
      <NoteReveal title="原始数据">
        <ArticleTable><thead><tr><th v-for="(col, i) in columns" :key="i" scope="col">{{ col }}</th></tr></thead>
          <tbody><tr v-for="(row, i) in rows" :key="i"><td v-for="(v, j) in row" :key="j">{{ v ?? '—' }}</td></tr></tbody>
        </ArticleTable>
      </NoteReveal>
      <NoteReveal v-if="mode === 'histogram'" title="原始样本"><p>{{ samples?.join('，') }}</p></NoteReveal>
    </template>
    <p v-else>请提供数值横坐标、至少一列有效观测值，以及列数一致的数据行。</p>
  </figure>
</template>
