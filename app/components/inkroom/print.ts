import { Vector3, Vector4, type PerspectiveCamera } from 'three'
import { cols, flatLimit, H, rows, W, Z, type makeBook } from './book'
import { WIDTH, type Edition } from './pages'

type Book = ReturnType<typeof makeBook>

function print(edition: Edition, index: number) {
  const page = edition.pages[index]?.node.cloneNode(true) as HTMLElement | undefined
  if (page) page.dataset.page = String(index)
  return page
}

// Paper, light and shadows stay on the canvas. In the overhead view, keep
// both resting pages typeset even while a third sheet is travelling above.
export function printSpread(overlay: HTMLElement, camera: PerspectiveCamera, book: Book,
  edition: Edition, width: number, height: number, indices: number[], turning = false) {
  const pages = indices.map((n,side) => {
    const node = print(edition,n)
    if (!node) return
    const x = (side-1)*W, y = book.top(side)
    const a = new Vector3(x,y,Z-H/2).project(camera)
    const b = new Vector3(x+W,y,Z-H/2).project(camera)
    const left = (a.x+1)*width/2, top = (1-a.y)*height/2
    const scale = (b.x-a.x)*width/(2*WIDTH)
    node.style.transform = `translate(${left}px,${top}px) scale(${scale})`
    if (!turning) {
      node.querySelectorAll<HTMLElement>('[data-book-link],[data-detail]').forEach(el => { el.tabIndex=0 })
    }
    return { node, left, top, scale }
  })
  overlay.inert = turning
  overlay.replaceChildren(...pages.flatMap(p => p ? [p.node] : []))
  book.view(1,true)
  return pages
}

export function turnPrint(overlay: HTMLElement, camera: PerspectiveCamera, book: Book,
  edition: Edition, width: number, height: number, spread: number, dir: number) {
  const indices = dir>0 ? [spread, spread+3] : [spread-2, spread+1]
  const resting = printSpread(overlay,camera,book,edition,width,height,indices,true)
  const faces = [print(edition,spread+dir),print(edition,dir>0 ? spread+2 : spread)]
  const point = new Vector3()
  const sheet = book.sheet
  let active: HTMLElement | undefined

  // CSS matrix3d accepts homogeneous coordinates. Derive its two basis
  // vectors from the same mesh vertices and camera as the WebGL page.
  function corner(i:number) {
    const q=new Vector4(sheet.getX(i),sheet.getY(i),sheet.getZ(i)+Z,1)
      .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
    return new Vector4((q.x+q.w)*width/2,(q.w-q.y)*height/2,0,q.w)
  }
  function place(node:HTMLElement, back:boolean) {
    // Skip the curved gutter and extrapolate across the unprinted margin.
    const inner=4
    const outer=corner(cols)
    const dx=outer.clone().sub(corner(inner)).multiplyScalar(cols/(cols-inner)/WIDTH)
    const dy=corner(rows*(cols+1)+cols).sub(outer).multiplyScalar(W/(H*WIDTH))
    if (back) dx.negate()
    else outer.addScaledVector(dx,-WIDTH)
    node.style.transform='matrix3d('+[...dx.toArray(),...dy.toArray(),0,0,1,0,...outer.toArray()].join(',')+')'
  }
  return (fraction:number) => {
    const progress=dir>0 ? fraction : 1-fraction
    const face=progress<=flatLimit ? faces[0] : progress>=1-flatLimit ? faces[1] : undefined
    if (face!==active) {
      active?.remove()
      if (face) overlay.append(face)
      active=face
    }
    book.movingPrint(!face)
    if (face) place(face,progress>.5)

    // Clip each stationary text layer to the visible side of the folded
    // silhouette. At mid-turn a curled edge can cover both sides at once.
    const edges:string[][]=[[],[]]
    for (let row=0;row<=rows;row++) {
      let min=Infinity, max=-Infinity, minY=0, maxY=0
      for (let col=0;col<=cols;col++) {
        const i=row*(cols+1)+col
        point.set(sheet.getX(i),sheet.getY(i),sheet.getZ(i)+Z).project(camera)
        if (point.x<min) { min=point.x; minY=point.y }
        if (point.x>max) { max=point.x; maxY=point.y }
      }
      resting.forEach((p,side)=>{
        if (!p) return
        const x=(((side ? max : min)+1)*width/2-p.left)/p.scale
        const y=((1-(side ? maxY : minY))*height/2-p.top)/p.scale
        edges[side]!.push(x.toFixed(2)+'px '+y.toFixed(2)+'px')
      })
    }
    resting.forEach((p,side)=>{
      if (!p) return
      const x=side ? '100%' : '0%'
      p.node.style.clipPath='polygon('+x+' 0%,'+edges[side]!.join(',')+','+x+' 100%)'
    })
  }
}
