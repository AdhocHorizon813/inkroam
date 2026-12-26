export const ambienceLabels={rain:'雨声',wind:'风声',waves:'海浪声',city:'远处城市声'}
export type Ambience=keyof typeof ambienceLabels

// Each Sound recording has a baked crossfade. Decode only the requested
// layer, then let the audio clock loop it independently of rendering.
export async function startAmbience(ctx:AudioContext,kind:Ambience,baseURL:string,signal:AbortSignal){
  const url=baseURL.replace(/\/$/,'')+'/audio/inkroom/'+kind+'.mp3'
  const [,response]=await Promise.all([ctx.resume(),fetch(url,{signal})])
  if(!response.ok)throw new Error('Missing ambience: '+kind)
  const buffer=await ctx.decodeAudioData(await response.arrayBuffer())
  if(signal.aborted || ctx.state==='closed')return

  const source=ctx.createBufferSource()
  const bus=ctx.createGain()
  source.buffer=buffer
  source.loop=true
  bus.gain.value=0
  source.connect(bus).connect(ctx.destination)
  source.onended=()=>bus.disconnect()
  source.start()
  bus.gain.setTargetAtTime(.28,ctx.currentTime,.22)
  signal.addEventListener('abort',()=>{
    bus.gain.setTargetAtTime(0,ctx.currentTime,.06)
    source.stop(ctx.currentTime+.42)
  },{once:true})
}
