<script setup lang="ts">
import { articleAssetUrl } from '~/utils/article-asset'
import { claimAudioFocus, releaseAudioFocus } from '~/utils/audio-focus'
import { musicTime } from '~/utils/music'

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
const duration = ref(0)
const error = ref(false)
const speed = ref('1')
const speeds = ['0.75', '1', '1.25', '1.5', '2'].map(value => ({ value, label: value + '×' }))

function sync() {
  const element = audio.value
  elapsed.value = element?.currentTime || 0
  duration.value = element && Number.isFinite(element.duration) ? element.duration : 0
  playing.value = !!element && !element.paused && !element.ended
}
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
        <GlassRange class="article-range"><input type="range" min="0" :max="duration || 1" step="any" :value="elapsed" :disabled="!duration"
          :style="{ '--range-progress': (duration ? elapsed / duration * 100 : 0) + '%' }"
          :aria-label="title + '播放进度'" :aria-valuetext="musicTime(elapsed)" @input="seek"></GlassRange>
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
