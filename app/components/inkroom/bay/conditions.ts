export const weatherLabels={
  blue:'蓝调时刻',cloudy:'阴天',rain:'雨天',fog:'雾天',snow:'雪天',
  cumulus:'夏日积云',cumulonimbus:'夏日积雨云',thunderhead:'雷暴云',
  clearingRain:'雨后初晴',clearingSnow:'雪后初晴',
  creamyClouds:'奶油云',rainLowClouds:'雨天低云',air:'大气效果',linked:'环境光照联动',
}
export type Effect=keyof typeof weatherLabels
export const intensities=[
  {label:'微小',rate:.05},{label:'小',rate:.15},{label:'中',rate:.34},
  {label:'大',rate:.56},{label:'暴',rate:.78},{label:'大暴',rate:1},
] as const
export const visibilities=[50,75,100,150,200,250,300,400,500,600,750,1000,1250,1500,2000,2500,3000,3750,5000,6500,8000,10000] as const
function intensity(value:unknown){
  return intensities.find(level=>level.rate===value)?.rate??intensities[2].rate
}
export const precisionLabels={
  cloudPrecision:'天空体积云',
  mountainPrecision:'山体云雾',
  riverPrecision:'江面实时倒影',
}
export type PrecisionKey=keyof typeof precisionLabels
export const precisions=[25,50,75,100] as const
export type Precision=typeof precisions[number]
export const cloudShadowSizes=[0,128,256,384,512,768,1024,1536,2048,3072,4096,6144,8192,12288,16384] as const
export type CloudShadowSize=typeof cloudShadowSizes[number]
export const cloudShadowRates=['auto',1,2,3,4,5,6,8,10,12,15,20,24,30,45,60,90,120,'frame'] as const
export type CloudShadowRate=typeof cloudShadowRates[number]
export function supportedCloudShadowSize(size:CloudShadowSize,limit:number):CloudShadowSize{
  return cloudShadowSizes.findLast(n=>n<=size && n<=limit)??0
}
export function cloudShadowResolution(size:CloudShadowSize,level:number){
  return size || (level>1?512:level>.5?384:256)
}
export const shadowSizes=Array.from({length:17},(_,i)=>i*1024)
export const shadowDistances=Array.from({length:29},(_,i)=>20+i*10)
export const defaultShadowDistance=80
export type ShadowSize=typeof shadowSizes[number]
export function shadowResolution(size:ShadowSize,level:number,bay:boolean,limit:number){
  const automatic=(bay?1024:512)*2**level
  return Math.min(size||automatic,limit)
}
export const performanceLabels={
  cloudShadows:'积云投影',cloudPCSS:'云影自适应 PCSS',
  contactShadows:'接触阴影',traffic:'城市车流',windowDrops:'玻璃雨滴',
  lensDrops:'室外镜头雨滴',treeWind:'街树随风摆动',streetSnow:'街面积雪',
  pedestrians:'滨江行人',aircraft:'远处航班',shoreWaves:'岸边涟漪',steam:'杯中热气',
  softShadows:'软阴影',objectPCSS:'物体自适应 PCSS',gtao:'GTAO 环境遮蔽',reflections:'湿地倒影',exposure:'自动曝光',dof:'摄影景深',
  seasons:'四季植被',classicTrees:'原版多面体树',festivals:'节日灯饰',fireworks:'跨年烟花',weatherMemory:'天气记忆',
}
export type Conditions=Record<Effect | keyof typeof performanceLabels | 'autoWeather',boolean> & Record<PrecisionKey,Precision> & {
  rainIntensity:typeof intensities[number]['rate']
  snowIntensity:typeof intensities[number]['rate']
  visibility:typeof visibilities[number]
  shadowSize:ShadowSize
  cloudShadowSize:CloudShadowSize
  cloudShadowRate:CloudShadowRate
  shadowDistance:number
}
function precision(value:unknown){
  return precisions.find(p=>p===value)??100
}
export function conditions(saved?:Partial<Conditions>):Conditions{
  return {
    contactShadows:saved?.contactShadows!==false,
    cloudShadows:saved?.cloudShadows===true,
    cloudPCSS:saved?.cloudPCSS===true,
    objectPCSS:saved?.objectPCSS===true,
    cloudShadowSize:cloudShadowSizes.find(size=>size===saved?.cloudShadowSize)??0,
    cloudShadowRate:cloudShadowRates.find(rate=>rate===saved?.cloudShadowRate)??'auto',
    classicTrees:saved?.classicTrees===true,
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
    lensDrops:saved?.lensDrops!==false,
    treeWind:saved?.treeWind!==false,
    streetSnow:saved?.streetSnow!==false,
    autoWeather:saved?.autoWeather===true,
    rainIntensity:intensity(saved?.rainIntensity),
    snowIntensity:intensity(saved?.snowIntensity),
    visibility:visibilities.find(m=>m===saved?.visibility)??3750,
    shadowSize:shadowSizes.find(n=>n===saved?.shadowSize)??0,
    shadowDistance:shadowDistances.find(n=>n===saved?.shadowDistance)??defaultShadowDistance,
    cloudPrecision:precision(saved?.cloudPrecision),
    // Older profiles had one precision for both volume passes.
    mountainPrecision:precision(saved?.mountainPrecision===undefined ? saved?.cloudPrecision : saved.mountainPrecision),
    riverPrecision:precision(saved?.riverPrecision),
    blue:saved?.blue===true,cloudy:saved?.cloudy===true,fog:saved?.fog===true,
    cumulus:saved?.cumulus===true && !saved.cumulonimbus && !saved.thunderhead && !saved.snow && !saved.clearingSnow,
    cumulonimbus:saved?.cumulonimbus===true && !saved?.thunderhead,thunderhead:saved?.thunderhead===true,
    rain:saved?.rain===true,snow:saved?.snow===true,
    clearingRain:saved?.clearingRain===true,clearingSnow:saved?.clearingSnow===true,
    creamyClouds:saved?.creamyClouds===true,
    rainLowClouds:saved?.rainLowClouds===true,
    air:saved?.air!==false,linked:saved?.linked!==false,
  }
}

export function toggleEffect(state:Conditions,key:Effect){
  const enabled=!state[key]
  if(enabled){
    if(key==='cumulus'||key==='cumulonimbus'||key==='thunderhead'){
      state.cumulus=state.cumulonimbus=state.thunderhead=state.snow=state.clearingSnow=false
    }
    if(key==='snow'||key==='clearingSnow')state.cumulus=state.cumulonimbus=state.thunderhead=false
    if(key==='rain'||key==='snow'||key==='clearingRain'||key==='clearingSnow'){
      state.rain=state.snow=state.clearingRain=state.clearingSnow=false
      if(key==='clearingRain'||key==='clearingSnow')state.cloudy=false
    }else if(key==='cloudy')state.clearingRain=state.clearingSnow=false
  }
  state[key]=enabled
}
