import { z } from 'zod/v4'

const label = z.string().trim().min(1).max(300)
const expression = z.string().min(1).max(256)
const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/)
const numeric = z.number().finite()
const variable = z.strictObject({
  initial: numeric, min: numeric, max: numeric, step: numeric.positive().optional(),
  options: z.array(z.strictObject({ label, value: numeric })).min(2).max(24).optional(),
})
const when = z.strictObject({ variable: name, equals: numeric }).optional()
const leaf = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), text: label, when }),
  z.strictObject({ type: z.literal('math'), tex: z.string().min(1).max(512), when }),
  z.strictObject({ type: z.enum(['slider', 'number', 'select', 'radio', 'toggle']), label, bind: name, when }),
  z.strictObject({ type: z.literal('button'), label, target: name, action: z.enum(['set', 'increment', 'decrement']), value: numeric.optional(), when }),
  z.strictObject({ type: z.literal('progress'), label, read: name, max: numeric.positive(), when }),
  z.strictObject({ type: z.literal('value'), label, read: name, precision: z.int().min(0).max(10).optional(), when }),
  z.strictObject({ type: z.literal('reset'), when }),
  z.strictObject({ type: z.literal('plot'), label, y: expression, x: expression.optional(),
    domain: z.tuple([numeric, numeric]).optional(), xRange: z.tuple([numeric, numeric]), yRange: z.tuple([numeric, numeric]),
    xLabel: label.optional(), yLabel: label.optional(), formula: z.string().min(1).max(512).optional(),
    curves: z.array(z.strictObject({ label, expression })).min(1).max(3).optional(), when }),
  z.strictObject({ type: z.literal('quiz'), label, options: z.array(label).min(2).max(16), answer: label, choice: name.optional(), explanation: label.optional(), when }),
  z.strictObject({ type: z.literal('steps'), label, steps: z.array(label).min(1).max(16), position: name.optional(), cumulative: z.boolean().optional(), when }),
  z.strictObject({ type: z.literal('chart'), label, columns: z.array(label).min(2).max(5),
    mode: z.enum(['line', 'scatter', 'bar']).optional(), xLabel: label.optional(), yLabel: label.optional(), source: label.optional(),
    rows: z.array(z.array(z.union([numeric.nullable(), z.strictObject({ read: name })])).min(2).max(5)).min(1).max(1000), when }),
])
export type LabNode = z.infer<typeof leaf> | {
  type: 'stack' | 'grid'; columns?: number; children: LabNode[]; when?: { variable: string; equals: number }
}
const node: z.ZodType<LabNode> = z.lazy(() => z.discriminatedUnion('type', [...leaf.options, z.strictObject({
  type: z.enum(['stack', 'grid']), columns: z.int().min(1).max(4).optional(), children: z.array(node).min(1).max(32), when,
})]))
export const labSchema = z.strictObject({
  protocol: z.literal(1), state: z.record(name, variable), derived: z.record(name, expression).optional(), layout: node,
})
export type LabSpec = z.infer<typeof labSchema>
