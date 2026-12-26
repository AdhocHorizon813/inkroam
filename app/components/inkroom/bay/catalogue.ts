export type ShelfEntry = {
  title:string; path:string; date:string; readingTime?:string
  tags?:string[]; description?:string; progress?:number
}

export function jacketStyle(entry:ShelfEntry){
  const keywords=[entry.path,entry.title,...entry.tags||[]].join(' ')
  if(/科幻|宇宙|星际|黑洞|太空|天文/.test(keywords))return 'stars'
  if(/数学|几何|代数|微积分|概率|物理|算法|math|algebra|calculus/i.test(keywords))return 'geometry'
  return 'hills'
}

export function publicShelf(entries:(ShelfEntry & {encryptedDocument?:string|null})[]) {
  return entries.filter(entry=>!entry.encryptedDocument && /^\/(posts|notes)\//.test(entry.path))
}

export function shelfLayout(width:number,height:number) {
  const ratio=width/height
  const slots=ratio<1 || width<600 ? 6 : 12
  const pitch=.27
  const span=Math.max(height<650?2.62:2.26,slots*pitch*1.12/ratio)
  return {slots,pitch,span,scale:height/span}
}

// Camera and shelf share a datum at the front edge of the third bay.
export const shelfBay=2, shelfRow=3
export const shelfOrigin={x:-19.99,y:-.15+shelfRow*1.07+.041+.46,z:-4.2+shelfBay*3.5}
export const shelfDistance=2.8
