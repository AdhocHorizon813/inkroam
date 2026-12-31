<script setup lang="ts">
import GlassRange from '../GlassRange.vue'
import { shadowSizes, shadowDistances, type ShadowSize } from './bay/conditions'

const props=defineProps<{ size:ShadowSize; limit:number; distance?:number }>()
const emit=defineEmits<{ select:[size:ShadowSize]; range:[metres:number] }>()
const metres=ref(props.distance)
watch(()=>props.distance,value=>{metres.value=value})
const maxK=computed(()=>Math.min(shadowSizes.length-1,Math.floor(props.limit/1024)))
const current=computed(()=>Math.min(maxK.value,props.size/1024))
const draft=ref(current.value)
watch(current,value=>{draft.value=value})
const label=computed(()=>draft.value ? draft.value+'K' : '自动')
</script>

<template>
  <div class="ir-shadow-quality">
    <label for="ir-shadow-size">阴影质量 <output for="ir-shadow-size">{{ label }}</output></label>
    <GlassRange>
      <input id="ir-shadow-size" v-model.number="draft" type="range" min="0" :max="maxK" step="1"
        aria-label="阴影质量" :aria-valuetext="label" :style="{ '--ir-fill': draft/Math.max(1,maxK)*100+'%' }"
        @change="emit('select',draft*1024)" @pointercancel="draft=current">
    </GlassRange>
    <div class="ir-options" aria-hidden="true"><span>自动</span><span>{{ maxK }}K</span></div>
    <small v-if="size>limit && draft===current">当前设备最高支持 {{ maxK }}K，已自动降档。</small>
    <small v-else-if="draft>=8">高分辨率阴影占用较多显存，卡顿时建议降低档位。</small>
    <template v-if="metres!=null">
      <label class="distance" for="ir-shadow-distance">近景精细阴影半径 <output>{{ metres }} 米</output></label>
      <GlassRange>
        <input id="ir-shadow-distance" v-model.number="metres" type="range" :min="shadowDistances[0]"
          :max="shadowDistances.at(-1)" step="10" :aria-valuetext="metres+' 米'"
          :style="{ '--ir-fill': shadowDistances.indexOf(metres)/(shadowDistances.length-1)*100+'%' }"
          @change="emit('range',metres)" @pointercancel="metres=distance">
      </GlassRange>
      <small>江湾室外分层绘制阴影。拉远距离保留近处精度，增加显存和绘制开销。</small>
    </template>
  </div>
</template>

<style scoped>
.ir-shadow-quality { border-top:1px solid #fff2; padding:12px 0 9px; font-size:14px; }
.ir-shadow-quality output { color:#ffe1ad; font-variant-numeric:tabular-nums; }
.distance {margin-top:12px}
.ir-shadow-quality .glass-range { margin:5px 0 0; }
.ir-shadow-quality .ir-options { font-size:12px; opacity:.72; }
.ir-shadow-quality small { display:block; margin-top:6px; line-height:1.5; opacity:.8; }
</style>
