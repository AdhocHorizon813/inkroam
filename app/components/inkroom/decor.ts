export const finishes = {
  desk: ['书桌','原木','白蜡木','黑胡桃'],
  lamp: ['台灯','墨绿','黄铜','象牙白'],
  chair: ['座椅','栗色','松绿','亚麻'],
  curtain: ['窗帘','随场景','薄纱','酒红','收起'],
} as const

export function furnishings(saved:Record<string,unknown>={}) {
  function choice(key:keyof typeof finishes) {
    const index=saved?.[key]
    return typeof index==='number' && Number.isInteger(index) && index>=0 && index<finishes[key].length-1 ? index : 0
  }
  return {
    desk:choice('desk'),lamp:choice('lamp'),chair:choice('chair'),curtain:choice('curtain'),
    clock:saved?.clock!==false,sticky:saved?.sticky===true,
    memo:typeof saved?.memo==='string'?saved.memo.slice(0,48):'',
  }
}
export type Decor=ReturnType<typeof furnishings>
