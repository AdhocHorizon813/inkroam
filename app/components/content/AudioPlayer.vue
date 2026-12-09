<script setup lang="ts">
import { articleAssetUrl } from '~/utils/article-asset'
import { claimAudioFocus, releaseAudioFocus } from '~/utils/audio-focus'
import { musicTime } from '~/utils/music'
import { vExperimentalGlass } from '~/utils/glass-surfaces'

const props = defineProps<{ src: string; title: string; peaks?: number[] }>()
const waveform = computed(() => props.peaks?.filter(Number.isFinite).map((p,i) => {
  const height = 15*Math.min(1, Math.abs(p))
  return 'M'+i+' '+(16-height)+'v'+2*height
}).join(' '))
const base = useRuntimeConfig().app.baseURL
const href = computed(() => articleAssetUrl(props.src, base))
const audio = ref<HTMLAudioElement | null>(null)
const ready = ref(false)
const playing = ref(false)
const elapsed = ref(0)
const progressRatio = computed(() => duration.value ? Math.min(1, Math.max(0, elapsed.value / duration.value)) : 0)
const duration = ref(0)
const error = ref(false)
const speed = ref('1')
const speeds = ['0.75', '1', '1.25', '1.5', '2'].map(value => ({ value, label: value + '×' }))

// One clock for the rail: `timeupdate` only fires a few times a second, so the
// slider used to step. While playing, interpolate from the last known time and
// resync on every event, exactly like the music player's progress rail.
let paintFrame = 0
let baseTime = 0
let baseStamp = 0
function paint() {
  paintFrame = 0
  const element = audio.value
  if (!element || element.paused || element.ended) return
  const interpolated = baseTime + (performance.now() - baseStamp) / 1000 * Number(speed.value)
  elapsed.value = Math.max(0, Math.min(duration.value || interpolated, interpolated))
  paintFrame = requestAnimationFrame(paint)
}
function stopPaint() { if (paintFrame) cancelAnimationFrame(paintFrame); paintFrame = 0 }
function sync() {
  const element = audio.value
  const time = element?.currentTime || 0
  elapsed.value = time
  baseTime = time
  baseStamp = performance.now()
  duration.value = element && Number.isFinite(element.duration) ? element.duration : 0
  playing.value = !!element && !element.paused && !element.ended
  if (playing.value) { if (!paintFrame) paintFrame = requestAnimationFrame(paint) }
  else stopPaint()
}
onBeforeUnmount(stopPaint)
function pause() { audio.value?.pause() }
async function toggle() {
  const element = audio.value
  if (!element) return
  if (!element.paused) return pause()
  claimAudioFocus(pause)
  error.value = false
  if (element.error) element.load()
  element.playbackRate = Number(speed.value)
  try { await element.play() }
  catch (reason) {
    if (element === audio.value && !(reason instanceof DOMException && reason.name === 'AbortError')) error.value = true
  }
}
function seek(event: Event) {
  if (audio.value && duration.value) audio.value.currentTime = (event.target as HTMLInputElement).valueAsNumber
  sync()
}
function changeSpeed(value: string) {
  speed.value = value
  if (audio.value) audio.value.playbackRate = Number(value)
}
watch(href, () => { error.value = false })
onMounted(() => {
  ready.value = true
  sync()
  if (playing.value) claimAudioFocus(pause)
})
onBeforeUnmount(() => { pause(); releaseAudioFocus(pause) })
</script>

<template>
  <figure class="prose-insert prose-audio">
    <figcaption class="prose-insert__title">{{ title }}</figcaption>
    <template v-if="href">
      <svg v-if="waveform && peaks" :viewBox="'0 0 '+peaks.length+' 32'" preserveAspectRatio="none" width="100%" height="32" aria-hidden="true"><path :d="waveform" stroke="currentColor" /></svg>
      <audio ref="audio" :src="href" preload="none" :controls="!ready" :aria-label="title" data-export-omit
        @play="sync" @pause="sync" @ended="sync" @timeupdate="sync" @durationchange="sync" @emptied="sync" @error="error = true" />
      <div v-if="ready" class="prose-audio__controls" data-export-omit>
        <button class="prose-audio__play" type="button" :aria-label="(playing ? '暂停' : '播放') + title" @click="toggle">
          <svg :key="playing ? 'pause' : 'play'" viewBox="0 0 24 24" width="20" height="20" fill="none"
            stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path :d="playing ? 'M8 5v14M16 5v14' : 'm8 4 12 8-12 8Z'" />
          </svg>
        </button>
        <!-- Same rail as the music player, same class names: the project's glass
             thumb rules and stacking rules key off `.music-progress`, so reusing
             them keeps every existing style applicable instead of forking a
             parallel set of names. -->
        <div class="music-progress prose-audio__rail" :style="{ '--music-progress': progressRatio }">
          <span class="music-progress__track" aria-hidden="true"><span class="music-progress__fill" /><span class="music-progress__ball-layer"><span v-experimental-glass="true" data-glass-module="thumb" class="music-progress__ball" /></span></span>
          <input class="music-progress__input" type="range" min="0" :max="duration || 1" step="0.01" :value="elapsed" :disabled="!duration"
            :aria-label="title + '播放进度'" :aria-valuetext="musicTime(elapsed)" @input="seek">
        </div>
        <span class="prose-audio__time">{{ musicTime(elapsed) }} / {{ duration ? musicTime(duration) : '—' }}</span>
        <SearchFilterSelect label="播放速度" :model-value="speed" :options="speeds" enabled @update:model-value="changeSpeed" />
      </div>
      <p v-if="error" role="status" data-export-omit>音频未能播放，可重试或打开原文件。</p>
      <a class="text-link" :href="href">打开音频原文件</a>
    </template>
    <p v-else>请填写音频文件的站内路径。</p>
    <slot />
  </figure>
</template>
