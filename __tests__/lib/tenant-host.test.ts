/** @jest-environment node */
import {
  decideTenantHostRequest,
  isTenantPassthroughPath,
  resolveClientTenantId,
  resolveDccHost,
} from '@/lib/tenant-host'

describe('resolveDccHost', () => {
  it('keeps apex and www as the DCC marketing hosts', () => {
    expect(resolveDccHost('dcc.miami')).toEqual({ kind: 'apex', hostname: 'dcc.miami', slug: null })
    expect(resolveDccHost('www.dcc.miami')).toEqual({ kind: 'www', hostname: 'www.dcc.miami', slug: null })
    expect(resolveDccHost('WWW.DCC.MIAMI:443')).toEqual({ kind: 'www', hostname: 'www.dcc.miami', slug: null })
  })

  it('maps a single institution label to a tenant slug', () => {
    expect(resolveDccHost('dminti.dcc.miami')).toEqual({
      kind: 'tenant',
      hostname: 'dminti.dcc.miami',
      slug: 'dminti',
    })
  })

  it('rejects reserved labels and nested hosts', () => {
    for (const host of [
      'mail.dcc.miami',
      'email.dcc.miami',
      'clerk.dcc.miami',
      'accounts.dcc.miami',
      'api.dcc.miami',
      'admin.dcc.miami',
      'cdn.dcc.miami',
      'assets.dcc.miami',
      'foo.bar.dcc.miami',
    ]) {
      expect(resolveDccHost(host).kind).toBe('reserved')
    }
  })

  it('does not treat localhost, preview, or apex labels as tenants', () => {
    expect(resolveDccHost('localhost').kind).toBe('other')
    expect(resolveDccHost('infra24-abc.vercel.app').kind).toBe('other')
    expect(resolveDccHost('dcc.miami').slug).toBeNull()
  })
})

describe('decideTenantHostRequest', () => {
  it('leaves apex and www unchanged', () => {
    expect(decideTenantHostRequest('www.dcc.miami', '/')).toEqual({ type: 'none' })
    expect(decideTenantHostRequest('dcc.miami', '/journal')).toEqual({ type: 'none' })
    expect(decideTenantHostRequest('www.dcc.miami', '/o/bakehouse')).toEqual({ type: 'none' })
  })

  it('404s reserved and nested institution hosts', () => {
    expect(decideTenantHostRequest('mail.dcc.miami', '/')).toEqual({ type: 'notFound' })
    expect(decideTenantHostRequest('foo.bar.dcc.miami', '/')).toEqual({ type: 'notFound' })
  })

  it('rewrites tenant pages onto the host slug and leaves auth and API routes alone', () => {
    expect(decideTenantHostRequest('dminti.dcc.miami', '/')).toEqual({
      type: 'rewrite',
      pathname: '/o/dminti',
      slug: 'dminti',
    })
    expect(decideTenantHostRequest('dminti.dcc.miami', '/operations')).toEqual({
      type: 'rewrite',
      pathname: '/o/dminti/operations',
      slug: 'dminti',
    })
    expect(decideTenantHostRequest('dminti.dcc.miami', '/sign-in')).toEqual({ type: 'none' })
    expect(decideTenantHostRequest('dminti.dcc.miami', '/api/organizations/by-slug/dminti')).toEqual({
      type: 'none',
    })
    expect(decideTenantHostRequest('dminti.dcc.miami', '/_next/static/chunk.js')).toEqual({ type: 'none' })
    expect(isTenantPassthroughPath('/sign-in')).toBe(true)
    expect(isTenantPassthroughPath('/api/surveys/submit')).toBe(true)
    expect(isTenantPassthroughPath('/_next/static/chunk.js')).toBe(true)
  })

  it('blocks a tenant host from loading another institution', () => {
    expect(decideTenantHostRequest('dminti.dcc.miami', '/o/bakehouse')).toEqual({ type: 'notFound' })
    expect(decideTenantHostRequest('dminti.dcc.miami', '/o/bakehouse/operations')).toEqual({
      type: 'notFound',
    })
    expect(decideTenantHostRequest('dminti.dcc.miami', '/api/organizations/by-slug/bakehouse')).toEqual({
      type: 'notFound',
    })
    expect(decideTenantHostRequest('dminti.dcc.miami', '/o/dminti/operations')).toEqual({ type: 'none' })
  })
})

describe('resolveClientTenantId', () => {
  it('does not treat dcc.miami as tenant dcc', () => {
    expect(resolveClientTenantId('/', 'dcc.miami')).toBeNull()
    expect(resolveClientTenantId('/', 'www.dcc.miami')).toBeNull()
  })

  it('reads the institution from a tenant host or /o path', () => {
    expect(resolveClientTenantId('/', 'dminti.dcc.miami')).toBe('dminti')
    expect(resolveClientTenantId('/o/bakehouse/operations', 'www.dcc.miami')).toBe('bakehouse')
  })

  it('does not invent a tenant from an unknown first label', () => {
    expect(resolveClientTenantId('/', 'random.example.com')).toBeNull()
    expect(resolveClientTenantId('/', 'mail.dcc.miami')).toBeNull()
    expect(resolveClientTenantId('/', 'unknown.infra24.com')).toBeNull()
    expect(resolveClientTenantId('/', 'bakehouse.infra24.com')).toBeNull()
  })
})
