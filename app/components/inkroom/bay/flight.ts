import * as T from 'three'
import { landingView, type Pose } from './viewpoints'
import { studyFloor, type WalkFloor } from './ground'
import { bayFar, eyeY, floorY, surveyScale, unitsPerMetre } from './survey'

// The flight camera borrows the renderer, never the reading position.
export function fly(canvas:HTMLCanvasElement,camera:T.PerspectiveCamera,blocked:()=>boolean,fromHarbour:boolean,outdoors:WalkFloor){
  const life=new AbortController()
  const options={signal:life.signal}
  const keys=new Set<string>()
  const held=new Map<number,string>()
  const motion=new T.Vector3()
  const direction=new T.Vector3()
  let look:{id:number;x:number;y:number}|undefined
  let yaw=0,pitch=-.04,dolly=0,changed=true
  let floor:WalkFloor|undefined
  let ground=0,velocity=0,grounded=false
  const eyeHeight=eyeY-floorY
  const pos=camera.position
  function insideStudy(){
    return Math.abs(pos.x)<21 && pos.z>=-6.5 && pos.z<=45.5 && pos.y>=floorY && pos.y<10.7
  }
  function land(){
    floor=insideStudy()?studyFloor:outdoors
    ground=floor(pos.x,pos.z,pos.y)
    if(floor===studyFloor && !Number.isFinite(ground)){
      pos.set(0,eyeY,5.7)
      ground=floorY
    }else if(!Number.isFinite(ground) || ground>pos.y){
      // There is no walkable surface over open water or inside a building.
      const view=landingView(pos.x,pos.z)
      pos.copy(view)
      yaw=view.yaw
      pitch=view.pitch
      ground=outdoors(pos.x,pos.z,pos.y)
    }
    pos.y=ground+eyeHeight
    grounded=true
    velocity=0
  }
  function jump(){
    if(!floor || !grounded)return
    velocity=4.2*unitsPerMetre
    grounded=false
    changed=true
  }
  function walk(dt:number,boost:number){
    // Horizontal travel never changes with the viewing pitch.
    motion.set(active('KeyD')-active('KeyA'),0,active('KeyS')-(active('KeyW') || active('Run'))).normalize()
    motion.applyAxisAngle(camera.up,yaw)
    const count=Math.max(1,Math.ceil(dt*60)),step=dt/count
    motion.multiplyScalar(step*unitsPerMetre*(boost?5.6:1.7))
    function move(x:number,z:number){
      const y=floor!(x,z,pos.y)
      const rise=y+eyeHeight-pos.y
      if(!Number.isFinite(y) || rise>(grounded?.36:0)*unitsPerMetre+1e-6)return
      pos.x=x
      pos.z=z
      ground=y
      if(grounded && rise>=-.36*unitsPerMetre)pos.y=y+eyeHeight
      else grounded=false
    }
    for(let i=0;i<count;i++){
      // Resolve axes separately to slide along walls.
      if(motion.x)move(pos.x+motion.x,pos.z)
      if(motion.z)move(pos.x,pos.z+motion.z)
      if(grounded)continue
      const gravity=9.81*unitsPerMetre
      pos.y+=step*(velocity-.5*gravity*step)
      velocity-=gravity*step
      if(pos.y<=ground+eyeHeight && velocity<=0){
        pos.y=ground+eyeHeight
        grounded=true
        velocity=0
      }
    }
  }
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
    if(e.ctrlKey || e.altKey || e.metaKey || blocked() || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)return
    if(floor && e.code==='Space' && !(e.target instanceof HTMLButtonElement)){
      e.preventDefault()
      if(!e.repeat)jump()
      return
    }
    if(!controls.includes(e.code))return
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
    if(blocked() || e.ctrlKey || floor)return
    e.preventDefault()
    dolly=T.MathUtils.clamp(dolly-e.deltaY*(e.deltaMode===0?.015:.4),-12,12)
  },{...options,passive:false})

  function active(code:string){
    if(keys.has(code))return 1
    for(const button of held.values())if(button===code)return 1
    return 0
  }
  return {
    walking(enabled:boolean){
      clear()
      if(enabled)land()
      else floor=undefined
      changed=true
    },
    snapshot():Pose{
      const {x,y,z}=camera.position
      return {x,y,z,yaw,pitch:T.MathUtils.clamp(pitch,-1.54,1.54),fov:camera.fov}
    },
    restore(pose:Pose){
      clear()
      camera.position.set(pose.x,pose.y,pose.z)
      yaw=pose.yaw
      pitch=pose.pitch
      if(floor)land()
      camera.fov=pose.fov
      camera.updateProjectionMatrix()
      changed=true
    },
    hold(e:PointerEvent,code:string){
      if(e.type==='pointerdown'){
        if(blocked())return
        const button=e.currentTarget as HTMLElement
        button.setPointerCapture(e.pointerId)
        if(code==='Space'){jump();return}
        held.set(e.pointerId,code)
      }else held.delete(e.pointerId)
    },
    update(dt:number){
      if(blocked())clear()
      if(!changed && !keys.size && !held.size && !dolly && (!floor || grounded))return false
      yaw+=(active('ArrowLeft')-active('ArrowRight'))*dt*1.7
      pitch+=(active('ArrowUp')-active('ArrowDown'))*dt*1.3
      pitch=T.MathUtils.clamp(pitch,-1.54,1.54)
      camera.rotation.set(pitch,yaw,0,'YXZ')
      const boost=active('ShiftLeft') || active('ShiftRight') || active('Run')
      if(floor)walk(dt,boost)
      else{
        const speed=insideStudy() ? unitsPerMetre*(boost?6:1.8) : surveyScale*(boost?30:4)
        const travel=dolly*(1-Math.exp(-12*dt))
        dolly=Math.abs(dolly-travel)<.001?0:dolly-travel
        direction.set(0,0,-1).applyQuaternion(camera.quaternion)
        motion.set(active('KeyD')-active('KeyA'),0,0).applyQuaternion(camera.quaternion)
        motion.addScaledVector(direction,active('KeyW')-active('KeyS'))
        motion.y+=active('KeyE')-active('KeyQ')
        pos.addScaledVector(motion.normalize(),speed*dt).addScaledVector(direction,travel)
      }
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
