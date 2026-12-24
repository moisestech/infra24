/** @jest-environment node */
import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { GET as getWorkshop } from '@/app/api/workshops/[id]/route'
import { GET as listOrgWorkshops } from '@/app/api/organizations/[orgId]/workshops/route'
import { GET as getSurvey } from '@/app/api/surveys/[id]/route'
import { GET as listSurveyResponses } from '@/app/api/surveys/[id]/responses/route'
import { POST as createTemplate } from '@/app/api/surveys/templates/route'
import { GET as listOrgSurveys } from '@/app/api/organizations/by-slug/[slug]/surveys/route'
import { GET as listOrgAnnouncements } from '@/app/api/organizations/by-slug/[slug]/announcements/route'

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn(), currentUser: jest.fn() }))
jest.mock('@/lib/security/require-organization-staff', () => ({ requireOrganizationStaff: jest.fn() }))
jest.mock('@/lib/enrich-people-data', () => ({
  enrichAnnouncementsPeople: jest.fn(async (rows: unknown) => rows),
}))
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })) }))
jest.mock('@/lib/supabase', () => ({
  getSupabaseAdmin: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
  createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
}))
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
}))

const clerk = auth as unknown as jest.Mock
const authorized = requireOrganizationStaff as jest.Mock
const from = jest.fn()
const orgId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const workshopId = 'cccccccc-cccc-4ccc-cccc-cccccccccccc'
const surveyId = 'dddddddd-dddd-4ddd-dddd-dddddddddddd'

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
  authorized.mockResolvedValue({ ok: false, error: 'Sign in required', status: 401 })
  from.mockImplementation(() => thenable({ data: [], error: null }))
})

describe('P0-C public catalog filters', () => {
  it('hides draft workshops and strips internal columns from public reads', async () => {
    from.mockImplementation(() => thenable({
      data: {
        id: workshopId,
        title: 'Draft Workshop',
        organization_id: orgId,
        status: 'draft',
        is_public: true,
        created_by: 'user_secret',
        syllabus: 'internal',
      },
      error: null,
    }))

    const draft = await getWorkshop(
      new NextRequest('https://example.test/api/workshops/' + workshopId),
      { params: Promise.resolve({ id: workshopId }) }
    )
    expect(draft.status).toBe(404)

    from.mockImplementation(() => thenable({
      data: {
        id: workshopId,
        title: 'Published Workshop',
        organization_id: orgId,
        status: 'published',
        is_public: true,
        created_by: 'user_secret',
        syllabus: 'internal',
      },
      error: null,
    }))
    const published = await getWorkshop(
      new NextRequest('https://example.test/api/workshops/' + workshopId),
      { params: Promise.resolve({ id: workshopId }) }
    )
    const body = await published.json()
    expect(published.status).toBe(200)
    expect(body.data.created_by).toBeUndefined()
    expect(body.data.syllabus).toBeUndefined()
    expect(body.data.title).toBe('Published Workshop')
  })

  it('filters draft workshops from public org lists', async () => {
    from.mockImplementation(() => thenable({
      data: [
        { id: workshopId, title: 'Published', organization_id: orgId, status: 'published', is_public: true, created_by: 'secret' },
        { id: 'eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee', title: 'Draft', organization_id: orgId, status: 'draft', is_public: true, created_by: 'secret' },
      ],
      error: null,
    }))
    const response = await listOrgWorkshops(
      new NextRequest('https://example.test/api/organizations/' + orgId + '/workshops'),
      { params: Promise.resolve({ orgId }) }
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.workshops).toHaveLength(1)
    expect(body.workshops[0].created_by).toBeUndefined()
  })
})

describe('P0-C survey and announcement gates', () => {
  it('keeps public surveys reachable and hides private surveys from unsigned callers', async () => {
    from.mockImplementation(() => thenable({
      data: {
        id: surveyId,
        title: 'Public survey',
        is_public: true,
        organization_id: orgId,
        organizations: { id: orgId, name: 'Org', slug: 'org' },
      },
      error: null,
    }))
    const open = await getSurvey(
      new NextRequest('https://example.test/api/surveys/' + surveyId),
      { params: Promise.resolve({ id: surveyId }) }
    )
    expect(open.status).toBe(200)

    from.mockImplementation(() => thenable({
      data: {
        id: surveyId,
        title: 'Private survey',
        is_public: false,
        organization_id: orgId,
        organizations: { id: orgId, name: 'Org', slug: 'org' },
      },
      error: null,
    }))
    const closed = await getSurvey(
      new NextRequest('https://example.test/api/surveys/' + surveyId),
      { params: Promise.resolve({ id: surveyId }) }
    )
    expect(closed.status).toBe(401)
  })

  it('denies unsigned survey responses and template writes', async () => {
    from.mockImplementation(() => thenable({ data: { organization_id: orgId }, error: null }))
    const responses = await listSurveyResponses(
      new NextRequest('https://example.test/api/surveys/' + surveyId + '/responses'),
      { params: Promise.resolve({ id: surveyId }) }
    )
    expect(responses.status).toBe(401)

    const created = await createTemplate(
      new NextRequest('https://example.test/api/surveys/templates', {
        method: 'POST',
        body: JSON.stringify({ name: 'T', category: 'c', templateSchema: {} }),
      })
    )
    expect(created.status).toBe(401)
  })

  it('returns only public surveys and announcements to unsigned org catalog reads', async () => {
    from.mockImplementation((table: string) => {
      if (table === 'organizations') {
        return thenable({ data: { id: orgId, name: 'Org', slug: 'oolite' }, error: null })
      }
      if (table === 'submission_forms') {
        return thenable({
          data: [
            { id: surveyId, title: 'Public', is_public: true, is_active: true, type: 'survey' },
            { id: 'ffffffff-ffff-4fff-ffff-ffffffffffff', title: 'Private', is_public: false, is_active: true, type: 'survey' },
          ],
          error: null,
        })
      }
      return thenable({
        data: [
          { id: '1', title: 'Public note', visibility: 'public', is_active: true, author_clerk_id: 'user_secret' },
        ],
        error: null,
      })
    })

    const surveys = await listOrgSurveys(
      new NextRequest('https://example.test/api/organizations/by-slug/oolite/surveys'),
      { params: Promise.resolve({ slug: 'oolite' }) }
    )
    const surveyBody = await surveys.json()
    expect(surveys.status).toBe(200)
    expect(surveyBody.surveys).toHaveLength(1)
    expect(surveyBody.surveys[0].title).toBe('Public')

    const announcements = await listOrgAnnouncements(
      new NextRequest('https://example.test/api/organizations/by-slug/oolite/announcements'),
      { params: Promise.resolve({ slug: 'oolite' }) }
    )
    const announcementBody = await announcements.json()
    expect(announcements.status).toBe(200)
    expect(announcementBody.announcements[0].author_clerk_id).toBeUndefined()
  })
})
