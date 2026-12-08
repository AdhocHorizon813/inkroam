<script setup lang="ts">
const props = defineProps<{ svg: SVGSVGElement | null; title: string }>()
const error = ref('')
async function save(format: 'svg' | 'png') {
  if (!props.svg) return
  error.value = ''
  const clone = props.svg.cloneNode(true) as SVGSVGElement
  const ink = getComputedStyle(props.svg).color
  clone.setAttribute('color', ink)
  // The title, range and legend live outside the SVG in the reading layout.
  // Carry them into the downloaded image without cloning interactive controls.
  const ns = 'http://www.w3.org/2000/svg'
  const figure = props.svg.closest('figure')
  const labels = [{ text: props.title, color: '' }]
  for (const item of figure?.querySelectorAll<HTMLElement>('.prose-chart-legend > span') ?? []) {
    const button = item.querySelector('button')
    if (button?.getAttribute('aria-pressed') === 'false') continue
    const swatch = item.querySelector('i')
    labels.push({ text: (button || item).textContent?.trim() || '', color: swatch ? getComputedStyle(swatch).backgroundColor : '' })
  }
  const range = figure?.querySelector(':scope > small')?.textContent
  if (range) labels.push({ text: range.trim(), color: '' })
  const { width, height } = props.svg.viewBox.baseVal
  const output = document.createElementNS(ns, 'svg')
  const totalHeight = height + 20 * labels.length + 12
  output.setAttribute('width', String(width))
  output.setAttribute('height', String(totalHeight))
  output.setAttribute('viewBox', `0 0 ${width} ${totalHeight}`)
  clone.setAttribute('y', '24')
  output.append(clone)
  labels.forEach((label,index) => {
    const line = document.createElementNS(ns, 'text')
    const baseline = index ? height+index*20+20 : 16
    if (label.color) {
      const swatch = document.createElementNS(ns, 'rect')
      swatch.setAttribute('x','6')
      swatch.setAttribute('y',String(baseline-6))
      swatch.setAttribute('width','14')
      swatch.setAttribute('height','3')
      swatch.setAttribute('fill',label.color)
      output.append(swatch)
    }
    line.setAttribute('x',label.color ? '26' : '6')
    line.setAttribute('y',String(baseline))
    line.setAttribute('font-size','13')
    line.setAttribute('fill',ink)
    line.textContent = label.text
    output.append(line)
  })
  const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
  background.setAttribute('width', '100%')
  background.setAttribute('height', '100%')
  background.setAttribute('fill', document.documentElement.dataset.colorMode === 'dark' ? '#20242a' : '#fff')
  output.prepend(background)
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(output)], { type: 'image/svg+xml' }))
  let target = url
  try {
    if (format === 'png') {
      const image = new Image()
      image.src = url
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth * 3
      canvas.height = image.naturalHeight * 3
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error()
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      target = canvas.toDataURL('image/png')
    }
    const link = document.createElement('a')
    link.href = target
    link.download = props.title + '.' + format
    link.click()
  } catch { error.value = '图像导出失败，请重试。' }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
}
</script>
<template><div v-if="svg" class="prose-step-controls" data-export-omit>
  <button type="button" class="text-link" @click="save('svg')">保存 SVG</button>
  <button type="button" class="text-link" @click="save('png')">保存 PNG</button>
  <span role="status">{{ error }}</span>
</div></template>
