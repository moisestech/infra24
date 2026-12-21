import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import type { AirtableRecord } from '@/lib/airtable/client'
import {
  enqueueHostedCrm,
  execHostedPsql,
  sanitizeHostedError,
} from '@/lib/dcc/backoffice/hosted-crm-conn'
import { hostedCrmProductionConnReady } from '@/lib/dcc/backoffice/hosted-crm-conn'
import type { StaffNotice } from '@/lib/dcc/backoffice/table-read'

export const HOSTED_CRM_TABLE_ID = 'hosted-crm-private'
export const HOSTED_CRM_BASE_ID = 'hosted'

type HostedRow = {
  id: string
  payload: Record<string, unknown>
}

type SchemaField = { id: string; name: string }
type SchemaTable = { name: string; fields: SchemaField[] }

export function isHostedCrmReadEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  if (env.DCC_CRM_HOSTED_READ !== '1') return false
  const production = env.NODE_ENV === 'production' || env.VERCEL === '1' || Boolean(env.VERCEL_ENV)
  if (production && !hostedCrmProductionConnReady(env)) return false
  return true
}

export function hostedCrmReadyNotice(
  env: Record<string, string | undefined> = process.env
): StaffNotice | null {
  if (!isHostedCrmReadEnabled(env)) return null
  return {
    tone: 'ready',
    text: 'People, Jobs, and Machines are reading the hosted private CRM copy. Airtable remains the live source.',
  }
}

export function recordsFromHostedRows(
  rows: HostedRow[],
  idToName: Record<string, string>
): AirtableRecord[] {
  return rows.map((row) => {
    const fields: Record<string, unknown> = {}
    for (const [fieldId, value] of Object.entries(row.payload ?? {})) {
      const name = idToName[fieldId]
      if (name) fields[name] = value
    }
    return { id: row.id, fields }
  })
}

function exportRoot(): string {
  return (
    process.env.DCC_CRM_LOCAL_EXPORT?.trim() ||
    path.join(homedir(), 'Library/Application Support/dcc-airtable-export-2026-12-21')
  )
}

async function fieldIdToName(tableName: string): Promise<Record<string, string>> {
  const schema = JSON.parse(await readFile(path.join(exportRoot(), 'schema.json'), 'utf8')) as {
    tables?: SchemaTable[]
  }
  const table = schema.tables?.find((item) => item.name === tableName)
  if (!table) throw new Error(`Hosted CRM schema map is missing ${tableName}`)
  const map: Record<string, string> = {}
  for (const field of table.fields) map[field.id] = field.name
  return map
}

const HOSTED_RELATIONS = {
  people: 'dcc_crm_private.people',
  jobs: 'dcc_crm_private.jobs',
  machines: 'dcc_crm_private.machines',
} as const

async function queryHostedRows(table: keyof typeof HOSTED_RELATIONS): Promise<HostedRow[]> {
  const relation = HOSTED_RELATIONS[table]
  const sql = `SET ROLE postgres; SELECT COALESCE(json_agg(json_build_object('id', source_record_id, 'payload', payload) ORDER BY source_record_id), '[]'::json)::text FROM ${relation}`
  return enqueueHostedCrm(async () => {
    try {
      const stdout = await execHostedPsql(sql)
      const jsonLine = stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .at(-1)
      const parsed = JSON.parse(jsonLine || '[]') as HostedRow[]
      if (!Array.isArray(parsed)) throw new Error('Hosted CRM copy returned an unexpected result')
      return parsed
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Hosted CRM read failed'
      throw new Error(sanitizeHostedError(message))
    }
  })
}

export async function readHostedPeopleRecords(): Promise<AirtableRecord[]> {
  const [rows, names] = await Promise.all([queryHostedRows('people'), fieldIdToName('People')])
  return recordsFromHostedRows(rows, names)
}

export async function readHostedJobRecords(): Promise<AirtableRecord[]> {
  const [rows, names] = await Promise.all([queryHostedRows('jobs'), fieldIdToName('Jobs & Quotes')])
  return recordsFromHostedRows(rows, names)
}

export async function readHostedMachineRecords(): Promise<AirtableRecord[]> {
  const [rows, names] = await Promise.all([queryHostedRows('machines'), fieldIdToName('Machines')])
  return recordsFromHostedRows(rows, names)
}
