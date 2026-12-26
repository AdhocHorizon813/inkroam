import * as T from 'three'

// Orthographic silhouettes of the stationary furniture, integrated over a
// cosine-weighted hemisphere. Each direction contributes once, even where
// the legs, drawers and seat overlap. No per-frame geometry or depth pass.
function corners(mesh:T.Mesh){
  mesh.updateMatrix()
  const geometry=mesh.geometry
  const points:T.Vector3[]=[]
  if(geometry instanceof T.CylinderGeometry){
    const {radiusTop,radiusBottom,height}=geometry.parameters
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      for(const sign of [-1,1]){
        const r=sign>0?radiusTop:radiusBottom
        points.push(new T.Vector3(r*Math.cos(a),sign*height/2,r*Math.sin(a)))
      }
    }
  }else{
    geometry.computeBoundingBox()
    const {min,max}=geometry.boundingBox!
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])
      points.push(new T.Vector3(x,y,z))
  }
  return points.map(p=>p.applyMatrix4(mesh.matrix))
}

// Give every convex outline the same winding for the nonzero fill rule.
function outline(ctx:CanvasRenderingContext2D,points:T.Vector2[]){
  points.sort((a,b)=>a.x-b.x || a.y-b.y)
  const hull:T.Vector2[]=[]
  for(let pass=0;pass<2;pass++){
    const start=hull.length
    for(const p of points){
      while(hull.length>=start+2){
        const a=hull[hull.length-2]!,b=hull[hull.length-1]!
        if((b.x-a.x)*(p.y-a.y)>(b.y-a.y)*(p.x-a.x))break
        hull.pop()
      }
      hull.push(p)
    }
    hull.pop()
    points.reverse()
  }
  ctx.moveTo(hull[0]!.x,hull[0]!.y)
  for(let i=1;i<hull.length;i++)ctx.lineTo(hull[i]!.x,hull[i]!.y)
  ctx.closePath()
}

export function furnitureOcclusion(parts:T.Mesh[],floorY:number){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d',{alpha:false})!
  const shapes=parts.map(corners)
  const bounds=new T.Box3().setFromPoints(shapes.flat()).expandByScalar(3)
  const span=bounds.getSize(new T.Vector3())
  const area=new T.Vector4(bounds.min.x,bounds.min.z,1/span.x,1/span.z)
  ctx.scale(canvas.width/span.x,canvas.height/span.z)
  ctx.translate(-bounds.min.x,-bounds.min.z)
  ctx.globalCompositeOperation='lighter'
  ctx.fillStyle='rgb(1,1,1)'
  for(let i=0;i<255;i++){
    const r=Math.sqrt((i+.5)/(254.5-i)),angle=i*2.39996323
    const dx=r*Math.cos(angle),dz=r*Math.sin(angle)
    ctx.beginPath()
    for(const shape of shapes){
      outline(ctx,shape.map(p=>new T.Vector2(p.x+dx*(p.y-floorY),p.z+dz*(p.y-floorY))))
    }
    ctx.fill()
  }
  const texture=new T.CanvasTexture(canvas)
  texture.flipY=false
  return {texture,area}
}
