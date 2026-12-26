import * as T from 'three'
import { bankZ, shoreline, surveyMetres, waterLevel } from './survey'
import type { hinterland } from './highlands'

export type Lane={
  path:T.Curve<T.Vector3>
  speed:number
  spacing:number
  surface?:(x:number,z:number)=>number
}

// Read the actual top ribbons from the packed Blender survey. The bridge
// rises and bends in 3D, so offsets follow each cross-section, not world X.
export function trafficLanes(model:ArrayBuffer,mountain:ReturnType<typeof hinterland>){
  const data=new Int16Array(model)
  const asphalt=(18<<8)|3
  const streets=new Map<number,number>()
  for(let i=0;i<data.length;i+=8){
    if(data[i]!==asphalt || !data[i+7] || data[i+1]!>=data[i+4]!)continue
    // First section of each road is horizontal, at grade + 0.012.
    if(data[i+3]!==65 || data[i+6]!==65)continue
    const avenue=data[i+2]!<0 ? -10 : Math.round(data[i+1]!/2560)
    streets.set(avenue,i)
  }
  function street(index:number,offset:number){
    const points:T.Vector3[]=[]
    const start=streets.get(index)!
    for(let i=start;data[i]===asphalt && (i===start || !data[i+7]);i+=8){
      const dx=data[i+4]!-data[i+1]!,dy=data[i+5]!-data[i+2]!
      const fraction=.5+offset*128/Math.hypot(dx,dy)
      const x=(data[i+1]!+fraction*dx)/128
      const z=bankZ-(data[i+2]!+fraction*dy)/128
      // Beyond the last blocks the foothills rise through the pavement.
      if(z<bankZ-170)break
      points.push(new T.Vector3(x,waterLevel+2.65*data[i+3]!/256,z))
    }
    return points
  }

  const lanes:Lane[]=[]
  function lane(points:T.Vector3[],sign:number,kph:number,metres:number,surface?:Lane['surface']){
    if(points.length<2)return
    const path=new T.CatmullRomCurve3(sign>0?points:points.reverse())
    path.arcLengthDivisions=points.length*2
    lanes.push({path,speed:kph/(3.6*surveyMetres),spacing:metres/surveyMetres,surface})
  }
  for(const sign of [-1,1]){
    // Keep the two carriageways continuous over both abutments.
    for(const offset of [.25,.61]){
      const bridge=street(-10,sign*offset),main=street(0,sign*offset)
      if(bridge.length && main.length){
        const start=bridge[0]!
        const approach=Array.from({length:86},(_,i)=>new T.Vector3(start.x,waterLevel+.24*2.65,start.z+(86-i)*.5))
        lane([...approach,...bridge,...main.slice(1)],sign,offset<.4?61:46,offset<.4?91:64)
      }
    }
    // These avenues run the full length of the district. Shorter streets
    // can terminate at a merged parcel in scripts/art/bay.py.
    for(const k of [-5,-1,1,4])lane(street(k,sign*.37),sign,34+k*sign,105)

    // The promenade has two separate stretches at the bridge embankment.
    for(const [from,to] of [[-243,-8],[5,243]] as const){
      const shore=[]
      for(let x=from;x<=to;x++)
        shore.push(new T.Vector3(x,waterLevel+61*2.65/256,shoreline(x)-4.54+sign*.53))
      lane(shore,sign,38+sign*3,78)
    }
    const {track,ground}=mountain
    const bends=track.map((p,i)=>{
      const tangent=(track[i+1]??p).clone().sub(track[i-1]??p)
      const scale=sign*.22/Math.hypot(tangent.x,tangent.z)
      const x=p.x-tangent.z*scale,z=p.z+tangent.x*scale
      return new T.Vector3(x,ground(x,z),z)
    })
    lane(bends,sign,30+sign*2,480,ground)
  }
  return lanes
}
