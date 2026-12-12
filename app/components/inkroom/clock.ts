import { computed, ref } from 'vue'

export const rates = [1, 10, 60, 300, 600]

// The scene samples fractional minutes on its own animation frame. Only the
// displayed minute is reactive, so lighting doesn't re-render the toolbar.
export function useRoomClock(relight:(minutes:number)=>void) {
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
    position = (position + (now-last)*speed.value/60000) % 1440
    last = now
    minutes.value = Math.floor(position)
    relight(position)
  }
  function pause() {
    frame(performance.now())
    last=undefined
  }
  function sync() {
    pause()
    if (!active || editing || !running.value || document.hidden) return
    last=performance.now()
  }
  function setTime(n:number) {
    if(!Number.isFinite(n)) return
    position=minutes.value=Math.max(0,Math.min(1439,Math.round(n)))
    if(last!==undefined) last=performance.now()
    relight(position)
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
  }
  function snapshot() {
    return { minutes:position, speed:speed.value, running:running.value }
  }
  return { minutes,time,daylight,speed,running,toggle,setSpeed,setTime,edit,start,frame,restore,snapshot }
}
