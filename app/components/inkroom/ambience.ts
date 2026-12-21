export const ambienceLabels={rain:'雨声',wind:'风声',waves:'海浪声',city:'远处城市声'}
export type Ambience=keyof typeof ambienceLabels

// Two independently filtered noise bands per sound. The slow oscillators
// have different periods so the sound doesn't repeat at the loop boundary.
export function startAmbience(ctx:AudioContext,kind:Ambience){
  const bus=ctx.createGain()
  bus.gain.value=0
  bus.connect(ctx.destination)
  const sources:AudioScheduledSourceNode[]=[]
  function modulate(param:AudioParam,hz:number,depth:number){
    const osc=ctx.createOscillator(),amount=ctx.createGain()
    amount.gain.value=depth
    osc.frequency.value=hz
    osc.connect(amount).connect(param)
    sources.push(osc)
  }
  function band(hz:number,q:number,volume:number,rate:number,depth:number){
    const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*4.7),ctx.sampleRate)
    const samples=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
    const src=ctx.createBufferSource(),tone=ctx.createBiquadFilter(),gain=ctx.createGain()
    src.buffer=buffer
    src.loop=true
    tone.type='bandpass'
    tone.frequency.value=hz
    tone.Q.value=q
    gain.gain.value=volume
    modulate(gain.gain,rate,depth*volume)
    modulate(tone.frequency,rate*.41,hz*.16)
    src.connect(tone).connect(gain).connect(bus)
    sources.push(src)
  }
  switch(kind){
    case 'rain':
      band(2300,.8,.044,.23,.08)
      band(7700,1.6,.021,.37,.13)
      break
    case 'wind':
      band(240,.88,.124,.073,.64)
      band(610,3.8,.05,.117,.75)
      break
    case 'waves':
      band(310,.7,.122,.117,.68)
      band(1880,1.1,.041,.121,.94)
      break
    case 'city':
      band(131,.6,.112,.035,.14)
      band(740,1.4,.038,.083,.45)
      break
  }
  for(const src of sources)src.start()
  bus.gain.setTargetAtTime(1,ctx.currentTime,.28)
  return ()=>{
    bus.gain.setTargetAtTime(0,ctx.currentTime,.074)
    sources[0]!.onended=()=>bus.disconnect()
    for(const src of sources)src.stop(ctx.currentTime+.55)
  }
}
