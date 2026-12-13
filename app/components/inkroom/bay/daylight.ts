import * as T from 'three'

const { smoothstep, degToRad }=T.MathUtils
const latitude=degToRad(36),declination=degToRad(-8)
const color=(hex:number)=>new T.Color(hex)

// Keep the same linear RGB light for Three's physical materials and the
// custom shaders. Only the amount of light reaching a surface varies.
export function bayDaylight(){
  const solar=new T.Vector3(),moon=new T.Vector3(-.096,.045,-1).normalize()
  const sunDir=new T.Vector3()
  const sunColor=new T.Color(),sunLight=new T.Color(),skyLight=new T.Color()
  const topSky=new T.Color(),horizon=new T.Color()
  const zenith=color(0x428fd2),pale=color(0xd5eaff)
  const morning=color(0xffc692),evening=color(0xff9864)
  const dawn=color(0x596eaa),sunset=color(0x685695)
  const blueHour=color(0x253d7b),midnight=color(0x091632)
  const dayFill=color(0xe2eeff),warmFill=color(0xffdfbf),coolFill=color(0xacc9fc)
  const lateFill=color(0xc3b9ea),nightFill=color(0x8595cb)
  const uniforms={
    solar:{value:solar},moon:{value:moon},sunDir:{value:sunDir},
    topSky:{value:topSky},horizon:{value:horizon},
    sunLight:{value:sunLight},skyLight:{value:skyLight},
    night:{value:1},dusk:{value:0},
  }
  return {
    uniforms,
    time(minutes:number){
      // South-facing window, +X west. Noon is local solar noon.
      const angle=(minutes/60-12)*Math.PI/12
      const noon=Math.cos(declination)*Math.cos(angle)
      const polar=Math.sin(declination)
      solar.set(
        Math.cos(declination)*Math.sin(angle),
        Math.cos(latitude)*noon+Math.sin(latitude)*polar,
        Math.cos(latitude)*polar-Math.sin(latitude)*noon,
      )
      const y=solar.y
      const west=smoothstep(solar.x,-.5,.5)
      const clear=smoothstep(y,-.025,.4)
      const night=1-smoothstep(y,-.275,.065)
      const dusk=Math.exp(-((y/.164)**2))
      uniforms.night.value=night
      uniforms.dusk.value=dusk
      sunDir.copy(solar).lerp(moon,1-smoothstep(y,-.12,.015)).normalize()

      // Short wavelengths fall off faster on a long slant path. A little
      // extra evening haze differentiates the two sides of solar noon.
      const path=Math.max(0,1/Math.sqrt(Math.max(0,y)**2+.005)-1.43)*(1+.34*west)
      sunColor.setRGB(1,.97*Math.exp(-.108*path),.9*Math.exp(-.285*path))
      const power=smoothstep(y,-.014,.055)*Math.exp(-.047*path)
      sunLight.copy(sunColor).multiplyScalar(power)

      topSky.copy(dawn).lerp(sunset,west).lerp(zenith,clear).lerp(midnight,night)
      horizon.copy(morning).lerp(evening,west).lerp(pale,clear).lerp(blueHour,night)
      skyLight.copy(coolFill).lerp(lateFill,west).lerp(dayFill,clear)
        .lerp(warmFill,dusk*.19).lerp(nightFill,night)
      return {dir:sunDir, sunColor, power, skyLight, night, lamp:1-smoothstep(y,-.11,.34)}
    },
  }
}
