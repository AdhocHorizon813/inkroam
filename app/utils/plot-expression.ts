type Variables = Pick<ReadonlyMap<string, number>, 'get'>
type Expression = (variables: Variables) => number

const functions = new Map<string, (n: number) => number>([
  ['sin', Math.sin], ['cos', Math.cos], ['tan', Math.tan], ['exp', Math.exp],
  ['log', Math.log], ['sqrt', Math.sqrt], ['abs', Math.abs],
])
const constants = new Map([['pi', Math.PI], ['e', Math.E]])
export function validPlotParameter(name: string) {
  return /^[A-Za-z][A-Za-z0-9_]*$/.test(name) && name !== 'x' && !constants.has(name) && !functions.has(name)
}

// Parse only arithmetic. Tokens outside the grammar remain visible to the parser.
export function parsePlotExpression(source: string, names: ReadonlySet<string>, dependencies?: Set<string>) {
  if (!source || source.length > 256) throw new Error('每个表达式需要 1 至 256 个字符。')
  const tokens = source.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z][A-Za-z0-9_]*|[^\s]/g) || []
  let position = 0
  let depth = 0
  type Term = { evaluate: Expression; tex: string }
  function group(): Term {
    if (tokens[position++] !== '(') throw new Error('函数参数需要圆括号。')
    const result = parse(0)
    if (tokens[position++] !== ')') throw new Error('缺少右括号。')
    return result
  }
  function parse(min: number): Term {
    if (++depth > 48) throw new Error('表达式嵌套过深。')
    const token = tokens[position++]
    let left: Term
    if (token === '+' || token === '-') {
      const value = parse(3)
      left = { evaluate: vars => token === '-' ? -value.evaluate(vars) : value.evaluate(vars), tex: token + value.tex }
    } else if (token === '(') {
      position--
      const inner = group()
      left = { evaluate: inner.evaluate, tex: '\\left(' + inner.tex + '\\right)' }
    } else if (token && /^[\d.]/.test(token) && Number.isFinite(Number(token))) {
      const [base, exponent] = token.split(/[eE]/)
      const value = Number(token)
      left = { evaluate: () => value, tex: exponent ? base + '\\times 10^{' + exponent + '}' : token }
    } else if ((token === 'min' || token === 'max') && tokens[position] === '(') {
      position++
      const a = parse(0)
      if (tokens[position++] !== ',') throw new Error(token + ' 需要两个参数。')
      const b = parse(0)
      if (tokens[position++] !== ')') throw new Error('缺少右括号。')
      const fn = token === 'min' ? Math.min : Math.max
      left = {
        evaluate: vars => {
          const first = a.evaluate(vars), second = b.evaluate(vars)
          return Number.isFinite(first) && Number.isFinite(second) ? fn(first, second) : NaN
        },
        tex: '\\' + token + '\\left(' + a.tex + ',' + b.tex + '\\right)',
      }
    } else if (token && functions.has(token)) {
      const fn = functions.get(token)!
      const argument = group()
      const arg = argument.tex
      const tex = token === 'sqrt' ? '\\sqrt{' + arg + '}' : token === 'abs' ? '\\left|' + arg + '\\right|'
        : '\\' + (token === 'log' ? 'ln' : token) + '\\left(' + arg + '\\right)'
      left = { evaluate: vars => {
        const value = argument.evaluate(vars)
        return Number.isFinite(value) ? fn(value) : NaN
      }, tex }
    } else if (token && constants.has(token)) {
      const value = constants.get(token)!
      left = { evaluate: () => value, tex: token === 'pi' ? '\\pi' : token }
    } else if (token && names.has(token)) {
      dependencies?.add(token)
      left = { evaluate: vars => vars.get(token)!, tex: token.length === 1 ? token : '\\mathit{' + token.replaceAll('_', '\\_') + '}' }
    } else throw new Error('无法识别表达式中的 ' + (token ?? '空操作数'))

    while (position < tokens.length) {
      const op = tokens[position]!
      const precedence = op === '^' ? 3 : op === '*' || op === '/' ? 2 : op === '+' || op === '-' ? 1 : -1
      if (precedence < min) break
      position++
      const right = parse(precedence + (op === '^' ? 0 : 1))
      const lhs = left
      const evaluate: Expression = vars => {
        const a = lhs.evaluate(vars), b = right.evaluate(vars)
        if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN
        switch (op) {
          case '+': return a + b
          case '-': return a - b
          case '*': return a * b
          case '/': return b === 0 ? NaN : a / b
          default: return a ** b
        }
      }
      let tex: string
      if (op === '/') tex = '\\frac{' + lhs.tex + '}{' + right.tex + '}'
      else if (op === '^') tex = '{' + lhs.tex + '}^{' + right.tex + '}'
      else tex = lhs.tex + (op === '*' ? '\\cdot ' : op) + right.tex
      left = { evaluate, tex }
    }
    depth--
    return left
  }
  const result = parse(0)
  if (position !== tokens.length) throw new Error('意外的符号：' + tokens[position])
  return result
}

export function compilePlotExpression(source: string, names: ReadonlySet<string>): Expression {
  return parsePlotExpression(source, names).evaluate
}

