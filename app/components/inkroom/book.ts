import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { HEIGHT, WIDTH, type Edition } from './pages'
import { paint, random } from './landscape'

export const W = 1.29, H = W * HEIGHT / WIDTH, Z = .48
export const cols = 46, rows = 10
export const flatLimit = .12
const base = .146

// Share the same cross section between the resting leaves and both sides of
// the travelling sheet. Arc-length integration keeps the paper inextensible.
function leaf(back: boolean,blank:T.Texture) {
  const geometry = new T.PlaneGeometry(W, H, cols, rows)
  const uv = geometry.getAttribute('uv')
  if (back) for (let i=0;i<uv.count;i++) uv.setX(i,1-uv.getX(i))
  const material = new T.MeshStandardMaterial({
    color:0xfff4dc, roughness:1, side:back?T.BackSide:T.FrontSide,
    emissive:0xffebc6, emissiveIntensity:.36,
  })
  const mesh = new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  mesh.castShadow=true
  mesh.receiveShadow=true
  function bend(progress:number, pile:number, reading:number, corner:number) {
    const p=geometry.getAttribute('position')
    // Keep the printed area planar at pickup and landing. The fold still
    // pivots around the spine, so the live type can follow its exact plane.
    const lift=Math.sin(progress*Math.PI) * (1-reading + reading*T.MathUtils.smoothstep(Math.min(progress,1-progress),flatLimit,.34))
    for(let j=0;j<=rows;j++) {
      const v=j/rows
      let x=0,y=base-.042
      for(let i=0;i<=cols;i++) {
        const u=i/cols
        if(i) {
          const angle=progress*Math.PI + lift*(.66-1.38*u+.42*corner*(v-.5)*u)
          x+=Math.cos(angle)*W/cols
          y+=Math.sin(angle)*W/cols
        }
        const binding=1-Math.pow(Math.max(0,1-u/.077),3)
        const arch=.036*Math.sin(u*Math.PI)*(1-reading)
        p.setXYZ(j*(cols+1)+i,x,y+binding*(.042+pile+arch),H*(v-.5))
      }
    }
    p.needsUpdate=true
    geometry.computeVertexNormals()
  }
  function show(texture:T.Texture=blank) {
    if(material.map===texture)return
    material.map=material.emissiveMap=texture
  }
  return { mesh, bend, show, material }
}

export function makeBook(scene:T.Scene, renderer:T.WebGLRenderer, edition:Edition, ratio:number) {
  const book=new T.Group()
  book.position.z=Z
  scene.add(book)
  const r=random(624)
  const paper=paint(256,128,c=>{
    for(let y=0;y<128;y++){
      c.fillStyle='hsl(38 42% '+(66+r()*22)+'%)'
      c.fillRect(0,y,256,1)
    }
  })
  const cloth = new T.MeshStandardMaterial({color:0x235056,roughness:1})
  const edges = new T.MeshStandardMaterial({map:paper,roughness:.94})
  const ribbon = new T.MeshStandardMaterial({color:0x992d24})
  function block(x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material) {
    const m=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,.012),mat)
    m.position.set(x,y,z)
    m.castShadow=m.receiveShadow=true
    book.add(m)
    return m
  }
  const board=block(-(W+.055)/2,.038,0,W+.055,.075,H+.092,cloth)
  block((W+.055)/2,.038,0,W+.055,.075,H+.092,cloth)
  block(0,.072,0,.11,.052,H+.092,cloth)
  const mark=block(-.23,.078,H*.5+.067,.067,.009,.35,ribbon)
  mark.rotation.y=-.12
  const piles=[-1,1].map(s=>block(s*(W/2+.034),.1,0,W-.075,1,H-.005,edges))
  // Keep the same shader on both sides of the handoff between DOM text and
  // curved paper. A white texel leaves the paper colour and emission intact.
  const blank=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
  blank.colorSpace=T.SRGBColorSpace
  blank.needsUpdate=true
  const left=leaf(true,blank), right=leaf(false,blank), front=leaf(false,blank), back=leaf(true,blank)
  const leaves=[left,right,front,back]
  book.add(...leaves.map(l=>l.mesh))
  // Hinge the entire left stack about the binding for a newly fetched book.
  const hinge=new T.Group()
  hinge.position.y=.184
  const stack=new T.Group()
  stack.position.y=-hinge.position.y
  hinge.add(stack);book.add(hinge)
  stack.add(board,mark,piles[0]!,left.mesh)
  const frontCloth=new T.MeshStandardMaterial({roughness:.79,emissive:0xffffff,emissiveIntensity:.61})
  const jacket=new T.Mesh(new T.PlaneGeometry(W+.05,H+.086).rotateX(-Math.PI/2).rotateZ(Math.PI),frontCloth)
  jacket.position.set(-W/2,-.001,0)
  jacket.visible=false
  stack.add(jacket)
  const cache=new Map<number,T.Texture>()
  const pending=new Map<number,Promise<void>>()
  const total=edition.pages.length
  let disposed=false, spread=0, target=0, turn=0, reading=0, flat=false, corner=1
  function texture(index:number) {
    if(disposed || index<0 || index>=total || cache.has(index)) return
    const task=pending.get(index)
    if(task) return task
    const job=edition.paint(index,ratio).then(canvas=>{
      if(!canvas || disposed) return
      const map=new T.CanvasTexture(canvas)
      map.colorSpace=T.SRGBColorSpace
      map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
      // Upload alongside prefetch, before the moving leaf switches from
      // DOM text to its curved, textured face partway through the animation.
      renderer.initTexture(map)
      cache.set(index,map)
    }).finally(()=>pending.delete(index))
    pending.set(index,job)
    return job
  }
  async function prepare(index:number) {
    await Promise.all([texture(index),texture(index+1)])
  }
  function trim() {
    for(const [i,map] of cache) if(i<spread-2 || i>spread+3) {
      map.dispose()
      cache.delete(i)
    }
  }
  // A reference can turn a stack of leaves in one motion. Only its two
  // outer faces and the two stationary pages are visible.
  function visiblePages() {
    const left = Math.min(spread,target)
    const right = Math.max(spread,target) + 1
    return { left, right, front:left+1, back:right-1 }
  }
  function movingPrint(on:boolean) {
    const pages=visiblePages()
    front.show(on ? cache.get(pages.front) : undefined)
    back.show(on ? cache.get(pages.back) : undefined)
  }
  function maps() {
    const pages=visiblePages()
    left.show(flat ? undefined : cache.get(pages.left))
    right.show(flat ? undefined : cache.get(pages.right))
    front.mesh.visible=back.mesh.visible=!!turn
    movingPrint(!!turn)
  }
  function shape(t=0) {
    const f=T.MathUtils.lerp(spread,target,t)/Math.max(1,total-1)
    const delta=.04*(T.MathUtils.clamp(f,0,1)-.5)
    const a=delta,b=-delta
    for(const [i,m] of piles.entries()){
      const h=base+(i===0?a:b)-.078
      m.scale.y=h; m.position.y=.075+h/2
    }
    left.bend(1,a,reading,0);right.bend(0,b,reading,0)
    if(turn) {
      const p=turn>0?t:1-t
      for(const side of [front,back]) side.bend(p,b*(1-p)+a*p+.001,reading,corner)
    }
  }
  return {
    book, prepare, shape, trim, movingPrint,
    get turning(){return turn!==0},
    cover(map:T.Texture|null){
      frontCloth.map?.dispose()
      frontCloth.map=frontCloth.emissiveMap=map
      frontCloth.needsUpdate=true
    },
    unfold(t:number){
      hinge.rotation.z=-Math.PI*(1-t)
      jacket.visible=t<1 && !!frontCloth.map
    },
    sheet: front.mesh.geometry.getAttribute('position'),
    set(index:number) {
      spread=target=index
      turn=0
      flat=false
      maps();shape()
      trim()
    },
    open(index:number,edge:number) {
      target=index
      turn=Math.sign(target-spread);corner=edge;flat=false
      maps();shape(0)
      return visiblePages()
    },
    view(value:number,hidePrint:boolean) {
      if(reading!==value) { reading=value; shape() }
      if(flat!==hidePrint) { flat=hidePrint; maps() }
    },
    top(side:number) { return piles[side]!.position.y + piles[side]!.scale.y/2 + .003 },
    hit(ray:T.Raycaster) {
      return ray.intersectObjects([left.mesh,right.mesh])[0]
    },
    destroy(){
      disposed=true
      for (const tex of cache.values()) tex.dispose()
      cache.clear()
      paper.dispose()
      blank.dispose()
      frontCloth.map?.dispose()
      frontCloth.dispose()
      book.removeFromParent()
      book.traverse(obj=>{
        if(obj instanceof T.Mesh) obj.geometry.dispose()
      })
      for(const mat of [cloth,edges,ribbon,...leaves.map(l=>l.material)]) mat.dispose()
    },
  }
}
