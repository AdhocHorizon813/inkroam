// Y-up world coordinates. The Blender survey uses Z up, with the far
// bank centred at y=0 and the near embankment at y=-64.
export const waterLevel=-5.6
export const bankZ=-140
export const nearZ=bankZ+128
export const channelZ=bankZ+53

export function shoreline(x:number){
  // Same three headlands as coast() in scripts/art/bay.py.
  const lobe=(center:number,width:number)=>Math.exp(-(((x/2-center)/width)**2))
  return bankZ-2*(4*lobe(-4,19)-9*lobe(34,24)-6*lobe(-46,18))
}
