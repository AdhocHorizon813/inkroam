<script setup lang="ts">
import GlassRange from '../GlassRange.vue'
import { readViews, viewpoints, writeViews, type Pose, type Viewpoint } from './bay/viewpoints'

const props=defineProps<{ pose?:Pose }>()
const emit=defineEmits<{ visit:[pose:Pose]; back:[]; lens:[degrees:number] }>()
const saved=ref(readViews())
const name=ref('')
const remove=ref(-1)
const error=ref('')
const angle=ref(Math.round(props.pose?.fov??56))
const placeholder=computed(()=>{
  let n=1
  while(saved.value.some(v=>v.name==='机位 '+n))n++
  return '机位 '+n
})
function update(next:Viewpoint[]){
  if(!writeViews(next)){
    error.value='无法保存，请检查浏览器的本地存储空间。'
    return
  }
  saved.value=next
  name.value=''
  error.value=''
  remove.value=-1
}
function save(){
  if(!props.pose)return
  const label=name.value.trim()||placeholder.value
  if(saved.value.some(v=>v.name===label)){
    error.value='已有同名机位，请换个名字。'
    return
  }
  update([{...props.pose,name:label},...saved.value])
}
</script>

<template>
  <div class="ir-options">
    <button @click="emit('back')">‹ 阅读设置</button>
    <span>江湾 · 机位</span>
  </div>
  <div class="ir-options ir-precision" role="group" aria-label="推荐机位">
    <button v-for="v in viewpoints" :key="v.name" @click="emit('visit',v)">{{ v.name }}</button>
  </div>
  <form v-if="pose" @submit.prevent="save">
    <label for="ir-lens">垂直视角 <output>{{ angle }}°</output></label>
    <GlassRange>
      <input id="ir-lens" v-model.number="angle" type="range" min="15" max="90"
        :style="{ '--ir-fill': (angle-15)/75*100+'%' }" @input="emit('lens',($event.target as HTMLInputElement).valueAsNumber)" />
    </GlassRange>
    <div class="ir-options ir-save-view">
      <input v-model="name" type="text" aria-label="机位名称" :placeholder="placeholder" maxlength="24" @input="error=''" />
      <button type="submit">保存当前机位</button>
    </div>
  </form>
  <small v-else>选择机位进入自由世界，调整视角后可保存到本机。</small>
  <small v-if="error" role="alert">{{ error }}</small>
  <div v-for="(v,i) in saved" :key="v.name" class="ir-options ir-saved-view">
    <button :title="v.name" @click="emit('visit',v)">{{ v.name }}</button>
    <template v-if="remove===i">
      <button @click="remove=-1">取消</button>
      <button @click="update(saved.filter((_,j)=>j!==i))">确认删除</button>
    </template>
    <template v-else>
      <small>{{ Math.round(v.fov) }}°</small>
      <button :aria-label="'删除机位 '+v.name" @click="remove=i">删除</button>
    </template>
  </div>
</template>

<style scoped>
.ir-save-view { margin:4px 0 10px; }
.ir-save-view input { flex:1; min-width:0; }
.ir-save-view button { background:#ffe1ad22; }
.ir-saved-view { border-top:1px solid #fff2; }
.ir-saved-view button:first-child { min-width:0; flex:1; text-align:left; overflow:hidden; text-overflow:ellipsis; }
.ir-saved-view button:last-child { color:#ffd2b9; font-size:14px; }
</style>
