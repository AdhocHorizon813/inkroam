<script setup lang="ts">
import { publicShelf, shelfLayout, type ShelfEntry } from './bay/catalogue'
import type { createScene } from './scene'
import { bookmark } from './progress'

const props=defineProps<{ scene:ReturnType<typeof createScene> }>()
const emit=defineEmits<{ leave:[]; desk:[] }>()
const route=useRoute()
const router=useRouter()
const container=ref<HTMLElement>()
const deskButton=ref<HTMLButtonElement>()
const results=shallowRef<ShelfEntry[]>([])
const category=ref<'文章'|'笔记'>(route.path.startsWith('/notes/')?'笔记':'文章')
const term=ref('')
const searching=ref(false)
const searchField=ref<HTMLInputElement>()
const searchButton=ref<HTMLButtonElement>()
function toggleSearch(){
  searching.value=!searching.value
  if(!searching.value)term.value=''
  nextTick(()=>(searching.value?searchField:searchButton).value?.focus({preventScroll:true}))
}
const loading=ref(true), failed=ref(false), opening=ref(false), navError=ref(false)
const index=ref(0), focus=ref(-1), chosen=ref(-1)
const reversed=ref(false)
const layout=shallowRef(shelfLayout(innerWidth,innerHeight))
const filtered=computed(()=>{
  const q=term.value.trim().toLowerCase()
  return results.value.filter(book=>book.path.startsWith(category.value==='文章'?'/posts/':'/notes/') && book.title.toLowerCase().includes(q))
})
const slots=computed(()=>layout.value.slots)
const count=computed(()=>Math.ceil(filtered.value.length/slots.value))
const row=computed(()=>{
  const start=index.value*slots.value
  return filtered.value.slice(start,start+slots.value)
})
const selected=computed(()=>row.value[chosen.value])
const current=computed(()=>selected.value || row.value[focus.value])
const bounds=computed(()=>({
  width:layout.value.pitch*layout.value.scale*row.value.length+'px',
  height:layout.value.scale*.92+'px',
}))
let observer:ResizeObserver
let disposed=false
let drag:{id:number;x:number;y:number;gain:number}|undefined
function grab(e:PointerEvent){
  if(!e.isPrimary || e.button!==0 || opening.value)return
  const area=e.currentTarget as HTMLElement
  area.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,gain:2*Math.PI/Math.max(280,Math.min(area.clientWidth,area.clientHeight)*.9)}
}
function rotate(e:PointerEvent){
  if(drag?.id!==e.pointerId || opening.value)return
  reversed.value=props.scene.inspect((e.clientX-drag.x)*drag.gain,(e.clientY-drag.y)*drag.gain)
  drag.x=e.clientX
  drag.y=e.clientY
}
async function load(){
  failed.value=false
  loading.value=true
  try{
    const records=await queryCollection('posts').where('draft','=',false)
      .select('path','title','date','readingTime','tags','description','encryptedDocument').order('date','DESC').order('path','ASC').all()
    if(!disposed)results.value=publicShelf(records).map(entry=>({...entry,progress:bookmark(entry.path)?.progress}))
  }catch{failed.value=true}
  finally{loading.value=false}
}
onMounted(()=>{
  observer=new ResizeObserver(([entry])=>{
    if(!entry)return
    const {width,height}=entry.contentRect
    const next=shelfLayout(width,height)
    if(next.slots!==slots.value)index.value=Math.floor(index.value*slots.value/next.slots)
    layout.value=next
  })
  observer.observe(container.value!)
  container.value?.focus({preventScroll:true})
  void load()
})
onBeforeUnmount(()=>{disposed=true;observer.disconnect()})
watch([term,category],()=>{index.value=0})
watch(row,books=>{
  drag=undefined
  chosen.value=focus.value=-1
  props.scene.shelve(books)
})
function highlight(i:number){
  if(selected.value)return
  focus.value=i
  props.scene.pick(i,true)
}
function pick(i:number){
  if(opening.value)return
  drag=undefined
  reversed.value=false
  navError.value=false
  const last=chosen.value
  chosen.value=i
  focus.value=-1
  props.scene.pick(i,false)
  nextTick(()=>{
    if(i>=0)deskButton.value?.focus({preventScroll:true})
    else container.value?.querySelectorAll<HTMLButtonElement>('button[data-spine]')[last]?.focus({preventScroll:true})
  })
}
function cancel(){
  if(opening.value)return
  if(selected.value)pick(-1)
  else if(term.value)term.value=''
  else if(searching.value)toggleSearch()
  else emit('leave')
}
defineExpose({cancel})
async function openBook(){
  const book=selected.value
  if(!book || opening.value)return
  opening.value=true
  navError.value=false
  drag=undefined
  reversed.value=false
  if(props.scene.reverse(false)){
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(resolve=>setTimeout(resolve,500))
    if(disposed)return
  }
  if(route.path===book.path){emit('desk');return}
  try{
    const failure=await router.push({path:book.path,query:{view:'inkroom'},state:{inkRoomDesk:true}})
    if(failure)navError.value=true
  }catch{navError.value=true}
  finally{if(navError.value)opening.value=false}
}
function key(e:KeyboardEvent){
  if(e.target instanceof HTMLInputElement || e.altKey || e.metaKey || e.ctrlKey || opening.value)return
  if(selected.value){
    const x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')
    const y=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')
    if(x || y){
      e.preventDefault()
      reversed.value=props.scene.inspect(x*Math.PI/12,y*Math.PI/12)
    }
    return
  }
  if(e.key==='ArrowLeft' || e.key==='ArrowRight'){
    e.preventDefault()
    const dir=e.key==='ArrowLeft'?-1:1
    const n=focus.value<0?(dir===1?0:row.value.length-1):focus.value+dir
    if(n<0 && index.value>0)index.value--
    else if(n>=row.value.length && index.value+1<count.value)index.value++
    else if(!row.value[n])return
    nextTick(()=>container.value?.querySelectorAll<HTMLButtonElement>('button[data-spine]')[n<0?row.value.length-1:n%slots.value]?.focus({preventScroll:true}))
  }
}
</script>

<template>
  <section ref="container" class="ir-shelf" aria-label="江湾藏书" tabindex="-1" @keydown="key">
    <div v-if="selected" class="ir-inspect" @pointerdown="grab" @pointermove="rotate"
      @lostpointercapture="drag=undefined" />
    <div class="ir-toolbar ir-top">
      <button class="ir-glass ir-leave" :disabled="opening" @click="emit('leave')">← 返回</button>
      <div v-if="!selected" class="ir-glass ir-tools" :class="{'is-searching':searching}" aria-label="书架分类">
        <button v-for="name in (['文章','笔记'] as const)" :key="name" :aria-pressed="category===name" @click="category=name">{{ name }}</button>
        <Transition name="shelf-search">
          <input v-if="searching" ref="searchField" v-model="term" type="text" inputmode="search" placeholder="查找书名"
            :aria-label="'查找'+category" maxlength="100">
        </Transition>
        <button ref="searchButton" class="search-toggle" :aria-expanded="searching"
          :aria-label="searching?'收起搜索':'查找书名'" @click="toggleSearch">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path v-if="searching" d="M6 6l12 12M18 6 6 18"/>
            <g v-else><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></g>
          </svg>
        </button>
      </div>
    </div>
    <div v-if="!selected && row.length" class="ir-spines" :style="bounds" @pointerleave="highlight(-1)">
      <button v-for="(entry,i) in row" :key="entry.path" data-spine :aria-label="entry.title"
        :aria-current="entry.path===route.path?'page':undefined" @focus="highlight(i)" @blur="highlight(-1)"
        @pointerenter="highlight(i)" @click="pick(i)" />
    </div>
    <div v-if="loading || failed || !row.length" class="ir-empty ir-glass" role="status">
      {{ loading?'正在整理书架…':failed?'书目载入失败':'没找到这本书' }}
      <button v-if="failed" @click="load">重试</button>
      <button v-else-if="!loading && term" @click="term=''">清空搜索</button>
    </div>
    <div class="ir-shelf-foot">
      <div class="ir-book-name" aria-live="polite">
        <strong>{{ current?.title || '江湾藏书' }}</strong>
        <small v-if="current">{{ current.path===route.path?'正在读 · ':'' }}{{ current.date.slice(0,10) }}{{ current.readingTime?' · '+current.readingTime:'' }}{{ current.progress!=null?' · 已读 '+current.progress+'%':'' }}</small>
        <small v-else-if="row.length">共 {{ filtered.length }} 册 · 轻点书脊取书</small>
        <small v-if="selected">拖动或用方向键旋转书本</small>
      </div>
      <div v-if="selected" class="ir-toolbar ir-glass ir-tools">
        <button :disabled="opening" @click="pick(-1)">放回书架</button>
        <button :disabled="opening" @click="reversed=!reversed;scene.reverse(reversed)">{{ reversed?'看封面':'看封底' }}</button>
        <button ref="deskButton" :disabled="opening" class="ir-take" @click="openBook">{{ opening?'取书中…':navError?'重试取书':'放到书桌 →' }}</button>
      </div>
      <div v-else-if="row.length" class="ir-toolbar ir-glass ir-tools">
        <button aria-label="上一排" :disabled="index===0" @click="index--">‹</button>
        <span>{{ index+1 }} / {{ count }}</span>
        <button aria-label="下一排" :disabled="index+1>=count" @click="index++">›</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ir-shelf { position:absolute;inset:0;z-index:3;outline:none;background:linear-gradient(#0c08063b,transparent 20% 72%,#0e0907bb); }
.ir-shelf .ir-top {gap:6px}
.ir-inspect {position:absolute;inset:0;touch-action:none;cursor:grab;user-select:none}
.ir-inspect:active {cursor:grabbing}
.ir-shelf .search-toggle {display:grid;place-items:center;padding:0}
.ir-shelf input { box-sizing:border-box;min-width:0;width:clamp(120px,18vw,188px);background:#0002;color:inherit;font:inherit;border:0;border-radius:20px;padding:9px 12px;margin:0 3px; }
.ir-shelf .shelf-search-enter-active,.ir-shelf .shelf-search-leave-active {transition:width .24s ease,opacity .18s,padding .24s,margin .24s}
.ir-shelf .shelf-search-enter-from,.ir-shelf .shelf-search-leave-to {width:0;opacity:0;padding-inline:0;margin:0}
@media(max-width:470px){
  .ir-shelf .is-searching button[aria-pressed]{display:none}
  .ir-shelf input{width:min(45vw,188px);font-size:16px}
}
.ir-shelf input::placeholder { color:#efe2c8c4; }
.ir-spines,.ir-empty { position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);display:flex; }
.ir-spines button { padding:0;flex:1;background:transparent; }
.ir-spines button:focus-visible { outline-offset:4px; }
.ir-empty { padding:14px 20px;gap:16px;white-space:nowrap; }
.ir-empty button { background:transparent;text-decoration:underline; }
.ir-shelf-foot { position:absolute;bottom:max(16px,env(safe-area-inset-bottom));left:0;right:0;display:grid;justify-items:center;gap:13px;pointer-events:none; }
.ir-shelf-foot .ir-tools {position:static;gap:8px;pointer-events:auto;}
.ir-shelf-foot span {min-width:54px;text-align:center;}
.ir-shelf-foot .ir-take {background:#efdaaf;color:#38241a;}
.ir-shelf-foot button[aria-label] {font:26px Georgia,serif;}
.ir-book-name {text-align:center;text-shadow:0 1px 5px black,0 0 16px #0e0704;max-width:90vw;}
.ir-book-name strong {display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:600 clamp(17px,2.7vh,25px) Georgia,SimSun,serif;letter-spacing:.05em;}
.ir-book-name small {display:block;color:#ead3ac;margin-top:4px;font-size:13px;}
@media(max-height:570px){
  .ir-shelf-foot {bottom:6px;gap:4px;}
  .ir-book-name small {display:none;}
  .ir-shelf .ir-top {top:6px;}
}
@media(max-height:380px){
  .ir-book-name {display:none;}
}
@media(max-width:400px){
  .ir-shelf .ir-top {inset-inline:8px;}
  .ir-shelf .ir-leave {padding-inline:9px;}
}
</style>
