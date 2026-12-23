import type { AirtableRecord } from '@/lib/airtable/client'
import {
  enqueueHostedCrm,
  execHostedSql,
  hostedCrmProductionConnReady,
  sanitizeHostedError,
} from '@/lib/dcc/backoffice/hosted-crm-conn'
import {
  fieldIdToName,
  loadHostedCrmTableSchema,
} from '@/lib/dcc/backoffice/hosted-crm-schema'
import type { StaffNotice } from '@/lib/dcc/backoffice/table-read'

export const HOSTED_CRM_TABLE_ID = 'hosted-crm-private'
export const HOSTED_CRM_BASE_ID = 'hosted'

type HostedRow = {
  id: string
  payload: Record<string, unknown>
}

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

async function hostedFieldIdToName(tableName: string): Promise<Record<string, string>> {
  return enqueueHostedCrm(async () => fieldIdToName(await loadHostedCrmTableSchema(tableName)))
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
      const stdout = await execHostedSql(sql)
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
  const [rows, names] = await Promise.all([queryHostedRows('people'), hostedFieldIdToName('People')])
  return recordsFromHostedRows(rows, names)
}

export async function readHostedJobRecords(): Promise<AirtableRecord[]> {
  const [rows, names] = await Promise.all([queryHostedRows('jobs'), hostedFieldIdToName('Jobs & Quotes')])
  return recordsFromHostedRows(rows, names)
}

export async function readHostedMachineRecords(): Promise<AirtableRecord[]> {
  const [rows, names] = await Promise.all([queryHostedRows('machines'), hostedFieldIdToName('Machines')])
  return recordsFromHostedRows(rows, names)
}
