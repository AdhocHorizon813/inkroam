// Resolve forward references while the whole document is available, before SSR.
export default function rehypeEquationRefs() {
  return tree => {
    const numbers = new Map()
    const references = []
    const theorems = []
    const theoremRefs = []
    function visit(node) {
      const props = node.properties
      if (node.tagName === 'note-theorem') {
        node.properties ??= {}
        theorems.push(node.properties)
      }
      if (node.tagName === 'theorem-ref') theoremRefs.push(node)
      if (node.tagName === 'numbered-equation' && props?.id && props.number != null)
        numbers.set(String(props.id), props.number)
      if (node.tagName === 'equation-ref' && typeof props?.to === 'string' && props.to.startsWith('#') && props.number == null)
        references.push(props)
      node.children?.forEach(visit)
    }
    visit(tree)
    const used = new Set(theorems.filter(p => p.number != null).map(p => String(p.number)))
    const titles = new Map()
    let next = 1
    for (const p of theorems) {
      if (p.number == null) {
        while (used.has(String(next))) next++
        p.number = String(next++)
      }
      if (p.id) titles.set('#'+p.id, (p.kind || '定理')+' '+p.number)
    }
    for (const node of theoremRefs) {
      node.tagName = 'definition-tooltip'
      node.properties.label ??= titles.get(node.properties.to) || '所引定理'
    }
    for (const props of references) {
      const number = numbers.get(props.to.slice(1))
      if (number != null) props.number = number
    }
  }
}
