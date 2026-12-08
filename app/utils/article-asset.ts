import { withBase } from 'ufo'

export function articleAssetUrl(src: string, base: string) {
  if (!/^\/(?!\/)/.test(src) || /[\\\u0000-\u001f]/.test(src)) return
  const path = new URL(src, 'https://inkroam.invalid')
  if (!path.pathname.startsWith('//')) return withBase(path.pathname, base) + path.search + path.hash
}
