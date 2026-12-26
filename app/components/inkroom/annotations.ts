import { textAt, type Place } from './pages'

export type Excerpt=Place & {text:string}
export type Annotation={place:Place; excerpts:Excerpt[]; comment:string}

// Keep offsets relative to the original block even when its paragraphs
// span multiple physical leaves. No markup is inserted into the article.
export function selectedText(overlay:HTMLElement){
  const selection=window.getSelection()
  const parts:Excerpt[]=[]
  if(!selection?.rangeCount || selection.isCollapsed)return parts
  const range=selection.getRangeAt(0)
  if(!overlay.contains(range.commonAncestorContainer))return parts
  for(const part of overlay.querySelectorAll<HTMLElement>('[data-source][data-ir-offset]')){
    if(!range.intersectsNode(part))continue
    const segment=document.createRange()
    segment.selectNodeContents(part)
    let offset=Number(part.dataset.irOffset)
    if(part.contains(range.startContainer)){
      const prefix=segment.cloneRange()
      prefix.setEnd(range.startContainer,range.startOffset)
      offset+=prefix.toString().length
      segment.setStart(range.startContainer,range.startOffset)
    }
    if(part.contains(range.endContainer))segment.setEnd(range.endContainer,range.endOffset)
    const text=segment.toString()
    if(text.trim())parts.push({block:Number(part.dataset.source),offset,text})
  }
  return parts
}

export function highlightNotes(overlay:HTMLElement,notes:Annotation[]){
  if(!CSS.highlights)return
  const marks=new Highlight()
  for(const part of overlay.querySelectorAll<HTMLElement>('[data-source][data-ir-offset]')){
    const base=Number(part.dataset.irOffset)
    const length=part.textContent?.length || 0
    for(const note of notes)for(const excerpt of note.excerpts){
      if(excerpt.block!==Number(part.dataset.source))continue
      const start=excerpt.offset-base
      const lo=Math.max(0,start),hi=Math.min(length,start+excerpt.text.length)
      if(lo>=hi || part.textContent?.slice(lo,hi)!==excerpt.text.slice(lo-start,hi-start))continue
      const a=textAt(part,lo),b=textAt(part,hi)
      if(!a || !b)continue
      const range=document.createRange()
      range.setStart(a.node,a.offset);range.setEnd(b.node,b.offset)
      marks.add(range)
    }
  }
  CSS.highlights.set('inkroom-mark',marks)
}
