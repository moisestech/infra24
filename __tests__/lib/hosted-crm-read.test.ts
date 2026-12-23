import {
  hostedCrmReadyNotice,
  isHostedCrmReadEnabled,
  recordsFromHostedRows,
} from '@/lib/dcc/backoffice/hosted-crm-read'
import { fieldIdToName } from '@/lib/dcc/backoffice/hosted-crm-schema'
import { noticeFromRead } from '@/lib/dcc/backoffice/table-read'
import { mapJob } from '@/lib/dcc/jobs'
import { mapMachine } from '@/lib/dcc/machines'

describe('hosted CRM staff read gate', () => {
  it('stays off unless the hosted flag is set', () => {
    expect(isHostedCrmReadEnabled({ NODE_ENV: 'development' })).toBe(false)
    expect(hostedCrmReadyNotice({ NODE_ENV: 'development' })).toBeNull()
  })

  it('turns on for local processes, and for production only with a database URL', () => {
    expect(
      isHostedCrmReadEnabled({ DCC_CRM_HOSTED_READ: '1', NODE_ENV: 'development' })
    ).toBe(true)
    expect(
      isHostedCrmReadEnabled({ DCC_CRM_HOSTED_READ: '1', NODE_ENV: 'production' })
    ).toBe(false)
    expect(
      isHostedCrmReadEnabled({
        DCC_CRM_HOSTED_READ: '1',
        NODE_ENV: 'production',
        DCC_CRM_DATABASE_URL: 'postgresql://crm:secret@localhost:5432/postgres',
      })
    ).toBe(true)
    expect(
      isHostedCrmReadEnabled({
        DCC_CRM_HOSTED_READ: '1',
        NODE_ENV: 'development',
        VERCEL: '1',
      })
    ).toBe(false)
    expect(
      isHostedCrmReadEnabled({
        DCC_CRM_HOSTED_READ: '1',
        NODE_ENV: 'development',
        VERCEL: '1',
        DCC_CRM_DATABASE_URL: 'postgresql://crm:secret@localhost:5432/postgres',
      })
    ).toBe(true)
    expect(
      hostedCrmReadyNotice({ DCC_CRM_HOSTED_READ: '1', NODE_ENV: 'development' })?.text
    ).toContain('Machines')
  })

  it('builds a field-id map without needing local export files', () => {
    expect(
      fieldIdToName([
        { id: 'fldName', name: 'Job / Quote' },
        { id: 'fldStatus', name: 'Status' },
      ])
    ).toEqual({ fldName: 'Job / Quote', fldStatus: 'Status' })
  })

  it('maps hosted field ids onto the same staff job fields Airtable uses', () => {
    const records = recordsFromHostedRows(
      [
        {
          id: 'recHostedJob0001',
          payload: {
            fldName: 'Bracket reprint',
            fldStatus: 'Inquiry',
            fldEmail: 'staff@example.test',
          },
        },
      ],
      {
        fldName: 'Job / Quote',
        fldStatus: 'Status',
        fldEmail: 'Email',
      }
    )
    expect(mapJob(records[0])).toMatchObject({
      id: 'recHostedJob0001',
      jobName: 'Bracket reprint',
      stage: 'Inquiry',
      email: 'staff@example.test',
    })
  })

  it('maps hosted field ids onto the same staff machine fields Airtable uses', () => {
    const records = recordsFromHostedRows(
      [
        {
          id: 'recHostedMachine01',
          payload: {
            fldName: 'Shop laser',
            fldType: 'Laser',
            fldStatus: 'Operational',
          },
        },
      ],
      {
        fldName: 'Machine Name',
        fldType: 'Type',
        fldStatus: 'Status',
      }
    )
    expect(mapMachine(records[0])).toMatchObject({
      id: 'recHostedMachine01',
      name: 'Shop laser',
      type: 'Laser',
      status: 'Operational',
    })
  })

  it('reports a hosted read failure without blaming the Airtable token', () => {
    const notice = noticeFromRead({
      status: 'forbidden',
      tableName: 'People',
      tableId: 'hosted-crm-private',
      baseId: 'hosted',
      detail: 'connection refused',
    })
    expect(notice?.text).toContain('hosted private CRM copy')
    expect(notice?.text).not.toContain('Airtable token')
  })
})
