/** @jest-environment node */

import {
  authPresentationGrantsMembership,
  getAuthPresentation,
  resolveAuthPresentationTenant,
} from '@/lib/auth/tenant-auth-presentation'

describe('resolveAuthPresentationTenant', () => {
  it('uses a validated tenant query and never treats it as membership', () => {
    expect(resolveAuthPresentationTenant({ tenantQuery: 'dcc' })).toBe('dcc')
    expect(resolveAuthPresentationTenant({ tenantQuery: 'lab' })).toBe('lab')
    expect(authPresentationGrantsMembership('dcc')).toBe(false)
    expect(authPresentationGrantsMembership('lab')).toBe(false)
  })

  it('fails closed for an invalid tenant query', () => {
    expect(resolveAuthPresentationTenant({ tenantQuery: 'moonlighter' })).toBe('smart-sign')
    expect(resolveAuthPresentationTenant({ tenantQuery: 'bakehouse', redirectUrl: '/passport/me' })).toBe('smart-sign')
  })

  it('uses a Passport redirect_url on localhost when tenant is absent', () => {
    expect(resolveAuthPresentationTenant({ redirectUrl: '/passport/me' })).toBe('dcc')
    expect(resolveAuthPresentationTenant({ redirectUrl: '/passport' })).toBe('dcc')
    expect(resolveAuthPresentationTenant({ redirectUrl: '/dashboard' })).toBe('smart-sign')
    expect(resolveAuthPresentationTenant({ redirectUrl: 'https://evil.example/passport' })).toBe('smart-sign')
    expect(resolveAuthPresentationTenant({ redirectUrl: '//evil.example/passport' })).toBe('smart-sign')
    expect(resolveAuthPresentationTenant({ redirectUrl: '%2Fpassport%2Fme' })).toBe('smart-sign')
  })

  it('lets an explicit valid tenant query win over redirect context', () => {
    expect(resolveAuthPresentationTenant({ tenantQuery: 'lab', redirectUrl: '/passport/me' })).toBe('lab')
  })
})

describe('getAuthPresentation', () => {
  it('uses the DCC Passport copy and hides the duplicate outer heading', () => {
    const signIn = getAuthPresentation('dcc', 'sign-in')
    expect(signIn.brand).toBe('Digital Culture Center')
    expect(signIn.hideOuterHeading).toBe(true)
    expect(signIn.poweredBy).toBe('Powered by Infra24')
    expect(signIn.localization?.signIn?.start?.title).toBe('Welcome back')
    expect(signIn.localization?.signIn?.start?.subtitle).toBe(
      'Sign in to access your Passport and explore the DCC network',
    )
    expect(signIn.grantsMembership).toBe(false)

    const signUp = getAuthPresentation('dcc', 'sign-up')
    expect(signUp.localization?.signUp?.start?.title).toBe('Create your Passport')
    expect(signUp.localization?.signUp?.start?.subtitle).toBe('Join DCC')
    expect(signUp.localization?.signUp?.emailCode?.title).toBe('Verify your email')
  })

  it('gives Synthetic Lab independent branding', () => {
    const lab = getAuthPresentation('lab', 'sign-in')
    expect(lab.brand).toBe('Synthetic Lab')
    expect(lab.localization?.signIn?.start?.subtitle).toBe('Sign in to the synthetic Lab workspace')
    expect(lab.brand).not.toMatch(/Moonlighter|Bakehouse|NWSA/i)
  })

  it('keeps Smart Sign branding when the request is not a Passport tenant flow', () => {
    const smart = getAuthPresentation('smart-sign', 'sign-in')
    expect(smart.outerTitle).toBe('Smart Sign')
    expect(smart.hideOuterHeading).toBe(false)
    expect(smart.localization).toBeUndefined()
  })
})
