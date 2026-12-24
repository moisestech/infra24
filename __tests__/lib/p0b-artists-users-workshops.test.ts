/** @jest-environment node */
import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { GET as listArtists } from '@/app/api/artists/route'
import { GET as getArtist } from '@/app/api/artists/[id]/route'
import { GET as listOrgArtists } from '@/app/api/organizations/by-id/artists/route'
import { GET as listArtistBookings } from '@/app/api/artists/[id]/bookings/route'
import { GET as getUser } from '@/app/api/users/[userId]/route'
import { GET as listOrgUsers } from '@/app/api/organizations/by-id/users/route'
import { POST as enableLearn } from '@/app/api/workshops/[id]/enable-learn/route'
import { POST as createChapters } from '@/app/api/workshops/[id]/chapters/route'
import { POST as saveChapterContent } from '@/app/api/content/workshops/[workshopId]/chapters/[chapterSlug]/route'

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn(), currentUser: jest.fn() }))
jest.mock('@clerk/nextjs', () => ({ currentUser: jest.fn() }))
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
const authorized = requireOrganizationStaff as jest.Mock
const from = jest.fn()
const orgId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const artistId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'
const workshopId = 'cccccccc-cccc-4ccc-cccc-cccccccccccc'

function thenable(result: { data?: unknown; error?: unknown }) {
  const query: Record<string, unknown> = {}
  const chain = () => query
  for (const method of ['select', 'eq', 'neq', 'order', 'limit', 'insert', 'update', 'is']) {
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

describe('P0-B public artist reads', () => {
  it('strips phone and email from public artist lists and detail', async () => {
    from.mockImplementation(() => thenable({
      data: [{
        id: artistId,
        name: 'Public Artist',
        bio: 'Bio',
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
    expect(JSON.stringify(listBody)).not.toContain('555-0100')

    from.mockImplementation(() => thenable({
      data: {
        id: artistId,
        name: 'Public Artist',
        phone: '555-0100',
        email: 'artist@example.test',
        is_public: true,
      },
      error: null,
    }))
    const detail = await getArtist(new NextRequest('https://example.test/api/artists/' + artistId), { params: Promise.resolve({ id: artistId }) })
    const detailBody = await detail.json()
    expect(detail.status).toBe(200)
    expect(detailBody.artist.phone).toBeUndefined()
    expect(detailBody.artist.email).toBeUndefined()
  })

  it('strips phone and email from by-id artist lists', async () => {
    from.mockImplementation(() => thenable({
      data: [{ id: artistId, name: 'Public Artist', phone: '555-0100', email: 'artist@example.test', is_public: true }],
      error: null,
    }))
    const response = await listOrgArtists(
      new NextRequest('https://example.test/api/organizations/by-id/artists'),
      { params: Promise.resolve({ orgId }) }
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.artists[0].phone).toBeUndefined()
    expect(body.artists[0].email).toBeUndefined()
  })
})

describe('P0-B staff-only private reads and writes', () => {
  it('denies artist booking lists without staff access', async () => {
    from.mockImplementation(() => thenable({ data: { id: artistId, organization_id: orgId }, error: null }))
    const response = await listArtistBookings(
      new NextRequest('https://example.test/api/artists/' + artistId + '/bookings'),
      { params: Promise.resolve({ id: artistId }) }
    )
    expect(response.status).toBe(401)
  })

  it('denies org user lists when membership is missing', async () => {
    const response = await listOrgUsers(
      new NextRequest('https://example.test/api/organizations/by-id/users'),
      { params: Promise.resolve({ orgId }) }
    )
    expect(response.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })

  it('returns 401 for unsigned org user lists without a path organization ID', async () => {
    const response = await listOrgUsers(
      new NextRequest('https://example.test/api/organizations/by-id/users'),
      {}
    )
    expect(response.status).toBe(401)
    expect(response.status).not.toBe(500)
    expect(from).not.toHaveBeenCalled()
  })

  it.each([
    ['enable-learn', () => enableLearn(new NextRequest('https://example.test/api/workshops/' + workshopId + '/enable-learn', { method: 'POST' }), { params: Promise.resolve({ id: workshopId }) })],
    ['chapters', () => createChapters(new NextRequest('https://example.test/api/workshops/' + workshopId + '/chapters', { method: 'POST', body: JSON.stringify({ chapters: [] }) }), { params: Promise.resolve({ id: workshopId }) })],
    ['chapter content', () => saveChapterContent(new NextRequest('https://example.test/api/content/workshops/' + workshopId + '/chapters/intro', { method: 'POST', body: JSON.stringify({ content: '# hi' }) }), { params: Promise.resolve({ workshopId, chapterSlug: 'intro' }) })],
  ])('denies unsigned workshop write %s', async (_label, run) => {
    const response = await run()
    expect(response.status).toBe(401)
  })
})

describe('P0-B user membership lookup', () => {
  it('authorizes against the signed-in user, not the target user id', async () => {
    clerk.mockReturnValue({ userId: 'user_requester' })
    const eq = jest.fn()
    from.mockImplementation(() => {
      const query = thenable({
        data: [{ role: 'member', org_id: orgId, is_active: true }],
        error: null,
      })
      query.eq = eq.mockReturnValue(query)
      query.maybeSingle = jest.fn().mockResolvedValue({
        data: { id: 'membership-1', clerk_user_id: 'user_target', role: 'member', org_id: orgId },
        error: null,
      })
      return query
    })

    const response = await getUser(
      new NextRequest('https://example.test/api/users/user_target'),
      { params: Promise.resolve({ userId: 'user_target' }) }
    )
    expect(eq).toHaveBeenCalledWith('clerk_user_id', 'user_requester')
    expect(response.status).toBe(403)
  })
})
