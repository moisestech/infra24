/** @jest-environment node */
import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { GET as listUsers } from '@/app/api/users/route'
import { GET as listOrgUsers } from '@/app/api/organizations/by-slug/[slug]/users/route'
import { POST as saveChapterContent } from '@/app/api/content/workshops/[workshopId]/chapters/[chapterSlug]/route'

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn(), currentUser: jest.fn() }))
jest.mock('@clerk/nextjs', () => ({ currentUser: jest.fn() }))
jest.mock('@/lib/security/require-organization-staff', () => ({ requireOrganizationStaff: jest.fn() }))
jest.mock('@/lib/security/require-workshop-staff', () => ({ requireWorkshopStaff: jest.fn() }))
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })) }))
jest.mock('@/lib/supabase', () => ({
  getSupabaseAdmin: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
  createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
}))

const clerk = auth as unknown as jest.Mock
const authorized = requireOrganizationStaff as jest.Mock
const from = jest.fn()
const orgId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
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

describe('P1 membership scope', () => {
  it('lets a super admin with multiple memberships list users', async () => {
    clerk.mockReturnValue({ userId: 'user_super' })
    from.mockImplementation(() => thenable({
      data: [{ role: 'member' }, { role: 'super_admin' }],
      error: null,
    }))
    const response = await listUsers()
    expect(response.status).toBe(200)
  })

  it('denies unsigned and non-staff org member directories', async () => {
    const unsigned = await listOrgUsers(
      new NextRequest('https://example.test/api/organizations/by-slug/oolite/users'),
      { params: Promise.resolve({ slug: 'oolite' }) }
    )
    expect(unsigned.status).toBe(401)

    from.mockImplementation(() => thenable({ data: { id: orgId, name: 'Oolite', slug: 'oolite' }, error: null }))
    authorized.mockResolvedValue({ ok: false, error: 'Organization staff access required', status: 403 })
    clerk.mockReturnValue({ userId: 'user_member' })
    const member = await listOrgUsers(
      new NextRequest('https://example.test/api/organizations/by-slug/oolite/users'),
      { params: Promise.resolve({ slug: 'oolite' }) }
    )
    expect(member.status).toBe(403)
  })

  it('denies unsigned chapter content writes', async () => {
    const { requireWorkshopStaff } = jest.requireMock('@/lib/security/require-workshop-staff') as {
      requireWorkshopStaff: jest.Mock
    }
    requireWorkshopStaff.mockResolvedValue({ ok: false, error: 'Sign in required', status: 401 })
    const response = await saveChapterContent(
      new NextRequest('https://example.test/api/content/workshops/' + workshopId + '/chapters/intro', {
        method: 'POST',
        body: JSON.stringify({ content: '# hi' }),
      }),
      { params: Promise.resolve({ workshopId, chapterSlug: 'intro' }) }
    )
    expect(response.status).toBe(401)
  })
})
