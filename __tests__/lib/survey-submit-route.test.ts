/** @jest-environment node */
import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { isPublicRoute } from '@/lib/auth/public-routes'
import { POST as submitSurvey } from '@/app/api/surveys/submit/route'

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn(), currentUser: jest.fn() }))
jest.mock('@/lib/security/require-organization-staff', () => ({ requireOrganizationStaff: jest.fn() }))
jest.mock('@/lib/supabase', () => ({
  getSupabaseAdmin: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
}))

const clerk = auth as unknown as jest.Mock
const staff = requireOrganizationStaff as jest.Mock
const from = jest.fn()
const orgId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const surveyId = 'dddddddd-dddd-4ddd-dddd-dddddddddddd'
const submissionId = 'eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee'
const userId = 'user_clerk_submit'

function thenable(result: { data?: unknown; error?: unknown; count?: number | null }) {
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

function submitRequest(body: Record<string, unknown>) {
  return new NextRequest('https://example.test/api/surveys/submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  clerk.mockReturnValue({ userId: null })
  staff.mockResolvedValue({ ok: false, error: 'Organization staff access required', status: 403 })
  from.mockImplementation(() => thenable({ data: null, error: null }))
})

describe('POST /api/surveys/submit', () => {
  it('stays behind Clerk middleware', () => {
    expect(isPublicRoute('/api/surveys/submit')).toBe(false)
  })

  it('rejects unsigned submit even with an invitation token', async () => {
    const response = await submitSurvey(
      submitRequest({
        surveyId,
        organizationId: orgId,
        responses: { q1: 'a' },
        invitationToken: 'invite-token-not-auth',
      })
    )
    expect(response.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })

  it('rejects demo survey ids that are not stored forms', async () => {
    clerk.mockReturnValue({ userId })
    const response = await submitSurvey(
      submitRequest({
        surveyId: 'smart-sign-feedback-2024',
        organizationId: 'bakehouse',
        responses: { sign_visibility: 5 },
      })
    )
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'A valid survey ID is required' })
    expect(from).not.toHaveBeenCalled()
  })

  it('returns 404 when the survey form is missing', async () => {
    clerk.mockReturnValue({ userId })
    from.mockImplementation((table: string) => {
      if (table === 'submission_forms') return thenable({ data: null, error: null })
      return thenable({ data: null, error: null })
    })
    const response = await submitSurvey(
      submitRequest({
        surveyId,
        organizationId: orgId,
        responses: { q1: 'a' },
      })
    )
    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({ error: 'Survey not found' })
  })

  it('denies signed-in non-staff submit on a private survey', async () => {
    clerk.mockReturnValue({ userId })
    from.mockImplementation((table: string) => {
      if (table === 'submission_forms') {
        return thenable({
          data: {
            id: surveyId,
            title: 'Private survey',
            org_id: orgId,
            type: 'survey',
            is_public: false,
            is_active: true,
          },
          error: null,
        })
      }
      return thenable({ data: null, error: null })
    })
    const response = await submitSurvey(
      submitRequest({
        surveyId,
        organizationId: orgId,
        responses: { q1: 'a' },
      })
    )
    expect(response.status).toBe(403)
    expect(staff).toHaveBeenCalledWith(orgId)
  })

  it('persists a signed-in public survey and returns an allowlisted body', async () => {
    clerk.mockReturnValue({ userId })
    from.mockImplementation((table: string) => {
      if (table === 'submission_forms') {
        return thenable({
          data: {
            id: surveyId,
            title: 'Public survey',
            org_id: orgId,
            type: 'survey',
            is_public: true,
            is_active: true,
          },
          error: null,
        })
      }
      if (table === 'submissions') {
        return thenable({
          data: {
            id: submissionId,
            status: 'submitted',
            submitter_email: 'hidden@example.test',
            user_id: userId,
          },
          error: null,
        })
      }
      return thenable({ data: null, error: null })
    })

    const response = await submitSurvey(
      submitRequest({
        surveyId,
        organizationId: orgId,
        responses: { q1: 'a' },
        invitationToken: 'invite-token-not-auth',
      })
    )
    const payload = await response.json()
    expect(response.status).toBe(201)
    expect(payload).toEqual({ id: submissionId, status: 'submitted' })
    expect(payload).not.toHaveProperty('submitter_email')
    expect(payload).not.toHaveProperty('user_id')
    expect(staff).not.toHaveBeenCalled()
  })
})
