import * as T from 'three'
import { bankZ, nearZ, shoreline, waterLevel } from './survey'

// The flight camera borrows the renderer, never the reading position.
export function fly(canvas:HTMLCanvasElement,camera:T.PerspectiveCamera,blocked:()=>boolean){
  const life=new AbortController()
  const options={signal:life.signal}
  const keys=new Set<string>()
  const held=new Map<number,string>()
  const motion=new T.Vector3()
  const direction=new T.Vector3()
  let look:{id:number;x:number;y:number}|undefined
  let yaw=0,pitch=-.04,dolly=0,changed=true
  camera.position.set(0,2.5,5.7)
  camera.up.set(0,1,0)
  camera.near=.045
  camera.far=1080
  camera.fov=56
  camera.updateProjectionMatrix()

  function clear(){
    keys.clear()
    held.clear()
    look=undefined
    dolly=0
  }
  const controls=['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight',
    'ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
  document.addEventListener('keydown',e=>{
    if(!controls.includes(e.code) || e.ctrlKey || e.altKey || e.metaKey || blocked() || e.target instanceof HTMLInputElement)return
    e.preventDefault()
    keys.add(e.code)
  },{...options,capture:true})
  document.addEventListener('keyup',e=>keys.delete(e.code),{...options,capture:true})
  window.addEventListener('blur',clear,options)
  document.addEventListener('visibilitychange',clear,options)
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0 || blocked() || look)return
    canvas.setPointerCapture(e.pointerId)
    look={id:e.pointerId,x:e.clientX,y:e.clientY}
  },options)
  canvas.addEventListener('pointermove',e=>{
    if(look?.id!==e.pointerId)return
    const gain=2.8/Math.max(320,Math.min(canvas.clientHeight,canvas.clientWidth))
    yaw-=(e.clientX-look.x)*gain
    pitch-=(e.clientY-look.y)*gain
    look.x=e.clientX
    look.y=e.clientY
    changed=true
  },options)
  canvas.addEventListener('lostpointercapture',e=>{
    if(look?.id===e.pointerId)look=undefined
  },options)
  canvas.addEventListener('wheel',e=>{
    if(blocked() || e.ctrlKey)return
    e.preventDefault()
    dolly=T.MathUtils.clamp(dolly-e.deltaY*(e.deltaMode===0?.015:.4),-12,12)
  },{...options,passive:false})

  function active(code:string){
    if(keys.has(code))return 1
    for(const button of held.values())if(button===code)return 1
    return 0
  }
  return {
    hold(e:PointerEvent,code:string){
      if(e.type==='pointerdown'){
        if(blocked())return
        const button=e.currentTarget as HTMLElement
        button.setPointerCapture(e.pointerId)
        held.set(e.pointerId,code)
      }else held.delete(e.pointerId)
    },
    update(dt:number){
      if(blocked())clear()
      if(!changed && !keys.size && !held.size && !dolly)return false
      yaw+=(active('ArrowLeft')-active('ArrowRight'))*dt*1.7
      pitch+=(active('ArrowUp')-active('ArrowDown'))*dt*1.3
      pitch=T.MathUtils.clamp(pitch,-1.54,1.54)
      camera.rotation.set(pitch,yaw,0,'YXZ')
      const pos=camera.position
      const inside=pos.z>=-6.5
      const speed=(inside?5:13)*(active('ShiftLeft') || active('ShiftRight')?3:1)
      const travel=dolly*(1-Math.exp(-12*dt))
      dolly=Math.abs(dolly-travel)<.001?0:dolly-travel
      direction.set(0,0,-1).applyQuaternion(camera.quaternion)
      motion.set(active('KeyD')-active('KeyA'),0,0).applyQuaternion(camera.quaternion)
      motion.addScaledVector(direction,active('KeyW')-active('KeyS'))
      motion.y+=active('KeyE')-active('KeyQ')
      pos.addScaledVector(motion.normalize(),speed*dt).addScaledVector(direction,travel)
      // Cross through the glazing only. A return from above the roof must
      // not snap the eye into the room or through the floor.
      if(pos.z>=-6.5){
        if(!inside && (Math.abs(pos.x)>19.7 || pos.y< -1.25 || pos.y>10.4))pos.z=-6.8
        else {
          pos.x=T.MathUtils.clamp(pos.x,-19.7,19.7)
          pos.y=T.MathUtils.clamp(pos.y,-1.25,10.4)
        }
      }
      pos.x=T.MathUtils.clamp(pos.x,-86,86)
      const onLand=pos.z>=nearZ-.2 || pos.z<=shoreline(pos.x)+.2
      pos.y=T.MathUtils.clamp(pos.y,waterLevel+(onLand?1.35:.4),46)
      pos.z=T.MathUtils.clamp(pos.z,bankZ-92,44.8)
      camera.updateMatrixWorld()
      changed=false
      return true
    },
    destroy(){clear();life.abort()},
  }
}
