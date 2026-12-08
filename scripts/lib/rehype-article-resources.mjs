import { readFile, realpath, stat } from 'node:fs/promises'
import { resolve, relative, isAbsolute, extname, sep } from 'node:path'

async function publicFile(src) {
  if (typeof src !== 'string' || !/^\/(?!\/)/.test(src)) return
  const pathname = decodeURIComponent(src.split(/[?#]/)[0])
  if (/[\\:\x00]/.test(pathname)) return
  const root = await realpath(resolve('public'))
  const local = resolve(root, '.' + pathname)
  const inside = path => {
    const rel = relative(root, path)
    return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel)
  }
  if (!inside(local)) return
  let file
  try { file = await realpath(local) }
  catch (e) { if (e.code === 'ENOENT') return; throw e }
  if (inside(file) && (await stat(file)).isFile()) return file
}

const text = value => ({ type: 'text', value })
const element = (tagName, properties, children) => ({ type: 'element', tagName, properties, children })

async function readLibrary(src) {
  const path = await publicFile(src)
  if (!path) throw new Error('找不到公开文献库：' + src)
  if (!['.bib','.json'].includes(extname(path).toLowerCase())) throw new Error('文献库请使用 .bib 或 CSL JSON。')
  const input = await readFile(path, 'utf8')
  if (extname(path).toLowerCase() === '.bib') {
    const { Cite } = await import('@citation-js/core')
    await import('@citation-js/plugin-bibtex')
    return new Cite(input).data
  }
  const entries = JSON.parse(input.replace(/^\uFEFF/, ''))
  return Array.isArray(entries) ? entries : [entries]
}

export default function rehypeArticleResources() {
  return async tree => {
    const files = [], lists = [], refs = [], manual = []
    function visit(node) {
      if (node.tagName === 'file-card') files.push(node)
      if (node.tagName === 'note-bibliography') lists.push(node)
      if (node.tagName === 'cite-ref') refs.push(node)
      if (node.tagName === 'note-citation' && node.properties?.id) manual.push(node)
      node.children?.forEach(visit)
    }
    visit(tree)
    for (const node of files) {
      const file = await publicFile(node.properties.src)
      if (file) node.properties.bytes = String((await stat(file)).size)
    }
    if (!lists.length && !refs.length) return
    if (lists.length > 1) throw new Error('每篇正文请使用一个文献表。')
    const list = lists[0]
    const library = new Map()
    for (const node of manual) {
      const p = node.properties
      if (library.has(String(p.id))) throw new Error('文献键重复：'+p.id)
      library.set(String(p.id), { title:p.title, author:p.author, year:p.year, url:p.url })
    }
    if (list?.properties.src) {
      for (const entry of await readLibrary(list.properties.src)) {
        const id = String(entry.id ?? '')
        if (!id || library.has(id)) throw new Error('文献键缺失或重复：' + id)
        library.set(id, {
          title:entry.title, author:entry.author?.map(a => a.literal || [a.family,a.given].filter(Boolean).join(', ')).join('；'),
          year:entry.issued?.['date-parts']?.[0]?.[0], url:entry.URL || (entry.DOI && 'https://doi.org/'+entry.DOI),
        })
      }
    }
    const keys = [...new Set(refs.map(node => String(node.properties.ref || node.properties.target || '')))]
    if (!keys.length) keys.push(...library.keys())
    const numbers = new Map(keys.map((id,i) => [id,i+1]))
    const anchor = id => 'bib-' + encodeURIComponent(id).replaceAll('%','_')
    for (const ref of refs) {
      const id = String(ref.properties.ref || ref.properties.target || '')
      if (!library.has(id)) throw new Error('未找到引用文献：'+id)
      Object.assign(ref, element('a',{href:'#'+anchor(id)},[text('['+numbers.get(id)+']')]))
    }
    const entries = keys.map(id => {
      const record = library.get(id)
      const label = text(String(record.title || id))
      const title = /^https?:\/\//i.test(record.url || '') ? element('a',{href:record.url},[label]) : label
      return element('li',{id:anchor(id)},[text([record.author,record.year].filter(Boolean).join(' · ')+' '),title])
    })
    const bibliography = element('section',{className:['prose-insert','prose-bibliography']},[
      element('strong',{className:['prose-insert__title']},[text(String(list?.properties.title || '参考文献'))]),
      element('ol',{},entries),
    ])
    if (list) Object.assign(list,bibliography)
    else tree.children.push(bibliography)
  }
}
