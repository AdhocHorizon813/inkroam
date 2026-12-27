import * as T from 'three'
import { random } from '../landscape'

// Priority-Flood (Barnes, Lehman & Mulla, https://arxiv.org/abs/1511.04463).
// Flood *up* from drains to find the lowest spill level at each sample.
// The grid wraps in both axes, so a puddle crossing a tile edge stays whole.
// Integer elevations permit a queue per level instead of a binary heap.
export function retention(height:Uint8Array,size:number,drains:number[]){
  const heads=new Int32Array(256).fill(-1)
  const next=new Int32Array(height.length).fill(-2)
  const depth=new Uint8Array(height.length)
  function visit(i:number,level:number){
    if(next[i]!==-2)return
    const spill=Math.max(level,height[i]!)
    depth[i]=spill-height[i]!
    next[i]=heads[spill]!
    heads[spill]=i
  }
  for(const i of drains)visit(i,0)
  for(let level=0;level<256;level++){
    while(heads[level]!==-1){
      const i=heads[level]!
      heads[level]=next[i]!
      const x=i%size
      const left=x===0?size-1:-1,right=x===size-1?1-size:1
      const up=i<size?height.length-size:-size
      const down=i>=height.length-size?size-height.length:size
      visit(i+left,level);visit(i+right,level)
      visit(i+up,level);visit(i+down,level)
      visit(i+up+left,level);visit(i+up+right,level)
      visit(i+down+left,level);visit(i+down+right,level)
    }
  }
  return depth
}

const size=512
// A 40 m patch with sub-decimetre samples. Combine shallow subsidence,
// smaller depressions and broken edges before computing drainage.
export function catchments(){
  const rng=random(27196)
  const relief=new Float32Array(size*size)
  const fade=(t:number)=>t*t*(3-2*t)
  for(const [count,amplitude] of [[9,55],[21,41],[49,24],[103,11],[218,6]] as const){
    const lattice=Float32Array.from({length:count*count},()=>amplitude*(2*rng()-1))
    for(let y=0;y<size;y++){
      const v=(y+.5)*count/size,iy=Math.floor(v),fy=fade(v-iy)
      const row=iy*count,bottom=((iy+1)%count)*count
      for(let x=0;x<size;x++){
        const u=(x+.5)*count/size,ix=Math.floor(u),fx=fade(u-ix),right=(ix+1)%count
        const a=lattice[row+ix]!*(1-fx)+lattice[row+right]!*fx
        const b=lattice[bottom+ix]!*(1-fx)+lattice[bottom+right]!*fx
        const i=y*size+x
        relief[i]=relief[i]!+a*(1-fy)+b*fy
      }
    }
  }
  const height=new Uint8Array(relief.length)
  for(let i=0;i<height.length;i++){
    height[i]=Math.min(255,Math.max(0,Math.round(128+relief[i]!)))
  }
  // Scattered outlets model small local drains, not a city-wide flood plane.
  const drains=Array.from({length:35},()=>Math.floor(rng()*height.length))
  return retention(height,size,drains)
}

let cached:Uint8Array<ArrayBuffer>|undefined
// Sample the same repeating relief as the paving shader at the point of
// impact. Keep a small margin at shallow edges and around tile joints.
export function pooledAt(x:number,z:number,asphalt:boolean,wet:number){
  if(wet<=.04 || !cached)return false
  const u=(asphalt?x*.84/40+.37:x/40)*size-.5
  const v=(asphalt?z*1.31/40+.37:z/40)*size-.5
  const i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j
  const a=(j&(size-1))*size,b=((j+1)&(size-1))*size
  const l=i&(size-1),r=(i+1)&(size-1)
  const depth=(cached[a+l]!*(1-fx)+cached[a+r]!*fx)*(1-fy)
    +(cached[b+l]!*(1-fx)+cached[b+r]!*fx)*fy
  return depth>6+72*(1-wet)**2
}

export function puddleMap(){
  const map=new T.DataTexture(cached??=catchments(),size,size,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
