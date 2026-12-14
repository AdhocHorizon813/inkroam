import * as T from 'three'
import { shoreline, waterLevel } from './survey'

// A small pier beside the eastern ferry terminal. All parts are in world
// units so the wheel also appears from the side and in the water mirror.
export function observationWheel(group:T.Group){
  const pier=new T.Group(),rotor=new T.Group()
  const x=18,r=4.4,hub=5.25
  pier.position.set(x,waterLevel+.78,shoreline(x)+3.1)
  group.add(pier)
  rotor.position.y=hub
  pier.add(rotor)

  const steel=new T.MeshStandardMaterial({color:0x788194,metalness:.35})
  const crimson=new T.MeshStandardMaterial({color:0xbe483a,emissive:0xff372b})
  const bulb=new T.MeshStandardMaterial({color:0xffecd0,emissive:0xffc18b})
  const cable=new T.MeshStandardMaterial({color:0xb3aa99,emissive:0xf98763})
  const platform=new T.Mesh(new T.BoxGeometry(11,1.1,7.6),steel)
  platform.position.set(0,-.55,-1.3)
  platform.receiveShadow=true
  pier.add(platform)
  const kiosk=new T.Mesh(new T.BoxGeometry(5,.64,1.4),steel)
  kiosk.position.set(0,.32,0)
  pier.add(kiosk)
  const fascia=new T.Mesh(new T.BoxGeometry(5.2,.12,1.6),bulb)
  fascia.position.set(0,.61,0)
  pier.add(fascia)

  const ring=new T.TorusGeometry(r,.064,8,128)
  const legs=new T.InstancedMesh(new T.CylinderGeometry(.078,.145,1,8),steel,4)
  const count=28
  const spokes=new T.InstancedMesh(new T.CylinderGeometry(.014,.014,1,5),cable,count*2)
  const cabins=new T.InstancedMesh(new T.BoxGeometry(.39,.32,.78),crimson,count)
  const windows=new T.InstancedMesh(new T.BoxGeometry(.34,.16,.8),bulb,count)
  const up=new T.Vector3(0,1,0),axis=new T.Vector3()
  const matrix=new T.Matrix4(),q=new T.Quaternion(),size=new T.Vector3(),mid=new T.Vector3()
  function rod(mesh:T.InstancedMesh,i:number,a:T.Vector3,b:T.Vector3){
    axis.subVectors(b,a)
    size.set(1,axis.length(),1)
    mid.lerpVectors(a,b,.5)
    mesh.setMatrixAt(i,matrix.compose(mid,q.setFromUnitVectors(up,axis.normalize()),size))
  }
  const axle=new T.Mesh(new T.CylinderGeometry(.32,.32,1.81,24),bulb)
  axle.rotation.x=Math.PI/2
  axle.position.y=hub
  pier.add(axle,legs,cabins,windows)
  rotor.add(spokes)
  const step=Math.PI*2/count
  for(const [side,z] of [-1,1].entries()){
    const rim=new T.Mesh(ring,crimson)
    rim.position.z=z*.5
    rotor.add(rim)
    for(const [j,foot] of [-1,1].entries()){
      rod(legs,side*2+j,new T.Vector3(foot*1.95,0,z*1.06),new T.Vector3(0,hub,z*.74))
    }
    for(let i=0;i<count;i++){
      rod(spokes,side*count+i,new T.Vector3(0,0,z*.21),
        new T.Vector3(r*Math.cos(i*step),r*Math.sin(i*step),z*.5))
    }
  }
  legs.castShadow=cabins.castShadow=true
  return (seconds:number,night:number)=>{
    const light=T.MathUtils.smoothstep(night,.04,.69)
    crimson.emissiveIntensity=light*1.48
    bulb.emissiveIntensity=light*2.7
    cable.emissiveIntensity=light*.35
    // One turn in two minutes. The hub and supports remain fixed.
    rotor.rotation.z=seconds*Math.PI/60
    // Suspended cars stay upright as their attachment points rotate.
    for(let i=0;i<count;i++){
      const a=i*step+rotor.rotation.z
      matrix.makeTranslation(r*Math.cos(a),hub+r*Math.sin(a)-.18,0)
      cabins.setMatrixAt(i,matrix)
      windows.setMatrixAt(i,matrix)
    }
    cabins.instanceMatrix.needsUpdate=windows.instanceMatrix.needsUpdate=true
  }
}
