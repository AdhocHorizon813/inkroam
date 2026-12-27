import { computed, ref } from 'vue'

export const rates = [1, 10, 60, 300, 600]
export function localDay(d=new Date()){
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function advanceDay(day:string,minutes:number){
  const stamp=Date.parse(day+'T00:00:00Z')+Math.floor(minutes/1440)*86400000
  return {day:new Date(stamp).toISOString().slice(0,10),minutes:minutes%1440}
}

// The scene samples fractional minutes on its own animation frame. Only the
// displayed minute is reactive, so lighting doesn't re-render the toolbar.
export function useRoomClock(relight:(minutes:number,day:string)=>void) {
  const day=ref(localDay())
  const minutes = ref(990)
  const speed = ref(60)
  const running = ref(false)
  const time = computed(() => [Math.floor(minutes.value/60), minutes.value%60]
    .map(value=>String(value).padStart(2,'0')).join(':'))
  const daylight = computed(() => minutes.value>=365 && minutes.value<1120)
  let position = minutes.value
  let last: number | undefined
  let active = false
  let editing = false

  function frame(now:number) {
    // A frame timestamp may precede an input event in the same frame.
    if (last===undefined || now<=last) return
    position += (now-last)*speed.value/60000
    if(position>=1440){
      day.value=advanceDay(day.value,position).day
      position%=1440
    }
    last = now
    minutes.value = Math.floor(position)
    relight(position,day.value)
  }
  function pause() {
    frame(performance.now())
    last=undefined
  }
  function sync() {
    pause()
    if (!active || editing || !running.value) return
    last=performance.now()
  }
  function setTime(n:number) {
    if(!Number.isFinite(n)) return
    position=minutes.value=Math.max(0,Math.min(1439,Math.round(n)))
    if(last!==undefined) last=performance.now()
    relight(position,day.value)
  }
  function setDay(value:string){
    if(!/^\d{4}-\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse(value)))return
    day.value=value
    relight(position,day.value)
  }
  function setSpeed(n:number) {
    if (!rates.includes(n)) return
    pause()
    speed.value=n
    running.value=true
    sync()
  }
  function toggle() {
    running.value=!running.value
    sync()
  }
  function edit(value:boolean) {
    editing=value
    sync()
  }
  function start(signal:AbortSignal) {
    if (signal.aborted || active) return
    active=true
    document.addEventListener('visibilitychange',sync,{signal})
    signal.addEventListener('abort',()=>{active=false;pause()},{once:true})
    sync()
  }
  function restore(value:Record<string,unknown>) {
    const m=value.minutes
    if(typeof m==='number' && m>=0 && m<1440) {
      position=m
      minutes.value=Math.floor(m)
    }
    if(typeof value.speed==='number' && rates.includes(value.speed)) speed.value=value.speed
    running.value=value.running===true
    if(typeof value.day==='string')setDay(value.day)
    if(running.value && typeof value.savedAt==='number' && value.savedAt>0){
      const elapsed=Math.max(0,Date.now()-value.savedAt)*speed.value/60000
      const next=advanceDay(day.value,position+elapsed)
      day.value=next.day
      position=next.minutes
      minutes.value=Math.floor(position)
    }
  }
  function snapshot() {
    return { day:day.value,savedAt:Date.now(),minutes:position, speed:speed.value, running:running.value }
  }
  return { day,setDay,minutes,time,daylight,speed,running,toggle,setSpeed,setTime,edit,start,frame,restore,snapshot }
}
