interface ArchiveFolder<T> {
  path: string
  title: string
  children: ArchiveFolder<T>[]
  entries: T[]
  count: number
}

export function buildArchiveDirectory<T extends { archiveFolder?: string | null }>(
  entries: readonly T[], names: ReadonlyMap<string, string>,
) {
  const root: ArchiveFolder<T> = { path: '', title: '归档目录', children: [], entries: [], count: 0 }
  const folders = new Map([['', root]])

  function ensureFolder(path: string): ArchiveFolder<T> {
    const existing = folders.get(path)
    if (existing) return existing
    const boundary = path.lastIndexOf('/')
    const parent = ensureFolder(path.substring(0, boundary))
    const title = names.get(path) ?? path.slice(boundary + 1)
    const folder: ArchiveFolder<T> = { path, title, children: [], entries: [], count: 0 }
    parent.children.push(folder)
    folders.set(path, folder)
    return folder
  }

  for (const path of names.keys()) ensureFolder(path)
  for (const entry of entries) ensureFolder(entry.archiveFolder || '').entries.push(entry)

  // Parents enter the map before their children, so each child total is available here.
  for (const folder of [...folders.values()].reverse()) {
    folder.count = folder.entries.length + folder.children.reduce((sum, child) => sum + child.count, 0)
  }
  return { root, folders }
}
