import { mkdirSync, writeFileSync } from 'node:fs'
import { z } from 'zod/v4'
import { labSchema } from '../app/utils/interactive-lab-schema.ts'

// Both authoring artifacts come from the validator shipped with the reader.
export function labArtifacts() {
  const schema = z.toJSONSchema(labSchema, { reused: 'ref' })
  const definitions = Object.values(schema.$defs ?? {})
  const variants = definitions.find(item => item.anyOf?.some(v => v.properties?.type))?.anyOf
    ?? definitions.find(item => item.oneOf?.some(v => v.properties?.type))?.oneOf
  if (!variants) throw new Error('Missing lab component definitions')
  const components = {}
  for (const variant of variants) {
    const kind = variant.properties.type
    for (const type of kind.enum ?? [kind.const]) {
      components[type] = {
        required: variant.required.filter(key => key !== 'type'),
        optional: Object.keys(variant.properties).filter(key => !variant.required.includes(key)),
      }
    }
  }
  return {
    'schemas/interactive-lab.schema.json': schema,
    'registry/interactive-components.json': { protocol: 1, components },
  }
}

if (process.argv.includes('--write')) {
  for (const [path, artifact] of Object.entries(labArtifacts())) {
    mkdirSync(path.split('/')[0], { recursive: true })
    writeFileSync(path, JSON.stringify(artifact, null, 2) + '\n')
  }
}
