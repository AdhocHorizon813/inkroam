export const weatherLabels={
  blue:'蓝调时刻',cloudy:'阴天',rain:'雨天',fog:'雾天',snow:'雪天',
  clearingRain:'雨后初晴',clearingSnow:'雪后初晴',
  air:'大气效果',linked:'环境光照联动',
}
export type Effect=keyof typeof weatherLabels
export const precisionLabels={
  cloudPrecision:'天空体积云',
  mountainPrecision:'山体云雾',
  riverPrecision:'江面实时倒影',
}
export type PrecisionKey=keyof typeof precisionLabels
export const precisions=[25,50,75,100] as const
export type Precision=typeof precisions[number]
export const performanceLabels={
  contactShadows:'接触阴影',traffic:'城市车流',windowDrops:'玻璃雨滴',
  pedestrians:'滨江行人',aircraft:'远处航班',shoreWaves:'岸边涟漪',steam:'杯中热气',
  softShadows:'软阴影',gtao:'GTAO 环境遮蔽',reflections:'湿地倒影',exposure:'自动曝光',dof:'摄影景深',
  seasons:'四季植被',festivals:'节日灯饰',fireworks:'跨年烟花',weatherMemory:'天气记忆',
}
export type Conditions=Record<Effect | keyof typeof performanceLabels | 'autoWeather',boolean> & Record<PrecisionKey,Precision>
function precision(value:unknown){
  return precisions.find(p=>p===value)??100
}
export function conditions(saved?:Partial<Conditions>):Conditions{
  return {
    contactShadows:saved?.contactShadows!==false,
    traffic:saved?.traffic!==false,
    pedestrians:saved?.pedestrians!==false,
    aircraft:saved?.aircraft!==false,
    shoreWaves:saved?.shoreWaves!==false,
    steam:saved?.steam!==false,
    softShadows:saved?.softShadows!==false,gtao:saved?.gtao===true,
    reflections:saved?.reflections!==false,exposure:saved?.exposure!==false,dof:saved?.dof===true,
    seasons:saved?.seasons!==false,festivals:saved?.festivals!==false,fireworks:saved?.fireworks!==false,
    weatherMemory:saved?.weatherMemory!==false,
    windowDrops:saved?.windowDrops!==false,
    autoWeather:saved?.autoWeather===true,
    cloudPrecision:precision(saved?.cloudPrecision),
    // Older profiles had one precision for both volume passes.
    mountainPrecision:precision(saved?.mountainPrecision===undefined ? saved?.cloudPrecision : saved.mountainPrecision),
    riverPrecision:precision(saved?.riverPrecision),
    blue:saved?.blue===true,cloudy:saved?.cloudy===true,fog:saved?.fog===true,
    rain:saved?.rain===true,snow:saved?.snow===true,
    clearingRain:saved?.clearingRain===true,clearingSnow:saved?.clearingSnow===true,
    air:saved?.air!==false,linked:saved?.linked!==false,
  }
}

export function toggleEffect(state:Conditions,key:Effect){
  const enabled=!state[key]
  if(enabled){
    if(key==='rain'||key==='snow'||key==='clearingRain'||key==='clearingSnow'){
      state.rain=state.snow=state.clearingRain=state.clearingSnow=false
      if(key==='clearingRain'||key==='clearingSnow')state.cloudy=false
    }else if(key==='cloudy')state.clearingRain=state.clearingSnow=false
  }
  state[key]=enabled
}
