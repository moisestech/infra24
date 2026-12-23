import {
  liveJobInquiryFields,
  liveJobQuoteFields,
  liveMachineStatus,
  livePeopleWriteFields,
} from '@/lib/dcc/live-crm-write'
import { appendChangeLog } from '@/lib/dcc/change-log'
import { publicMachineStatusLabel } from '@/lib/dcc/os-field-map'

jest.mock('../../lib/airtable/client', () => ({
  createAirtableRecords: jest.fn(),
}))

import { createAirtableRecords } from '@/lib/airtable/client'

const createAirtableRecordsMock = createAirtableRecords as jest.MockedFunction<
  typeof createAirtableRecords
>

describe('live CRM write maps', () => {
  it('keeps only live People columns and remaps Full Name', () => {
    expect(
      livePeopleWriteFields({
        'Full Name': 'Alex Rivera',
        Email: 'alex@example.com',
        City: 'Miami',
        'Consent to Updates': true,
        Website: 'https://example.test',
      })
    ).toEqual({
      Name: 'Alex Rivera',
      Email: 'alex@example.com',
      Website: 'https://example.test',
    })
  })

  it('writes inquiry jobs with live CRM field names and statuses', () => {
    expect(
      liveJobInquiryFields({
        jobName: 'Bracket reprint',
        notes: 'Need two copies',
        dueDate: '2026-12-30',
        tier: 'Public',
        contactName: 'Alex Rivera',
        email: 'Alex@Example.test',
      })
    ).toEqual({
      'Job / Quote': 'Bracket reprint',
      Status: 'New Request',
      Notes: 'Need two copies',
      'Request Source': 'Website Form',
      'Pricing Tier': 'Standard',
      'Needed By': '2026-12-30',
      'Contact Name': 'Alex Rivera',
      Email: 'alex@example.test',
    })
  })

  it('quotes a live job without the older machine-reserve column', () => {
    expect(liveJobQuoteFields(120)).toEqual({
      'Quote Amount': 120,
      Status: 'Quoted',
    })
  })

  it('maps older machine statuses onto the live CRM choices', () => {
    expect(liveMachineStatus('Operational')).toBe('Available')
    expect(liveMachineStatus('Busy')).toBe('Busy')
    expect(publicMachineStatusLabel('Available')).toBe('Available')
    expect(publicMachineStatusLabel('Busy')).toBe('In service')
  })
})

describe('change log on the live CRM', () => {
  it('skips the write when the live base has no change-log table', async () => {
    await appendChangeLog(
      {
        entity: 'Machine',
        action: 'setMachineStatus',
        actor: 'staff',
        source: 'staff',
      },
      {
        apiKey: 'key',
        baseId: 'base',
        tables: {
          machines: 'machines',
          services: 'services',
          jobs: 'jobs',
          bookings: '',
          transactions: '',
          credits: '',
          mbos: '',
          changeLog: '',
          people: 'people',
          programming: '',
        },
      }
    )
    expect(createAirtableRecordsMock).not.toHaveBeenCalled()
  })
})
