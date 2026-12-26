import * as T from 'three'
import { random } from '../landscape'
import { carBody, carLights } from './car'
import { trafficLanes, type Lane } from './lanes'
import { surveyMetres } from './survey'
import type { hinterland } from './highlands'
import type { BayWeather } from './valley-clouds'

export function traffic(group:T.Group,model:ArrayBuffer,mountain:ReturnType<typeof hinterland>,state:BayWeather){
  const rng=random(8546)
  const paint=[0xf6f4ec,0x4b5663,0x171a21,0xbbc9d4,0x325b87,0x992b24,0xe5ae3f,0x174b46]
  const cars:{lane:Lane;length:number;start:number;scale:T.Vector3}[]=[]
  for(const lane of trafficLanes(model,mountain)){
    const length=lane.path.getLength()
    const count=Math.max(1,Math.round(length/lane.spacing))
    // Shared speed and bounded jitter keep the minimum headway even at wrap.
    const phase=rng()
    for(let i=0;i<count;i++){
      const start=(i+phase+.68*rng())*length/count
      const size=.91+.21*rng()
      const scale=new T.Vector3(size,.96+.19*rng(),.95+.1*rng()).divideScalar(surveyMetres)
      cars.push({lane,length,start,scale})
    }
  }
  const body=carBody(state),lights=carLights(state)
  const close=new T.InstancedMesh(body.geometry,body.material,cars.length)
  const distant=new T.InstancedMesh(body.distant,body.material,cars.length)
  const beams=new T.InstancedMesh(lights.geometry,lights.material,cars.length)
  const batches=[close,distant,beams]
  for(const mesh of batches){
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    group.add(mesh)
  }
  const viewport=new T.Vector4()
  beams.onBeforeRender=renderer=>{lights.screen.value=renderer.getCurrentViewport(viewport).w}
  const colors=cars.map(()=>new T.Color(paint[Math.floor(rng()*paint.length)]!))
  const eye=new T.Vector3()
  const front=new T.Vector3(),rear=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
  const forward=new T.Vector3(),matrix=new T.Matrix4(),vertical=new T.Vector3(0,1,0)
  function axle(lane:Lane,t:number,p:T.Vector3){
    lane.path.getPointAt(t,p)
    if(lane.surface)p.y=lane.surface(p.x,p.z)
  }
  return (seconds:number,enabled:boolean,camera:T.Camera)=>{
    for(const mesh of batches)mesh.visible=enabled
    if(!enabled)return
    group.worldToLocal(camera.getWorldPosition(eye))
    close.count=distant.count=0
    for(let i=0;i<cars.length;i++){
      const {lane,length,start,scale}=cars[i]!
      const distance=(start+seconds*lane.speed)%length
      const half=1.43*scale.x
      axle(lane,Math.min(1,(distance+half)/length),front)
      axle(lane,Math.max(0,(distance-half)/length),rear)
      forward.subVectors(front,rear).normalize()
      right.crossVectors(forward,vertical).normalize()
      up.crossVectors(right,forward)
      matrix.makeBasis(forward,up,right).scale(scale).setPosition(front.lerp(rear,.5))
      const batch=front.distanceToSquared(eye)<(160/surveyMetres)**2?close:distant
      batch.setMatrixAt(batch.count,matrix)
      batch.setColorAt(batch.count++,colors[i]!)
      beams.setMatrixAt(i,matrix)
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
}
