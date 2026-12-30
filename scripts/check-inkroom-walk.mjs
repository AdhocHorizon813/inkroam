import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { createJiti } from 'jiti'
import * as T from 'three'

const load=createJiti(import.meta.url)
const { fly }=load('../app/components/inkroom/bay/flight.ts')
const { walkingSurface }=load('../app/components/inkroom/bay/ground.ts')
const { eyeY, floorY, unitsPerMetre, landingX, surveyScale }=load('../app/components/inkroom/bay/survey.ts')
const { viewpoints, promenadeView }=load('../app/components/inkroom/bay/viewpoints.ts')
const bytes=inflateSync(readFileSync(new URL('../app/components/inkroom/bay/district.bin',import.meta.url)))
// Omit the terrain fallback to test the actual baked city surfaces.
const outdoors=walkingSurface(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),()=>-Infinity)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`)
const bridge=viewpoints.find(v=>v.name==='桥面')
for(const p of [promenadeView,bridge])close(outdoors(p.x,p.z,p.y)+eyeY-floorY,p.y)

globalThis.window=new EventTarget()
globalThis.document=new EventTarget()
globalThis.HTMLInputElement=class {}
globalThis.HTMLTextAreaElement=class {}
globalThis.HTMLButtonElement=class {}
const camera=new T.PerspectiveCamera()
let blocked=false
const controller=fly(new EventTarget(),camera,()=>blocked,false,outdoors)
const pos=camera.position
const tick=n=>{for(let i=0;i<n;i++)controller.update(1/60)}
function key(code,down=true,repeat=false){
  document.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup'),{code,repeat}))
}
function button(code,id,down=true){
  controller.hold({type:down?'pointerdown':'lostpointercapture',pointerId:id,currentTarget:{setPointerCapture(){}}},code)
}

controller.walking(true)
key('KeyA')
tick(60)
close(pos.x,-1.7*unitsPerMetre)
key('ShiftLeft')
tick(60)
close(pos.x,-7.3*unitsPerMetre)
tick(30)
assert.ok(pos.x>=-19.2)
window.dispatchEvent(new Event('blur'))
controller.restore({x:0,y:eyeY,z:5.7,pitch:1.2,yaw:0,fov:56})
key('KeyW')
tick(60)
assert.ok(pos.z>=3.8 && pos.z<3.9,'chair blocks movement')
key('KeyW',false)
key('Space')
tick(25)
assert.ok(pos.y>eyeY+.85*unitsPerMetre)
key('Space')
tick(35)
close(pos.y,eyeY)
key('Space',true,true)
tick(10)
close(pos.y,eyeY)
key('Space',false)

controller.restore(viewpoints.find(v=>v.name==='桥上空'))
close(pos.x,bridge.x)
close(pos.y,bridge.y)
button('Run',1)
button('Space',2)
button('Space',2,false)
tick(15)
assert.ok(pos.y>bridge.y && pos.z<bridge.z)
tick(45)
button('Run',1,false)
close(Math.hypot(pos.x-bridge.x,pos.z-bridge.z),5.6*unitsPerMetre)
close(pos.y,outdoors(pos.x,pos.z,pos.y)+eyeY-floorY)

controller.restore(viewpoints.find(v=>v.name==='渡轮码头'))
close(pos.x,landingX*surveyScale)
const dock=pos.y
key('KeyW')
tick(360)
assert.ok(pos.y>dock,'walk uphill on the gangway')
blocked=true
tick(1)
blocked=false
const stopped=pos.clone()
tick(30)
close(pos.distanceTo(stopped),0)
controller.restore({...promenadeView,x:0,z:-1250,y:10})
close(pos.y,promenadeView.y)
key('KeyE')
tick(10)
close(pos.y,promenadeView.y)
controller.walking(false)
key('KeyE')
tick(1)
assert.ok(pos.y>promenadeView.y)
controller.destroy()
console.log('PASS: InkRoom walk, run, jump, touch, landings, focus and return to flight.')
