import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { execHostedSql } from '@/lib/dcc/backoffice/hosted-crm-conn'

export type SchemaField = { id: string; name: string; type?: string }
type SchemaTable = { name: string; fields: SchemaField[] }

function exportRoot(): string {
  return (
    process.env.DCC_CRM_LOCAL_EXPORT?.trim() ||
    path.join(homedir(), 'Library/Application Support/dcc-airtable-export-2026-12-21')
  )
}

export function fieldIdToName(fields: SchemaField[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const field of fields) map[field.id] = field.name
  return map
}

async function localTableSchema(tableName: string): Promise<SchemaField[] | null> {
  try {
    const schema = JSON.parse(await readFile(path.join(exportRoot(), 'schema.json'), 'utf8')) as {
      tables?: SchemaTable[]
    }
    return schema.tables?.find((item) => item.name === tableName)?.fields ?? null
  } catch {
    return null
  }
}

async function hostedTableSchema(tableName: string): Promise<SchemaField[] | null> {
  const escaped = tableName.replace(/'/g, "''")
  const stdout = await execHostedSql(
    `SELECT COALESCE(fields, '[]'::jsonb)::text FROM dcc_crm_private.field_maps WHERE table_name = '${escaped}'`
  )
  const jsonLine = stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .at(-1)
  if (!jsonLine) return null
  const parsed = JSON.parse(jsonLine) as SchemaField[]
  return Array.isArray(parsed) && parsed.length > 0 ? parsed : null
}

export async function loadHostedCrmTableSchema(tableName: string): Promise<SchemaField[]> {
  try {
    const hosted = await hostedTableSchema(tableName)
    if (hosted) return hosted
  } catch {
    // Local export remains the fallback when the private map table is unavailable.
  }
  const local = await localTableSchema(tableName)
  if (!local) throw new Error(`Hosted CRM schema map is missing ${tableName}`)
  return local
}
