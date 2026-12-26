<script setup lang="ts">
import SketchPad from './SketchPad.vue'
import { selectedText, highlightNotes, type Annotation, type Excerpt } from './annotations'
import type { Edition } from './pages'
const props=defineProps<{path:string;privateNote:boolean;overlay:HTMLElement;edition:Edition;open:boolean;first:number;last:number}>()
defineEmits<{close:[];jump:[index:number];turn:[dir:number]}>()
const key='inkroom-marks:'+props.path
const drawer=ref<HTMLElement>()
defineExpose({drawer})
const notes=shallowRef<Annotation[]>([])
const selection=shallowRef<Excerpt[]>([])
const mode=ref<'paper'|'marks'>('paper')
const comment=ref('')
const mountedPaper=ref(false)
const error=ref(false)
const quote=(parts:Excerpt[])=>parts.map(p=>p.text).join(' · ')
function refresh(){
  highlightNotes(props.overlay,notes.value)
}
function select(){
  if(!props.open)return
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
  }catch{error.value=true}
  observer.observe(props.overlay,{childList:true})
  document.addEventListener('selectionchange',select)
  refresh()
})
watch(()=>props.open,open=>{if(open){mountedPaper.value=true;select()}})
onBeforeUnmount(()=>{
  observer.disconnect()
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
  <aside ref="drawer" :inert="!open" class="ir-notes" aria-label="阅读随记">
    <header>
      <button :aria-pressed="mode==='paper'" @click="mode='paper'">草稿纸</button>
      <button :aria-pressed="mode==='marks'" @click="mode='marks'">批注 {{ notes.length||'' }}</button>
      <button aria-label="关闭随记" @click="$emit('close')">✕</button>
    </header>
    <SketchPad v-if="open || mountedPaper" v-show="mode==='paper'" :path="path" :private-note="privateNote" @error="error=true" />
    <section v-show="mode==='marks'" class="marks">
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
.ir-shell{--pad:min(42vw,550px);--slide:cubic-bezier(.32,0,.16,1)}
.ir-notes{transition:transform .36s var(--slide),opacity .24s ease,visibility .36s}
.ir-notes[inert]{transform:translateX(100%);opacity:0;visibility:hidden;pointer-events:none}
.ir-notes{position:absolute;z-index:4;inset:0 0 0 auto;width:var(--pad);box-sizing:border-box;padding:12px;display:flex;flex-direction:column;background:#e8dfcf;color:#43352d;font:14px/1.55 system-ui,sans-serif;box-shadow:0 0 32px #170f0d42}
.ir-notes :is(header,footer){display:flex;align-items:center;gap:4px}
.ir-notes header button:last-child,.ir-notes small{margin-left:auto}
.ir-notes button{background:transparent;border-radius:8px;padding:7px 10px}
.ir-notes button:hover,.ir-notes button[aria-pressed=true]{background:#5a38251a}
.ir-notes :is(header,footer,.row) button{min-width:34px}
.ir-notes .marks{overflow:auto;padding:12px 4px;flex:1;overscroll-behavior:contain;overflow-wrap:anywhere}
.ir-notes textarea{display:block;box-sizing:border-box;width:100%;background:#fcf8ee;border:1px solid #62412332;border-radius:6px;color:inherit;font:inherit;padding:10px;resize:vertical}
.ir-notes blockquote{margin:8px 0;padding:2px 10px;border-left:3px solid #c39546;white-space:pre-wrap;max-height:9em;overflow:auto}
.ir-notes article{border-top:1px solid #62412326;padding:8px 0;display:flex;align-items:start}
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
