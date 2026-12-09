import { readFile } from 'node:fs/promises'
import { createJiti } from 'jiti'

const loader = createJiti(import.meta.url)
let compiler

export default function rehypeInteractiveLab() {
  return async (tree, file) => {
    const labs = []
    function visit(node) {
      if (node.tagName === 'interactive-lab') labs.push(node)
      node.children?.forEach(visit)
    }
    visit(tree)
    if (!labs.length) return
    compiler ??= loader.import('../../app/utils/interactive-lab.ts')
    const { compileLab } = await compiler
    for (const node of labs) {
      const attrs = node.properties ?? {}
      const src = attrs.src
      const inline = attrs[':spec'] ?? attrs.spec
      try {
        if (typeof attrs.title !== 'string' || !attrs.title.trim()) throw new Error('请填写标题。')
        if ((src == null) === (inline == null)) throw new Error('请提供 spec 或 src 其中一项。')
        if (src != null && (typeof src !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(src))) throw new Error('src 请填写本地配置名。')
        const raw = src == null ? inline : await readFile(new URL('../../app/labs/' + src + '.json', import.meta.url), 'utf8')
        compileLab(typeof raw === 'string' ? JSON.parse(raw) : raw)
      } catch (error) {
        const location = [file?.path, node.position?.start?.line].filter(Boolean).join(':')
        throw new Error([location, 'interactive-lab', attrs.title, error.message].filter(Boolean).join(' · '), { cause: error })
      }
    }
  }
}
