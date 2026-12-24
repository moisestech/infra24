/** @jest-environment node */
import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { PUBLIC_ARTIST_SELECT } from '@/lib/security/public-artist'
import { PUBLIC_ANNOUNCEMENT_SELECT } from '@/lib/security/public-announcement'
import { isPublicRoute } from '@/lib/auth/public-routes'
import { GET as listArtists } from '@/app/api/artists/route'
import { GET as getArtist } from '@/app/api/artists/[id]/route'
import { GET as listOrgArtists, POST as createOrgArtist } from '@/app/api/organizations/by-id/artists/route'
import { GET as getOrgAnalytics } from '@/app/api/organizations/by-id/analytics/route'
import { GET as listOrgAnnouncementsById, POST as createOrgAnnouncementById } from '@/app/api/organizations/by-id/announcements/route'
import { GET as listOrgSurveys } from '@/app/api/organizations/by-slug/[slug]/surveys/route'
import { GET as listOrgAnnouncements } from '@/app/api/organizations/by-slug/[slug]/announcements/route'
import { GET as listPublicAnnouncements } from '@/app/api/organizations/by-slug/[slug]/announcements/public/route'
import { GET as getPublicAnnouncement } from '@/app/api/organizations/by-slug/[slug]/announcements/[id]/public/route'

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
const artistId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'
const surveyId = 'dddddddd-dddd-4ddd-dddd-dddddddddddd'
const announcementId = 'eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee'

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

describe('post-train by-id params hotfix', () => {
  it('returns 401 for unsigned by-id analytics and announcements without a path orgId', async () => {
    const analytics = await getOrgAnalytics(
      new NextRequest('https://example.test/api/organizations/by-id/analytics'),
      {}
    )
    expect(analytics.status).toBe(401)
    expect(analytics.status).not.toBe(500)

    const announcements = await listOrgAnnouncementsById(
      new NextRequest('https://example.test/api/organizations/by-id/announcements'),
      {}
    )
    expect(announcements.status).toBe(401)
    expect(announcements.status).not.toBe(500)

    const created = await createOrgAnnouncementById(
      new NextRequest('https://example.test/api/organizations/by-id/announcements', {
        method: 'POST',
        body: JSON.stringify({ title: 'Note' }),
      }),
      {}
    )
    expect(created.status).toBe(401)
    expect(created.status).not.toBe(500)
  })

  it('does not throw a params.orgId TypeError on unsigned by-id artist reads or writes', async () => {
    const list = await listOrgArtists(
      new NextRequest('https://example.test/api/organizations/by-id/artists'),
      {}
    )
    expect(list.status).toBe(400)
    expect(list.status).not.toBe(500)

    const created = await createOrgArtist(
      new NextRequest('https://example.test/api/organizations/by-id/artists', {
        method: 'POST',
        body: JSON.stringify({ name: 'Artist' }),
      }),
      {}
    )
    expect(created.status).toBe(401)
    expect(created.status).not.toBe(500)
  })

  it('lists public by-id artists from query org_id without requiring a path segment', async () => {
    from.mockImplementation(() => thenable({
      data: [{ id: artistId, name: 'Public Artist', phone: '555-0100', email: 'artist@example.test', is_public: true }],
      error: null,
    }))
    const response = await listOrgArtists(
      new NextRequest('https://example.test/api/organizations/by-id/artists?org_id=' + orgId),
      {}
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.artists[0].phone).toBeUndefined()
    expect(body.artists[0].email).toBeUndefined()
  })
})

describe('post-train public artist projection', () => {
  it('does not project missing avatar_url or private contact columns', () => {
    expect(PUBLIC_ARTIST_SELECT).not.toContain('avatar_url')
    expect(PUBLIC_ARTIST_SELECT).not.toContain('phone')
    expect(PUBLIC_ARTIST_SELECT).not.toContain('email')
    expect(PUBLIC_ARTIST_SELECT).toContain('profile_image')
  })

  it('returns public artist reads without phone or email', async () => {
    from.mockImplementation(() => thenable({
      data: [{
        id: artistId,
        name: 'Public Artist',
        bio: 'Bio',
        profile_image: 'https://example.test/a.png',
        phone: '555-0100',
        email: 'artist@example.test',
        is_public: true,
        organization_id: orgId,
      }],
      error: null,
    }))

    const list = await listArtists(new NextRequest('https://example.test/api/artists?orgId=' + orgId))
    const listBody = await list.json()
    expect(list.status).toBe(200)
    expect(listBody.artists[0].phone).toBeUndefined()
    expect(listBody.artists[0].email).toBeUndefined()
    expect(listBody.artists[0].profile_image).toBe('https://example.test/a.png')

    from.mockImplementation(() => thenable({
      data: {
        id: artistId,
        name: 'Public Artist',
        profile_image: 'https://example.test/a.png',
        phone: '555-0100',
        email: 'artist@example.test',
        is_public: true,
      },
      error: null,
    }))
    const detail = await getArtist(
      new NextRequest('https://example.test/api/artists/' + artistId),
      { params: Promise.resolve({ id: artistId }) }
    )
    const detailBody = await detail.json()
    expect(detail.status).toBe(200)
    expect(detailBody.artist.phone).toBeUndefined()
    expect(detailBody.artist.email).toBeUndefined()
  })
})

describe('post-train by-slug surveys and announcements', () => {
  it('keeps /api/surveys behind Clerk middleware while handler tests still see 401/200', () => {
    expect(isPublicRoute('/api/surveys')).toBe(false)
    expect(isPublicRoute('/api/surveys/' + surveyId)).toBe(false)
    expect(isPublicRoute('/api/organizations/by-slug/oolite/surveys')).toBe(true)
  })

  it('returns 404 for missing survey and announcement slugs without a 500', async () => {
    from.mockImplementation(() => thenable({ data: null, error: null }))

    const surveys = await listOrgSurveys(
      new NextRequest('https://example.test/api/organizations/by-slug/missing-org/surveys'),
      { params: Promise.resolve({ slug: 'missing-org' }) }
    )
    expect(surveys.status).toBe(404)
    expect(surveys.status).not.toBe(500)

    const announcements = await listOrgAnnouncements(
      new NextRequest('https://example.test/api/organizations/by-slug/missing-org/announcements'),
      { params: Promise.resolve({ slug: 'missing-org' }) }
    )
    expect(announcements.status).toBe(404)

    const publicAnnouncements = await listPublicAnnouncements(
      new NextRequest('https://example.test/api/organizations/by-slug/missing-org/announcements/public'),
      { params: Promise.resolve({ slug: 'missing-org' }) }
    )
    expect(publicAnnouncements.status).toBe(404)

    const publicAnnouncement = await getPublicAnnouncement(
      new NextRequest('https://example.test/api/organizations/by-slug/missing-org/announcements/' + announcementId + '/public'),
      { params: Promise.resolve({ slug: 'missing-org', id: announcementId }) }
    )
    expect(publicAnnouncement.status).toBe(404)
  })

  it('lists only public submission_forms surveys and strips announcement author ids', async () => {
    expect(PUBLIC_ANNOUNCEMENT_SELECT).not.toContain('content')
    expect(PUBLIC_ANNOUNCEMENT_SELECT).not.toContain('created_by')
    expect(PUBLIC_ANNOUNCEMENT_SELECT).not.toContain('updated_by')
    expect(PUBLIC_ANNOUNCEMENT_SELECT).not.toContain('metadata')
    expect(PUBLIC_ANNOUNCEMENT_SELECT).not.toContain('image_layout')
    expect(PUBLIC_ANNOUNCEMENT_SELECT).not.toContain('qr_destination_url')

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
          {
            id: announcementId,
            title: 'Public note',
            body: 'Hello',
            visibility: 'public',
            author_clerk_id: 'user_secret',
            created_by: 'user_secret',
            updated_by: 'user_secret',
          },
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
    expect(announcementBody.announcements[0].created_by).toBeUndefined()
    expect(announcementBody.announcements[0].updated_by).toBeUndefined()
    expect(announcementBody.announcements[0].content).toBe('Hello')

    const publicList = await listPublicAnnouncements(
      new NextRequest('https://example.test/api/organizations/by-slug/oolite/announcements/public'),
      { params: Promise.resolve({ slug: 'oolite' }) }
    )
    const publicBody = await publicList.json()
    expect(publicList.status).toBe(200)
    expect(publicBody.announcements[0].author_clerk_id).toBeUndefined()
    expect(publicBody.announcements[0].created_by).toBeUndefined()
  })
})
