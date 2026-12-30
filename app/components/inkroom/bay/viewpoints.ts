import { eyeY, eyeZ, landingX, landingZ, nearZ, pavementY, personHeight, surveyMetres, surveyScale, waterLevel } from './survey'

export type Pose={x:number;y:number;z:number;yaw:number;pitch:number;fov:number}
export type Viewpoint=Pose & {name:string}

function frame(name:string,x:number,y:number,z:number,dx:number,dy:number,dz:number,fov:number):Viewpoint{
  return {name,x:x*surveyScale,y:eyeY+(y-eyeY)*surveyScale,z:eyeZ+(z-eyeZ)*surveyScale,
    yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),fov}
}

const standing=(height:number)=>height+(personHeight-.12)/surveyMetres
export const promenadeView=frame('滨江步道',15.8,standing(pavementY),nearZ+1.02,-1,.032,-.55,54)
const pier=frame('渡轮码头',landingX+5.8,waterLevel+1.87,landingZ+6.5,-5.2,-1.02,-6,39)
const aerial=frame('桥上空',-41,waterLevel+16,-49,25,-10,-78,43)
// Centre station of span() in scripts/art/bay.py, after survey quantization.
const bridge=frame('桥面',-49,standing(waterLevel+520*2.65/256),-78,49,0,-60,58)
export const viewpoints=[
  pier,
  promenadeView,
  bridge,
  aerial,
]

export function landingView(x:number,z:number){
  const at=(view:Pose)=>Math.hypot(view.x-x,view.z-z)<1
  if(at(aerial))return bridge
  if(at(pier))return frame('浮码头',landingX,waterLevel+.5,landingZ-.84,0,0,-1,54)
  return promenadeView
}

const key='inkroom-bay-views-v1'
export function readViews():Viewpoint[]{
  try{
    const values:unknown=JSON.parse(localStorage.getItem(key)??'[]')
    if(Array.isArray(values))return values.filter(v=>v && typeof v.name==='string' && v.name.trim()
      && [v.x,v.y,v.z,v.yaw,v.pitch,v.fov].every(Number.isFinite)
      && Math.abs(v.pitch)<=1.54 && v.fov>=15 && v.fov<=90)
  }catch{}
  return []
}

export function writeViews(views:Viewpoint[]){
  try{
    localStorage.setItem(key,JSON.stringify(views))
    return true
  }catch{return false}
}
