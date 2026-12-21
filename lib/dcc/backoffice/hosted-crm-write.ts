import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'
import type { AirtableRecord } from '@/lib/airtable/client'
import {
  enqueueHostedCrm,
  hostedConnectionEnv,
  hostedCrmProductionConnReady,
  psqlBin,
  sanitizeHostedError,
} from '@/lib/dcc/backoffice/hosted-crm-conn'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const RECORD_ID = /^rec[A-Za-z0-9]{14}$/

type SchemaField = { id: string; name: string; type?: string }
type SchemaTable = { name: string; fields: SchemaField[] }

export type HostedShadowTable = 'people' | 'jobs' | 'machines' | 'network_signals'

export function isHostedCrmWriteEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  if (env.DCC_CRM_HOSTED_WRITE !== '1') return false
  const production = env.NODE_ENV === 'production' || env.VERCEL === '1' || Boolean(env.VERCEL_ENV)
  if (production && !hostedCrmProductionConnReady(env)) return false
  return true
}

function exportRoot(): string {
  return (
    process.env.DCC_CRM_LOCAL_EXPORT?.trim() ||
    path.join(homedir(), 'Library/Application Support/dcc-airtable-export-2026-12-21')
  )
}

async function tableSchema(tableName: string): Promise<SchemaField[]> {
  const schema = JSON.parse(await readFile(path.join(exportRoot(), 'schema.json'), 'utf8')) as {
    tables?: SchemaTable[]
  }
  const table = schema.tables?.find((item) => item.name === tableName)
  if (!table) throw new Error(`Hosted CRM schema map is missing ${tableName}`)
  return table.fields
}

export function payloadFromAirtableFields(
  fields: Record<string, unknown>,
  schemaFields: SchemaField[]
): Record<string, unknown> {
  const nameToId = new Map<string, string>()
  for (const field of schemaFields) {
    if (!nameToId.has(field.name)) nameToId.set(field.name, field.id)
  }
  const payload: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(fields)) {
    payload[nameToId.get(key) ?? key] = value
  }
  return payload
}

function linkIds(payload: Record<string, unknown>, schemaFields: SchemaField[], fieldName: string): string[] {
  const field = schemaFields.find((item) => item.name === fieldName)
  if (!field) return []
  const value = payload[field.id]
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && RECORD_ID.test(item))
}

function textValue(payload: Record<string, unknown>, schemaFields: SchemaField[], fieldName: string): string | null {
  const field = schemaFields.find((item) => item.name === fieldName)
  if (!field) return null
  const value = payload[field.id]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function boolValue(payload: Record<string, unknown>, schemaFields: SchemaField[], fieldName: string): boolean {
  const field = schemaFields.find((item) => item.name === fieldName)
  if (!field) return false
  return payload[field.id] === true
}

function sqlText(value: string | null): string {
  if (value == null) return 'NULL'
  return `'${value.replace(/'/g, "''")}'`
}

function sqlTextArray(values: string[]): string {
  if (values.length === 0) return `'{}'::text[]`
  return `ARRAY[${values.map((value) => `'${value.replace(/'/g, "''")}'`).join(',')}]::text[]`
}

function sqlJson(value: Record<string, unknown>): string {
  const json = JSON.stringify(value)
  if (json.includes('$crmshadow$')) throw new Error('Hosted CRM payload could not be quoted')
  return `$crmshadow$${json}$crmshadow$::jsonb`
}

export function hostedShadowUpsertSql(
  table: HostedShadowTable,
  record: AirtableRecord,
  schemaFields: SchemaField[]
): string {
  if (!RECORD_ID.test(record.id)) throw new Error('Hosted CRM shadow write needs an Airtable record id')
  const payload = payloadFromAirtableFields(record.fields ?? {}, schemaFields)
  const id = record.id
  if (table === 'people') {
    return `
SET ROLE postgres;
INSERT INTO dcc_crm_private.people (
  source_record_id, public_profile, directory_consent, prospect_ids, job_ids, roster_ids, invite_ids, payload
) VALUES (
  '${id}',
  ${boolValue(payload, schemaFields, 'Public Profile?')},
  ${sqlText(textValue(payload, schemaFields, 'Member Directory Consent'))},
  ${sqlTextArray(linkIds(payload, schemaFields, 'Network Prospects'))},
  ${sqlTextArray(linkIds(payload, schemaFields, 'Jobs & Quotes'))},
  ${sqlTextArray(linkIds(payload, schemaFields, 'WhatsApp Member Roster Audit'))},
  ${sqlTextArray(linkIds(payload, schemaFields, 'Community Invitation Events'))},
  ${sqlJson(payload)}
)
ON CONFLICT (source_record_id) DO UPDATE SET
  public_profile = EXCLUDED.public_profile,
  directory_consent = EXCLUDED.directory_consent,
  prospect_ids = EXCLUDED.prospect_ids,
  job_ids = EXCLUDED.job_ids,
  roster_ids = EXCLUDED.roster_ids,
  invite_ids = EXCLUDED.invite_ids,
  payload = EXCLUDED.payload;
`
  }
  if (table === 'jobs') {
    return `
SET ROLE postgres;
INSERT INTO dcc_crm_private.jobs (
  source_record_id, status, operator_ids, machine_ids, payload
) VALUES (
  '${id}',
  ${sqlText(textValue(payload, schemaFields, 'Status'))},
  ${sqlTextArray(linkIds(payload, schemaFields, 'Assigned Operator'))},
  ${sqlTextArray(linkIds(payload, schemaFields, 'Assigned Machine'))},
  ${sqlJson(payload)}
)
ON CONFLICT (source_record_id) DO UPDATE SET
  status = EXCLUDED.status,
  operator_ids = EXCLUDED.operator_ids,
  machine_ids = EXCLUDED.machine_ids,
  payload = EXCLUDED.payload;
`
  }
  if (table === 'machines') {
    return `
SET ROLE postgres;
INSERT INTO dcc_crm_private.machines (
  source_record_id, public_machine, job_ids, payload
) VALUES (
  '${id}',
  ${boolValue(payload, schemaFields, 'Public?')},
  ${sqlTextArray(linkIds(payload, schemaFields, 'Jobs & Quotes'))},
  ${sqlJson(payload)}
)
ON CONFLICT (source_record_id) DO UPDATE SET
  public_machine = EXCLUDED.public_machine,
  job_ids = EXCLUDED.job_ids,
  payload = EXCLUDED.payload;
`
  }
  const linked = schemaFields
    .filter((field) => field.type === 'multipleRecordLinks')
    .flatMap((field) => linkIds(payload, schemaFields, field.name))
  return `
SET ROLE postgres;
INSERT INTO dcc_crm_private.network_signals (
  source_record_id, linked_record_ids, payload
) VALUES (
  '${id}',
  ${sqlTextArray([...new Set(linked)])},
  ${sqlJson(payload)}
)
ON CONFLICT (source_record_id) DO UPDATE SET
  linked_record_ids = EXCLUDED.linked_record_ids,
  payload = EXCLUDED.payload;
`
}

const TABLE_SCHEMA_NAME: Record<HostedShadowTable, string> = {
  people: 'People',
  jobs: 'Jobs & Quotes',
  machines: 'Machines',
  network_signals: 'Network Signals',
}

async function upsertHostedRecord(table: HostedShadowTable, record: AirtableRecord): Promise<void> {
  const schemaFields = await tableSchema(TABLE_SCHEMA_NAME[table])
  const sql = hostedShadowUpsertSql(table, record, schemaFields)
  const dir = await mkdtemp(path.join(tmpdir(), 'dcc-crm-shadow-'))
  const file = path.join(dir, 'upsert.sql')
  try {
    await writeFile(file, sql, { mode: 0o600 })
    const env = await hostedConnectionEnv()
    await execFileAsync(psqlBin(), ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', file], {
      timeout: 20000,
      maxBuffer: 2_000_000,
      env,
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

export async function shadowHostedCrmRecord(
  table: HostedShadowTable,
  record: AirtableRecord
): Promise<void> {
  if (!isHostedCrmWriteEnabled()) return
  try {
    await enqueueHostedCrm(() => upsertHostedRecord(table, record))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Hosted CRM shadow write failed'
    console.error(`hosted CRM shadow write missed ${table}: ${sanitizeHostedError(message)}`)
  }
}
