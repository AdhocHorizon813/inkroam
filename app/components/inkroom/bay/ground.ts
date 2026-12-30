import { bankZ, eyeY, eyeZ, floorY, surveyScale, waterLevel } from './survey'

export type WalkFloor=(x:number,z:number,eye:number)=>number
type Cell={strips:number[];boxes:number[]}

// Index the packed survey once on the first outdoor walk. Cells only store
// record offsets, never a copy of the city mesh or a separate height map.
const cellSize=512 // two Blender units (40 m)
const cellKey=(x:number,y:number)=>x+1024*y
function indexGround(data:Int16Array){
  const cells=new Map<number,Cell>()
  function add(i:number,kind:keyof Cell,x0:number,y0:number,x1:number,y1:number){
    for(let y=Math.floor(y0/cellSize);y<=Math.floor(y1/cellSize);y++){
      for(let x=Math.floor(x0/cellSize);x<=Math.floor(x1/cellSize);x++){
        const key=cellKey(x,y)
        let cell=cells.get(key)
        if(!cell)cells.set(key,cell={strips:[],boxes:[]})
        cell[kind].push(i)
      }
    }
  }
  for(let i=0;i<data.length;i+=8){
    const kind=data[i]!&255,id=data[i]!>>8
    const x=data[i+1]!,y=data[i+2]!
    if(kind===3 && id>=17 && id<=19 && data[i+7]===0){
      // The same consecutive pairs and diagonal as district.ts.
      const ax=data[i-7]!,ay=data[i-6]!,bx=data[i-4]!,by=data[i-3]!,dx=data[i+4]!,dy=data[i+5]!
      add(i,'strips',Math.min(ax,bx,x,dx),Math.min(ay,by,y,dy),Math.max(ax,bx,x,dx),Math.max(ay,by,y,dy))
    }else if(kind<=1){
      // Slabs, building bases and piers. Ignore trim and thin railings.
      const w=data[i+4]!/16,d=data[i+5]!/16
      if(w>=3 && d>=3)add(i,'boxes',x-w,y-d,x+w,y+d)
    }
  }
  return cells
}

function triangle(data:Int16Array,x:number,y:number,a:number,b:number,c:number){
  const dx=x-data[a]!,dy=y-data[a+1]!
  const bx=data[b]!-data[a]!,by=data[b+1]!-data[a+1]!
  const cx=data[c]!-data[a]!,cy=data[c+1]!-data[a+1]!
  const area=bx*cy-by*cx
  if(!area)return -Infinity
  const u=(dx*cy-dy*cx)/area,v=(bx*dy-by*dx)/area
  return u>=0 && v>=0 && u+v<=1+1e-9
    ? data[a+2]!*(1-u-v)+data[b+2]!*u+data[c+2]!*v : -Infinity
}

export function walkingSurface(data:Int16Array,terrain:(x:number,z:number)=>number):WalkFloor{
  let cells:Map<number,Cell>|undefined
  const unit=2.65/256
  return (worldX,worldZ,eye)=>{
    // The study tower extends all the way down to the quay.
    if(Math.abs(worldX)<21.6 && worldZ>-7 && worldZ<46)return -Infinity
    const sx=worldX/surveyScale,sz=eyeZ+(worldZ-eyeZ)/surveyScale
    const x=sx*128,y=(bankZ-sz)*128
    let top=(terrain(sx,sz)-waterLevel)/unit
    cells??=indexGround(data)
    const cell=cells.get(cellKey(Math.floor(x/cellSize),Math.floor(y/cellSize)))
    if(cell){
      // Ignore the deck overhead when walking under a bridge.
      const limit=(eyeY+(eye-eyeY)/surveyScale-waterLevel)/unit
      for(const i of cell.strips){
        const h=Math.max(triangle(data,x,y,i-7,i-4,i+4),triangle(data,x,y,i-7,i+4,i+1))
        if(h<=limit)top=Math.max(top,h)
      }
      for(const i of cell.boxes){
        if(Math.abs(x-data[i+1]!)>data[i+4]!/16 || Math.abs(y-data[i+2]!)>data[i+5]!/16)continue
        const h=data[i+3]!,half=data[i+6]!/16
        if(h-half<limit)top=Math.max(top,h+half)
      }
    }
    return eyeY+(waterLevel+top*unit-eyeY)*surveyScale
  }
}

export function studyFloor(x:number,z:number){
  if(Math.abs(x)>19.2 || z< -5.75 || z>44.7)return -Infinity
  if(Math.abs(x)<3.8 && Math.abs(z)<2.5 || Math.abs(x)<1.35 && z>=2 && z<3.8)return -Infinity
  return floorY
}
