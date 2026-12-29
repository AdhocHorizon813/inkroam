import * as T from 'three'
import { random } from '../landscape'

// Local km before wind shear. The view and both shadow taps share one
// filterable volume. R is signed relief, G is vertical access to skylight.
const nx=96,ny=48,nz=64
export function stormShape(seed:number){
  const rand=random(seed)
  const relief=new Float32Array(nx*ny*nz).fill(-2)
  // Rasterise only the neighbourhood of each billow. Its falloff is in
  // km along the shortest axis, so smaller turrets retain a distinct rim.
  function billow(x:number,y:number,z:number,rx:number,ry:number,rz:number){
    const r=Math.min(rx,ry,rz)
    const reach=1+1.3/r
    const left=Math.max(0,Math.floor((x+16-rx*reach)*nx/28))
    const right=Math.min(nx,Math.ceil((x+16+rx*reach)*nx/28))
    const bottom=Math.max(0,Math.floor((y+.8-ry*reach)*ny/12))
    const top=Math.min(ny,Math.ceil((y+.8+ry*reach)*ny/12))
    const back=Math.max(0,Math.floor((z+9-rz*reach)*nz/18))
    const front=Math.min(nz,Math.ceil((z+9+rz*reach)*nz/18))
    for(let k=back;k<front;k++){
      const dz=((k+.5)*18/nz-9-z)/rz
      for(let j=bottom;j<top;j++){
        const dy=((j+.5)*12/ny-.8-y)/ry
        const yz=dy*dy+dz*dz
        if(yz>=reach*reach)continue
        let idx=(k*ny+j)*nx+left
        for(let i=left;i<right;i++,idx++){
          const dx=((i+.5)*28/nx-16-x)/rx
          // Bound the noise halo along long axes of a thin, flat cap.
          const d=Math.min((1-Math.sqrt(dx*dx+yz))*r,
            rx*(1-Math.abs(dx)),ry*(1-Math.abs(dy)),rz*(1-Math.abs(dz)))
          if(d>relief[idx]!)relief[idx]=d
        }
      }
    }
  }
  // A shared condensation base and staggered, rising updrafts. Children
  // sit on their parent's exposed shoulder, with a second tier of buds.
  billow(.1,.93,0,8.8,1.46,5.2)
  function turret(x:number,z:number,height:number,r:number){
    billow(x,height*.46,z,r,height*.54,r*.89)
    for(let i=0;i<9;i++){
      const a=2.4*i+rand()*.7
      const f=.27+.075*i
      const spread=r*Math.sqrt(1-(2*f-1)**2)*(.77+.34*rand())
      const bx=x+Math.cos(a)*spread,bz=z+Math.sin(a)*spread
      const by=height*f,s=r*(.31+.25*rand())
      billow(bx,by,bz,s,1.26*s,s)
      for(let n=0;n<3;n++){
        const angle=a+2.1*n,bud=s*(.36+.28*rand())
        billow(bx+s*.84*Math.cos(angle),by+s*(.28+.76*rand()),bz+s*.84*Math.sin(angle),bud,bud,bud)
      }
    }
  }
  turret(-4.6,-.6,5.4,2.28)
  turret(-1.5,.2,8.1,2.36)
  turret(.65,-.8,10.31,2.62)
  turret(1.3,2.2,6.9,1.78)
  turret(4.25,.4,6.22,1.92)
  turret(6.65,-.45,4.13,1.48)
  // BA retain the rising tower before glaciation. Both stages use
  // the same coordinates so the transition costs a single lookup.
  const data=new Uint8Array(relief.length*4)
  function bake(channel:number){
    for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){
      let column=0
      for(let j=ny-1;j>=0;j--){
        const idx=(k*ny+j)*nx+i,d=relief[idx]!
        data[4*idx+channel]=Math.round(255*Math.min(1,.5+.25*d))
        data[4*idx+channel+1]=Math.round(255/(1+column))
        column+=.32*Math.min(1,Math.max(0,d+.36))
      }
    }
  }
  bake(2)
  // The cap flares downwind under the inversion, ending below the summit.
  billow(-2.4,8.46,-.7,5.3,1.02,3.5)
  billow(-5.1,8.82,-1,6.42,.67,4.13)
  bake(0)
  const tex=new T.Data3DTexture(data,nx,ny,nz)
  tex.format=T.RGBAFormat
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}
