import * as T from 'three'
import { H, W, Z, makeBook } from './book'
import type { Edition } from './pages'
import { printSpread, turnPrint } from './print'
import { room } from './room'
import { conditions, shadowResolution, type Conditions } from './bay/conditions'
import { furnishings, type Decor } from './decor'
import { shelfDistance, shelfLayout, shelfOrigin, type ShelfEntry } from './bay/catalogue'
import { bayFar, eyeY, eyeZ, surveyScale, unitsPerMetre, waterLevel } from './bay/survey'
import type { fly } from './bay/flight'
import type { Pose } from './bay/viewpoints'
import type { SettingSource } from './settings'

export type CameraView = 'harbour' | 'room' | 'desk' | 'read'
type Callbacks = {
  clock: (stamp:number) => void
  changed: (page:number, single:boolean) => void
  preview: (index:number | null) => void
  busy: (value:boolean) => void
  turn: () => void
  failed: () => void
  recovering: (value:boolean) => void
  blocked: () => boolean
}

const ease=(x:number)=>x*x*(3-2*x)
const clamp=(x:number)=>T.MathUtils.clamp(x,0,1)
const spread=(page:number)=>page-page%2

function disposeRoom(root:T.Group) {
  root.removeFromParent()
  const materials=new Set<T.Material>()
  const geometry=new Set<T.BufferGeometry>()
  const textures=new Set<T.Texture>()
  root.traverse(obj=>{
    obj.userData.disposeRoom?.()
    if(obj instanceof T.Mesh || obj instanceof T.Points) {
      geometry.add(obj.geometry)
      materials.add(obj.material)
      if(obj.material.map) textures.add(obj.material.map)
      if(obj instanceof T.InstancedMesh) obj.dispose()
    } else if(obj instanceof T.Sprite) {
      materials.add(obj.material)
      if(obj.material.map) textures.add(obj.material.map)
    } else if(obj instanceof T.DirectionalLight || obj instanceof T.SpotLight) obj.shadow.dispose()
  })
  for(const resource of [...geometry,...materials,...textures]) resource.dispose()
}

function buildRoom(source:SettingSource) {
  const group=new T.Group()
  try {
    if(source.id==='bay') return { ...source.module.hall(group,source.shore), fly:source.module.fly, group, id:source.id }
    if(source.id==='train')return {...room(group,undefined,source.module),group,id:source.id}
    return { ...room(group,source.id==='city' ? source.module : undefined), group, id:source.id }
  } catch(error) { disposeRoom(group); throw error }
}

export function createScene(canvas:HTMLCanvasElement, overlay:HTMLElement, cb:Callbacks, source:SettingSource) {
  const renderer=new T.WebGLRenderer({ canvas, antialias:true, logarithmicDepthBuffer:true, powerPreference:'low-power' })
  const gl=renderer.getContext()
  const shadowLimit=Math.min(16384,renderer.capabilities.maxTextureSize,
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  const scene=new T.Scene()
  scene.background=new T.Color(0x463126)
  const camera=new T.PerspectiveCamera(45,1,.03,70)
  camera.up.set(0,0,-1)
  const ray=new T.Raycaster()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let env=buildRoom(source)
  let minutes=990
  let worldDay=''
  let weather=conditions()
  let decor=furnishings()
  let weatherStamp=-Infinity
  scene.add(env.group)
  let book: ReturnType<typeof makeBook> | undefined
  let edition:Edition | undefined
  let page=0, w=1, h=1, single=false, quality=1
  function applyShadows(room:ReturnType<typeof buildRoom>){
    room.shadows(shadowResolution(weather.shadowSize,quality,room.id==='bay',shadowLimit))
    renderer.shadowMap.needsUpdate=true
  }
  let drawer:HTMLElement|undefined
  let readingWidth=1,readingHeight=1
  let framing=false
  let readingExtentX=0
  let view:CameraView='room'
  let browsing=false
  let flight:ReturnType<typeof fly>|undefined
  let frame=0, disposed=false, busy=false, dirty=true, lost=false
  let recoveryTimer=0
  let elapsed=0, last=0, duration=0, started=0, read=0, fromRead=0
  const target=new T.Vector3(), fromTarget=new T.Vector3(), fromEye=new T.Vector3()
  let fromFov=45
  let looking=false, yaw=0, pitch=0, fromYaw=0, fromPitch=0
  let panStart:{id:number; x:number; y:number; yaw:number; pitch:number} | undefined
  const baseRotation=new T.Quaternion()
  function orient(){
    camera.quaternion.copy(baseRotation)
    camera.rotateY(yaw)
    camera.rotateX(pitch)
    camera.updateMatrixWorld()
  }
  function recenter(){
    panStart=undefined
    if(reduced.matches) yaw=pitch=0
  }
  let motion: ((stamp:number)=>void) | null=null
  let generation=0
  function lock(value:boolean) { busy=value; cb.busy(value) }
  let beginTurn:(()=>void) | undefined
  let printTurn:ReturnType<typeof turnPrint> | undefined
  function hide() {
    printTurn=undefined
    overlay.replaceChildren()
    book?.view(read,false)
  }
  function show() {
    if(disposed || browsing || flight || !book || !edition || view!=='read' || (duration && !framing) || drag || motion) return
    const n=spread(page)
    // A sliver of the facing leaf can still be visible beside the scratchpad.
    const leaves=printSpread(overlay,camera,book,edition,w,h,[n,n+1])
    leaves.forEach((leaf,i)=>{if(leaf)leaf.node.inert=single && n+i!==page})
  }
  function bend(t:number,index:number) {
    // Keep the resting spread intact while textures load or a finger is
    // held still. Change the DOM and the mesh together on the first lift.
    if(beginTurn){
      if(t===0) return
      beginTurn()
      beginTurn=undefined
    }
    book!.shape(t)
    printTurn?.(t)
    cb.preview(t>=.5 ? index : null)
    renderer.shadowMap.needsUpdate=true
  }

  // Camera coordinates derive from paper size. In reading view the text plane
  // is parallel to the screen, so its four projected corners define the DOM.
  function pose(t:number) {
    const ratio=w/h
    const narrow=env.id==='city' ? T.MathUtils.smoothstep(1.55-ratio,0,1.12) : 0
    let fov=view==='room'?46+11*narrow:view==='desk'?40:31
    const k=Math.tan(fov*Math.PI/360)
    const scale=env.id==='bay' ? .28*unitsPerMetre/W : 1
    book?.book.scale.setScalar(scale)
    const x=single?(page%2?1:-1)*W/2:0
    // Frame the visible page beside the drawer without reallocating the
    // WebGL buffer or stretching the typeset overlay on every frame.
    const marginY=Math.max(.53,1-(drawer ? 38 : 128)/readingHeight)
    const unitsPerPixel=Math.max(H/(readingHeight*marginY),(single?W:W*2)/(readingWidth*.946))
    const distance=unitsPerPixel*h/(2*k)
    const eye=view==='read'?new T.Vector3(x*scale,(.17+distance)*scale,Z)
      :view==='desk'?new T.Vector3(0,3.54,3.42).multiplyScalar(Math.max(1,1.72/ratio))
      :new T.Vector3(-.1,2.28,5.18+Math.max(0,1.1-ratio)*2.85)
    const look=view==='read'?new T.Vector3(x*scale,.15*scale,Z)
      :view==='desk'?new T.Vector3(0,.12,.39)
      :new T.Vector3(-.1,1.015,-.72)
    if(view==='read' && drawer){
      const offset=new T.Vector3(w-readingWidth,0,h-readingHeight).multiplyScalar(.5*unitsPerPixel*scale)
      eye.add(offset);look.add(offset)
    }
    // Fit both single-page stops in one shadow map throughout a lateral pan.
    readingExtentX=Math.abs(eye.x-x*scale)+Math.abs(x*scale)
    if(env.id==='city' && view==='room') {
      eye.set(-2.08-narrow*1.13,2.14+narrow*.23,6.55+narrow*.85)
      look.set(-.79-narrow*1.34,.87-narrow*.15,-.7)
    }
    if(env.id==='train' && view==='room'){
      eye.set(0,2.16,5.08+Math.max(0,1.2-ratio)*2)
      look.set(0,1.36,-.72)
    }
    if(env.id==='bay' && view==='room') {
      const portrait=T.MathUtils.smoothstep(1.48-ratio,0,1.08)
      const depth=eyeZ-portrait*26
      const framedHeight=T.MathUtils.clamp(47/ratio,23.35,28)-portrait*12
      fov=2*Math.atan(framedHeight/(2*(depth+6.5)))*180/Math.PI
      eye.set(0,eyeY,depth)
      look.set(0,eyeY-portrait*.78,0)
    }
    if(env.id==='bay' && view==='harbour') {
      // Frame the wheel and the eastern tower from 13 m above the channel.
      // The exterior survey is scaled around the study's original eye.
      const origin=new T.Vector3(0,eyeY,eyeZ)
      const halfHeight=T.MathUtils.clamp(.54/ratio,.345,.72)
      fov=2*Math.atan(halfHeight)*180/Math.PI
      eye.set(22,waterLevel+1.3,-51).sub(origin).multiplyScalar(surveyScale).add(origin)
      look.set(16,waterLevel+1.3+120*halfHeight*.19,-171).sub(origin).multiplyScalar(surveyScale).add(origin)
    }
    if(browsing){
      look.copy(shelfOrigin)
      eye.copy(look);eye.x+=shelfDistance
      fov=2*Math.atan(shelfLayout(w,h).span/(2*shelfDistance))*180/Math.PI
    }
    camera.far=env.id==='bay'?bayFar:env.id==='train'?170:env.id==='city'?86:45
    // A long dolly needs more time close to the desk, where parallax is strongest.
    if(env.id==='bay' && (fromEye.z>8 || eye.z>8)) {
      const a=fromEye.z+2, b=eye.z+2
      if(t>0 && t<1 && a>0 && b>0 && Math.abs(a-b)>.01) t=(a*Math.pow(b/a,t)-a)/(b-a)
    }
    target.lerpVectors(fromTarget,look,t)
    camera.position.lerpVectors(fromEye,eye,t)
    camera.near=env.id==='bay' ? .03+.69*T.MathUtils.smoothstep(camera.position.z,4,12) : .03
    camera.fov=T.MathUtils.lerp(fromFov,fov,t)
    // Keep the horizon level with an off-axis eye. Ease back to the
    // overhead orientation as the camera approaches the book's normal.
    camera.up.set(env.id==='city' ? (target.x-camera.position.x)/Math.max(1,camera.position.z-target.z) : 0,env.id==='bay'?1:0,view==='harbour'?0:-1)
    if(env.id==='bay')camera.up.z*=1-T.MathUtils.smoothstep(Math.abs(camera.position.x),0,15)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    baseRotation.copy(camera.quaternion)
    if(duration){yaw=fromYaw*(1-t);pitch=fromPitch*(1-t)}
    orient()
    read=T.MathUtils.lerp(fromRead,!browsing && view==='read'?1:0,t)
    if(framing)show()
    else {
      book?.view(read,false)
      renderer.shadowMap.needsUpdate=true
    }
  }
  function refresh(instant=false,slide=false) {
    framing=slide && read===1 && view==='read' && !!overlay.childElementCount
    if(!framing)hide()
    readingWidth=drawer && w>h ? Math.max(1,w-drawer.offsetWidth) : w
    readingHeight=drawer && w<=h ? Math.max(1,h-drawer.offsetHeight) : h
    single=view==='read' && (readingWidth/readingHeight<1.21 || readingWidth<752)
    cb.changed(page,single)
    fromTarget.copy(target); fromEye.copy(camera.position)
    fromRead=read; fromFov=camera.fov
    started=performance.now()
    duration=instant || reduced.matches?0:env.id==='bay' && (fromEye.z>8 || view==='room')?1550:680
    if(slide && duration)duration=360
    if(!duration) { pose(1);show() }
    else {fromYaw=yaw;fromPitch=pitch}
    dirty=true
  }
  function takeBook(){
    if(!book || env.id!=='bay' || !browsing)return
    const b=book
    const cover=env.library.take()
    env.row.visible=true
    browsing=false
    view='desk'
    refresh(true)
    if(!cover || reduced.matches){cover?.dispose();return}
    b.cover(cover)
    lock(true)
    const start=performance.now()
    const deskEye=camera.position.clone(),deskTarget=target.clone(),deskFov=camera.fov
    const shelfEye=new T.Vector3().copy(shelfOrigin)
    shelfEye.x+=shelfDistance
    const shelfFov=2*Math.atan(shelfLayout(w,h).span/(2*shelfDistance))*180/Math.PI
    const upright=new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2,.15,0,'YXZ'))
    const flat=new T.Quaternion()
    const landing=new T.Vector3(0,0,Z)
    const centre=new T.Vector3()
    motion=now=>{
      const time=(now-start)/1000
      const travel=ease(clamp(time/1.55))
      const lower=ease(clamp((time-1.12)/.82))
      const open=ease(clamp((time-1.91)/.8))
      camera.position.lerpVectors(shelfEye,deskEye,travel)
      camera.position.y+=1.4*Math.sin(travel*Math.PI)
      camera.position.z+=3*Math.sin(travel*Math.PI)
      target.lerpVectors(shelfOrigin,deskTarget,travel)
      camera.up.set(0,1,-travel)
      camera.lookAt(target)
      camera.fov=T.MathUtils.lerp(shelfFov,deskFov,travel)+12*Math.sin(travel*Math.PI)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const obj=b.book
      obj.quaternion.copy(camera.quaternion).multiply(upright).slerp(flat,lower)
      centre.set(W/2,.18,0).multiply(obj.scale).applyQuaternion(obj.quaternion)
      obj.position.set(0,.06-.27*travel,-1.88).applyMatrix4(camera.matrixWorld).sub(centre).lerp(landing,lower)
      b.unfold(open)
      renderer.shadowMap.needsUpdate=true
      if(open===1){
        b.cover(null)
        motion=null
        refresh(true)
        lock(false)
      }
    }
    motion(start)
  }
  function freeWorld(enabled:boolean){
    if(disposed || env.id!=='bay' || busy || motion || drag)return false
    if(enabled && !flight){
      duration=0
      panStart=undefined
      hide()
      read=0
      book?.view(0,false)
      flight=env.fly(canvas,camera,cb.blocked,view==='harbour',env.walkFloor)
      dirty=true
      renderer.shadowMap.needsUpdate=true
    }else if(!enabled && flight){
      flight.destroy()
      flight=undefined
      refresh(true)
    }
    return true
  }
  function resize() {
    w=canvas.clientWidth;h=canvas.clientHeight
    if(!w || !h) return
    cancelDrag()
    panStart=undefined
    if(duration)yaw=pitch=0
    const base=Math.min(devicePixelRatio,[1,1.45,2][quality]!)
    const ratio=env.id==='bay' && quality>0
      ? Math.max(base,Math.min(quality===2?2:1.35,4608/Math.max(w,h))) : base
    renderer.setPixelRatio(ratio)
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    if(flight){
      camera.updateProjectionMatrix()
      dirty=true
    }else refresh(true)
  }
  function draw(){
    // Cover the visible desktop even on wide screens and beside the notes
    // drawer. Keep room for the raised sheet when a single page fills the view.
    const halfHeight=camera.position.y*Math.tan(camera.fov*Math.PI/360)
    const span=Math.max(env.id==='bay'?1.55:3,
      Math.hypot((read===1?readingExtentX:Math.abs(camera.position.x))+halfHeight*camera.aspect,
        Math.abs(camera.position.z-Z)+halfHeight)+.16)
    if(env.focusShadows(read,span,Z))renderer.shadowMap.needsUpdate=true
    if(book?.turning)env.turnShadows(renderRoom)
    else renderRoom()
  }
  function renderRoom(){
    if(env.id==='bay') env.render(renderer,scene,camera,read)
    else renderer.render(scene,camera)
  }
  function capture(){
    if(disposed || !book || busy || motion || drag || renderer.getContext().isContextLost())return
    // WebGL can discard the back buffer between frames. Read immediately
    // after drawing, without advancing the camera, time or animation.
    const printed=read===1 && overlay.childElementCount>0
    if(printed)book.view(read,false)
    try {
      draw()
      return new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
    } finally {
      if(printed){
        book.view(read,true)
        draw()
      }
    }
  }
  function tick(now:number) {
    if(disposed || lost) return
    frame=requestAnimationFrame(tick)
    cb.clock(now)
    // Changing cloud cover affects intensity, not shadow-map geometry.
    if(env.id==='bay' && now-weatherStamp>=(reduced.matches || read===1?1000:66)){
      weatherStamp=now
      const change=env.weatherStep(Date.now())
      if(change==='light')env.time(minutes)
      if(change && (reduced.matches || read===1))dirty=true
    }
    const dt=Math.min(100,now-last)/1000
    if(browsing && env.id==='bay' && env.library.step(reduced.matches?1:dt))dirty=true
    const resting=!motion && !duration && (!drag || !drag.ready || drag.drawn===drag.fraction)
    if(!dirty && resting && (!book || (!flight && (reduced.matches || view==='read')) || now-last<1000/[24,36,60][quality]! - 1)) return
    const flying=flight?.update(dt)
    if(flight && reduced.matches && !dirty && !flying)return
    elapsed+=Math.min(50,now-last)/1000
    last=now; dirty=false
    if(duration) {
      const t=clamp((now-started)/duration)
      pose(ease(t))
      if(t===1) {duration=0;framing=false;show()}
    }
    if(motion) motion(now)
    else if(drag?.ready && drag.drawn!==drag.fraction){
      drag.drawn=drag.fraction
      bend(drag.fraction,destination(drag.dir))
    }
    env.move(reduced.matches ? 0 : elapsed,read,weather.steam)
    draw()
  }
  function visibility() {
    if(document.hidden) cancelDrag()
    cancelAnimationFrame(frame)
    if(!document.hidden && !disposed && !lost){ dirty=true; frame=requestAnimationFrame(tick) }
  }
  const resizeObserver=new ResizeObserver(resize)
  const life=new AbortController()
  const options={signal:life.signal}

  async function setEdition(next:Edition, index:number, level:number) {
    const id=++generation
    lock(true)
    const ratio=Math.min([1,1.65,2.6][level]!,Math.max(1,1+level*.55,devicePixelRatio*Math.min(w/850,h/640)))
    const fresh=makeBook(scene,renderer,next,ratio)
    fresh.book.visible=false
    try {
      await fresh.prepare(spread(index))
      if(disposed || id!==generation) {fresh.destroy();return}
      hide()
      motion=null;drag=null;beginTurn=undefined
      book?.destroy()
      book=fresh;edition=next
      book.book.visible=true
      quality=level; env.quality(level)
      applyShadows(env)
      page=index;book.set(spread(page))
      resize()
      lock(false)
      warm()
    } catch(e) {fresh.destroy();throw e}
  }
  async function changeRoom(source:SettingSource) {
    if(disposed || flight || busy || drag || env.id===source.id) return false
    lock(true)
    let next: ReturnType<typeof buildRoom> | undefined
    try {
      while(duration && !disposed) await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
      if(disposed) return false
      next=buildRoom(source)
      next.quality(quality)
      applyShadows(next)
      const layers=[canvas,overlay]
      if(!reduced.matches) {
        await Promise.allSettled(layers.map(el=>el.animate([{opacity:1},{opacity:0}],{duration:170,easing:'ease-in'}).finished))
      }
      if(disposed) return false
      if(next.id==='bay'){
        next.conditions(weather)
        if(worldDay)next.calendar(worldDay,minutes)
      }
      next.decorate(decor)
      next.time(minutes)
      next.move(reduced.matches?0:elapsed,read,weather.steam)
      const previous=env
      yaw=pitch=0
      env=next
      if(env.id!=='bay' && view==='harbour') view='room'
      next=undefined
      scene.add(env.group)
      disposeRoom(previous.group)
      resize()
      if(!reduced.matches) {
        for(const el of layers) el.animate([{opacity:0},{opacity:1}],{duration:290,easing:'ease-out'})
      }
      return true
    } finally {
      if(next) disposeRoom(next.group)
      if(!disposed) lock(false)
    }
  }
  function warm() {
    if(!book || disposed) return
    const b=book, n=spread(page)
    void b.prepare(n+2).then(()=>{ if(book===b && spread(page)===n) return b.prepare(n-2) }).then(()=>{
      if (book===b && !busy) b.trim()
    }).catch(()=>{})
  }
  function finish(index:number) {
    const pan=single && page%2!==index%2
    // Moving across the same open spread only changes the camera. Keep
    // both typeset leaves mounted and leave the paper and shadows alone.
    if(book!.turning || spread(index)!==spread(page)){
      book!.set(spread(index))
      renderer.shadowMap.needsUpdate=true
    }
    page=index
    cb.preview(null)
    motion=null;drag=null;beginTurn=undefined;printTurn=undefined
    if(!pan && view==='read' && !duration){
      cb.changed(page,single)
      show()
      dirty=true
    } else refresh(!pan,pan)
    if(pan && duration){
      duration=270
      // A physical turn can finish in this very frame, before the next pose.
      show()
    }
    lock(false)
    warm()
  }
  async function jump(index:number, reference=false) {
    if(flight || !book || busy || !edition || index<0 || index>=edition.pages.length) return
    if(reference && spread(index)!==spread(page)) return turnTo(index)
    const b=book
    lock(true)
    try {
      await b.prepare(spread(index))
      if(b===book && !disposed) finish(index)
    } catch { if(!disposed) cb.failed() }
  }
  function destination(dir:number) { return single?page+dir:spread(page)+dir*2 }
  function can(dir:number) {
    const n=destination(dir)
    return !flight && !!book && !!edition && !busy && n>=0 && n<edition.pages.length
  }
  function settle(index:number, t:number, commit:boolean) {
    const start=performance.now()
    const distance=commit?1-t:t
    const ms=reduced.matches || distance<.001 ? 0 : Math.max(110,670*distance)
    if(commit) cb.turn()
    motion=now=>{
      const f=ms?clamp((now-start)/ms):1
      if (f===1) finish(commit?index:page)
      else bend(T.MathUtils.lerp(t,commit?1:0,ease(f)),index)
    }
  }
  type Drag={ start:number; id:number; x:number; dir:number; fraction:number; drawn?:number; width:number; ready:boolean; released?:boolean; edge:number }
  let drag:Drag|null=null
  async function flip(dir:number, pointer?:Drag) {
    if(!can(dir) || !book || duration) return
    const index=destination(dir)
    if(spread(index)===spread(page)) return jump(index)
    return turnTo(index,pointer)
  }
  async function turnTo(index:number, pointer?:Drag) {
    if(!book) return
    const dir=Math.sign(index-page)
    const b=book
    lock(true)
    try {
      await b.prepare(spread(index))
      if(disposed || b!==book) return
      beginTurn=()=>{
        const pages=b.open(spread(index),pointer?.edge ?? 1)
        if(view==='read' && edition) printTurn=turnPrint(overlay,camera,b,edition,w,h,pages,dir)
      }
      if(pointer) {
        pointer.ready=true
        if(pointer.released===undefined) return
      }
      settle(index,pointer?.fraction || 0,pointer?.released ?? true)
    } catch {if(!disposed) cb.failed()}
  }
  function down(e:PointerEvent) {
    if(browsing || flight || panStart || !book || busy || duration || cb.blocked() || e.button!==0 || !e.isPrimary) return
    const x=e.clientX/w,y=e.clientY/h
    ray.setFromCamera(new T.Vector2(2*x-1,1-2*y),camera)
    const hit=book.hit(ray)
    if(!hit && view!=='read') {
      if(looking){
        canvas.setPointerCapture(e.pointerId)
        panStart={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}
      }
      return
    }
    const dir=(single?e.clientX>readingWidth/2:hit?hit.point.x>0:x>.5)?1:-1
    if(!can(dir)) return
    canvas.setPointerCapture(e.pointerId)
    const d={start:e.timeStamp,id:e.pointerId,x:e.clientX,dir,fraction:0,width:readingWidth*(view==='room'?.32:.7),ready:false,edge:e.clientY>readingHeight/2?1:-1}
    if(single && spread(destination(dir))===spread(page)) {
      drag=d
      return
    }
    drag=d
    void flip(dir,d)
  }
  function move(e:PointerEvent) {
    if(panStart && e.pointerId===panStart.id){
      const scale=T.MathUtils.degToRad(camera.fov)/h
      const limit=view==='desk' ? .22 : env.id==='bay' ? .32 : .25
      yaw=T.MathUtils.clamp(panStart.yaw+(e.clientX-panStart.x)*scale,-limit,limit)
      pitch=T.MathUtils.clamp(panStart.pitch+(e.clientY-panStart.y)*scale,-.13,.13)
      orient()
      dirty=true
      return
    }
    if(!drag || e.pointerId!==drag.id) return
    drag.fraction=clamp(drag.dir*(drag.x-e.clientX)/drag.width)
  }
  function cancelDrag() {
    if(!drag) return
    const d=drag
    drag=null
    d.released=false
    if(d.ready) settle(destination(d.dir),d.fraction,false)
  }
  function release(e:PointerEvent) {
    if(panStart?.id===e.pointerId) panStart=undefined
    if(!drag || e.pointerId!==drag.id) return
    const d=drag
    drag=null
    const accepted=e.type==='pointerup' && (Math.abs(e.clientX-d.x)<6 || d.fraction>.28 || (d.fraction>.08 && e.timeStamp-d.start<210))
    d.released=accepted
    if(d.ready) settle(destination(d.dir),d.fraction,accepted)
    else if(!busy && accepted) void jump(destination(d.dir))
  }
  canvas.addEventListener('pointerdown',down,options)
  canvas.addEventListener('pointermove',move,options)
  canvas.addEventListener('pointerup',release,options)
  canvas.addEventListener('pointercancel',release,options)
  canvas.addEventListener('lostpointercapture',release,options)
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    if(disposed || lost)return
    lost=true
    cancelAnimationFrame(frame)
    cancelDrag()
    cb.recovering(true)
    recoveryTimer=window.setTimeout(()=>{if(lost && !disposed)cb.failed()},20000)
  },options)
  // Three registers its restore listener first. Keep the book, visible DOM,
  // notes and camera, but discard any assumptions about GPU-resident history.
  canvas.addEventListener('webglcontextrestored',()=>{
    if(disposed || !lost)return
    clearTimeout(recoveryTimer)
    lost=false
    try{
      if(env.id==='bay')env.invalidate()
      renderer.shadowMap.needsUpdate=true
      weatherStamp=-Infinity
      cb.recovering(false)
      visibility()
    }catch{cb.failed()}
  },options)
  document.addEventListener('visibilitychange',visibility,options)
  resizeObserver.observe(canvas)
  env.move(0,0,weather.steam);resize();visibility()
  return {
    setEdition,jump,flip,changeRoom,freeWorld,capture,shadowLimit,
    takeBook,
    notes(element?:HTMLElement){
      drawer=element
      if(view==='read' && !disposed)refresh(false,true)
    },
    reverse(value:boolean){
      if(env.id!=='bay' || !browsing)return false
      dirty=true
      return env.library.reverse(value)
    },
    inspect(yaw:number,pitch:number){
      if(env.id!=='bay' || !browsing)return false
      dirty=true
      return env.library.inspect(yaw,pitch)
    },
    hitsShelves(e:MouseEvent){
      if(env.id!=='bay' || view!=='room' || duration || busy || flight || browsing)return false
      ray.setFromCamera(new T.Vector2(2*e.clientX/w-1,1-2*e.clientY/h),camera)
      return !!ray.intersectObject(env.shelves,false).length
    },
    browse(enabled:boolean){
      if(env.id!=='bay' || flight || drag || motion || busy)return false
      browsing=enabled
      if(!enabled){
        env.library.reset()
        env.row.visible=true
      }
      yaw=pitch=0
      recenter()
      refresh(view==='harbour' || view==='read')
      return true
    },
    shelve(entries:ShelfEntry[]){
      if(!browsing || env.id!=='bay')return
      env.row.visible=!entries.length
      env.library.populate(entries,shelfLayout(w,h).pitch)
      renderer.shadowMap.needsUpdate=dirty=true
    },
    pick(index:number,preview:boolean){
      if(!browsing || env.id!=='bay')return
      if(preview)env.library.hover(index)
      else env.library.select(index)
      dirty=true
    },
    flyButton(e:PointerEvent,code:string){flight?.hold(e,code)},
    walking(enabled:boolean){
      flight?.walking(enabled)
      dirty=true
    },
    snapshot(){return flight?.snapshot()},
    flyTo(pose:Pose){
      if(!freeWorld(true))return false
      flight?.restore(pose)
      dirty=true
      return true
    },
    lookAround(enabled:boolean){
      looking=enabled
      if(!enabled && !flight && (yaw || pitch)){
        recenter()
        if(!duration) refresh()
      }
    },
    camera(v:CameraView,instant=false) {
      if(flight || drag || motion) return
      if(v==='harbour' && env.id!=='bay') v='room'
      // Cut across the window instead of dollying through the desk and the quay.
      if(view!==v && (v==='harbour' || view==='harbour')) instant=true
      recenter()
      if(instant) yaw=pitch=0
      view=v;refresh(instant)
    },
    decorate(value:Decor){
      decor=value
      env.decorate(value)
      renderer.shadowMap.needsUpdate=dirty=true
    },
    conditions(value:Conditions) {
      const resizeShadows=weather.shadowSize!==value.shadowSize
      weather={...value}
      if(resizeShadows)applyShadows(env)
      dirty=true
      if(env.id!=='bay')return
      env.conditions(weather,reduced.matches || read===1)
      env.time(minutes)
      renderer.shadowMap.needsUpdate=true
    },
    time(value:number,day:string) {
      worldDay=day
      if(env.id==='bay')env.calendar(day,value)
      minutes=value
      if(env.time(minutes)) renderer.shadowMap.needsUpdate=true
      dirty=true
    },
    destroy(){
      disposed=true;generation++
      clearTimeout(recoveryTimer)
      flight?.destroy()
      cancelAnimationFrame(frame);life.abort();resizeObserver.disconnect()
      book?.destroy();book=undefined;edition=undefined;overlay.replaceChildren()
      disposeRoom(env.group)
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
