import * as T from 'three'
import { landingX, landingZ, surveyMetres } from './survey'

export const dwell=24
export const firstArrival=19

export function ferryService(beam:number,speed:number){
  const z=landingZ+(beam/2+.7)/surveyMetres
  // Leave parallel to the pontoon, turn out into the channel, then
  // return on its river side. The two ends share a horizontal tangent.
  const path=new T.CatmullRomCurve3([
    [landingX,z],[24,z+.06],[21,z+.45],[15,z+2],[9,z+9],[11,-111],[23,-104],
    [46,-104],[58,-109],[57,-115],[46,-121],[36,z+2.8],[31,z+.45],[28,z+.06],
  ].map(([x,p])=>new T.Vector3(x,0,p)),true)
  path.arcLengthDivisions=3200
  const length=path.getLength(),cruise=Math.abs(speed)/surveyMetres
  const ramp=36,travel=length/cruise+ramp
  const period=travel+dwell
  const position=new T.Vector3(),direction=new T.Vector3()
  function sample(seconds:number){
    const t=T.MathUtils.euclideanModulo(seconds-firstArrival,period)-dwell
    // Integrated linear speed ramp. A stopped boat keeps its heading.
    const edge=Math.max(0,Math.min(t,travel-t))
    const run=cruise*(edge<ramp?edge*edge/(2*ramp):edge-ramp/2)
    const u=t>travel/2?1-run/length:run/length
    path.getPointAt(u,position)
    path.getTangentAt(u,direction)
    return {x:position.x,z:position.z,yaw:Math.atan2(-direction.z,direction.x),power:Math.min(1,edge/ramp)}
  }
  return {sample,period}
}
