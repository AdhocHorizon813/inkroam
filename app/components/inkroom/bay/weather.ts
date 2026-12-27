import type { Conditions } from './conditions'

export type WeatherFrame={
  // Fog extinction per survey unit (10 m). Other channels are in [0,1].
  cover:number; fog:number; rain:number; snow:number
  wet:number; frost:number; glass:number
}

function smooth(a:number,b:number,x:number){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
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
  const peak=185+65*seed
  const clouds=smooth(8,peak-38,t)*(1-smooth(peak+100,490,t))
  const shower=smooth(peak-74,peak,t)*(1-smooth(peak+56,peak+144,t))
  const strength=.79+.16*Math.sin(t*.057+seed*12)+.05*Math.sin(t*.137)
  const water=mist?0:shower*strength
  const residue=mist?0:smooth(peak-74,peak+10,t)*(1-smooth(peak+140,592,t))
  const fog=(mist?.94:.12+.26*seed)*smooth(20,peak,t)*(1-smooth(peak+63,474,t))
  const frame:WeatherFrame={
    cover:clouds*(mist?.74:snowing?.87:.94),fog:fog*.008,
    rain:snowing?0:water,snow:snowing?water:0,
    wet:snowing?0:residue,frost:snowing?residue:0,
    glass:snowing||mist?0:smooth(peak-74,peak-12,t)*(1-smooth(peak+75,peak+205,t)),
  }
  const label=water>.03 ? (snowing?'飘雪':water>.66?'阵雨':'小雨')
    :fog>.5?'雾天':residue>.04?(snowing?'雪后初晴':'雨后初晴'):frame.cover>.55?'阴天':frame.cover>.12?'多云':'晴天'
  return {frame,label}
}

function manual(s:Conditions):WeatherFrame{
  const rain=s.rain?s.rainIntensity:0,snow=s.snow?s.snowIntensity:0
  const rate=Math.max(rain,snow)
  return {
    cover:rate?Math.max(s.cloudy?.84:0,.6+.4*Math.sqrt(rate)):s.cloudy?.84:(s.clearingRain||s.clearingSnow)?.18:0,
    // About 5% contrast remains at the selected distance.
    fog:s.fog?30/s.visibility:0,rain,snow,
    wet:rain?.42+.58*Math.sqrt(rain):s.clearingRain?.84:0,
    frost:snow?Math.sqrt(snow):+s.clearingSnow,
    glass:rain?rain**.65:s.clearingRain?.24:0,
  }
}

export function weatherCycle(){
  let automatic=false,started=0,duration=3200
  let from:WeatherFrame|undefined, target:WeatherFrame|undefined
  function sample(ms:number):WeatherFrame{
    const goal=automatic?weatherAt(ms).frame:target!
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
      from=target && !instant?sample(ms):undefined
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
    sample,
  }
}

// Surface water outlasts a ten-minute weather front. Use wall time, like
// weatherAt, so accelerated sunset previews do not instantly dry the pavement.
export function rainHistory(){
  const key='inkroom-last-rain'
  let last=0
  try{last=Number(localStorage.getItem(key))||0}catch{}
  return (ms:number,rain:number,automatic:boolean,wet:number)=>{
    if(automatic && ms-last>600000){
      // Recover a shower that passed while the page was closed.
      const start=Math.floor(ms/600000)*600000
      for(let i=0;i<4;i++){
        const t=start+240000-i*600000
        if(t<=ms && weatherAt(t).frame.rain>.25){last=Math.max(last,t);break}
      }
    }
    // Do not let the first few drops snap a dry street to the retained
    // water level while the rain transition is still filling the hollows.
    if(rain>.15 && wet>=.68 && ms-last>=60000){
      last=ms
      try{localStorage.setItem(key,String(ms))}catch{}
    }
    return last>0 && last<=ms?.68*(1-smooth(0,18*3600000,ms-last)):0
  }
}
