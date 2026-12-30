import type { Conditions } from './conditions'

export type WeatherFrame={
  // Fog extinction per survey unit (10 m). Other channels are in [0,1].
  cover:number; fog:number; rain:number; snow:number
  wet:number; frost:number; glass:number
  cumulus:number; convection:number; thunder:number
}

function smooth(a:number,b:number,x:number){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}

// Heights are virtual kilometres in the volume pass. Keep the base
// above the river even in a downpour, but within the upper city blocks.
export function summerLowering(rain:number,rainLowClouds=false){
  const extra=rainLowClouds ? .45*Math.sqrt(Math.max(0,Math.min(1,rain))) : 0
  return .31+extra
}

// Local season, not a forecast. Each ten-minute front is reproducible
// after closing the room. Both ends are dry so there is no boundary pop.
export function weatherAt(ms:number){
  const slot=Math.floor(ms/600000)
  const t=(ms-slot*600000)/1000
  const month=new Date(slot*600000).getMonth()
  const seed=(slot*347%997)/997
  const winter=month===11 || month<2
  const snowing=winter && seed<.34
  const mist=seed>.84
  const summer=month>=5 && month<=7
  // Some summer fronts dissipate in place without producing a shower.
  if(summer && seed>=.51 && !mist){
    const cumulus=smooth(4,98,t)*(1-smooth(455,596,t))
    const frame:WeatherFrame={
      cumulus,convection:0,thunder:0,cover:0,fog:0,rain:0,snow:0,wet:0,frost:0,glass:0,
    }
    return {frame,label:cumulus>.4?'夏日积云':'晴天'}
  }
  const peak=185+65*seed
  const clouds=smooth(8,peak-38,t)*(1-smooth(peak+100,490,t))
  const shower=smooth(peak-74,peak,t)*(1-smooth(peak+56,peak+144,t))
  const strength=.79+.16*Math.sin(t*.057+seed*12)+.05*Math.sin(t*.137)
  const water=mist?0:shower*strength
  const residue=mist?0:smooth(peak-74,peak+10,t)*(1-smooth(peak+56,592,t))
  const fog=(mist?.94:.12+.26*seed)*smooth(20,peak,t)*(1-smooth(peak+63,474,t))
  // Towers build before the rain. Only some summer fronts mature
  // into thunderstorms, and the anvil lingers beyond the shower.
  const convection=summer && seed<.73 ? smooth(15,peak-60,t)*(1-smooth(peak+105,525,t)) : 0
  const thunder=summer && seed<.38 ? smooth(peak-92,peak,t)*(1-smooth(peak+60,peak+134,t)) : 0
  const frame:WeatherFrame={
    // Keep the same wind tile under the anvil through the shower.
    // Do not swap back to the ordinary deck as soon as rain begins.
    cumulus:summer && seed<.51 ? smooth(3,52,t)*(1-smooth(peak+144,520,t)):0,
    convection,thunder,
    cover:clouds*(mist?.74:snowing?.87:.94),fog:fog*.008,
    rain:snowing?0:water,snow:snowing?water:0,
    wet:snowing?0:residue,frost:snowing?residue:0,
    glass:snowing||mist?0:smooth(peak-74,peak-12,t)*(1-smooth(peak+75,peak+205,t)),
  }
  const label=frame.cumulus>.38 && convection<.48 && water<=.03 ? '夏日积云' : thunder>.48 ? '雷暴云' : convection>.48 && water<=.03 ? '积雨云' : water>.03 ? (snowing?'飘雪':water>.66?'阵雨':'小雨')
    :fog>.5?'雾天':residue>.04?(snowing?'雪后初晴':'雨后初晴'):frame.cover>.55?'阴天':frame.cover>.12?'多云':'晴天'
  return {frame,label}
}

function manual(s:Conditions):WeatherFrame{
  const rain=s.rain?s.rainIntensity:0,snow=s.snow?s.snowIntensity:0
  const rate=Math.max(rain,snow)
  return {
    cumulus:+s.cumulus,
    convection:s.cumulonimbus||s.thunderhead?1:0,thunder:s.thunderhead?1:0,
    cover:rate?Math.max(s.cloudy?.84:0,.6+.4*Math.sqrt(rate)):s.cloudy?.84:s.thunderhead?.52:(s.clearingRain||s.clearingSnow)?.18:0,
    // About 5% contrast remains at the selected distance.
    fog:s.fog?30/s.visibility:0,rain,snow,
    wet:rain?.42+.58*Math.sqrt(rain):s.clearingRain?.84:0,
    frost:snow?Math.sqrt(snow):+s.clearingSnow,
    glass:rain?rain**.65:s.clearingRain?.24:0,
  }
}

const drainTime=240000
export function weatherCycle(){
  let automatic=false,started=0,duration=3200
  let snowStart=0,snowEnd=0,baseFrost=0
  let clearingAt=-Infinity
  let from:WeatherFrame|undefined, target:WeatherFrame|undefined
  function sample(ms:number):WeatherFrame{
    let goal=automatic?weatherAt(ms).frame:target!
    if(!automatic && snowEnd>snowStart){
      const fraction=smooth(snowStart,snowEnd,ms)
      const end=goal.snow?goal.frost:0
      goal={...goal,frost:baseFrost+(end-baseFrost)*fraction}
      if(!goal.snow)goal.wet=baseFrost*1.9*fraction*(1-fraction)
    }
    if(!automatic && clearingAt!==-Infinity){
      const left=Math.max(0,1-(ms-clearingAt)/drainTime)
      goal={...goal,wet:goal.wet*left,glass:goal.glass*left}
    }
    if(!from)return goal
    const t=smooth(0,duration,ms-started)
    if(t===1){from=undefined;return goal}
    const result={...goal}
    for(const key of Object.keys(result) as (keyof WeatherFrame)[]){
      result[key]=from[key]+(goal[key]-from[key])*t
    }
    return result
  }
  return {
    set(s:Conditions,ms:number,instant=false){
      const next=manual(s)
      // Precision and lighting controls must not restart a passing shower.
      if(target && automatic===s.autoWeather &&
        (automatic || (Object.keys(next) as (keyof WeatherFrame)[]).every(k=>target![k]===next[k])))return
      const previous=target?sample(ms):undefined
      // Let manual snowfall build over time and retain the actual snowpack
      // when clearing. Automatic weather already carries a time-based cover.
      snowStart=snowEnd=ms
      if(!s.autoWeather && (next.snow || s.clearingSnow)){
        baseFrost=previous?.frost || (next.snow?next.frost*.28:1)
        snowEnd+=next.snow?45000:360000
      }
      from=instant?undefined:previous
      // The clearing preset supplies a finite initial puddle only when
      // selected from dry weather. After rain keep the actual waterline.
      if(s.autoWeather || !s.clearingRain)clearingAt=-Infinity
      else if(clearingAt===-Infinity)clearingAt=previous?.rain ? ms-drainTime : ms
      // A slider should track the hand. Keep the longer transition when
      // a front arrives, departs or changes between rain and snow.
      duration=target && !automatic && !s.autoWeather &&
        (!!target.rain===!!next.rain && !!target.snow===!!next.snow && !!target.fog===!!next.fog)
        && (target.fog!==next.fog || target.rain!==next.rain || target.snow!==next.snow) ? 380 : 3200
      started=ms
      automatic=s.autoWeather
      target=next
    },
    get active(){return automatic || !!from},
    settling(ms:number){return ms<snowEnd},
    sample,
  }
}

// Standing water drains over minutes. The much slower surface stain only
// darkens the pavement and cannot hold a puddle at a fixed minimum depth.
export function rainHistory(){
  const key='inkroom-last-rain'
  let last=-Infinity,peak=0,saved=-Infinity,wasRaining=false,initialized=false
  return (ms:number,rain:number,automatic:boolean,wet:number,memory=true)=>{
    if(!initialized && memory){
      try{
        const data=JSON.parse(localStorage.getItem(key)??'null')
        const stamp=typeof data==='number'?data:data?.time
        if(Number.isFinite(stamp) && stamp<=ms){
          saved=last=stamp
          // Earlier versions persisted only the timestamp.
          if(typeof data==='number')peak=.68
          else if(Number.isFinite(data.wet))peak=Math.min(1,Math.max(0,data.wet))
        }
      }catch{}
    }
    initialized=true
    if(automatic && memory && ms-last>600000){
      // Recover a shower that passed while the page was closed.
      const start=Math.floor(ms/600000)*600000
      for(let i=0;i<4;i++){
        const t=start+240000-i*600000
        if(t>ms || t<=last)continue
        const past=weatherAt(t).frame
        if(past.rain>.25){last=t;peak=past.wet;break}
      }
    }
    const retained=Math.max(0,peak-Math.max(0,ms-last)/drainTime)
    if(wet>0 && wet>=retained){
      last=ms
      peak=wet
    }
    if(memory && last>saved && (ms-saved>=15000 || (wasRaining && !rain))){
      saved=last
      try{localStorage.setItem(key,JSON.stringify({time:last,wet:peak}))}catch{}
    }
    wasRaining=rain>0
    const damp=memory?peak*.32*(1-smooth(0,18*3600000,ms-last)):0
    return {water:Math.max(wet,retained),damp}
  }
}
