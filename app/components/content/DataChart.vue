<script setup lang="ts">
const props = withDefaults(defineProps<{
  title: string; columns?: string[]; rows?: (number | null)[][]; mode?: 'line' | 'scatter' | 'bar' | 'histogram'
  samples?: number[]; bins?: number | string; sortX?: boolean; xLabel?: string; yLabel?: string; source?: string
  xMin?: number; xMax?: number; yMin?: number; yMax?: number
}>(), { mode: 'line', bins: 10 })
const svg = ref<SVGSVGElement | null>(null)
const hidden = ref<number[]>([])
const zoom = ref(1)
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
function toggle(i: number) {
  hidden.value = hidden.value.includes(i) ? hidden.value.filter(index => index !== i) : [...hidden.value, i]
}
const colors = ['#487eb0', '#b66842', '#568461', '#9471af']
const chart = computed(() => {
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
  const left = props.xMin ?? Math.min(...xs) - (bars ? spacing/2 : 0), right = props.xMax ?? Math.max(...xs) + (bars ? spacing/2 : 0)
  const inset = (right-left)*(1-1/zoom.value)/2
  const xmin = left+inset, xmax = right-inset
  const ymin = props.yMin ?? (bars ? Math.min(0,...ys) : Math.min(...ys)), ymax = props.yMax ?? (bars ? Math.max(0,...ys) : Math.max(...ys))
  if (![xmin,xmax,ymin,ymax].every(Number.isFinite) || xmin > xmax || ymin > ymax || (bars && xmin === xmax)) return
  const scale = (v: number, lo: number, hi: number) => hi === lo ? .5 : (v-lo)/(hi-lo)
  const barWidth = bars ? 468*spacing/(xmax-xmin)*(props.mode === 'bar' ? .8 : 1)/(columnsList.length-1) : 0
  const series = columnsList.slice(1).map((name, i) => {
    let connected = false, path = ''
    const points: { x: number; y: number; label: string }[] = []
    for (const row of ordered) {
      const v = row[i+1]
      if (v == null) { connected = false; continue }
      const x = 6 + 468 * scale(row[0]!, xmin, xmax), y = 194 - 188 * scale(v, ymin, ymax)
      points.push({ x, y, label: name + ' (' + row[0] + ', ' + v + ')' })
      path += (connected ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)
      connected = true
    }
    return { name, path, points, color: colors[i] }
  })
  return { series, xmin, xmax, ymin, ymax, bars, barWidth, zero: 194 - 188 * scale(0,ymin,ymax) }
})
</script>

<template>
  <figure class="prose-insert prose-plot">
    <figcaption class="prose-insert__title">{{ title }}</figcaption>
    <template v-if="chart">
      <svg ref="svg" width="480" height="200" viewBox="0 0 480 200" role="img" :aria-label="title">
        <path d="M6 6V194H474" fill="none" stroke="currentColor" opacity=".35" />
        <g v-for="(s, i) in chart.series" :key="i" :display="hidden.includes(i) ? 'none' : undefined">
          <path v-if="mode === 'line'" :d="s.path" :stroke="s.color" :stroke-dasharray="['none','6 3','2 3','8 2 2 2'][i]" stroke-width="2" fill="none" />
          <template v-for="(point, j) in s.points" :key="j">
            <rect v-if="chart.bars" :x="point.x + (i-chart.series.length/2)*chart.barWidth" :y="Math.min(chart.zero,point.y)" :width="chart.barWidth" :height="Math.abs(chart.zero-point.y)" :fill="s.color"><title>{{ point.label }}</title></rect>
            <circle v-else :cx="point.x" :cy="point.y" r="2.5" :fill="s.color"><title>{{ point.label }}</title></circle>
          </template>
        </g>
      </svg>
      <div class="prose-chart-legend"><span v-for="(s,i) in chart.series" :key="i">
        <button type="button" class="text-link" :aria-pressed="!hidden.includes(i)" @click="toggle(i)"><i :style="{ background: s.color }" />{{ s.name }}</button>
        <span v-if="!hidden.includes(i)" hidden data-export-reveal>{{ s.name }}</span>
      </span></div>
      <small>{{ xLabel || columns?.[0] }} ∈ [{{ chart.xmin }}, {{ chart.xmax }}] · {{ yLabel || '纵轴' }} [{{ chart.ymin }}, {{ chart.ymax }}]</small>
      <div class="prose-step-controls" data-export-omit>
        <button class="text-link" type="button" :disabled="zoom>=8" @click="zoom*=2">放大横轴</button>
        <button class="text-link" type="button" :disabled="zoom===1" @click="zoom/=2">缩小横轴</button>
      </div>
      <ChartDownload :svg="svg" :title="title" />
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
