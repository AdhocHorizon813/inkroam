// The hall, camera and book use scene units. One survey unit represents
// ten metres on the quay, including the river, vessels and mountain mesh.
// Register the survey at the original panoramic eye to keep its composition.
export const personHeight=1.75
export const unitsPerMetre=2.4
export const surveyMetres=10
export const surveyScale=surveyMetres*unitsPerMetre
export const floorY=-.75*unitsPerMetre
export const eyeY=floorY+(personHeight-.12)*unitsPerMetre
export const eyeZ=38
export const bayFar=1080*surveyScale
export const surveyGLSL=`
  const float surveyScale=${surveyScale.toFixed(1)};
  const vec3 origin=vec3(0.,${eyeY},${eyeZ}.);
  vec3 bayFog(vec3 base,float dist,float darkness,float strength){
    vec3 grey=mix(vec3(.48,.55,.63),vec3(.027,.036,.070),darkness);
    return mix(base,grey*1.17,strength*(1.-exp(-dist*.008)));
  }
  vec3 surveyPoint(vec3 p){return origin+(p-origin)/surveyScale;}
`

// Y-up world coordinates. The Blender survey uses Z up, with the far
// bank centred at y=0. The near inlet reaches y=-84 below the study.
export const waterLevel=-5.6
export const bankZ=-140
export const nearZ=bankZ+168
export const channelZ=bankZ+53
export const pavementY=waterLevel+69*2.65/256
// Centre ferry pier and rubber fenders in scripts/art/bay.py.
export const landingX=26
export const landingZ=shoreline(landingX)+2*3.22

export function shoreline(x:number){
  // Same three headlands as coast() in scripts/art/bay.py.
  const lobe=(center:number,width:number)=>Math.exp(-(((x/2-center)/width)**2))
  return bankZ-2*(4*lobe(-4,19)-9*lobe(34,24)-6*lobe(-46,18))
}
