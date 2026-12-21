import {
  createAirtableRecords,
  fetchAllRecords,
  patchAirtableRecord,
  type AirtableRecord,
} from '@/lib/airtable/client'
import { requireDccOsConnection, type DccOsConnection } from '@/lib/dcc/os-config'
import { DCC_JOB_FIELDS as F, DCC_JOB_STAGES } from '@/lib/dcc/os-field-map'
import { appendChangeLog } from '@/lib/dcc/change-log'
import { shadowHostedCrmRecord } from '@/lib/dcc/backoffice/hosted-crm-write'
import {
  isLiveCrmBase,
  linkedRecordIds,
  liveJobInquiryFields,
  liveJobQuoteFields,
} from '@/lib/dcc/live-crm-write'

export const MAKE_NOTES_PREFIX = '[web:/make]'

export type DccJob = {
  id: string
  jobName: string
  stage: string
  customerIds: string[]
  tier?: string
  serviceIds: string[]
  machineIds: string[]
  dueDate?: string
  notes?: string
  quoteAmount: number | null
  contactName?: string
  email?: string
  requestSource?: string
  description?: string
  fileLink?: string
  material?: string
  quantity?: number
  budgetRange?: string
  blocker?: string
  depositRequired?: number | null
}

function str(fields: Record<string, unknown>, key: string): string | undefined {
  const v = fields[key]
  if (typeof v === 'string' && v.trim()) return v.trim()
  return undefined
}

function links(fields: Record<string, unknown>, key: string): string[] {
  const v = fields[key]
  if (!Array.isArray(v)) return []
  return v.filter((x): x is string => typeof x === 'string')
}

function money(fields: Record<string, unknown>, key: string): number | null {
  const v = fields[key]
  if (typeof v === 'number' && Number.isFinite(v)) return v
  return null
}

export function mapJob(rec: AirtableRecord): DccJob {
  return {
    id: rec.id,
    jobName: str(rec.fields, 'Job / Quote') ?? str(rec.fields, F.jobName) ?? '(unnamed job)',
    stage: str(rec.fields, 'Status') ?? str(rec.fields, F.stage) ?? DCC_JOB_STAGES.inquiry,
    customerIds: links(rec.fields, F.customer),
    tier: str(rec.fields, F.tier),
    serviceIds: links(rec.fields, F.service),
    machineIds: links(rec.fields, F.machine),
    dueDate: str(rec.fields, 'Needed By') ?? str(rec.fields, F.dueDate),
    notes: str(rec.fields, F.notes),
    quoteAmount: money(rec.fields, F.quoteAmount),
    contactName: str(rec.fields, 'Contact Name'),
    email: str(rec.fields, 'Email'),
    requestSource: str(rec.fields, 'Request Source'),
    description: str(rec.fields, 'Project Description'),
    fileLink: str(rec.fields, 'File Link'),
    material: str(rec.fields, 'Material'),
    quantity: typeof rec.fields['Quantity'] === 'number' ? rec.fields['Quantity'] : undefined,
    budgetRange: str(rec.fields, 'Budget Range'),
    blocker: str(rec.fields, 'Current Blocker'),
    depositRequired: money(rec.fields, 'Deposit Required'),
  }
}

export async function listJobs(conn?: DccOsConnection): Promise<DccJob[]> {
  const c = conn ?? requireDccOsConnection()
  const rows = await fetchAllRecords(c.baseId, c.tables.jobs, c.apiKey)
  return rows.map(mapJob)
}

export type CreateInquiryJobInput = {
  jobName: string
  customerRecordId: string
  tier: 'Associate' | 'Public' | 'Commercial'
  serviceRecordId?: string
  dueDate?: string
  notesBody: string
  estimateShown?: string
  /** Defaults to [web:/make]. Fabricate start uses [web:/fabricate/start]. */
  notesPrefix?: string
  actor?: string
  source?: string
  contactName?: string
  email?: string
}

/** Public /make write path — Inquiry only. Never sets quote/costs/machine. */
export async function createInquiryJob(
  input: CreateInquiryJobInput,
  conn?: DccOsConnection
): Promise<DccJob> {
  const c = conn ?? requireDccOsConnection()
  const prefix = input.notesPrefix ?? MAKE_NOTES_PREFIX
  const notes = `${prefix}\n${input.notesBody}${
    input.estimateShown ? `\nEstimate shown: ${input.estimateShown}` : ''
  }`

  const fields: Record<string, unknown> = isLiveCrmBase(c.baseId)
    ? liveJobInquiryFields({
        jobName: input.jobName,
        notes,
        dueDate: input.dueDate,
        tier: input.tier,
        contactName: input.contactName,
        email: input.email,
      })
    : {
        [F.jobName]: input.jobName,
        [F.stage]: DCC_JOB_STAGES.inquiry,
        [F.customer]: [input.customerRecordId],
        [F.tier]: input.tier,
        [F.notes]: notes,
      }
  if (!isLiveCrmBase(c.baseId)) {
    if (input.serviceRecordId) fields[F.service] = [input.serviceRecordId]
    if (input.dueDate) fields[F.dueDate] = input.dueDate
  }

  const [created] = await createAirtableRecords(c.baseId, c.tables.jobs, c.apiKey, [
    { fields },
  ])
  if (!created) throw new Error('Airtable create job returned no record')
  if (isLiveCrmBase(c.baseId)) {
    await linkLivePersonJob(c, input.customerRecordId, created.id)
  }
  await shadowHostedCrmRecord('jobs', created)

  await appendChangeLog(
    {
      entity: 'Job',
      entityId: created.id,
      action: 'createInquiry',
      actor: input.actor ?? 'web:/make',
      details: input.jobName,
      source: input.source ?? 'web:/make',
    },
    c
  )

  return mapJob(created)
}

export async function setJobQuoteAmount(
  id: string,
  quoteAmount: number,
  actor: string,
  conn?: DccOsConnection
): Promise<DccJob> {
  const c = conn ?? requireDccOsConnection()
  const reserve = Math.round(quoteAmount * 0.1 * 100) / 100
  const updated = await patchAirtableRecord(
    c.baseId,
    c.tables.jobs,
    c.apiKey,
    id,
    isLiveCrmBase(c.baseId)
      ? liveJobQuoteFields(quoteAmount)
      : {
          [F.quoteAmount]: quoteAmount,
          [F.machineReserve]: reserve,
          [F.stage]: DCC_JOB_STAGES.quoted,
        }
  )
  await shadowHostedCrmRecord('jobs', updated)
  await appendChangeLog(
    {
      entity: 'Job',
      entityId: id,
      action: 'setQuote',
      actor,
      details: `Quote $${quoteAmount}; machine reserve $${reserve}`,
      source: 'staff',
    },
    c
  )
  return mapJob(updated)
}

async function linkLivePersonJob(
  conn: DccOsConnection,
  personId: string,
  jobId: string
): Promise<void> {
  const people = await fetchAllRecords(conn.baseId, conn.tables.people, conn.apiKey)
  const person = people.find((row) => row.id === personId)
  if (!person) throw new Error('Live CRM person for the new job was not found')
  const current = linkedRecordIds(person.fields['Jobs & Quotes'])
  if (current.includes(jobId)) {
    await shadowHostedCrmRecord('people', person)
    return
  }
  const updated = await patchAirtableRecord(
    conn.baseId,
    conn.tables.people,
    conn.apiKey,
    personId,
    { 'Jobs & Quotes': [...current, jobId] }
  )
  await shadowHostedCrmRecord('people', updated)
}
