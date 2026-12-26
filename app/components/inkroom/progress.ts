import type { Place } from './pages'

export function bookmark(path:string):{place:Place;progress:number}|undefined{
  try{
    const data=JSON.parse(localStorage.getItem('inkroom-book:'+path)||'null')
    if(Number.isInteger(data?.place?.block) && Number.isInteger(data.place.offset)
      && data.progress>=0 && data.progress<=100)return data
  }catch{}
}

export function remember(path:string,place:Place,page:number,total:number){
  try{
    const progress=Math.min(100,Math.round(100*(page+1)/total))
    localStorage.setItem('inkroom-book:'+path,JSON.stringify({place,progress}))
  }catch{}
}
