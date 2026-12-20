<script setup lang="ts">
import type { PlayerControls } from '~/utils/music-player'
import { musicTime } from '~/utils/music'
import GlassRange from '../GlassRange.vue'
import MusicArtwork from '../MusicArtwork.vue'

const props = defineProps<{ player: PlayerControls }>()
const position = computed(() => props.player.knownDuration
  ? musicTime(props.player.elapsed)
  : Math.round(props.player.progressRatio * 100) + '%')
onMounted(() => props.player.setRoomMenu(true))
onBeforeUnmount(() => props.player.setRoomMenu(false))
</script>

<template>
  <div class="room-music">
    <header aria-live="polite" aria-atomic="true">
      <MusicArtwork :track-id="player.current.id" :src="player.coverSrc" />
      <div>
        <strong>{{ player.current.title }}</strong>
        <small>{{ player.loading ? '载入中…' : player.current.mood }}</small>
      </div>
    </header>
    <p v-if="player.message" role="status">{{ player.message }}</p>
    <template v-if="player.tracks.length">
      <GlassRange>
        <input type="range" aria-label="音乐进度" :aria-valuetext="position" min="0" :max="player.duration" step="0.01"
          :style="{ '--ir-fill':player.progressRatio*100+'%' }" :value="player.elapsed" @input="player.seek">
      </GlassRange>
      <div class="times"><span>{{ position }}</span><span>{{ player.knownDuration ? musicTime(player.duration) : '—:—' }}</span></div>
      <div class="transport">
        <button aria-label="上一首" @click="player.previousTrack()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14m14-14L8 12l11 7Z"/></svg>
        </button>
        <button class="play" :aria-label="player.loading ? '取消加载' : player.showPause ? '暂停' : '播放'" @click="player.togglePlay()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path v-if="player.loading" d="M6 6h12v12H6z"/>
            <path v-else-if="player.showPause" d="M8 5v14M16 5v14" stroke-width="4"/>
            <path v-else d="m7 4 13 8-13 8Z" fill="currentColor"/>
          </svg>
        </button>
        <button aria-label="下一首" @click="player.nextTrack()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5v14M5 5l11 7-11 7Z"/></svg>
        </button>
      </div>
      <div class="options">
        <button title="切换播放模式" @click="player.cyclePlaybackMode()">{{ player.playbackModeLabel }}</button>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12"/></svg>
        <GlassRange>
          <input aria-label="音乐音量" type="range" min="0" max="1" step="0.01" :value="player.volume"
            :style="{ '--ir-fill':player.volume*100+'%' }" :aria-valuetext="Math.round(player.volume*100)+'%'" @input="player.changeVolume">
        </GlassRange>
      </div>
      <div class="tracks" role="group" aria-label="播放列表">
        <button v-for="(track,i) in player.tracks" :key="track.id" :aria-current="player.current.id===track.id"
          :title="track.title" @click="player.selectTrack(i)">
          <span>{{ String(i+1).padStart(2,'0') }}</span>
          <span>{{ track.title }}</span>
          <span>{{ track.duration ? musicTime(track.duration) : '—:—' }}</span>
        </button>
      </div>
    </template>
    <p v-else>列表为空，可在站内播放器中添加音乐。</p>
  </div>
</template>

<style scoped>
.room-music { font-variant-numeric:tabular-nums; }
header,.options,.transport,.times { display:flex;align-items:center;gap:12px; }
header .music-artwork { width:52px;flex:none;border-radius:10px; }
header div { min-width:0; }
strong,small,.tracks span { display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
strong { font-size:16px; }
small { margin-top:3px;opacity:.74; }
.room-music .glass-range { margin:8px 0 0; }
.times { justify-content:space-between;font-size:12px;opacity:.75; }
.transport { justify-content:center;gap:18px; }
.transport button { display:grid;place-items:center;padding:0; }
svg { width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round; }
.transport .play { background:#ffe1ad;color:#38261f; }
.transport .play:enabled:hover { background:#ffedcd; }
.options { gap:8px;margin:3px 0; }
.options .glass-range { margin:0;max-width:116px; }
.options button { margin-right:auto;padding:0 8px;font-size:13px; }
.options svg { width:17px; }
.tracks { border-top:1px solid #fff2;padding-top:6px;max-height:24dvh;overflow:auto;overscroll-behavior:contain; }
.tracks button { display:grid;grid-template-columns:2em 1fr auto;align-items:center;width:100%;text-align:left;padding:0 10px;border-radius:10px; }
.tracks button[aria-current=true] { background:#fff2;color:#ffdfa6; }
.tracks span:not(:nth-child(2)) { opacity:.7;font-size:12px; }
</style>
