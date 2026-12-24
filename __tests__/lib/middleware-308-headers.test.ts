/** @jest-environment node */
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { isPublicRoute } from '@/lib/auth/public-routes'
import { mutableRedirect, withPrivateReportHeaders } from '@/lib/http/mutable-redirect'
import { getDccCanonicalRedirectUrl } from '@/lib/marketing/canonical-request-url'
import { POST as submitSurveyResponse } from '@/app/api/surveys/[id]/responses/route'
import { POST as submitSurvey } from '@/app/api/surveys/submit/route'
import { POST as submitOrgForm } from '@/app/api/organizations/by-id/submissions/route'

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn(), currentUser: jest.fn() }))
jest.mock('@/lib/security/require-organization-staff', () => ({ requireOrganizationStaff: jest.fn() }))
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })) }))
jest.mock('@/lib/supabase', () => ({
  getSupabaseAdmin: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
  createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
}))
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
}))

const clerk = auth as unknown as jest.Mock
const from = jest.fn()
const orgId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const surveyId = 'dddddddd-dddd-4ddd-dddd-dddddddddddd'
const formId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'

function thenable(result: { data?: unknown; error?: unknown }) {
  const query: Record<string, unknown> = {}
  const chain = () => query
  for (const method of ['select', 'eq', 'neq', 'order', 'limit', 'insert', 'update', 'is', 'or', 'in']) {
    query[method] = jest.fn(chain)
  }
  query.maybeSingle = jest.fn().mockResolvedValue(result)
  query.single = jest.fn().mockResolvedValue(result)
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve)
  return query
}

beforeEach(() => {
  jest.clearAllMocks()
  clerk.mockReturnValue({ userId: null })
  from.mockImplementation(() => thenable({ data: null, error: null }))
})

describe('canonical 308 header mutability', () => {
  it('keeps production unique Vercel hosts on the DCC canonical redirect', () => {
    const result = getDccCanonicalRedirectUrl(
      new URL('https://infra24-abc123-moises-sanabrias-projects.vercel.app/reports/access?x=1'),
      'production'
    )
    expect(result?.toString()).toBe('https://www.dcc.miami/reports/access?x=1')
  })

  it('returns a 308 whose headers Clerk can still mutate', () => {
    const response = mutableRedirect('https://www.dcc.miami/edgezones', 308)
    expect(response.status).toBe(308)
    expect(response.headers.get('Location')).toBe('https://www.dcc.miami/edgezones')
    expect(() => response.headers.set('x-clerk-test', '1')).not.toThrow()
    expect(response.headers.get('x-clerk-test')).toBe('1')
  })

  it('returns a mutable sign-in redirect', () => {
    const response = mutableRedirect('https://www.dcc.miami/sign-in?redirect_url=%2Fapi%2Fsurveys')
    expect(response.status).toBe(307)
    expect(() => response.headers.set('x-clerk-test', '1')).not.toThrow()
  })
})

describe('/reports/access private headers', () => {
  it('emits private no-store headers on a mutable response', () => {
    const response = withPrivateReportHeaders(NextResponse.next())
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer')
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex')
    expect(() => response.headers.set('x-clerk-test', '1')).not.toThrow()
  })
})

describe('auth-gated non-staff survey submit', () => {
  it('keeps /api/surveys behind Clerk middleware', () => {
    expect(isPublicRoute('/api/surveys')).toBe(false)
    expect(isPublicRoute('/api/surveys/submit')).toBe(false)
    expect(isPublicRoute('/api/surveys/' + surveyId + '/responses')).toBe(false)
  })

  it('rejects unsigned /api/surveys/submit even with an invitation token', async () => {
    const response = await submitSurvey(
      new NextRequest('https://example.test/api/surveys/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          surveyId,
          organizationId: orgId,
          responses: { q1: 'a' },
          invitationToken: 'invite-token-not-auth',
        }),
      })
    )
    expect(response.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })

  it('rejects unsigned survey submit even with an invitation token', async () => {
    const response = await submitSurveyResponse(
      new NextRequest('https://example.test/api/surveys/' + surveyId + '/responses', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          responses: { q1: 'a' },
          invitationToken: 'invite-token-not-auth',
        }),
      }),
      { params: Promise.resolve({ id: surveyId }) }
    )
    expect(response.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })

  it('rejects unsigned org form submit on the public organizations prefix', async () => {
    expect(isPublicRoute('/api/organizations/by-id/submissions')).toBe(true)
    const response = await submitOrgForm(
      new NextRequest('https://example.test/api/organizations/by-id/submissions?org_id=' + orgId, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          form_id: formId,
          title: 'Guest submit',
          content: { q1: 'a' },
        }),
      })
    )
    expect(response.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })
})
