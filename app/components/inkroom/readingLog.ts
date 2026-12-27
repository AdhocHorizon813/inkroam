import { localDay } from './clock'

export type ReadingDays = Record<string,{read:number; focus:number}>

export function loadDays(json:string|null):ReadingDays{
  const days:ReadingDays={}
  if(json){
    for(const [key,value] of Object.entries(JSON.parse(json) as ReadingDays)){
      if(/^\d{4}-\d\d-\d\d$/.test(key) && Number.isSafeInteger(value?.read) &&
        Number.isSafeInteger(value?.focus) && value.focus>=0 && value.read>=value.focus)
        days[key]={read:value.read,focus:value.focus}
    }
  }
  return days
}

// Use local civil midnights, including 23- and 25-hour days. A focus
// interval can end before the last reading interval is flushed.
export function recordReading(days:ReadingDays,start:number,end:number,remaining:number){
  while(start<end){
    const d=new Date(start),key=localDay(d)
    const stop=Math.min(end,d.setHours(24,0,0,0))
    const focused=Math.min(stop-start,remaining)
    const entry=days[key]??={read:0,focus:0}
    entry.read+=stop-start
    entry.focus+=focused
    remaining-=focused
    start=stop
  }
  return remaining
}

export function monthCells(month:Date){
  const first=new Date(month.getFullYear(),month.getMonth(),1)
  const count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate()
  const blanks=(first.getDay()+6)%7
  return Array.from({length:blanks+count},(_,i)=>i<blanks?'':localDay(new Date(first.getFullYear(),first.getMonth(),i-blanks+1)))
}
