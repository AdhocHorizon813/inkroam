export const settings = [
  { id:'valley', name:'山谷' },
  { id:'city', name:'城市' },
  { id:'bay', name:'江湾' },
] as const
export type Setting = typeof settings[number]['id']

export async function loadSetting(id:Setting) {
  switch (id) {
    case 'city': return { id, module:await import('./city') } as const
    case 'bay': {
      const module=await import('./bay/hall')
      return { id, module, shore:await module.loadShore() } as const
    }
    case 'valley': return { id } as const
  }
}
export type SettingSource = Awaited<ReturnType<typeof loadSetting>>
