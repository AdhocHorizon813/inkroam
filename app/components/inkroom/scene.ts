import * as T from 'three'
import { H, W, Z, makeBook } from './book'
import type { Edition } from './pages'
import { printSpread, turnPrint } from './print'
import { room } from './room'

export type CameraView = 'room' | 'desk' | 'read'
type Callbacks = {
  clock: (stamp:number) => void
  changed: (page:number, single:boolean) => void
  preview: (index:number | null) => void
  busy: (value:boolean) => void
  turn: () => void
  failed: () => void
  blocked: () => boolean
}

const ease=(x:number)=>x*x*(3-2*x)
const clamp=(x:number)=>T.MathUtils.clamp(x,0,1)
const spread=(page:number)=>page-page%2

export function createScene(canvas:HTMLCanvasElement, overlay:HTMLElement, cb:Callbacks) {
  const renderer=new T.WebGLRenderer({ canvas, antialias:true, powerPreference:'low-power' })
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  const scene=new T.Scene()
  scene.background=new T.Color(0x463126)
  const camera=new T.PerspectiveCamera(45,1,.03,70)
  camera.up.set(0,0,-1)
  const ray=new T.Raycaster()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const env=room(scene)
  let book: ReturnType<typeof makeBook> | undefined
  let edition:Edition | undefined
  let page=0, w=1, h=1, single=false, quality=1
  let view:CameraView='room'
  let frame=0, disposed=false, busy=false, dirty=true
  let elapsed=0, last=0, duration=0, started=0, read=0, fromRead=0
  const target=new T.Vector3(), fromTarget=new T.Vector3(), fromEye=new T.Vector3()
  let fromFov=45
  let motion: ((stamp:number)=>void) | null=null
  let generation=0
  function lock(value:boolean) { busy=value; cb.busy(value) }
  let printTurn:ReturnType<typeof turnPrint> | undefined
  function hide() {
    printTurn=undefined
    overlay.replaceChildren()
    book?.view(read,false)
  }
  function show() {
    if(disposed || !book || !edition || view!=='read' || duration || drag || motion) return
    const n=spread(page)
    printSpread(overlay,camera,book,edition,w,h,[0,1].map(i=>single && n+i!==page ? -1 : n+i))
  }
  function bend(t:number,index:number) {
    book!.shape(t)
    printTurn?.(t)
    cb.preview(t>=.5 ? index : null)
    renderer.shadowMap.needsUpdate=true
  }

  // Camera coordinates derive from paper size. In reading view the text plane
  // is parallel to the screen, so its four projected corners define the DOM.
  function pose(t:number) {
    const fov=view==='room'?46:view==='desk'?40:31
    const k=Math.tan(fov*Math.PI/360)
    const ratio=w/h
    const x=single?(page%2?1:-1)*W/2:0
    const marginY=Math.max(.53,1-128/h)
    const distance=Math.max(H/marginY,(single?W:W*2)/(ratio*.946))/(2*k)
    const eye=view==='read'?new T.Vector3(x,.17+distance,Z)
      :view==='desk'?new T.Vector3(0,2.72,2.85).multiplyScalar(Math.max(1,1.22/ratio))
      :new T.Vector3(-.1,2.28,5.18+Math.max(0,1.1-ratio)*2.85)
    const look=view==='read'?new T.Vector3(x,.15,Z)
      :view==='desk'?new T.Vector3(0,.12,.39)
      :new T.Vector3(-.1,1.015,-.72)
    target.lerpVectors(fromTarget,look,t)
    camera.position.lerpVectors(fromEye,eye,t)
    camera.fov=T.MathUtils.lerp(fromFov,fov,t)
    camera.lookAt(target)
    camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    read=T.MathUtils.lerp(fromRead,view==='read'?1:0,t)
    book?.view(read,false)
    renderer.shadowMap.needsUpdate=true
  }
  function refresh(instant=false) {
    hide()
    single=view==='read' && (w/h<1.21 || w<752)
    cb.changed(page,single)
    fromTarget.copy(target); fromEye.copy(camera.position)
    fromRead=read; fromFov=camera.fov
    started=performance.now()
    duration=instant || reduced.matches?0:680
    if(!duration) { pose(1);show() }
    dirty=true
  }
  function resize() {
    w=canvas.clientWidth;h=canvas.clientHeight
    if(!w || !h) return
    cancelDrag()
    renderer.setPixelRatio(Math.min(devicePixelRatio,[1,1.45,2][quality]!))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    refresh(true)
  }
  function tick(now:number) {
    if(disposed) return
    frame=requestAnimationFrame(tick)
    cb.clock(now)
    const resting=!motion && !duration && !drag
    if(!dirty && resting && (!book || reduced.matches || view==='read' || now-last<1000/[24,36,60][quality]! - 1)) return
    elapsed+=Math.min(50,now-last)/1000
    last=now; dirty=false
    if(duration) {
      const t=clamp((now-started)/duration)
      pose(ease(t))
      if(t===1) {duration=0;show()}
    }
    motion?.(now)
    env.move(reduced.matches ? 0 : elapsed,read)
    renderer.render(scene,camera)
  }
  function visibility() {
    if(document.hidden) cancelDrag()
    cancelAnimationFrame(frame)
    if(!document.hidden && !disposed){ dirty=true; frame=requestAnimationFrame(tick) }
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
      motion=null;drag=null
      book?.destroy()
      book=fresh;edition=next
      book.book.visible=true
      quality=level; env.quality(level)
      page=index;book.set(spread(page))
      resize()
      lock(false)
      warm()
    } catch(e) {fresh.destroy();throw e}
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
    page=index
    cb.preview(null)
    book!.set(spread(page))
    motion=null;drag=null
    refresh(!pan)
    if(pan && duration) duration=270
    lock(false)
    warm()
  }
  async function jump(index:number) {
    if(!book || busy || !edition || index<0 || index>=edition.pages.length) return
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
    return !!book && !!edition && !busy && n>=0 && n<edition.pages.length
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
  type Drag={ start:number; id:number; x:number; dir:number; fraction:number; width:number; ready:boolean; released?:boolean; edge:number }
  let drag:Drag|null=null
  async function flip(dir:number, pointer?:Drag) {
    if(!can(dir) || !book || duration) return
    const index=destination(dir)
    if(spread(index)===spread(page)) { await jump(index);return }
    const b=book
    lock(true)
    try {
      await b.prepare(spread(index))
      if(disposed || b!==book) return
      b.open(dir,pointer?.edge ?? 1)
      if(view==='read' && edition) {
        printTurn=turnPrint(overlay,camera,b,edition,w,h,spread(page),dir)
      }
      bend(pointer?.fraction || 0,index)
      if(pointer) {
        pointer.ready=true
        if(pointer.released===undefined) return
      }
      settle(index,pointer?.fraction || 0,pointer?.released ?? true)
    } catch {if(!disposed) cb.failed()}
  }
  function down(e:PointerEvent) {
    if(!book || busy || duration || cb.blocked() || e.button!==0 || !e.isPrimary) return
    const x=e.clientX/w,y=e.clientY/h
    ray.setFromCamera(new T.Vector2(2*x-1,1-2*y),camera)
    const hit=book.hit(ray)
    if(!hit && view!=='read') return
    const dir=(single?x>.5:hit?hit.point.x>0:x>.5)?1:-1
    if(!can(dir)) return
    canvas.setPointerCapture(e.pointerId)
    const d={start:e.timeStamp,id:e.pointerId,x:e.clientX,dir,fraction:0,width:w*(view==='room'?.32:.7),ready:false,edge:y>.5?1:-1}
    if(single && spread(destination(dir))===spread(page)) {
      drag=d
      return
    }
    drag=d
    void flip(dir,d)
  }
  function move(e:PointerEvent) {
    if(!drag || e.pointerId!==drag.id) return
    drag.fraction=clamp(drag.dir*(drag.x-e.clientX)/drag.width)
    if(drag.ready) {
      bend(drag.fraction,destination(drag.dir))
    }
  }
  function cancelDrag() {
    if(!drag) return
    const d=drag
    drag=null
    d.released=false
    if(d.ready) settle(destination(d.dir),d.fraction,false)
  }
  function release(e:PointerEvent) {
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
  canvas.addEventListener('webglcontextlost',cb.failed,options)
  document.addEventListener('visibilitychange',visibility,options)
  resizeObserver.observe(canvas)
  env.move(0,0);resize();visibility()
  return {
    setEdition,jump,flip,
    camera(v:CameraView,instant=false) { if(!drag && !motion) {view=v;refresh(instant)} },
    time(minutes:number) {
      if(env.time(minutes)) renderer.shadowMap.needsUpdate=true
      dirty=true
    },
    destroy(){
      disposed=true;generation++
      cancelAnimationFrame(frame);life.abort();resizeObserver.disconnect()
      book?.destroy();book=undefined;edition=undefined;overlay.replaceChildren()
      scene.traverse(obj=>{
        if(obj instanceof T.Mesh || obj instanceof T.Points) {
          obj.geometry.dispose()
          obj.material.map?.dispose()
          obj.material.dispose()
        } else if(obj instanceof T.DirectionalLight) obj.shadow.dispose()
      })
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
