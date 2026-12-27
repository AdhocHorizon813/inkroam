import * as T from 'three'
import type { Pose } from './viewpoints'
import { bayFar, eyeY, floorY, surveyScale, unitsPerMetre } from './survey'

// The flight camera borrows the renderer, never the reading position.
export function fly(canvas:HTMLCanvasElement,camera:T.PerspectiveCamera,blocked:()=>boolean,fromHarbour=false){
  const life=new AbortController()
  const options={signal:life.signal}
  const keys=new Set<string>()
  const held=new Map<number,string>()
  const motion=new T.Vector3()
  const direction=new T.Vector3()
  let look:{id:number;x:number;y:number}|undefined
  let yaw=0,pitch=-.04,dolly=0,changed=true
  if(fromHarbour){
    const angles=new T.Euler().setFromQuaternion(camera.quaternion,'YXZ')
    yaw=angles.y
    pitch=angles.x
  }else{
    camera.position.set(0,eyeY,5.7)
    camera.fov=56
  }
  camera.up.set(0,1,0)
  camera.near=.045
  camera.far=bayFar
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
    snapshot():Pose{
      const {x,y,z}=camera.position
      return {x,y,z,yaw,pitch:T.MathUtils.clamp(pitch,-1.54,1.54),fov:camera.fov}
    },
    restore(pose:Pose){
      clear()
      camera.position.set(pose.x,pose.y,pose.z)
      yaw=pose.yaw
      pitch=pose.pitch
      camera.fov=pose.fov
      camera.updateProjectionMatrix()
      changed=true
    },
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
      const inside=Math.abs(pos.x)<20 && pos.z>=-6.5 && pos.z<=45 && pos.y>floorY && pos.y<10.5
      const boost=active('ShiftLeft') || active('ShiftRight')
      const speed=inside ? unitsPerMetre*(boost?6:1.8) : surveyScale*(boost?30:4)
      const travel=dolly*(1-Math.exp(-12*dt))
      dolly=Math.abs(dolly-travel)<.001?0:dolly-travel
      direction.set(0,0,-1).applyQuaternion(camera.quaternion)
      motion.set(active('KeyD')-active('KeyA'),0,0).applyQuaternion(camera.quaternion)
      motion.addScaledVector(direction,active('KeyW')-active('KeyS'))
      motion.y+=active('KeyE')-active('KeyQ')
      pos.addScaledVector(motion.normalize(),speed*dt).addScaledVector(direction,travel)
      // Keep the harbour in the frustum even when looking back from the hills.
      const far=Math.ceil(pos.length()/200)*200+bayFar
      if(camera.far!==far){
        camera.far=far
        camera.updateProjectionMatrix()
      }
      camera.updateMatrixWorld()
      changed=false
      return true
    },
    destroy(){clear();life.abort()},
  }
}
