<script setup lang="ts">
import SketchPad from './SketchPad.vue'
import RoomFocus from './RoomFocus.vue'
import RoomCompare from './RoomCompare.vue'
import { selectedText, highlightNotes, type Annotation, type Excerpt } from './annotations'
import type { Edition, Place } from './pages'
const props=defineProps<{path:string;privateNote:boolean;overlay:HTMLElement;edition:Edition;open:boolean;reading:boolean;first:number;last:number}>()
const emit=defineEmits<{close:[];jump:[index:number];turn:[dir:number];status:[label:string];resize:[]}>()
const key='inkroom-marks:'+props.path
const foldKey='inkroom-folds:'+props.path
const folds=shallowRef<Place[]>([])
const foldedPages=computed(()=>[...new Set(folds.value.map(p=>props.edition.find(p)))].sort((a,b)=>a-b))
const focusLabel=ref('')
const compared=ref(false)
const paired=ref(false)
const drawer=ref<HTMLElement>()
defineExpose({drawer})
const notes=shallowRef<Annotation[]>([])
const selection=shallowRef<Excerpt[]>([])
const mode=ref<'paper'|'marks'|'compare'|'focus'>('paper')
const wide=computed(()=>paired.value && mode.value==='compare')
watch(wide,()=>{if(props.open)emit('resize')},{flush:'post'})
const comment=ref('')
const mountedPaper=ref(false)
const error=ref(false)
const quote=(parts:Excerpt[])=>parts.map(p=>p.text).join(' · ')
function toggleFold(index:number){
  const page=props.edition.pages[index]
  if(!page)return
  folds.value=foldedPages.value.includes(index)
    ?folds.value.filter(place=>props.edition.find(place)!==index)
    :[...folds.value,page.place]
  if(!props.privateNote)try{localStorage.setItem(foldKey,JSON.stringify(folds.value))}catch{error.value=true}
  corners()
}
function corners(){
  for(const node of props.overlay.querySelectorAll<HTMLElement>(':scope > .ir-page[data-page]')){
    const i=Number(node.dataset.page)
    let button=node.querySelector<HTMLButtonElement>('.ir-corner')
    if(!button){
      button=document.createElement('button')
      button.type='button'
      button.className='ir-corner '+(i%2?'right':'left')
      button.onclick=e=>{e.stopPropagation();toggleFold(i)}
      node.append(button)
    }
    const folded=foldedPages.value.includes(i)
    button.title=folded?'展开折角':'折起书角'
    button.setAttribute('aria-label','第 '+(i+1)+' 页折角')
    button.setAttribute('aria-pressed',String(folded))
  }
}
function refresh(){
  highlightNotes(props.overlay,notes.value)
  corners()
}
watch(()=>props.edition,refresh,{flush:'post'})
function select(){
  if(!props.open || mode.value==='compare')return
  const parts=selectedText(props.overlay)
  if(parts.length){
    selection.value=parts
    mode.value='marks'
  }
}
const observer=new MutationObserver(()=>{
  selection.value=[]
  refresh()
})
onMounted(()=>{
  if(!props.privateNote)try{
    const data=JSON.parse(localStorage.getItem(key)||'[]')
    if(Array.isArray(data))notes.value=data.filter(n=>n?.place && Array.isArray(n.excerpts))
    const places=JSON.parse(localStorage.getItem(foldKey)||'[]')
    if(Array.isArray(places))folds.value=places.filter(p=>Number.isInteger(p?.block) && Number.isInteger(p?.offset))
  }catch{error.value=true}
  observer.observe(props.overlay,{childList:true})
  document.addEventListener('selectionchange',select)
  refresh()
})
watch(()=>props.open,open=>{if(open){mountedPaper.value=true;select()}})
onBeforeUnmount(()=>{
  observer.disconnect()
  props.overlay.querySelectorAll('.ir-corner').forEach(n=>n.remove())
  document.removeEventListener('selectionchange',select)
  CSS.highlights?.delete('inkroom-mark')
})
function update(next:Annotation[]){
  notes.value=next
  refresh()
  if(!props.privateNote)try{localStorage.setItem(key,JSON.stringify(next))}catch{error.value=true}
}
function add(){
  const excerpts=selection.value
  const text=comment.value.trim()
  if(!text && !excerpts.length)return
  const {block,offset}=excerpts[0] || props.edition.pages[props.first]!.place
  update([{place:{block,offset},excerpts,comment:text},...notes.value])
  selection.value=[]
  comment.value=''
  window.getSelection()?.removeAllRanges()
}
</script>
<template>
  <aside ref="drawer" :inert="!open" class="ir-notes" :class="{'ir-paired':wide}" aria-label="阅读随记">
    <header>
      <button :aria-pressed="mode==='paper'" @click="mode='paper'">草稿纸</button>
      <button :aria-pressed="mode==='marks'" @click="mode='marks'">批注 {{ notes.length||'' }}</button>
      <button :aria-pressed="mode==='compare'" @click="compared=true;mode='compare'">对照</button>
      <button :aria-pressed="mode==='focus'" aria-label="专注" @click="mode='focus'">专注<span v-if="focusLabel && mode!=='focus'" class="ir-counter">{{ focusLabel }}</span></button>
      <button aria-label="关闭随记" @click="$emit('close')">✕</button>
    </header>
    <SketchPad v-if="open || mountedPaper" v-show="mode==='paper'" :path="path" :private-note="privateNote" @error="error=true" />
    <div v-if="compared" class="ir-comparisons" :class="{'ir-offstage':mode!=='compare'}" :inert="mode!=='compare'">
      <button class="pair-toggle" :aria-pressed="paired" @click="paired=!paired">{{ paired?'关闭第二本':'＋ 并排对照第二本' }}</button>
      <div class="ir-columns">
        <RoomCompare :path="path" aria-label="第一本对照书" />
        <RoomCompare v-if="paired" :path="path" aria-label="第二本对照书" />
      </div>
    </div>
    <RoomFocus v-show="mode==='focus'" :reading="reading" :private-note="privateNote" @error="error=true" @status="focusLabel=$event;emit('status',$event)" />
    <section v-show="mode==='marks'" class="marks">
      <div class="fold-list">折角
        <span v-if="!foldedPages.length">点书页外侧的上角做标记</span>
        <button v-for="n in foldedPages" :key="n" @click="emit('jump',n)">第 {{ n+1 }} 页 ↗</button>
      </div>
      <p v-if="!selection.length">在书页上选中文字即可划线，也可以直接写下本页批注。</p>
      <blockquote v-else>{{ quote(selection) }} <button @click="selection=[]">取消选段</button></blockquote>
      <textarea v-model="comment" placeholder="写下想法…" rows="3" aria-label="批注内容" @keydown.ctrl.enter="add"/>
      <button class="save" :disabled="!selection.length && !comment.trim()" @click="add">{{ selection.length?'保存划线与批注':'保存本页批注' }}</button>
      <article v-for="(note,i) in notes" :key="i">
        <button class="locate" @click="$emit('jump',edition.find(note.place))">
          第 {{ edition.find(note.place)+1 }} 页 ↗
          <blockquote v-if="note.excerpts.length">{{ quote(note.excerpts) }}</blockquote>
          <div>{{ note.comment }}</div>
        </button>
        <button @click="update(notes.filter((_,j)=>j!==i))">删除</button>
      </article>
    </section>
    <footer>
      <button aria-label="上一页" :disabled="!first" @click="$emit('turn',-1)">‹</button>
      {{ first+1 }}{{ last>first+1?'–'+last:'' }} / {{ edition.pages.length }}
      <button aria-label="下一页" :disabled="last>=edition.pages.length" @click="$emit('turn',1)">›</button>
      <small>{{ privateNote?'仅本次阅读':error?'本地保存失败':'保存在本机' }}</small>
    </footer>
  </aside>
</template>
<style>
.ir-overlay ::highlight(inkroom-mark){background:#f4c44685}
.ir-counter{font-size:12px;font-variant-numeric:tabular-nums;margin-left:5px}
.ir-page button.ir-corner{pointer-events:auto;position:absolute;top:0;width:50px;height:50px;padding:0;border:0;background:none;cursor:pointer}
.ir-corner.right{right:0}
.ir-corner.left{left:0;transform:scaleX(-1)}
.ir-corner:before,.ir-corner:after{content:"";position:absolute;inset:0;background:#ae7448;clip-path:polygon(0 0,100% 0,100% 100%);transform-origin:top right;transform:scale(0);opacity:0;transition:transform .22s,opacity .18s}
.ir-corner:after{background:linear-gradient(45deg,#d8b98e,#fff1c8 46%,#ab7746 52%);clip-path:polygon(0 0,0 100%,100% 100%);opacity:0}
.ir-corner[aria-pressed=true]{filter:drop-shadow(-1px 2px 2px #5a310d33)}
.ir-corner[aria-pressed=true]:before,.ir-corner[aria-pressed=true]:after{transform:scale(.88);opacity:1}
.ir-notes .fold-list{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid #62412326}
.ir-notes .fold-list span{opacity:.72}
.ir-notes .fold-list button{background:#d7c1a7}
.ir-notes>header{flex-wrap:wrap}
@media(prefers-reduced-motion:reduce){.ir-corner:before,.ir-corner:after{transition:none}}
.ir-shell{--pad:min(42vw,550px);--slide:cubic-bezier(.32,0,.16,1)}
.ir-notes{transition:transform .36s var(--slide),opacity .24s ease,visibility .36s}
.ir-notes[inert]{transform:translateX(100%);opacity:0;visibility:hidden;pointer-events:none}
.ir-notes{position:absolute;z-index:4;inset:0 0 0 auto;width:var(--pad);box-sizing:border-box;padding:12px;display:flex;flex-direction:column;background:#e8dfcf;color:#43352d;font:14px/1.55 system-ui,sans-serif;box-shadow:0 0 32px #170f0d42}
.ir-notes>.ir-offstage{position:absolute;visibility:hidden;pointer-events:none;inset:0}
.ir-comparisons{display:flex;flex-direction:column;min-height:0;flex:1}
.ir-comparisons .pair-toggle{align-self:flex-start;font-size:.93em}
.ir-columns{display:flex;gap:10px;flex:1;min-height:0}
.ir-columns>.compare{min-width:0}
@media(min-aspect-ratio:1/1) and (min-width:760px){
  .ir-notes.ir-paired{width:min(64vw,1080px)}
}
.ir-notes>:is(header,footer){display:flex;align-items:center;gap:4px}
.ir-notes>header button:last-child,.ir-notes>footer small{margin-left:auto}
.ir-notes button{background:transparent;border-radius:8px;padding:7px 10px}
.ir-notes button:focus-visible{outline:2px solid #894425;outline-offset:-2px}
.ir-notes button:hover,.ir-notes button[aria-pressed=true]{background:#5a38251a}
.ir-notes :is(header,footer,.row) button{min-width:34px}
.ir-notes .marks{overflow:auto;padding:12px 4px;flex:1;overscroll-behavior:contain;overflow-wrap:anywhere}
.ir-notes textarea{display:block;box-sizing:border-box;width:100%;background:#fcf8ee;border:1px solid #62412332;border-radius:6px;color:inherit;font:inherit;padding:10px;resize:vertical}
.ir-notes blockquote{margin:8px 0;padding:2px 10px;border-left:3px solid #c39546;white-space:pre-wrap;max-height:9em;overflow:auto}
.ir-notes .marks article{border-top:1px solid #62412326;padding:8px 0;display:flex;align-items:start}
.ir-notes .locate{text-align:left;flex:1;min-width:0;white-space:pre-wrap}
.ir-notes button.save{background:#614936;color:#fff8eb;margin:8px 0}
@media(max-aspect-ratio:1/1){
 .ir-notes[inert]{transform:translateY(100%)}
 .ir-notes{inset:50% 0 0;width:100%}
}
@media(max-height:550px),(max-width:700px){
 .ir-notes{padding:4px 8px;font-size:12px}
 .ir-notes button{padding:5px}
}
</style>
