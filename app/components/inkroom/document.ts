import type { InjectionKey, ShallowRef } from 'vue'

export type RoomDocument = {
  body:HTMLElement; title:string; date:string; path:string; privateNote:boolean
  leave:()=>void
}
export const roomDocumentKey:InjectionKey<ShallowRef<RoomDocument|undefined>>=Symbol('roomDocument')
