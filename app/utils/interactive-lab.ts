import { labSchema, type LabNode, type LabSpec } from './interactive-lab-schema'
import { parsePlotExpression, validPlotParameter } from './plot-expression'

type Variable = LabSpec['state'][string]

export function acceptsValue(v: Variable, value: number) {
  if (!Number.isFinite(value) || value < v.min || value > v.max) return false
  if (v.options) return v.options.some(option => option.value === value)
  const ticks = (value - v.min) / (v.step ?? 1)
  return Number.isSafeInteger(Math.round(ticks)) && Math.abs(ticks - Math.round(ticks)) <= 1e-7
}

function validateState(key: string, v: Variable) {
  if (!Number.isFinite(v.max - v.min) || v.min >= v.max) throw new Error('state.' + key + ' · 范围无效。')
  if (v.options) {
    if (v.step !== undefined || new Set(v.options.map(o => o.value)).size !== v.options.length ||
      v.options.some(o => o.value < v.min || o.value > v.max)) throw new Error('state.' + key + ' · 枚举值无效或同时指定了步长。')
  } else if (!acceptsValue(v, v.max)) throw new Error('state.' + key + ' · 上限须落在步长刻度上。')
  if (!acceptsValue(v, v.initial)) throw new Error('state.' + key + ' · 初始值无效。')
}

function atPath<T>(path: string, action: () => T) {
  try { return action() }
  catch (error) { throw new Error(path + ' · ' + (error instanceof Error ? error.message : '配置无效。')) }
}

export function compileLab(raw: unknown) {
  // Bound recursion before the schema walks the tree, including YAML aliases.
  let count = 0
  function limit(node: unknown, depth: number) {
    if (++count > 96 || depth > 8) throw new Error('布局最多 96 个节点、8 层。')
    if (node && typeof node === 'object' && 'children' in node && Array.isArray(node.children))
      node.children.forEach(child => limit(child, depth + 1))
  }
  if (raw && typeof raw === 'object' && 'layout' in raw) limit(raw.layout, 1)
  const parsed = labSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!
    throw new Error(issue.path.join('.') + ' · ' + issue.message)
  }
  const spec = parsed.data
  const derived = new Map(Object.entries(spec.derived ?? {}))
  const state = new Map(Object.entries(spec.state))
  const names = new Set([...state.keys(), ...derived.keys()])
  if (names.size > 24 || names.size !== state.size + derived.size) throw new Error('变量过多或名称重复。')
  for (const key of names) {
    if (!validPlotParameter(key) || key === 't' || key in Object.prototype) throw new Error('变量名不可用：' + key)
  }
  for (const [key, v] of state) validateState(key, v)

  const ordered = new Map<string, {
    calculate: ReturnType<typeof parsePlotExpression>['evaluate']
    dependencies: string[]
  }>()
  const visiting = new Set<string>()
  function resolve(key: string) {
    if (state.has(key) || ordered.has(key)) return
    if (visiting.has(key)) throw new Error('派生值循环引用：' + [...visiting, key].join(' → '))
    visiting.add(key)
    const dependencies = new Set<string>()
    const term = atPath('derived.' + key, () => parsePlotExpression(derived.get(key)!, names, dependencies))
    for (const dependency of dependencies) resolve(dependency)
    ordered.set(key, { calculate: term.evaluate, dependencies: [...dependencies] })
    visiting.delete(key)
  }
  for (const key of derived.keys()) resolve(key)

  function checkIndex(key: string, min: number, max: number) {
    const v = state.get(key)
    if (!v || v.options || v.min !== min || v.max !== max || (v.step ?? 1) !== 1)
      throw new Error(key + ' 需要整数范围 ' + min + ' 至 ' + max)
  }

  let curves = 0
  let cells = 0
  function validate(node: LabNode) {
    if (node.when && !names.has(node.when.variable)) throw new Error('未知条件变量：' + node.when.variable)
    if (node.type === 'stack' && node.columns !== undefined) throw new Error('列数仅适用于 grid。')
    const texts = []
    if ('label' in node) texts.push(node.label)
    if (node.type === 'math') texts.push(node.tex)
    if (node.type === 'text') texts.push(node.text)
    if (node.type === 'plot' && node.formula) texts.push(node.formula)
    if (node.type === 'steps') texts.push(...node.steps)
    if (node.type === 'quiz' && node.explanation) texts.push(node.explanation)
    if (node.type === 'plot' || node.type === 'chart') {
      if (node.xLabel) texts.push(node.xLabel)
      if (node.yLabel) texts.push(node.yLabel)
    }
    if (node.type === 'plot') node.curves?.forEach(curve => texts.push(curve.label))
    for (const content of texts) {
      for (const match of content.matchAll(/@\{([^}]*)\}/g)) {
        if (!names.has(match[1]!)) throw new Error('未知插值变量：' + match[1])
      }
    }
    if ('bind' in node) {
      const entry = state.get(node.bind)
      const enumerated = node.type === 'select' || node.type === 'radio'
      if (!entry || Boolean(entry.options) !== enumerated) throw new Error('输入控件绑定无效：' + node.bind)
      if (node.type === 'toggle') checkIndex(node.bind, 0, 1)
    }
    if (node.type === 'button') {
      const v = state.get(node.target)
      if (!v) throw new Error('动作需要可写变量：' + node.target)
      if (node.action === 'set') {
        if (node.value === undefined || !acceptsValue(v, node.value)) throw new Error('赋值不在允许的范围或刻度内。')
      } else if (node.value !== undefined || v.options) throw new Error('增减使用数值变量自身的步长。')
    }
    if ('read' in node && !names.has(node.read)) throw new Error('未知输出变量：' + node.read)
    if (node.type === 'plot') {
      curves += 1 + (node.curves?.length ?? 0)
      if (curves > 16) throw new Error('一个容器最多绘制 16 条曲线。')
      const variables = new Set([...names, node.x ? 't' : 'x'])
      if (node.x) atPath('x', () => parsePlotExpression(node.x!, variables))
      atPath('y', () => parsePlotExpression(node.y, variables))
      node.curves?.forEach((curve, i) => atPath('curves.' + i, () => parsePlotExpression(curve.expression, variables)))
      for (const range of [node.xRange, node.yRange, node.domain]) {
        if (range && (!Number.isFinite(range[1] - range[0]) || range[1] <= range[0])) throw new Error('曲线范围无效：' + node.label)
      }
      if (node.domain && !node.x) throw new Error('domain 只用于参数曲线。')
    }
    if (node.type === 'quiz') {
      if (!node.options.includes(node.answer) || new Set(node.options).size !== node.options.length) throw new Error('选项或答案无效。')
      if (node.choice) checkIndex(node.choice, 0, node.options.length)
    }
    if (node.type === 'steps' && node.position) checkIndex(node.position, 1, node.steps.length)
    if (node.type === 'chart') {
      cells += node.rows.length * node.columns.length
      if (cells > 10000) throw new Error('一个容器最多包含 10000 个数据单元格。')
      for (const row of node.rows) {
        if (row.length !== node.columns.length || row[0] == null) throw new Error('数据表的行或横坐标无效：' + node.label)
        for (const cell of row) {
          if (cell && typeof cell === 'object' && !names.has(cell.read)) throw new Error('未知图表变量：' + cell.read)
        }
      }
    }
  }
  function visit(node: LabNode, path: string) {
    atPath(path, () => validate(node))
    if ('children' in node) node.children.forEach((child, i) => visit(child, path + '.children.' + i))
  }
  visit(spec.layout, 'layout')

  function evaluate(inputs: ReadonlyMap<string, number>) {
    const values = new Map(inputs)
    for (const [key, { calculate }] of ordered) {
      const result = calculate(values)
      values.set(key, Number.isFinite(result) ? result : NaN)
    }
    return Object.fromEntries(values) as Record<string, number>
  }

  // Values belong to one mounted lab. An unchanged intermediate result also
  // stops propagation to its dependants, including undefined -> undefined.
  function update(values: Record<string, number>, key: string, value: number) {
    const variable = state.get(key)
    if (!variable || !acceptsValue(variable, value) || values[key] === value) return
    const changed = new Set([key])
    const scope = { get: (name: string) => values[name] }
    values[key] = value
    for (const [name, { dependencies, calculate }] of ordered) {
      if (!dependencies.some(dependency => changed.has(dependency))) continue
      const result = calculate(scope)
      const next = Number.isFinite(result) ? result : NaN
      if (Object.is(values[name], next)) continue
      values[name] = next
      changed.add(name)
    }
  }
  const initial = new Map([...state].map(([key, v]) => [key, v.initial] as const))
  return { spec, evaluate, update, initial }
}
