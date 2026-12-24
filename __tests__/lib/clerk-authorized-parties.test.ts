/** @jest-environment node */
import { getClerkAuthorizedParties } from '@/lib/auth/clerk-authorized-parties'

describe('getClerkAuthorizedParties', () => {
  const originalVercelUrl = process.env.VERCEL_URL

  afterEach(() => {
    if (originalVercelUrl === undefined) {
      delete process.env.VERCEL_URL
    } else {
      process.env.VERCEL_URL = originalVercelUrl
    }
  })

  it('allows the DCC marketing hosts and the first tenant host', () => {
    const parties = getClerkAuthorizedParties()
    expect(parties).toEqual(expect.arrayContaining([
      'https://www.dcc.miami',
      'https://dcc.miami',
      'https://dminti.dcc.miami',
    ]))
  })

  it('includes the current Vercel preview origin when present', () => {
    process.env.VERCEL_URL = 'infra24-preview.vercel.app'
    expect(getClerkAuthorizedParties()).toContain('https://infra24-preview.vercel.app')
  })
})
