<script setup lang="ts">
import { localDay } from './clock'
import { loadDays, monthCells, recordReading, type ReadingDays } from './readingLog'

const props=defineProps<{reading:boolean;privateNote:boolean}>()
const emit=defineEmits<{error:[];status:[label:string]}>()
const key='inkroom-reading-days'
const days=ref<ReadingDays>({})
const selected=ref(localDay())
const today=ref(localDay())
const month=ref(new Date())
const cells=computed(()=>monthCells(month.value))
const summary=computed(()=>days.value[selected.value])
const duration=ref(25)
const running=ref(false)
const remaining=ref(duration.value*60000)
const visible=ref(!document.hidden)
const active=computed(()=>props.reading && visible.value)
const time=computed(()=>{
  const sec=Math.ceil(remaining.value/1000)
  return [Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':')
})
const complete=computed(()=>remaining.value===0)
watchEffect(()=>emit('status',complete.value?'已完成':running.value?time.value:''))
let last=0, interval=0, dirty=false, saved=0
function save(){
  if(!dirty || props.privateNote)return
  try{
    localStorage.setItem(key,JSON.stringify(days.value))
    saved=Date.now();dirty=false
  }catch{emit('error')}
}
function tick(now=Date.now()){
  if(last && now>last && now-last<15000){
    const left=recordReading(days.value,last,now,running.value?remaining.value:0)
    if(running.value){
      remaining.value=left
      if(!left)running.value=false
    }
    dirty=true
  }
  last=active.value?now:0
  const day=localDay(new Date(now))
  if(today.value!==day){
    if(selected.value===today.value)selectDay(day)
    today.value=day
  }
  if(!active.value || now-saved>=12000)save()
}
function visibility(){
  visible.value=!document.hidden
  tick()
}
function leave(){
  tick();last=0;save()
}
watch(()=>props.reading,()=>tick(),{flush:'sync'})
onMounted(()=>{
  if(!props.privateNote)try{days.value=loadDays(localStorage.getItem(key))}catch{emit('error')}
  saved=Date.now()
  tick()
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('pagehide',leave)
  window.addEventListener('pageshow',visibility)
  interval=window.setInterval(()=>{if(active.value)tick()},1000)
})
onBeforeUnmount(()=>{
  clearInterval(interval);leave()
  document.removeEventListener('visibilitychange',visibility)
  window.removeEventListener('pagehide',leave)
  window.removeEventListener('pageshow',visibility)
})
function reset(minutes:number){
  tick();running.value=false
  duration.value=minutes
  remaining.value=minutes*60000
  save()
}
function toggle(){
  tick()
  if(complete.value)reset(duration.value)
  running.value=!running.value
  save()
}
function selectDay(day:string){
  selected.value=day
  month.value=new Date(day+'T12:00:00')
}
function moveMonth(dir:number){
  const d=new Date(month.value.getFullYear(),month.value.getMonth()+dir,1)
  selectDay(localDay(d).slice(0,7)===today.value.slice(0,7)?today.value:localDay(d))
}
function elapsed(ms=0){
  return ms<60000?Math.floor(ms/1000)+' 秒':Math.floor(ms/60000)+' 分钟'
}
</script>
<template>
  <section class="focus-log">
    <div class="face" :style="{'--elapsed':(1-remaining/(duration*60000))*360+'deg'}">
      <strong role="timer">{{ time }}</strong>
      <span>{{ complete?'本轮完成':running && active?'正在专注':remaining<duration*60000?'已暂停':'专注计时' }}</span>
    </div>
    <div class="controls">
      <button v-for="n in [5,15,25,50]" :key="n" :aria-pressed="duration===n" :disabled="running" @click="reset(n)">{{ n }} 分</button>
    </div>
    <div class="controls">
      <button class="save" @click="toggle">{{ running?'暂停专注':complete?'再来一轮':remaining<duration*60000?'继续专注':'开始专注' }}</button>
      <button @click="reset(duration)">重置</button>
    </div>
    <p>仅在前台阅读时计时，收起随记后继续。</p>
    <div class="months">
      <b>阅读日历</b>
      <button aria-label="上个月" @click="moveMonth(-1)">‹</button>
      <span>{{ month.getFullYear() }} 年 {{ month.getMonth()+1 }} 月</span>
      <button aria-label="下个月" @click="moveMonth(1)">›</button>
      <button @click="selectDay(today)">今天</button>
    </div>
    <div class="calendar">
      <span v-for="d in '一二三四五六日'" :key="d">{{ d }}</span>
      <template v-for="(day,i) in cells" :key="i">
        <button v-if="day" :aria-pressed="day===selected" :aria-label="day+' 阅读 '+elapsed(days[day]?.read)" :class="{today:day===today}" @click="selectDay(day)">
          {{ Number(day.slice(-2)) }}
          <i v-if="days[day]?.read" :style="{width:Math.min(80,14+days[day]!.read/45000)+'%'}" />
        </button>
        <span v-else/>
      </template>
    </div>
    <p>{{ selected.slice(5) }}　阅读 {{ elapsed(summary?.read) }} · 专注 {{ elapsed(summary?.focus) }}</p>
  </section>
</template>
<style scoped>
.focus-log{min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;text-align:center;padding:12px 0;color:#503b29;font-variant-numeric:tabular-nums}
.face{position:relative;isolation:isolate;display:grid;place-content:center;margin:0 auto 10px;width:clamp(108px,18dvh,152px);aspect-ratio:1;border-radius:50%;background:conic-gradient(#975737 var(--elapsed),#cdbda6 0)}
.face:before{content:'';position:absolute;inset:4px;border-radius:50%;background:#f7efdf;z-index:-1}
.face strong{font:clamp(26px,4.5dvh,38px) Georgia,serif;font-variant-numeric:tabular-nums}
.controls,.months{display:flex;align-items:center;justify-content:center;gap:4px}
.controls .save{min-width:8em}
.months{justify-content:space-between;border-top:1px solid #805a3c36;margin-top:12px;padding:6px 0}
.months button{font-size:1.2em}
.focus-log p{font-size:.92em;margin:5px 0;color:#775942}
.calendar{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
.calendar span{opacity:.67;font-size:.9em}
.calendar button{position:relative;padding:5px 0 8px;line-height:1.35}
.calendar .today{color:#943c1c;font-weight:bold}
.calendar button[aria-pressed=true]{background:#60422f;color:#fff5d9}
.calendar i{position:absolute;bottom:4px;height:3px;border-radius:2px;background:#cf904d;left:50%;transform:translateX(-50%)}
@media(max-aspect-ratio:1/1),(max-height:600px){
  .focus-log{padding:4px 0}
  .face{width:80px;float:left;margin:0 6px 0 2px}
  .face strong{font-size:21px}
  .face span{font-size:10px}
  .controls{gap:1px}
  .controls button{padding:4px 6px;font-size:12px}
  .controls .save{margin:3px 0}
  .months{clear:both;padding:2px 0;margin-top:5px}
  .months button{padding:3px 6px}
  .calendar{gap:1px}
  .calendar button{padding:3px 0 6px}
  .calendar i{bottom:2px}
  .focus-log p{margin:2px 0}
}
</style>
