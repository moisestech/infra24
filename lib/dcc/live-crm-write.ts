import { DCC_CRM_LIVE_BASE_ID } from '@/lib/dcc/os-config'

/** Live People columns from the frozen 2026-12-21 CRM export. */
export const LIVE_PEOPLE_WRITE_FIELDS = new Set([
  'Name',
  'Email',
  'Role / Title',
  'Operator Stage',
  'Public Profile?',
  'Display Name',
  'Short Bio',
  'Public Skills',
  'Profile Slug',
  'Photo',
  'Website',
  'Availability',
  'Public Consent Date',
  'Life OS Person ID',
  'Verification Notes',
  'Network Signals',
  'Introductions',
  'Network Prospects',
  'Jobs & Quotes',
  'Community Status',
  'Phone',
  'WhatsApp Display Name',
  'WhatsApp Member Roster Audit',
  'Community Invitation Events',
  'Instagram Handle',
  'Identity Verification Level',
  'Member Directory Consent',
  'Maker Faire Miami — Maker Directory',
  'Atlas Intake Submissions',
  'Atlas Publication State',
  'Atlas Public Consent',
  'Atlas Identity Verified',
  'Atlas Interests',
  'Atlas Public Links',
  'DCC Private Case Folder',
  'DCC Website Member Binding ID',
])

export const LIVE_JOB_STATUS = {
  inquiry: 'New Request',
  quoted: 'Quoted',
} as const

export const LIVE_MACHINE_STATUS = {
  available: 'Available',
  busy: 'Busy',
  maintenance: 'Maintenance',
  offline: 'Offline',
} as const

export function isLiveCrmBase(baseId: string): boolean {
  return baseId === DCC_CRM_LIVE_BASE_ID
}

export function livePeopleWriteFields(
  fields: Record<string, unknown>
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...fields }
  if (typeof next['Full Name'] === 'string' && next.Name == null) {
    next.Name = next['Full Name']
  }
  if (typeof next['Title / Role'] === 'string' && next['Role / Title'] == null) {
    next['Role / Title'] = next['Title / Role']
  }
  if (typeof next.Instagram === 'string' && next['Instagram Handle'] == null) {
    next['Instagram Handle'] = next.Instagram
  }
  const kept: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(next)) {
    if (LIVE_PEOPLE_WRITE_FIELDS.has(key)) kept[key] = value
  }
  return kept
}

export function liveJobInquiryFields(input: {
  jobName: string
  notes: string
  dueDate?: string
  tier: 'Associate' | 'Public' | 'Commercial'
  contactName?: string
  email?: string
}): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    'Job / Quote': input.jobName,
    Status: LIVE_JOB_STATUS.inquiry,
    Notes: input.notes,
    'Request Source': 'Website Form',
    'Pricing Tier':
      input.tier === 'Associate'
        ? 'Artist / Member'
        : input.tier === 'Commercial'
          ? 'Institutional'
          : 'Standard',
  }
  if (input.dueDate) fields['Needed By'] = input.dueDate
  if (input.contactName?.trim()) fields['Contact Name'] = input.contactName.trim()
  if (input.email?.trim()) fields.Email = input.email.trim().toLowerCase()
  return fields
}

export function liveJobQuoteFields(quoteAmount: number): Record<string, unknown> {
  return {
    'Quote Amount': quoteAmount,
    Status: LIVE_JOB_STATUS.quoted,
  }
}

export function liveMachineStatus(status: string): string {
  switch (status) {
    case 'Operational':
    case 'Service Soon':
    case 'Available':
      return LIVE_MACHINE_STATUS.available
    case 'Busy':
      return LIVE_MACHINE_STATUS.busy
    case 'Maintenance':
      return LIVE_MACHINE_STATUS.maintenance
    case 'Offline':
    case 'Planned / Not Acquired':
      return LIVE_MACHINE_STATUS.offline
    default:
      return status
  }
}

export function linkedRecordIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.startsWith('rec'))
}
