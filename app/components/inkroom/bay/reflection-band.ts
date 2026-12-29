import * as T from 'three'

// Reflector mirrors both the eye and its up vector. On a horizontal plane
// the texture and screen therefore share Y. Restrict rasterization to the
// visible part of the quad plus the shader's vertical sampling footprint.
// Keep the full viewport so the projective texture coordinates don't move.
export function reflectionBand(plane:T.Mesh,target:T.WebGLRenderTarget){
  const corners=Array.from({length:4},()=>new T.Vector4())
  const transform=new T.Matrix4()
  const xy=plane.geometry.getAttribute('position')
  const quad=[0,1,3,2].map(i=>new T.Vector4(xy.getX(i),xy.getY(i),0,1))
  return (camera:T.Camera,padding:number)=>{
    transform.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(plane.matrixWorld)
    for(let i=0;i<4;i++)
      corners[i]!.copy(quad[i]!).applyMatrix4(transform)
    let lo=Infinity,hi=-Infinity
    // Clip edges crossing the near plane before the perspective divide.
    for(let i=0;i<4;i++){
      const a=corners[i]!,b=corners[(i+1)%4]!
      const da=a.z+a.w,db=b.z+b.w
      if(da>=0){
        const y=a.y/a.w
        lo=Math.min(lo,y)
        hi=Math.max(hi,y)
      }
      if((da>=0)!==(db>=0)){
        const f=da/(da-db)
        const y=(a.y+f*(b.y-a.y))/(a.w+f*(b.w-a.w))
        lo=Math.min(lo,y)
        hi=Math.max(hi,y)
      }
    }
    if(lo>1 || hi< -1)return false
    const first=Math.max(0,Math.floor((.5+.5*lo-padding)*target.height)-2)
    const last=Math.min(target.height,Math.ceil((.5+.5*hi+padding)*target.height)+2)
    target.scissor.set(0,first,target.width,last-first)
    target.scissorTest=true
    return true
  }
}
