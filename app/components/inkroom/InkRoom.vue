<script setup lang="ts">
import { pageScrollTop, readingLine, scrollPageTo } from '~/utils/page-scroll'
import { musicPlayerKey } from '~/utils/music-player'
import RoomMusic from './RoomMusic.vue'
import RoomShelf from './RoomShelf.vue'
import RoomViews from './RoomViews.vue'
import type { Pose } from './bay/viewpoints'
import RoomNotes from './RoomNotes.vue'
import { finishes, furnishings } from './decor'
import { bookmark, remember } from './progress'
import type { RoomDocument } from './document'
import GlassRange from '../GlassRange.vue'
import ShadowQuality from './ShadowQuality.vue'
import { locate, originOf, paginate, type Edition, type Place } from './pages'
import type { createScene, CameraView } from './scene'
import { vExperimentalGlass, vGlassPresence } from '~/utils/glass-surfaces'
import { rates, useRoomClock } from './clock'
import { loadSetting, settings, type Setting } from './settings'
import { weatherLabels, conditions, toggleEffect, intensities, visibilities, precisions, precisionLabels, performanceLabels, cloudShadowSizes, cloudShadowRates, cloudShadowResolution, supportedCloudShadowSize, type Effect, type Precision, type PrecisionKey } from './bay/conditions'
import { ambienceLabels, startAmbience, type Ambience } from './ambience'
import { weatherAt } from './bay/weather'
import './inkroom.css'

const props = defineProps<RoomDocument>()
const emit = defineEmits<{ close: [] }>()
const word = ref<HTMLElement>()
const dialog = ref<HTMLDialogElement>()
const canvas = ref<HTMLCanvasElement>()
const overlay = ref<HTMLElement>()
const stage = ref<HTMLElement>()
const shell = ref<HTMLElement>()
const view = ref<CameraView>('room')
const writing=ref(false)
const notebook=ref<InstanceType<typeof RoomNotes>>()
const focusLabel=ref('')
watch(writing,open=>scene?.notes(open?notebook.value?.drawer:undefined),{flush:'post'})
const indoorViews = [{ id: 'room', text: '书房' }, { id: 'desk', text: '书桌' }, { id: 'read', text: '阅读' }] as const
const player = inject(musicPlayerKey, null)
const panel = ref<'clock'|'index'|'more'|'music'|'environment'|'performance'|'views'|'decor'|null>(null)
const inSettings=computed(()=>['more','environment','performance','views','decor'].includes(panel.value||''))
const currentPose=ref<Pose>()
const hidden = ref(false), busy = ref(true), ready = ref(false), failed = ref(false)
const recovering=ref(false)
const page = ref(0), single = ref(false), size = ref(21)
const minSize=14, maxSize=32
const draftSize=ref(size.value)
const svgBackground=ref(true)
const setting=ref<Setting>('valley')
const views=computed(()=>setting.value==='bay'
  ? [{id:'harbour',text:'临江'} as const,...indoorViews]
  : indoorViews)
const requested=ref<Setting>()
const sceneError=ref(false)
const flying=ref(false)
const walking=ref(false)
const browsing=ref(false)
const shelf=ref<InstanceType<typeof RoomShelf>>()
const looking=ref(false)
const flightButtons=computed(()=>walking.value?[
  {code:'KeyW',label:'前'}, {code:'KeyS',label:'后'},
  {code:'Run',label:'跑'}, {code:'Space',label:'跳'},
]:[
  {code:'KeyW',label:'前进'}, {code:'KeyS',label:'后退'},
  {code:'KeyE',label:'上升'}, {code:'KeyQ',label:'下降'},
])
const preview = ref<number | null>(null)
const shown = computed(()=>preview.value ?? page.value)
const level = ref(matchMedia('(pointer:coarse)').matches ? 0 : 1)
const sound = ref(false), full = ref(false), closing = ref(false)
const edition = shallowRef<Edition>()
const total = computed(() => edition.value?.pages.length || 0)
const first = computed(() => single.value ? shown.value : shown.value - shown.value%2)
const last = computed(() => Math.min(first.value+(single.value ? 1 : 2),total.value))
const back = ref<{ page:number; reference:boolean }[]>([])
let start = originOf(props.body)
if(!props.privateNote && history.state?.inkRoomDesk)start=bookmark(props.path)?.place ?? {block:-1,offset:0}
let scene:ReturnType<typeof createScene> | undefined
let audio:AudioContext | undefined
const weather=reactive(conditions())
const shadowLimit=ref(0)
const cloudShadowMax=computed(()=>cloudShadowSizes.indexOf(supportedCloudShadowSize(16384,shadowLimit.value)))
const savedCloudShadowIndex=computed(()=>Math.min(cloudShadowMax.value,cloudShadowSizes.indexOf(weather.cloudShadowSize)))
const cloudShadowIndex=ref(0)
watch(savedCloudShadowIndex,index=>{cloudShadowIndex.value=index})
const cloudShadowPixels=computed(()=>cloudShadowResolution(cloudShadowSizes[cloudShadowIndex.value]??0,level.value))
const cloudShadowLabel=computed(()=>{
  const pixels=cloudShadowPixels.value
  return (cloudShadowIndex.value?'':'自动 · ')+pixels+' × '+pixels
})
function setCloudShadowSize(){
  // Resize the render target only once when the slider is released.
  weather.cloudShadowSize=cloudShadowSizes[cloudShadowIndex.value]??0
  applyWeather()
}
const savedCloudRateIndex=computed(()=>cloudShadowRates.indexOf(weather.cloudShadowRate))
const cloudRateIndex=ref(savedCloudRateIndex.value)
watch(savedCloudRateIndex,index=>{cloudRateIndex.value=index})
const cloudRateLabel=computed(()=>{
  const rate=cloudShadowRates[cloudRateIndex.value]
  return rate==='auto'?'自动 · 约 6 FPS':rate==='frame'?'每帧':rate+' FPS'
})
function setCloudRate(){
  const rate=cloudShadowRates[cloudRateIndex.value]
  if(rate===undefined || rate===weather.cloudShadowRate)return
  weather.cloudShadowRate=rate
  applyWeather()
}
function setShadowSize(size:typeof weather.shadowSize){
  if(weather.shadowSize===size)return
  weather.shadowSize=size
  applyWeather()
}
const intensityKey=computed(()=>weather.rain?'rainIntensity':'snowIntensity')
const visibilityIndex=computed({
  get:()=>visibilities.indexOf(weather.visibility),
  set:(index:number)=>{
    weather.visibility=visibilities[index]??weather.visibility
    applyWeather()
  },
})
const visibilityText=computed(()=>weather.visibility<1000?weather.visibility+' 米':weather.visibility/1000+' 公里')
const decor=reactive(furnishings())
const decorError=ref(false)
watch(decor,()=>{
  scene?.decorate({...decor})
  try{
    localStorage.setItem('inkroom-decor',JSON.stringify(decor))
    decorError.value=false
  }catch{decorError.value=true}
})
const currentWeather=ref(weatherAt(Date.now()).label)
const weatherControls=computed(()=> (Object.keys(weatherLabels) as Effect[]).filter(key=>
  !weather.autoWeather || key==='blue' || key==='creamyClouds' || key==='rainLowClouds' || key==='air' || key==='linked'))
let weatherDisplayAt=0
const baseURL=useRuntimeConfig().app.baseURL
const sounds=shallowReactive<Partial<Record<Ambience,AbortController>>>({})
const soundError=ref(false)
const session = new AbortController()
const clock = useRoomClock((n,day)=>scene?.time(n,day))
const { minutes, time, daylight, running, speed, setTime } = clock
let moved = false
let layingOut = false
const detail = ref<HTMLDialogElement>()
const magnified = ref<HTMLElement>()
let focusPlace = start
let timer = 0
let closeTimer = 0
let initial = true

function store() {
  try { localStorage.setItem('inkroom-v1',JSON.stringify({ ...clock.snapshot(), weather, setting:setting.value, level:level.value, view:view.value, size:size.value, sound:sound.value, looking:looking.value, svgBackground:svgBackground.value })) } catch {}
}
function load() {
  try{Object.assign(decor,furnishings(JSON.parse(localStorage.getItem('inkroom-decor')||'{}')))}catch{}
  try {
    const s = JSON.parse(localStorage.getItem('inkroom-v1') || '{}')
    clock.restore(s)
    Object.assign(weather,conditions(s.weather))
    if(settings.some(item=>item.id===s.setting)) setting.value=s.setting
    sound.value=s.sound===true
    looking.value=s.looking===true
    if ([0,1,2].includes(s.level)) level.value=s.level
    svgBackground.value=s.svgBackground!==false
    if (Number.isInteger(s.size) && s.size>=minSize && s.size<=maxSize) draftSize.value=size.value=s.size
    if (views.value.some(v=>v.id===s.view)) view.value=s.view
  } catch {}
}
function toggleWeather(key:Effect){
  toggleEffect(weather,key)
  applyWeather()
}
function setPrecision(key:PrecisionKey,value:Precision){
  if(weather[key]===value)return
  weather[key]=value
  applyWeather()
}
function applyWeather(){
  scene?.conditions(weather)
  store()
}
async function toggleAmbience(key:Ambience){
  soundError.value=false
  const current=sounds[key]
  if(current){
    current.abort()
    delete sounds[key]
    return
  }
  const active=new AbortController()
  sounds[key]=active
  try {
    audio??=new AudioContext()
    await startAmbience(audio,key,baseURL,active.signal)
  } catch {
    if(active.signal.aborted)return
    active.abort()
    delete sounds[key]
    soundError.value=true
  }
}
function rustle() {
  if(!sound.value || typeof AudioContext==='undefined') return
  if(!audio) audio=new AudioContext()
  if(audio.state==='suspended') void audio.resume().catch(()=>{})
  const n=audio.createBuffer(1,Math.round(audio.sampleRate*.37),audio.sampleRate)
  const samples=n.getChannelData(0)
  for(let i=0;i<samples.length;i++) samples[i]=(Math.random()-.5)*Math.sin(i/samples.length*Math.PI)**2
  const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain()
  src.buffer=n;filter.type='bandpass'
  filter.frequency.setValueAtTime(900,audio.currentTime)
  filter.frequency.exponentialRampToValueAtTime(4300,audio.currentTime+.28)
  gain.gain.value=.095
  src.connect(filter).connect(gain).connect(audio.destination)
  src.start()
}
function toggleSound() {
  sound.value=!sound.value
  store()
  rustle()
}
function fail() {
  if(session.signal.aborted) return
  recovering.value=false
  failed.value=true;busy.value=false;ready.value=false;panel.value=null
  session.abort()
  scene?.destroy();scene=undefined
  stage.value?.replaceChildren()
  magnified.value?.replaceChildren()
  detail.value?.close()
  edition.value=undefined
}
let layoutId=0
function savePage(){
  if(!props.privateNote && edition.value)remember(props.path,focusPlace,last.value-1,total.value)
}
function toDesk(){
  if(!scene)return
  view.value='desk'
  browsing.value=false
  scene.takeBook()
  dialog.value?.focus({preventScroll:true})
  store()
}
watch(()=>props.body,async body=>{
  if(!scene || session.signal.aborted)return
  writing.value=false
  if(flying.value)toggleFlight()
  detail.value?.close()
  panel.value=null
  moved=false
  back.value=[]
  start=focusPlace=(!props.privateNote && bookmark(props.path)?.place) || {block:-1,offset:0}
  const take=browsing.value
  await layout()
  if(!session.signal.aborted && props.body===body && take)toDesk()
},{flush:'post'})
async function layout() {
  if(!stage.value || !scene) return
  const id=++layoutId
  const place=focusPlace
  layingOut=true
  const holder=document.createElement('div')
  stage.value.append(holder)
  const signal=session.signal
  busy.value=true
  try {
    const next=await paginate(props.body,props.title,props.date,size.value,holder,signal,svgBackground.value)
    if(id!==layoutId)return
    const n=next.find(place)
    const trail=back.value.map(entry=>({
      ...entry, page:next.find(edition.value!.pages[entry.page]!.place)
    }))
    await scene.setEdition(next,n,level.value)
    if(id!==layoutId)return
    signal.throwIfAborted()
    for(const old of Array.from(stage.value.children)) if(old!==holder) old.remove()
    back.value=trail
    edition.value=next
    initial=false;ready.value=true
    if(!props.privateNote && (moved || !bookmark(props.path)))savePage()
    store()
  } catch {if(id===layoutId && !signal.aborted) fail()}
  finally { if(id===layoutId)layingOut=false }
}
function changeSize(value:number) {
  if(busy.value || value===size.value || value<minSize || value>maxSize) return
  draftSize.value=size.value=value
  void layout()
}
async function toggleBackground() {
  if(!scene || busy.value || !edition.value) return
  busy.value=true
  try {
    const enabled=!svgBackground.value
    const changed=await edition.value.background(enabled)
    if(changed) await scene.setEdition(edition.value,page.value,level.value)
    svgBackground.value=enabled
    store()
  } catch { if(!session.signal.aborted) fail() }
  finally { busy.value=false }
}
async function quality(n:number) {
  if(!scene || busy.value || !edition.value) return
  level.value=n
  try { await scene.setEdition(edition.value,page.value,n);store() } catch {fail()}
}
const capturing=ref(false)
const captureError=ref(false)
let captureTimer=0
async function capture(){
  if(!ready.value || !scene || busy.value || requested.value || capturing.value || closing.value)return
  const name='InkRoom-'+setting.value+'-'+time.value.replace(':','')+'-'+Date.now()+'.png'
  capturing.value=true
  captureError.value=false
  try {
    const image=await scene.capture()
    if(!image)throw new Error('Frame unavailable')
    const link=document.createElement('a')
    const url=URL.createObjectURL(image)
    link.href=url
    link.download=name
    window.setTimeout(()=>URL.revokeObjectURL(url),30000)
    link.click()
  } catch {
    if(session.signal.aborted)return
    captureError.value=true
    clearTimeout(captureTimer)
    captureTimer=window.setTimeout(()=>{captureError.value=false},2600)
  } finally {
    capturing.value=false
  }
}
function toggleLook(){
  looking.value=!looking.value
  scene?.lookAround(looking.value)
  store()
}
function browse(enabled:boolean){
  if(busy.value || requested.value || !scene?.browse(enabled))return
  browsing.value=enabled
  openPanel(null)
  hidden.value=false
  if(!enabled)dialog.value?.focus({preventScroll:true})
  wake()
}
function canvasClick(e:MouseEvent){
  if(!hidden.value && !panel.value && ready.value && scene?.hitsShelves(e))browse(true)
  hidden.value=false
  openPanel(null)
}
function visit(pose:Pose){
  if(busy.value || requested.value || !scene?.flyTo(pose))return
  flying.value=true
  cancel()
  wake()
}
function lens(fov:number){
  if(!currentPose.value)return
  currentPose.value.fov=fov
  scene?.flyTo(currentPose.value)
}
function toggleFlight(){
  if(busy.value || requested.value || !scene?.freeWorld(!flying.value))return
  flying.value=!flying.value
  walking.value=false
  panel.value=null
  hidden.value=false
  dialog.value?.focus({preventScroll:true})
  wake()
}
function toggleWalk(){
  if(!flying.value)toggleFlight()
  if(!flying.value || busy.value || requested.value)return
  walking.value=!walking.value
  scene?.walking(walking.value)
  panel.value=null
  hidden.value=false
  dialog.value?.focus({preventScroll:true})
  wake()
}
async function chooseSetting(id:Setting) {
  if(!scene || busy.value) return
  sceneError.value=false
  if(id===setting.value) { requested.value=undefined; return }
  requested.value=id
  try {
    const source=await loadSetting(id)
    if(session.signal.aborted || requested.value!==id) return
    if(flying.value){
      if(!scene.freeWorld(false))return
      flying.value=walking.value=false
    }
    if(await scene.changeRoom(source) && !session.signal.aborted) {
      setting.value=id
      if(id!=='bay' && view.value==='harbour') view.value='room'
      store()
    }
  } catch {
    if(requested.value===id) sceneError.value=true
  } finally {
    if(requested.value===id) requested.value=undefined
  }
}
function changeView(v:CameraView) {
  if(busy.value) return
  view.value=v;scene?.camera(v);panel.value=null
  store()
}
function openPanel(id:typeof panel.value) {
  if(panel.value==='clock') store()
  if(id==='views')currentPose.value=scene?.snapshot()
  panel.value=panel.value===id?null:id
}
function inputTime(e:Event) {
  const input=e.target as HTMLInputElement
  setTime(input.valueAsNumber/60000)
}
watch(panel,()=>clock.edit(false))
function turn(dir:number) {
  if(!ready.value || busy.value) return
  openPanel(null)
  void scene?.flip(dir)
}
function jump(index:number, mode:'direct'|'reference'|'return'='direct', origin=page.value) {
  if(busy.value || !Number.isInteger(index) || index<0 || index>=total.value) return
  const previous=back.value.at(-1)
  const reference=mode==='reference' || (mode==='return' && previous?.reference===true)
  if(mode==='return') back.value.pop()
  // Both pages of a spread are already readable in the wide layout.
  if(reference && index>=first.value && index<last.value) return
  openPanel(null)
  if(mode!=='return' && origin!==index) {
    if(reference && previous?.reference && previous.page===index) back.value.pop()
    else back.value.push({page:origin,reference})
  }
  void scene?.jump(index,reference)
}
function returnTo(place:Place) {
  if(!props.body.isConnected) return
  const target=locate(props.body,place)
  const offset=readingLine()
  scrollPageTo(pageScrollTop()+target.getBoundingClientRect().top-offset,'instant')
}
function close(place?:Place) {
  if(closing.value) return
  const destination=place || (moved ? focusPlace : undefined)
  closing.value=true
  session.abort()
  store()
  const finish=()=>{
    dialog.value?.close()
    if(destination) returnTo(destination)
    emit('close')
  }
  if(document.fullscreenElement===shell.value) void document.exitFullscreen().catch(()=>{})
  if(matchMedia('(prefers-reduced-motion: reduce)').matches || !ready.value) finish()
  else closeTimer=window.setTimeout(finish,330)
}
function cancel() {
  if(writing.value){writing.value=false;return}
  if(browsing.value){shelf.value?.cancel();return}
  if(panel.value) {
    if(panel.value==='clock') store()
    panel.value=null
    dialog.value?.focus({preventScroll:true})
  } else if(flying.value) toggleFlight()
  else if(hidden.value) hidden.value=false
  else close()
}
function followDetailLink(event: MouseEvent) {
  if ((event.target as Element).closest('[data-jump],[data-original],[data-ir-expand]')) interact(event)
}
function interact(event:MouseEvent) {
  const target=event.target as HTMLElement
  const el=target.closest<HTMLElement>('[data-jump],[data-original]')
  const disclosure=target.closest<HTMLElement>('[data-ir-expand]')
  const large=disclosure
    ? edition.value?.disclosures[Number(disclosure.dataset.irExpand)]
    : target.closest<HTMLElement>('[data-ir-compare],[data-ir-points]') || target.closest<HTMLElement>('[data-detail],img,.katex-display')
  if(!el && large && detail.value && magnified.value) {
    const copy=large.cloneNode(true) as HTMLElement
    copy.style.removeProperty('zoom')
    copy.style.removeProperty('width')
    copy.style.removeProperty('max-height')
    copy.querySelectorAll<HTMLElement>('[data-detail]').forEach(n=>n.style.removeProperty('zoom'))
    magnified.value.replaceChildren(copy)
    if (!detail.value.open) detail.value.showModal()
    magnified.value.parentElement?.scrollTo(0,0)
    return
  }
  if(!el) return
  event.preventDefault()
  if (detail.value?.open) detail.value.close()
  const n=edition.value?.anchors.get(el.dataset.jump || '')
  if(n!==undefined) {
    const origin=el.closest<HTMLElement>('[data-page]')?.dataset.page
    jump(n,el.hasAttribute('data-ir-reference') ? 'reference' : 'direct',Number(origin ?? page.value))
  } else close({block:Number(el.dataset.original ?? el.closest<HTMLElement>('[data-source]')?.dataset.source ?? 0),offset:0})
}
function keyboard(e:KeyboardEvent) {
  if(detail.value?.open || closing.value || !dialog.value?.open) return
  // Consume Escape in the open layer before the browser tries to dismiss
  // the entire modal. Repeated native cancel events may not be cancelable.
  if(e.key==='Escape' && !e.isComposing && (browsing.value || panel.value || writing.value)){
    e.preventDefault()
    if(!e.repeat)cancel()
    return
  }
  if(browsing.value)return
  if(e.key==='Enter' && (e.target as Element)?.matches('[data-book-link],[data-detail]')) {
    e.preventDefault()
    const target=e.target as HTMLElement
    target.click()
    return
  }
  if(e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
  if(e.code==='KeyP' && !e.isComposing){
    e.preventDefault()
    if(!e.repeat)void capture()
    return
  }
  if(e.key==='Tab') hidden.value=false
  if(panel.value || flying.value || view.value==='harbour') return
  if(['ArrowLeft','PageUp','ArrowRight','PageDown'].includes(e.key)){
    e.preventDefault();turn(['ArrowLeft','PageUp'].includes(e.key)?-1:1)
  }
}
function fullscreen() {
  if(document.fullscreenElement===shell.value) void document.exitFullscreen().catch(()=>{})
  else void shell.value?.requestFullscreen().catch(()=>{})
}
function wake() {
  shell.value?.classList.remove('is-quiet')
  clearTimeout(timer)
  timer=window.setTimeout(()=>shell.value?.classList.add('is-quiet'),4200)
}
onMounted(async()=>{
  load()
  if(history.state?.inkRoomDesk && setting.value==='bay')view.value='desk'
  dialog.value!.showModal()
  const signal=session.signal
  document.addEventListener('keydown',keyboard,{capture:true,signal})
  document.addEventListener('fullscreenchange',()=>{full.value=document.fullscreenElement===shell.value},{signal})
  window.addEventListener('pagehide',store,{signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden) store()},{signal})
  try {
    // Wait for the actual CSS animations, including reduced-motion overrides.
    // Don't compile Three or measure the chapter during the wordmark.
    await nextTick()
    const animations=word.value?.getAnimations({subtree:true}) || []
    await Promise.allSettled(animations.map(a=>a.finished))
    if(signal.aborted) return
    const [{ createScene },source]=await Promise.all([
      import('./scene'),
      loadSetting(setting.value).catch(()=>{
        setting.value='valley'
        if(view.value==='harbour') view.value='room'
        sceneError.value=true
        return loadSetting('valley')
      }),
    ])
    if(signal.aborted) return
    scene=createScene(canvas.value!,overlay.value!,{
      clock:now=>{
        clock.frame(now)
        if(panel.value==='environment' && weather.autoWeather && now>=weatherDisplayAt){
          currentWeather.value=weatherAt(Date.now()).label
          weatherDisplayAt=now+1000
        }
      },
      busy:b=>{busy.value=b},
      preview:n=>{preview.value=n},
      changed:(n,one)=>{
        if(!initial && n!==page.value && !layingOut) {
          moved=true
          focusPlace=edition.value?.pages[n]?.place || start
        }
        page.value=n; single.value=one
        if(!initial && !layingOut && moved)savePage()
      },
      turn:rustle,failed:fail,
      recovering:value=>{recovering.value=value},
      blocked:()=> recovering.value || (hidden.value && !flying.value) || !!panel.value || closing.value,
    },source)
    shadowLimit.value=scene.shadowLimit
    scene.conditions(weather)
    scene.decorate({...decor})
    scene.time(clock.snapshot().minutes,clock.day.value)
    scene.lookAround(looking.value)
    scene.camera(view.value,true)
    await layout()
    clock.start(signal)
    wake()
  } catch {fail()}
})
onBeforeUnmount(()=>{
  session.abort()
  store()
  clearTimeout(timer);clearTimeout(closeTimer);clearTimeout(captureTimer)
  dialog.value?.close()
  scene?.destroy()
  stage.value?.replaceChildren()
  for(const layer of Object.values(sounds))layer?.abort()
  void audio?.close()
})
</script>

<template>
  <dialog ref="dialog" class="inkroom" aria-label="InkRoom 纸上书房" @cancel.prevent="cancel" @keydown.stop @wheel.stop>
    <div ref="shell" class="ir-shell" :class="{ 'is-writing':writing, 'is-ready':ready, 'is-out':closing, 'is-hidden':hidden, 'has-panel':panel, 'is-flying':flying, 'is-looking':looking && view!=='read' }" @pointermove="wake" @focusin="wake" @pointerdown="wake">
      <canvas ref="canvas" aria-hidden="true" @click="canvasClick" />
      <RoomShelf v-if="browsing && scene" ref="shelf" :scene="scene" @leave="browse(false)" @desk="toDesk" />
      <div ref="overlay" class="ir-overlay" @click="interact" />
      <RoomNotes v-if="ready && overlay && edition" ref="notebook" :key="path" :path="path" :private-note="privateNote"
        :open="writing" :overlay="overlay" :edition="edition" :first="first" :last="last"
        :reading="view==='read' && !browsing && !flying && !closing" @status="focusLabel=$event"
        @close="writing=false" @resize="scene?.notes(notebook?.drawer)" @turn="turn" @jump="jump($event)" />
      <div ref="stage" class="ir-stage" inert aria-hidden="true" />
      <dialog ref="detail" class="ir-detail" aria-label="放大查看" @close="magnified?.replaceChildren()" @click.self="detail?.close()">
        <button type="button" @click="detail?.close()">返回书页</button>
        <div class="ir-zoom" @click="followDetailLink"><div ref="magnified" class="ir-block" /></div>
      </dialog>
      <div v-if="!ready || closing" class="ir-intro" role="status">
        <div ref="word" class="ir-word" aria-label="InkRoom">
          <span>InkRo</span><span class="ir-glyph" aria-hidden="true"><span>a</span><span>o</span></span><span>m</span>
        </div>
        <p>{{ failed ? '书房未能打开，原文仍在。' : '漫游纸上，终有所栖。' }}</p>
      </div>
      <div v-if="recovering" class="ir-glass ir-capture-error" role="status">正在恢复画面，当前页已保留…</div>
      <div v-else-if="captureError" class="ir-glass ir-capture-error" role="status">截图失败，请稍后重试</div>
      <div v-if="!browsing" class="ir-toolbar ir-top" :inert="writing">
        <button type="button" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" class="ir-glass ir-leave" @click="close()"><span aria-hidden="true">←</span> 返回原文</button>
        <div v-if="ready" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" class="ir-glass ir-tools">
          <button class="ir-time" :aria-expanded="panel==='clock'" @click="openPanel('clock')">
            <span class="ir-sky" :class="{ 'is-night':!daylight }" aria-hidden="true">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.1"/><path d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.6 4.6l1.8 1.8m11.2 11.2 1.8 1.8m-14.8 0 1.8-1.8M17.6 6.4l1.8-1.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
              <svg viewBox="0 0 24 24"><path d="M20.96 14.55a9.7 9.7 0 0 1-11.5-11.5 9.5 9.5 0 1 0 11.5 11.5Z"/><path d="m17 2 1.15 3.85L22 7l-3.85 1.15L17 12l-1.15-3.85L12 7l3.85-1.15Z"/></svg>
            </span>
            <span>{{ time }}</span>
          </button>
          <button v-if="player" class="ir-music-trigger" aria-label="音乐" title="音乐" :aria-expanded="panel==='music'"
            :class="{ 'is-playing':player.showPause }" @click="openPanel('music')">
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
              <path d="M8 18V5l12-2v13M8 9l12-2"/>
              <ellipse cx="5" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>
            </svg>
          </button>
          <button type="button" class="ir-camera" aria-label="保存当前画面为 PNG" title="保存当前画面为 PNG (P)" aria-keyshortcuts="P"
            :disabled="capturing || busy || !!requested" @click="capture">
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
              <path d="M4 6.5h3l2-3h6l2 3h3a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2Z"/>
              <circle cx="12" cy="13" r="4.2"/>
            </svg>
          </button>
          <button aria-label="阅读设置" :aria-expanded="inSettings" @click="openPanel(inSettings?null:'more')">•••</button>
        </div>
      </div>
      <Transition name="ir-pop">
        <section v-if="panel==='clock'" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" v-glass-presence="!closing" class="ir-glass ir-panel">
          <label>世界日期<input type="date" style="width:155px" :value="clock.day.value" @change="clock.setDay(($event.target as HTMLInputElement).value);store()" /></label>
          <label>窗外时刻<input type="time" :value="time" @focus="clock.edit(true)" @blur="clock.edit(false)" @input="inputTime" @change="store" /></label>
          <GlassRange><input aria-label="时间" @pointerdown="clock.edit(true)" @lostpointercapture="clock.edit(false)" @pointerup="clock.edit(false)" @pointercancel="clock.edit(false)" :style="{ '--ir-fill': minutes/1439*100+'%' }" type="range" min="0" max="1439" step="1" :value="minutes" :aria-valuetext="time" @input="setTime(Number(($event.target as HTMLInputElement).value))" @change="store"></GlassRange>
          <div class="ir-options ir-presets"><button v-for="(t,i) in [320,750,990,1150,1420]" :key="t" @click="setTime(t);store()">{{ ['晨曦','正午','午后','暮色','深夜'][i] }}</button></div>
          <div class="ir-options ir-play">
            <span>时间流动</span>
            <button :aria-pressed="running" @click="clock.toggle();store()">{{ running?'暂停':'开始' }}</button>
          </div>
          <div class="ir-options ir-rates" role="group" aria-label="时间流动速率">
            <button v-for="rate in rates" :key="rate" :aria-pressed="speed===rate" @click="clock.setSpeed(rate);store()">{{ rate }}×</button>
          </div>
          <small>开启时间流动后，离开书房也按所选倍速推进。江湾元旦零点起有十分钟烟花。</small>
        </section>
        <section v-else-if="panel==='music' && player" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" v-glass-presence="!closing" class="ir-glass ir-panel" aria-label="书房音乐">
          <RoomMusic :player="player" />
        </section>
        <section v-else-if="panel==='views'" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" v-glass-presence="!closing" class="ir-glass ir-panel ir-environment" aria-label="江湾机位">
          <RoomViews :pose="currentPose" @visit="visit" @lens="lens" @back="openPanel('more')" />
        </section>
        <section v-else-if="panel==='performance'" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" v-glass-presence="!closing" class="ir-glass ir-panel ir-environment" aria-label="性能">
          <div class="ir-options">
            <button @click="openPanel('more')">‹ 阅读设置</button>
            <span>江湾 · 性能</span>
          </div>
          <div class="ir-options ir-precision" role="group" aria-label="画质">
            <span>画质</span>
            <button v-for="(name,i) in ['低','中','高']" :key="i" :aria-pressed="level===i" :disabled="busy" @click="quality(i)">{{ name }}</button>
          </div>
          <ShadowQuality :size="weather.shadowSize" :limit="shadowLimit" :distance="weather.shadowDistance"
            @select="setShadowSize" @range="weather.shadowDistance=$event;applyWeather()" />
          <div v-for="(label,key) in precisionLabels" :key="key" class="ir-options ir-precision" role="group" :aria-label="label">
            <span>{{ label }}</span>
            <button v-for="value in precisions" :key="value" :aria-pressed="weather[key]===value"
              :disabled="key==='riverPrecision' && level===0" @click="setPrecision(key,value)">{{ value }}%</button>
          </div>
          <small v-if="level===0">低画质使用预渲染倒影，暂不启用 GTAO、湿地倒影、曝光和景深。</small>
          <small v-else>精度按当前画质计算。画面卡顿时，建议先降低山体云雾精度。</small>
          <div v-if="weather.cloudShadows" class="ir-visibility">
            <label for="ir-cloud-shadow-size">积云投影分辨率 <output for="ir-cloud-shadow-size">{{ cloudShadowLabel }}</output></label>
            <GlassRange>
              <input id="ir-cloud-shadow-size" v-model.number="cloudShadowIndex" type="range"
                min="0" :max="cloudShadowMax" step="1" :aria-valuetext="cloudShadowLabel"
                :style="{ '--ir-fill': cloudShadowIndex/Math.max(1,cloudShadowMax)*100+'%' }"
                @change="setCloudShadowSize" @pointercancel="cloudShadowIndex=savedCloudShadowIndex">
            </GlassRange>
            <small v-if="weather.cloudShadowSize>shadowLimit">已按设备上限显示可用档位，保留原设置。</small>
            <small v-if="cloudShadowPixels>=3072">云影贴图约占 {{ Math.round(cloudShadowPixels**2*4*4/3/1048576) }} MiB 显存，高档位可能导致卡顿或显存不足。</small>
            <small v-else>最左为自动，手动档不随画质变化。云层离受光面越远，影子边缘越柔和。</small>
          </div>
          <div v-if="weather.cloudShadows" class="ir-visibility">
            <label for="ir-cloud-shadow-rate">云影更新帧率 <output for="ir-cloud-shadow-rate">{{ cloudRateLabel }}</output></label>
            <GlassRange>
              <input id="ir-cloud-shadow-rate" v-model.number="cloudRateIndex" type="range"
                min="0" :max="cloudShadowRates.length-1" step="1" :aria-valuetext="cloudRateLabel"
                :style="{ '--ir-fill': cloudRateIndex/(cloudShadowRates.length-1)*100+'%' }"
                @change="setCloudRate" @pointercancel="cloudRateIndex=savedCloudRateIndex">
            </GlassRange>
            <small>只调整云影贴图的刷新频率。高分辨率下调低帧率可减轻负载，但云影移动可能不够连贯。</small>
          </div>
          <div class="ir-weather" role="group" aria-label="画面效果">
            <div v-for="(label,key) in performanceLabels" :key="key" class="ir-options ir-setting">
              <span>{{ label }}</span>
              <button role="switch" :aria-label="label" :aria-checked="weather[key]"
                :disabled="(key==='cloudPCSS' && !weather.cloudShadows) || (key==='objectPCSS' && !weather.softShadows) || (level===0 && ['gtao','reflections','exposure','dof'].includes(key))"
                @click="weather[key]=!weather[key]; applyWeather()"><span /></button>
            </div>
          </div>
        </section>
        <section v-else-if="panel==='environment'" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" v-glass-presence="!closing" class="ir-glass ir-panel ir-environment" aria-label="天气与环境">
          <div class="ir-options">
            <button @click="openPanel('more')">‹ 阅读设置</button>
            <span>{{ setting==='bay'?'江湾 · 天气与环境':'环境音' }}</span>
          </div>
          <template v-if="setting==='bay'">
            <div class="ir-options ir-setting">
              <span>动态天气</span>
              <button role="switch" aria-label="动态天气" :aria-checked="weather.autoWeather"
                @click="weather.autoWeather=!weather.autoWeather; applyWeather()"><span /></button>
            </div>
            <small v-if="weather.autoWeather">江湾 · {{ currentWeather }}　每轮约 10 分钟，按现实时间演变。关闭后恢复手动天气。</small>
            <div class="ir-weather" role="group" aria-label="天气与光照">
              <div v-for="key in weatherControls" :key="key" class="ir-options ir-setting">
                <span>{{ weatherLabels[key] }}</span>
                <button role="switch" :aria-label="weatherLabels[key]" :aria-checked="weather[key]" @click="toggleWeather(key)"><span /></button>
              </div>
            </div>
            <template v-if="!weather.autoWeather">
              <div v-if="weather.rain || weather.snow" class="ir-amount" role="group" :aria-label="weather.rain?'降雨强度':'降雪强度'">
                <span>{{ weather.rain?'降雨强度':'降雪强度' }}</span>
                <div class="ir-options">
                  <button v-for="option in intensities" :key="option.label" :aria-pressed="weather[intensityKey]===option.rate"
                    @click="weather[intensityKey]=option.rate; applyWeather()">{{ option.label }}</button>
                </div>
              </div>
              <div v-if="weather.fog" class="ir-visibility">
                <label for="ir-visibility">雾中能见度 <output for="ir-visibility">{{ visibilityText }}</output></label>
                <GlassRange>
                  <input id="ir-visibility" v-model.number="visibilityIndex" type="range" min="0" :max="visibilities.length-1" step="1"
                    aria-label="雾中能见度" :aria-valuetext="visibilityText" :style="{ '--ir-fill': visibilityIndex/(visibilities.length-1)*100+'%' }">
                </GlassRange>
              </div>
              <small v-if="weather.cumulus">积云会随风穿过高楼。</small>
              <small v-else-if="weather.cumulonimbus || weather.thunderhead">积雨云和雷暴云可切换，朝江湾上空看。可另开雨天调节降雨。</small>
              <small>雨、雪和两种初晴只能选一种。雾可叠加。</small>
            </template>
            <small v-if="weather.blue">蓝调时刻已锁定暮色，关闭后恢复时钟光照。</small>
            <small v-if="weather.rainLowClouds">降雨时，夏日积云会随雨势降低，停雨后回升。</small>
            <small v-if="weather.creamyClouds">积云、积雨云和雷暴云使用原来的柔和轮廓与光照。</small>
            <small v-if="!weather.linked">灯光按时刻变化，忽略天气对亮度的影响。</small>
          </template>
          <div class="ir-weather" role="group" aria-label="环境音">
            <div v-for="(label,key) in ambienceLabels" :key="key" class="ir-options ir-setting">
              <span>{{ label }}</span>
              <button role="switch" :aria-label="label" :aria-checked="!!sounds[key]" @click="toggleAmbience(key)"><span /></button>
            </div>
          </div>
          <small role="status">{{ soundError?'无法播放环境音，请检查网络或浏览器音频权限。':'环境音可以混合播放，退出书房后停止。' }}</small>
        </section>
        <section v-else-if="panel==='decor'" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" v-glass-presence="!closing" class="ir-glass ir-panel ir-environment" aria-label="书房布置">
          <div class="ir-options">
            <button @click="openPanel('more')">‹ 阅读设置</button>
            <span>书房布置</span>
          </div>
          <div v-for="(choices,key) in finishes" :key="key" class="ir-options ir-precision" role="group" :aria-label="choices[0]">
            <span>{{ choices[0] }}</span>
            <button v-for="(label,i) in choices.slice(1)" :key="label" :aria-pressed="decor[key]===i" @click="decor[key]=i">{{ label }}</button>
          </div>
          <div class="ir-weather">
            <div v-for="(label,key) in {clock:'机械钟',sticky:'便签'}" :key="key" class="ir-options ir-setting">
              <span>{{ label }}</span>
              <button role="switch" :aria-label="label" :aria-checked="decor[key]" @click="decor[key]=!decor[key]"><span /></button>
            </div>
          </div>
          <textarea v-if="decor.sticky" v-model="decor.memo" class="ir-memo" :disabled="privateNote" aria-label="桌面便签" rows="2" maxlength="48" placeholder="写下今天的想法…" />
          <small>{{ decorError?'本地保存失败':privateNote?'加密笔记中不可编辑共用便签。':'布置和便签保存在本机，所有书房共用。' }}</small>
        </section>
        <section v-else-if="panel==='more'" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" v-glass-presence="!closing" class="ir-glass ir-panel">
          <div class="ir-options ir-settings" role="group" aria-label="场景">
            <span>场景</span>
            <button v-for="item in settings" :key="item.id" :aria-pressed="setting===item.id"
              :aria-busy="requested===item.id" :disabled="busy" @click="chooseSetting(item.id)">{{ item.name }}</button>
          </div>
          <small v-if="sceneError" role="status">场景加载失败，请重新选择。</small>
          <div class="ir-options ir-setting">
            <button class="ir-environment-link" @click="openPanel('decor')">书房布置<b aria-hidden="true">›</b></button>
          </div>
          <div class="ir-options ir-setting">
            <span>有限环视</span>
            <button role="switch" aria-label="有限环视" :aria-checked="looking" :disabled="busy || flying || !!requested" @click="toggleLook"><span /></button>
          </div>
          <small v-if="looking && !flying">在书房或书桌视角拖动书本外的区域，点当前视角回正。</small>
          <div v-if="setting==='bay'" class="ir-options ir-setting">
            <span>自由世界</span>
            <button role="switch" aria-label="自由世界" :aria-checked="flying" :disabled="busy || !!requested" @click="toggleFlight"><span /></button>
          </div>
          <div v-if="setting==='bay'" class="ir-options ir-setting">
            <span>步行模式</span>
            <button role="switch" aria-label="步行模式" :aria-checked="walking" :disabled="busy || !!requested" @click="toggleWalk"><span /></button>
          </div>
          <small v-if="setting==='bay'">开启后进入自由世界，可从机位前往步道或桥面。在水面上开启会落到滨江步道。</small>
          <div v-if="setting==='bay'" class="ir-options ir-setting">
            <button class="ir-environment-link" :disabled="busy || !!requested" @click="openPanel('views')">江湾机位<b aria-hidden="true">›</b></button>
          </div>
          <div class="ir-options ir-setting">
            <button class="ir-environment-link" @click="openPanel('environment')">{{ setting==='bay'?'天气与环境':'环境音' }}<b aria-hidden="true">›</b></button>
          </div>
          <div v-if="setting==='bay'" class="ir-options ir-setting">
            <button class="ir-environment-link" @click="openPanel('performance')">性能<b aria-hidden="true">›</b></button>
          </div>
          <div class="ir-options ir-size">
            <label for="ir-size">字体大小</label>
            <button aria-label="减小字号" :disabled="size<=minSize || busy" @click="changeSize(size-1)">A−</button>
            <output for="ir-size">{{ draftSize }} px</output>
            <button aria-label="增大字号" :disabled="size>=maxSize || busy" @click="changeSize(size+1)">A＋</button>
          </div>
          <GlassRange>
            <input id="ir-size" v-model.number="draftSize" type="range" :min="minSize" :max="maxSize" step="1"
              :disabled="busy" :style="{ '--ir-fill': (draftSize-minSize)/(maxSize-minSize)*100+'%' }"
              @change="changeSize(draftSize)" @pointercancel="draftSize=size" />
          </GlassRange>
          <div class="ir-options ir-setting">
            <span>显示 SVG 背景</span>
            <button role="switch" aria-label="显示 SVG 背景" :aria-checked="svgBackground" :disabled="busy" @click="toggleBackground"><span /></button>
          </div>
          <div v-if="setting!=='bay'" class="ir-options">画质<button v-for="(name,i) in ['低','中','高']" :key="i" :aria-pressed="level===i" :disabled="busy" @click="quality(i)">{{ name }}</button></div>
          <ShadowQuality v-if="setting!=='bay'" :size="weather.shadowSize" :limit="shadowLimit" @select="setShadowSize" />
          <div v-if="setting!=='bay'" class="ir-options ir-setting">
            <span>杯中热气</span>
            <button role="switch" aria-label="杯中热气" :aria-checked="weather.steam" @click="weather.steam=!weather.steam; applyWeather()"><span /></button>
          </div>
          <div class="ir-options">
            <button @click="toggleSound">纸声 {{ sound?'开':'关' }}</button>
            <button v-if="shell?.requestFullscreen" @click="fullscreen">{{ full?'退出全屏':'全屏' }}</button>
            <button @click="panel=null;hidden=true">隐藏工具</button>
          </div>
        </section>
        <section v-else-if="panel==='index'" v-experimental-glass="ready && !closing" data-glass-module="inkroom" data-glass-theme="dark" v-glass-presence="!closing" class="ir-glass ir-panel ir-index">
          <label>跳到页码<input type="number" min="1" :max="total" :value="page+1" @change="jump(Number(($event.target as HTMLInputElement).value)-1)" /></label>
          <button v-for="(chapter,i) in edition?.chapters" :key="i" @click="jump(chapter.page)"><span>{{ chapter.text }}</span><small>{{ chapter.page+1 }}</small></button>
        </section>
      </Transition>
      <div v-if="ready && flying" v-experimental-glass="!closing" data-glass-module="inkroom" data-glass-theme="dark" class="ir-toolbar ir-bottom ir-glass ir-flight">
        <span class="ir-flight-guide">拖动环视 · WASD 移动 · {{ walking?'Shift 跑 · 空格跳':'Q 降 E 升 · Shift 加速' }}</span>
        <button v-for="move in flightButtons" :key="move.code" class="ir-flight-hold"
          @pointerdown.prevent="scene?.flyButton($event,move.code)" @lostpointercapture="scene?.flyButton($event,move.code)">{{ move.label }}</button>
        <i />
        <button :disabled="busy || !!requested" @click="toggleWalk">{{ walking?'转飞行':'转步行' }}</button>
        <button :disabled="busy || !!requested" :aria-expanded="panel==='views'" @click="openPanel('views')">机位</button>
        <button :disabled="busy || !!requested" aria-label="退出自由世界" @click="toggleFlight">退出</button>
      </div>
      <div v-else-if="ready && !browsing" :inert="writing" v-experimental-glass="!closing" data-glass-module="inkroom" data-glass-theme="dark" class="ir-toolbar ir-bottom ir-glass">
        <template v-if="view!=='harbour'">
          <button v-if="back.length" class="ir-return" aria-label="回到引用位置" :disabled="busy" @click="jump(back[back.length-1]!.page,'return')">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 4 3 10l6 6M3 10h13a5 5 0 0 1 0 10h-3"/>
            </svg>
          </button>
          <button aria-label="上一页" :disabled="!first || busy" @click="turn(-1)">‹</button>
          <button class="ir-count" aria-label="目录与跳页" aria-live="polite" :disabled="busy" @click="openPanel('index')">{{ first+1 }}{{ last>first+1?'–'+last:'' }} / {{ total }}</button>
          <button aria-label="下一页" :disabled="last>=total || busy" @click="turn(1)">›</button>
          <i />
        </template>
        <button v-for="entry in views" :key="entry.id" :disabled="busy" :aria-pressed="view===entry.id" @click="changeView(entry.id)">{{ entry.text }}</button>
        <button v-if="setting==='bay'" class="ir-browse" :disabled="busy || !!requested" @click="browse(true)">书架</button>
        <Transition name="ir-write">
          <button v-if="view==='read'" class="ir-write" aria-label="随记" :disabled="busy" :aria-expanded="writing" @click="openPanel(null);writing=true">随记<span v-if="focusLabel" class="ir-counter">{{ focusLabel }}</span></button>
        </Transition>
      </div>
    </div>
  </dialog>
</template>
