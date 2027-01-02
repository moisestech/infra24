/** @jest-environment node */

import {
  authRedirectSkipsAuthorization,
  cleanedAuthPageSearch,
  resolveAuthRedirect,
  sanitizeAuthRedirectPath,
} from '@/lib/auth/auth-redirect'
import { resolveAuthPresentationTenant } from '@/lib/auth/tenant-auth-presentation'

describe('sanitizeAuthRedirectPath', () => {
  it('allows same-origin relative paths and preserves a protected destination', () => {
    expect(sanitizeAuthRedirectPath('/passport/me')).toBe('/passport/me')
    expect(sanitizeAuthRedirectPath('/passport/me?tab=privacy')).toBe('/passport/me?tab=privacy')
    expect(sanitizeAuthRedirectPath('/dashboard')).toBe('/dashboard')
  })

  it('rejects external, protocol-relative, encoded, malformed, and loop redirects', () => {
    expect(sanitizeAuthRedirectPath('https://evil.example/passport/me')).toBeNull()
    expect(sanitizeAuthRedirectPath('//evil.example/passport')).toBeNull()
    expect(sanitizeAuthRedirectPath('%2Fpassport%2Fme')).toBeNull()
    expect(sanitizeAuthRedirectPath('/%2F%2Fevil.example')).toBeNull()
    expect(sanitizeAuthRedirectPath('/\\evil')).toBeNull()
    expect(sanitizeAuthRedirectPath('passport/me')).toBeNull()
    expect(sanitizeAuthRedirectPath('/sign-in')).toBeNull()
    expect(sanitizeAuthRedirectPath('/sign-up?redirect_url=/passport')).toBeNull()
    expect(sanitizeAuthRedirectPath('/passport/me\n')).toBeNull()
  })
})

describe('resolveAuthRedirect', () => {
  it('preserves /passport/me for a DCC Passport flow', () => {
    const decision = resolveAuthRedirect({
      mode: 'sign-in',
      redirectUrl: '/passport/me',
      hostname: 'localhost',
    })
    expect(decision.tenant).toBe('dcc')
    expect(decision.redirectUrl).toBe('/passport/me')
    expect(decision.reason).toBe('preserved')
    expect(authRedirectSkipsAuthorization()).toBe(false)
  })

  it('uses DCC defaults for new and returning members', () => {
    expect(resolveAuthRedirect({ mode: 'sign-up', tenantQuery: 'dcc', hostname: 'localhost' })).toMatchObject({
      redirectUrl: '/passport',
      signOutUrl: '/passport',
      logoUrl: '/',
      reason: 'dcc-new-member',
    })
    expect(resolveAuthRedirect({ mode: 'sign-in', tenantQuery: 'dcc', hostname: 'localhost' })).toMatchObject({
      redirectUrl: '/passport/home',
      signOutUrl: '/passport',
      logoUrl: '/',
      reason: 'dcc-returning-member',
    })
  })

  it('keeps Smart Sign on /dashboard when the request is not a Passport flow', () => {
    expect(resolveAuthRedirect({ mode: 'sign-in', hostname: 'localhost' }).redirectUrl).toBe('/dashboard')
    expect(resolveAuthRedirect({ mode: 'sign-up', hostname: 'localhost' }).redirectUrl).toBe('/dashboard')
  })

  it('fails closed for an invalid tenant and a host/query conflict', () => {
    expect(resolveAuthRedirect({
      mode: 'sign-in',
      tenantQuery: 'moonlighter',
      redirectUrl: '/passport/me',
      hostname: 'localhost',
    })).toMatchObject({
      redirectUrl: '/',
      failClosed: true,
      reason: 'invalid-tenant',
    })

    expect(resolveAuthRedirect({
      mode: 'sign-in',
      tenantQuery: 'lab',
      redirectUrl: '/passport/me',
      hostname: 'www.dcc.miami',
    })).toMatchObject({
      redirectUrl: '/',
      failClosed: true,
      reason: 'host-query-conflict',
    })
  })

  it('falls back after rejecting an unsafe redirect without skipping authorization', () => {
    const decision = resolveAuthRedirect({
      mode: 'sign-in',
      redirectUrl: 'https://evil.example',
      hostname: 'localhost',
    })
    expect(decision.redirectUrl).toBe('/dashboard')
    expect(decision.reason).toBe('rejected-redirect')
    expect(authRedirectSkipsAuthorization()).toBe(false)
  })
})

describe('cleanedAuthPageSearch', () => {
  it('strips Clerk force-redirect query params and rewrites an unsafe redirect_url', () => {
    const cleaned = cleanedAuthPageSearch({
      mode: 'sign-in',
      hostname: 'localhost',
      searchParams: new URLSearchParams('redirect_url=https://evil.example&sign_in_force_redirect_url=https://evil.example'),
    })
    expect(cleaned?.get('redirect_url')).toBe('/dashboard')
    expect(cleaned?.get('sign_in_force_redirect_url')).toBeNull()
  })

  it('keeps a valid protected destination', () => {
    expect(cleanedAuthPageSearch({
      mode: 'sign-in',
      hostname: 'localhost',
      searchParams: new URLSearchParams('redirect_url=/passport/me'),
    })).toBeNull()
  })
})

describe('resolveAuthPresentationTenant redirect sanitizer', () => {
  it('does not treat encoded or conflicting tenant requests as DCC', () => {
    expect(resolveAuthPresentationTenant({ redirectUrl: '%2Fpassport%2Fme' })).toBe('smart-sign')
    expect(resolveAuthPresentationTenant({
      tenantQuery: 'lab',
      hostname: 'www.dcc.miami',
    })).toBe('smart-sign')
  })
})
