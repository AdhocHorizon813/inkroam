import { structuredPatch, formatPatch } from 'diff'

function version(node, name) {
  const section = node.children.find(child => child.type === 'componentContainerSection' && child.name === name)
  if (section?.children.length === 1 && section.children[0].type === 'code') return section.children[0].value
}

export default function remarkCodeDiff() {
  function visit(node) {
    if (node.type === 'containerComponent' && node.name === 'code-diff') {
      const before = version(node, 'before')
      const after = version(node, 'after')
      if (before === undefined || after === undefined) return
      // A fence stores line contents without its closing delimiter's newline.
      const lines = source => source.length ? source + '\n' : ''
      const patch = structuredPatch('before', 'after', lines(before), lines(after), undefined, undefined, { context: 3, maxEditLength: 2048 })
      if (!patch) return
      node.children.unshift(patch.hunks.length
        ? { type: 'code', lang: 'diff', value: formatPatch(patch).replace(/\n$/, '') }
        : { type: 'paragraph', children: [{ type: 'text', value: '两个版本内容相同。' }] })
      return
    }
    node.children?.forEach(visit)
  }
  return visit
}
