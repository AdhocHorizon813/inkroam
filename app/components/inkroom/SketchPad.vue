<script setup lang="ts">
type Point=[number,number,number]
type Line={ink:string;points:Point[]}
const props=defineProps<{path:string;privateNote:boolean}>()
const emit=defineEmits<{error:[]}>()
const key='inkroom-paper:'+props.path
const inks=['#25344a','#a34232','#16776b']
const ink=ref(inks[0]!)
const pad=ref<HTMLCanvasElement>()
const previous=ref<HTMLCanvasElement>()
let animations:Animation[]=[]
function stopTurn(){
  for(const motion of animations)motion.cancel()
  animations=[]
}
onBeforeUnmount(stopTurn)
const sheets=shallowRef<Line[][]>([[]])
const index=ref(0)
const redo:Line[]=[]
const undone=ref(0), count=ref(0)
let active:number|undefined
const lines=()=>sheets.value[index.value]!
function paint(line:Line,i:number){
  const ctx=pad.value!.getContext('2d')!
  const [x,y,p]=line.points[i]!
  const prev=line.points[i-1]
  ctx.strokeStyle=line.ink
  ctx.lineWidth=p
  ctx.lineCap='round'
  ctx.beginPath()
  ctx.moveTo(prev?.[0]??x-.01,prev?.[1]??y)
  ctx.lineTo(x,y)
  ctx.stroke()
}
function redraw(){
  const ctx=pad.value!.getContext('2d')!
  ctx.fillStyle='#fcf7ea'
  ctx.fillRect(0,0,1080,1080)
  ctx.fillStyle='#d9d1c1'
  for(let x=20;x<1080;x+=40)for(let y=20;y<1080;y+=40)ctx.fillRect(x,y,3,3)
  for(const line of lines())line.points.forEach((_,i)=>paint(line,i))
  count.value=lines().length
}
function save(){
  count.value=lines().length
  undone.value=redo.length
  if(!props.privateNote)try{localStorage.setItem(key,JSON.stringify(sheets.value))}catch{emit('error')}
}
onMounted(()=>{
  if(!props.privateNote)try{
    const data=JSON.parse(localStorage.getItem(key)||'null')
    if(Array.isArray(data) && data.length && data.every(Array.isArray))sheets.value=data
  }catch{emit('error')}
  redraw()
})
function move(e:PointerEvent){
  if(active!==e.pointerId)return
  const r=pad.value!.getBoundingClientRect()
  const line=lines().at(-1)!
  line.points.push([Math.round((e.clientX-r.left)*1080/r.width),Math.round((e.clientY-r.top)*1080/r.height),
    e.pointerType==='pen'?Math.round(2+e.pressure*6):4])
  paint(line,line.points.length-1)
}
function begin(e:PointerEvent){
  if(active!==undefined || e.button!==0)return
  stopTurn()
  active=e.pointerId
  pad.value!.setPointerCapture(active)
  redo.length=0
  lines().push({ink:ink.value,points:[]})
  move(e)
}
function finish(e:PointerEvent){
  if(active!==e.pointerId)return
  active=undefined
  save()
}
function undo(reverse=false){
  if(active!==undefined)return
  const line=(reverse?redo:lines()).pop()
  if(line)(reverse?lines():redo).push(line)
  redraw();save()
}
function sheet(n:number){
  if(active!==undefined)return
  stopTurn()
  const next=pad.value!,old=previous.value!
  const adding=n===sheets.value.length
  const forward=n>index.value
  const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches
  if(animate){
    old.width=next.width;old.height=next.height
    old.getContext('2d')!.drawImage(next,0,0)
  }
  if(adding)sheets.value=[...sheets.value,[]]
  index.value=n
  redo.length=0
  redraw();save()
  if(!animate)return
  // The departing sheet covers the next one. Going back reverses the
  // same hinge motion, with the incoming sheet on top instead.
  const flip=[
    {transform:'rotateY(0deg)',opacity:1,filter:'brightness(1)'},
    {transform:'rotateY(-48deg)',opacity:1,filter:'brightness(.89)',offset:.58},
    {transform:'rotateY(-96deg)',opacity:0,filter:'brightness(.72)'},
  ]
  const settle=[
    {transform:'translateX(4%) scale(.974)',opacity:.6},
    {transform:'none',opacity:1},
  ]
  const options:KeyframeAnimationOptions={duration:370,easing:'cubic-bezier(.3,.05,.2,1)',direction:forward?'normal':'reverse'}
  old.style.zIndex=forward && !adding?'1':'-1'
  if(adding){
    animations=[old.animate([...settle].reverse(),options),next.animate([
      {transform:'translate(10%,-25%) rotate(4deg)',opacity:0},
      {transform:'translate(-.4%,.8%) rotate(-.35deg)',opacity:1,offset:.8},
      {transform:'none',opacity:1},
    ],options)]
  }else{
    animations=[old.animate(forward?flip:settle,options),next.animate(forward?settle:flip,options)]
  }
}
function download(){
  const a=document.createElement('a')
  a.href=pad.value!.toDataURL()
  a.download='InkRoom-草稿-'+(index.value+1)+'.png'
  a.click()
}
</script>
<template>
  <section class="scratch">
    <div class="row">
      <button v-for="(color,i) in inks" :key="color" class="swatch" :aria-label="['蓝黑笔','朱红笔','青绿笔'][i]" :aria-pressed="color===ink" @click="ink=color"><i :style="{color}"/></button>
      <button :disabled="!count" @click="undo()">撤销</button>
      <button :disabled="!undone" @click="undo(true)">重做</button>
      <button @click="download">导出</button>
    </div>
    <div class="paper">
      <canvas ref="previous" class="previous" width="1" height="1" aria-hidden="true" />
      <canvas ref="pad" width="1080" height="1080" aria-label="手写草稿纸"
      @pointerdown.prevent="begin" @pointermove="move" @lostpointercapture="finish" /></div>
    <div class="row">
      <button :disabled="!index" aria-label="上一张" @click="sheet(index-1)">‹</button>
      <span>第 {{ index+1 }} / {{ sheets.length }} 张</span>
      <button :disabled="index+1===sheets.length" aria-label="下一张" @click="sheet(index+1)">›</button>
      <button @click="sheet(sheets.length)">＋ 加纸</button>
    </div>
  </section>
</template>
<style scoped>
.scratch{display:flex;flex-direction:column;min-height:0;flex:1}
.paper{flex:1;container-type:size;display:grid;place-items:center;isolation:isolate;perspective:1400px;overflow:clip;overflow-clip-margin:8px}
canvas{grid-area:1/1;display:block;width:min(100cqw,100cqh);height:auto;transform-origin:left center;touch-action:none;cursor:crosshair;box-shadow:0 4px 16px #30180924;border-radius:3px}
.previous{pointer-events:none;opacity:0}
.row{display:flex;align-items:center;justify-content:center;gap:2px}
.scratch .row button.swatch{display:grid;place-items:center;min-width:0;width:34px;height:34px;padding:0;background:transparent;border-radius:50%}
.swatch i{display:block;width:16px;height:16px;border-radius:50%;background:currentColor;box-shadow:0 0 0 0 #e8dfcf,0 0 0 0 currentColor;transition:box-shadow .18s,transform .18s}
.swatch:hover i{transform:scale(1.08)}
.swatch[aria-pressed=true] i{box-shadow:0 0 0 3px #e8dfcf,0 0 0 5px currentColor}
</style>
