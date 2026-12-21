import {
  envFromDatabaseUrl,
  hostedCrmProductionConnReady,
} from '@/lib/dcc/backoffice/hosted-crm-conn'

describe('hosted CRM production connection', () => {
  it('stays unready until a database URL is present', () => {
    expect(hostedCrmProductionConnReady({})).toBe(false)
    expect(
      hostedCrmProductionConnReady({
        DCC_CRM_DATABASE_URL: 'postgresql://crm:secret@localhost:5432/postgres',
      })
    ).toBe(true)
  })

  it('parses a database URL into libpq env without changing the host', () => {
    const env = envFromDatabaseUrl('postgresql://crm:secret@db.example.test:6543/postgres?sslmode=require')
    expect(env.PGHOST).toBe('db.example.test')
    expect(env.PGPORT).toBe('6543')
    expect(env.PGUSER).toBe('crm')
    expect(env.PGDATABASE).toBe('postgres')
    expect(env.PGSSLMODE).toBe('require')
  })
})
