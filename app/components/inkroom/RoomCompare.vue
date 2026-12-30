<script setup lang="ts">
import type { Collections } from '@nuxt/content'
import { publicShelf, type ShelfEntry } from './bay/catalogue'
import { paginate, WIDTH, HEIGHT, type Edition } from './pages'
import NumberedEquation from '../content/NumberedEquation.vue'
import NoteTheorem from '../content/NoteTheorem.vue'
import NoteCallout from '../content/NoteCallout.vue'
import ArticleTable from '../content/ArticleTable.vue'
import ArticleCode from '../content/ArticleCode.vue'

const props=defineProps<{path:string}>()
const catalogue=shallowRef<ShelfEntry[]>([])
const search=ref('')
const matches=computed(()=>catalogue.value.filter(b=>b.title.toLowerCase().includes(search.value.trim().toLowerCase())))
const loading=ref(true),error=ref(false),picking=ref(true)
const source=shallowRef<Collections['posts']>()
const body=ref<HTMLElement>(),stage=ref<HTMLElement>(),sheet=ref<HTMLElement>()
const pages=shallowRef<Edition>()
const index=ref(0),scale=ref(1)
const opened=reactive(new Map<string,{title:string;page:number}>())
const current=ref('')
const insert=defineComponent({setup:()=>()=>h('p','互动内容请在原文查看')})
const components={NumberedEquation,NoteTheorem,NoteCallout,table:ArticleTable,pre:ArticleCode,
  PageEmbed:insert,AudioPlayer:insert,PdfViewer:insert,InteractiveLab:insert,VideoFigure:insert,
  MathPlot:insert,MapFigure:insert,DataChart:insert,TreeWalk:insert,AlgebraExplorer:insert,NsgaExplorer:insert}
const session=new AbortController()
const observer=new ResizeObserver(([entry])=>{
  if(entry && entry.contentRect.width>0)scale.value=Math.max(.62,Math.min(1.2,entry.contentRect.width/WIDTH,Math.max(.76,entry.contentRect.height/HEIGHT)))
})
async function books(){
  loading.value=true;error.value=false
  try{
    const rows=await queryCollection('posts').where('draft','=',false)
      .select('path','title','date','encryptedDocument').order('date','DESC').all()
    catalogue.value=publicShelf(rows).filter(b=>b.path!==props.path)
  }catch{error.value=true}
  finally{loading.value=false}
}
onMounted(()=>{
  observer.observe(sheet.value!)
  void books()
})
onBeforeUnmount(()=>{session.abort();observer.disconnect()})

async function openBook(path:string){
  if(loading.value)return
  picking.value=false
  if(path===current.value && pages.value)return
  error.value=false;loading.value=true
  pages.value=undefined
  sheet.value?.replaceChildren()
  current.value=path
  try{
    const post=await queryCollection('posts').where('draft','=',false).path(path).first()
    if(!post || post.encryptedDocument)throw new Error('Unavailable')
    session.signal.throwIfAborted()
    source.value=post
  }catch{failed()}
}
function failed(){
  loading.value=false;error.value=true;picking.value=true;source.value=undefined
}
onErrorCaptured(()=>{failed();return false})
async function typeset(){
  const post=source.value
  if(!post || !body.value || !stage.value)return
  const holder=document.createElement('div')
  stage.value.replaceChildren(holder)
  try{
    const edition=await paginate(body.value,post.title,post.date,21,holder,session.signal,true,false)
    session.signal.throwIfAborted()
    pages.value=edition
    if(!opened.has(post.path))opened.set(post.path,{title:post.title,page:0})
    go(opened.get(post.path)!.page)
    loading.value=false
    source.value=undefined
  }catch{failed()}
  finally{holder.remove()}
}
function go(page:number){
  if(!pages.value || !sheet.value || !Number.isInteger(page))return
  index.value=Math.min(pages.value.pages.length-1,Math.max(0,page))
  opened.get(current.value)!.page=index.value
  const leaf=pages.value.pages[index.value]!.node.cloneNode(true) as HTMLElement
  sheet.value.replaceChildren(leaf)
  sheet.value.scrollTop=0
  sheet.value.scrollLeft=0
}
function follow(event:MouseEvent){
  const el=(event.target as HTMLElement).closest<HTMLElement>('[data-jump]')
  const dest=pages.value?.anchors.get(el?.dataset.jump||'')
  if(dest!==undefined)go(dest)
}
</script>
<template>
  <section class="compare" aria-label="对照阅读">
    <div v-if="opened.size" class="tabs">
      <button :disabled="loading || (picking && !pages)" aria-label="选择对照书" @click="picking=!picking">{{ picking?'返回':'＋ 选书' }}</button>
      <button v-for="[path,entry] in opened" :key="path" :disabled="loading" :aria-pressed="current===path && !picking" :title="entry.title" @click="openBook(path)">{{ entry.title }}</button>
    </div>
    <div v-if="loading" role="status" class="hint">{{ picking?'正在查看书架…':'正在排版…' }}</div>
    <div v-else-if="picking" class="picker">
      <input v-model="search" aria-label="查找对照书" type="search" placeholder="按书名查找文章或笔记" />
      <p v-if="error" role="alert">载入失败。<button @click="books">重试</button></p>
      <p v-else-if="!matches.length">没有找到匹配的书名。</p>
      <div class="titles">
        <button v-for="entry in matches" :key="entry.path" @click="openBook(entry.path)">
          <span>{{ entry.path.startsWith('/notes/')?'笔记':'文章' }}</span>{{ entry.title }}
        </button>
      </div>
    </div>
    <div ref="sheet" v-show="!picking && !loading" class="sheet" :style="{'--scale':scale}" @click="follow" />
    <div v-if="pages && !picking" class="pager">
      <button aria-label="对照书上一页" :disabled="!index" @click="go(index-1)">‹</button>
      对照 <input aria-label="对照书页码" type="number" min="1" :max="pages.pages.length" :value="index+1"
        @change="go(Number(($event.target as HTMLInputElement).value)-1);($event.target as HTMLInputElement).value=String(index+1)" /> / {{ pages.pages.length }}
      <button aria-label="对照书下一页" :disabled="index+1===pages.pages.length" @click="go(index+1)">›</button>
    </div>
    <div class="ir-stage" inert aria-hidden="true">
      <div ref="body">
        <Suspense v-if="source" @resolve="typeset">
          <ContentRenderer :key="source.path" :value="source" :components="components" />
        </Suspense>
      </div>
      <div ref="stage" />
    </div>
  </section>
</template>
<style scoped>
.compare,.picker{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}
.compare{margin:6px 0;border-block:1px solid #805a3c30;padding:6px 0;container-type:inline-size}
.hint{text-align:center;margin:auto}
.compare input{font:inherit;background:#fff9ef;color:#413426;border:1px solid #5e341c2e;border-radius:8px;padding:9px}
.titles,.sheet{overflow:auto;min-height:0;overscroll-behavior:contain;flex:1}
.titles button{text-align:left;display:flex;width:100%;align-items:baseline;gap:12px;padding:12px 8px;border-bottom:1px solid #79533020;border-radius:0}
.titles span{flex:none;color:#915427;font-size:.86em}
.tabs,.pager{display:flex;align-items:center;gap:5px;flex:none;white-space:nowrap}
.tabs{overflow-x:auto;scrollbar-width:thin}
.tabs button{max-width:45%;flex:none;overflow:hidden;text-overflow:ellipsis}
.sheet{background:#d9cdbc;display:grid;justify-items:safe center;align-items:safe center;border-radius:4px}
.sheet :deep(.ir-page){zoom:var(--scale);background:linear-gradient(90deg,#ebdfc8,#fff9ea 5%,#fff8e7);box-shadow:0 1px 5px #613f2638;user-select:text;animation:reference-in .21s ease-out}
@keyframes reference-in{from{opacity:.35;transform:translateX(6px)}}
.pager{justify-content:center;font-variant-numeric:tabular-nums}
.pager input{padding:3px;width:4em;text-align:center}
.pager button{font-size:20px;padding:0 12px}
@container (max-width:265px){
  .pager{gap:2px;flex-wrap:wrap;font-size:12px}
  .pager input{width:3.6em}
  .pager button{padding:0 5px}
  .tabs button{max-width:80%}
  .picker input{min-width:0}
  .titles span{display:none}
}
</style>
