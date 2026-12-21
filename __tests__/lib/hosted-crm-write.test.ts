import {
  hostedShadowUpsertSql,
  isHostedCrmWriteEnabled,
  payloadFromAirtableFields,
  shadowHostedCrmRecord,
} from '@/lib/dcc/backoffice/hosted-crm-write'

describe('hosted CRM shadow write gate', () => {
  const originalWrite = process.env.DCC_CRM_HOSTED_WRITE
  const originalNodeEnv = process.env.NODE_ENV

  afterEach(() => {
    if (originalWrite === undefined) delete process.env.DCC_CRM_HOSTED_WRITE
    else process.env.DCC_CRM_HOSTED_WRITE = originalWrite
    process.env.NODE_ENV = originalNodeEnv
  })

  it('stays off unless the hosted write flag is set', () => {
    expect(isHostedCrmWriteEnabled({ NODE_ENV: 'development' })).toBe(false)
  })

  it('turns on for local processes, and for production only with a database URL', () => {
    expect(
      isHostedCrmWriteEnabled({ DCC_CRM_HOSTED_WRITE: '1', NODE_ENV: 'development' })
    ).toBe(true)
    expect(
      isHostedCrmWriteEnabled({ DCC_CRM_HOSTED_WRITE: '1', NODE_ENV: 'production' })
    ).toBe(false)
    expect(
      isHostedCrmWriteEnabled({
        DCC_CRM_HOSTED_WRITE: '1',
        NODE_ENV: 'production',
        DCC_CRM_DATABASE_URL: 'postgresql://crm:secret@localhost:5432/postgres',
      })
    ).toBe(true)
    expect(
      isHostedCrmWriteEnabled({
        DCC_CRM_HOSTED_WRITE: '1',
        NODE_ENV: 'development',
        VERCEL: '1',
      })
    ).toBe(false)
    expect(
      isHostedCrmWriteEnabled({
        DCC_CRM_HOSTED_WRITE: '1',
        NODE_ENV: 'development',
        VERCEL: '1',
        DCC_CRM_DATABASE_URL: 'postgresql://crm:secret@localhost:5432/postgres',
      })
    ).toBe(true)
  })

  it('maps Airtable field names onto hosted field ids', () => {
    expect(
      payloadFromAirtableFields(
        { 'Job / Quote': 'Bracket reprint', Status: 'Inquiry' },
        [
          { id: 'fldName', name: 'Job / Quote' },
          { id: 'fldStatus', name: 'Status' },
        ]
      )
    ).toEqual({ fldName: 'Bracket reprint', fldStatus: 'Inquiry' })
  })

  it('builds a people upsert that keeps the Airtable record id', () => {
    const sql = hostedShadowUpsertSql(
      'people',
      {
        id: 'recShadowWrite001',
        fields: { Email: 'staff@example.test', 'Public Profile?': false },
      },
      [
        { id: 'fldEmail', name: 'Email' },
        { id: 'fldPublic', name: 'Public Profile?' },
      ]
    )
    expect(sql).toContain('dcc_crm_private.people')
    expect(sql).toContain('recShadowWrite001')
    expect(sql).toContain('ON CONFLICT (source_record_id)')
    expect(sql).toContain('fldEmail')
  })

  it('builds a network-signal upsert for remaining app writes', () => {
    const sql = hostedShadowUpsertSql(
      'network_signals',
      {
        id: 'recShadowWrite001',
        fields: { Signal: 'Character Lab interest', Status: 'Open' },
      },
      [
        { id: 'fldSignal', name: 'Signal' },
        { id: 'fldStatus', name: 'Status' },
      ]
    )
    expect(sql).toContain('dcc_crm_private.network_signals')
    expect(sql).toContain('recShadowWrite001')
    expect(sql).toContain('fldSignal')
  })

  it('does not throw when the write flag is off', async () => {
    delete process.env.DCC_CRM_HOSTED_WRITE
    await expect(
      shadowHostedCrmRecord('people', {
        id: 'recShadowWrite001',
        fields: { Email: 'staff@example.test' },
      })
    ).resolves.toBeUndefined()
  })
})
