/** @jest-environment node */
import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { GET as listOrgBookings, POST as createOrgBooking } from '@/app/api/organizations/[orgId]/bookings/route'
import { PATCH as patchOrgBooking } from '@/app/api/organizations/[orgId]/bookings/[bookingId]/route'
import { GET as listAdminUsers } from '@/app/api/admin/users/route'
import { GET as adminUserStats } from '@/app/api/admin/users/stats/route'
import { PATCH as patchUserRole } from '@/app/api/admin/users/[id]/role/route'
import { PATCH as patchUserStatus } from '@/app/api/admin/users/[id]/status/route'
import { GET as adminAnalytics } from '@/app/api/admin/analytics/route'
import { GET as adminBookingStats } from '@/app/api/admin/bookings/stats/route'
import { GET as bookingOverview } from '@/app/api/analytics/bookings/overview/route'
import { GET as weeklyReport } from '@/app/api/analytics/reports/weekly/route'
import { GET as workshopAnalytics } from '@/app/api/analytics/workshops/route'
import { GET as eventAnalytics } from '@/app/api/analytics/events/route'
import { GET as orgWorkshopAnalytics } from '@/app/api/organizations/[orgId]/workshops/analytics/route'
import { GET as surveyAnalytics } from '@/app/api/surveys/[id]/analytics/route'
import { GET as getBookingById } from '@/app/api/bookings/[id]/route'

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn(), currentUser: jest.fn() }))
jest.mock('@/lib/security/require-organization-staff', () => ({ requireOrganizationStaff: jest.fn() }))
jest.mock('@/lib/conflict-detection', () => ({
  conflictDetectionService: {
    checkBookingConflicts: jest.fn().mockResolvedValue([]),
    logConflict: jest.fn(),
  },
}))
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
}))
jest.mock('@/lib/supabase', () => ({
  getSupabaseAdmin: jest.fn(() => ({ from: (...args: unknown[]) => from(...args), rpc: (...args: unknown[]) => rpc(...args) })),
  supabaseClient: { from: jest.fn() },
  createClient: jest.fn(() => ({ from: (...args: unknown[]) => from(...args), rpc: (...args: unknown[]) => rpc(...args) })),
}))

const clerk = auth as unknown as jest.Mock
const authorized = requireOrganizationStaff as jest.Mock
const orgId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const otherOrgId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'
const bookingId = 'cccccccc-cccc-4ccc-cccc-cccccccccccc'
const resourceId = 'dddddddd-dddd-4ddd-dddd-dddddddddddd'
const surveyId = 'eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee'

const from = jest.fn()
const rpc = jest.fn()
const db = {
  from: (...args: unknown[]) => from(...args),
  rpc: (...args: unknown[]) => rpc(...args),
}

function thenable(result: { data?: unknown; error?: unknown; count?: number }) {
  const query: Record<string, unknown> = {}
  const chain = () => query
  for (const method of ['select', 'eq', 'neq', 'gte', 'lte', 'in', 'order', 'not', 'range', 'limit', 'insert', 'update']) {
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
  from.mockImplementation(() => thenable({ data: [], error: null, count: 0 }))
  rpc.mockResolvedValue({ data: null, error: { message: 'should not run interpolated sql' } })
})

describe('P0-A unauthenticated denial', () => {
  it.each([
    ['org bookings GET', () => listOrgBookings(new NextRequest(`https://example.test/api/organizations/${orgId}/bookings`), { params: Promise.resolve({ orgId }) })],
    ['org booking PATCH', () => patchOrgBooking(new NextRequest(`https://example.test/api/organizations/${orgId}/bookings/${bookingId}`, { method: 'PATCH', body: JSON.stringify({ status: 'confirmed' }) }), { params: Promise.resolve({ orgId, bookingId }) })],
    ['admin users', () => listAdminUsers(new NextRequest(`https://example.test/api/admin/users?organization_id=${orgId}`))],
    ['admin user stats', () => adminUserStats(new NextRequest(`https://example.test/api/admin/users/stats?organization_id=${orgId}`))],
    ['admin user role', () => patchUserRole(new NextRequest(`https://example.test/api/admin/users/user-1/role?organization_id=${orgId}`, { method: 'PATCH', body: JSON.stringify({ role: 'member' }) }), { params: Promise.resolve({ id: 'user-1' }) })],
    ['admin user status', () => patchUserStatus(new NextRequest(`https://example.test/api/admin/users/user-1/status?organization_id=${orgId}`, { method: 'PATCH', body: JSON.stringify({ is_active: false }) }), { params: Promise.resolve({ id: 'user-1' }) })],
    ['admin analytics', () => adminAnalytics(new NextRequest(`https://example.test/api/admin/analytics?organization_id=${orgId}`))],
    ['admin booking stats', () => adminBookingStats(new NextRequest(`https://example.test/api/admin/bookings/stats?organization_id=${orgId}`))],
    ['booking overview', () => bookingOverview(new NextRequest(`https://example.test/api/analytics/bookings/overview?org_id=${orgId}`))],
    ['weekly report', () => weeklyReport(new NextRequest(`https://example.test/api/analytics/reports/weekly?org_id=${orgId}`))],
    ['workshop analytics', () => workshopAnalytics(new NextRequest(`https://example.test/api/analytics/workshops?organizationId=${orgId}`))],
    ['event analytics', () => eventAnalytics(new NextRequest(`https://example.test/api/analytics/events?orgId=${orgId}`))],
    ['org workshop analytics', () => orgWorkshopAnalytics(new NextRequest(`https://example.test/api/organizations/${orgId}/workshops/analytics`), { params: Promise.resolve({ orgId }) })],
  ])('returns 401 for %s before tenant reads', async (_label, run) => {
    const response = await run()
    expect(response.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('returns 401 for survey analytics before loading submissions', async () => {
    const response = await surveyAnalytics(
      new NextRequest(`https://example.test/api/surveys/${surveyId}/analytics`),
      { params: Promise.resolve({ id: surveyId }) }
    )
    expect(response.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })
})

describe('P0-A non-staff and cross-org denial', () => {
  it.each([401, 403])('denies org booking list/update with %i', async (status) => {
    authorized.mockResolvedValue({ ok: false, status, error: 'denied' })
    const list = await listOrgBookings(
      new NextRequest(`https://example.test/api/organizations/${orgId}/bookings`),
      { params: Promise.resolve({ orgId }) }
    )
    const patch = await patchOrgBooking(
      new NextRequest(`https://example.test/api/organizations/${otherOrgId}/bookings/${bookingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      }),
      { params: Promise.resolve({ orgId: otherOrgId, bookingId }) }
    )
    expect(list.status).toBe(status)
    expect(patch.status).toBe(status)
    expect(from).not.toHaveBeenCalled()
  })

  it('denies survey analytics for signed-in non-staff of the survey org', async () => {
    clerk.mockReturnValue({ userId: 'user_staff_other' })
    authorized.mockResolvedValue({ ok: false, status: 403, error: 'Organization staff access required' })
    from.mockImplementation((table: string) => {
      if (table === 'submission_forms') {
        return thenable({ data: { id: surveyId, organization_id: orgId }, error: null })
      }
      return thenable({ data: [{ id: 'secret-submission' }], error: null })
    })

    const response = await surveyAnalytics(
      new NextRequest(`https://example.test/api/surveys/${surveyId}/analytics`),
      { params: Promise.resolve({ id: surveyId }) }
    )
    const body = await response.json()
    expect(response.status).toBe(403)
    expect(body.analytics).toBeUndefined()
    expect(from).toHaveBeenCalledWith('submission_forms')
    expect(from).not.toHaveBeenCalledWith('submissions')
  })
})

describe('P0-A public booking POST safety', () => {
  it('creates a public booking without dumping other bookings or reschedule tokens', async () => {
    clerk.mockReturnValue({ userId: null })
    const insert = jest.fn()
    from.mockImplementation((table: string) => {
      if (table === 'resources') {
        return thenable({
          data: { price: 25, currency: 'USD', title: 'Print Room', org_id: orgId },
          error: null,
        })
      }
      const query = thenable({
        data: {
          id: bookingId,
          org_id: orgId,
          resource_id: resourceId,
          title: 'Studio time',
          user_name: 'Guest',
          user_email: 'guest@example.test',
          status: 'pending',
          metadata: { reschedule_token: 'secret-token', created_via: 'digital_lab_booking' },
          organizations: { id: orgId, name: 'Test Org', slug: 'test-org' },
          resources: { id: resourceId, title: 'Print Room' },
        },
        error: null,
      })
      query.insert = insert.mockReturnValue(query)
      return query
    })

    const response = await createOrgBooking(
      new NextRequest(`https://example.test/api/organizations/${orgId}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resource_id: resourceId,
          title: 'Studio time',
          start_time: '2026-12-24T15:00:00.000Z',
          end_time: '2026-12-24T16:00:00.000Z',
          user_name: 'Guest',
          user_email: 'guest@example.test',
          metadata: { reschedule_token: 'attacker-token' },
        }),
      }),
      { params: Promise.resolve({ orgId }) }
    )
    const body = await response.json()
    expect(response.status).toBe(201)
    expect(body.bookings).toBeUndefined()
    expect(body.booking.id).toBe(bookingId)
    expect(body.booking.metadata.reschedule_token).toBeUndefined()
    expect(JSON.stringify(body)).not.toContain('secret-token')
    expect(JSON.stringify(body)).not.toContain('attacker-token')
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      org_id: orgId,
      status: 'pending',
      metadata: expect.not.objectContaining({ reschedule_token: 'attacker-token' }),
    }))
    expect(authorized).not.toHaveBeenCalled()
  })
})

describe('P0-A parameterized analytics queries', () => {
  it('loads booking overview with query filters and never interpolates exec_sql', async () => {
    authorized.mockResolvedValue({ ok: true, db, userId: 'user_staff', orgId })
    const bookingsQuery = thenable({
      data: [{
        id: bookingId,
        resource_id: resourceId,
        status: 'confirmed',
        start_time: '2026-12-20T15:00:00.000Z',
        end_time: '2026-12-20T16:00:00.000Z',
        price: 40,
        metadata: { host: 'host@example.test' },
      }],
      error: null,
    })
    const resourcesQuery = thenable({
      data: [{ id: resourceId, title: 'Print Room', metadata: { booking_type: 'equipment' } }],
      error: null,
    })
    from.mockImplementation((table: string) => (table === 'resources' ? resourcesQuery : bookingsQuery))

    const response = await bookingOverview(
      new NextRequest(`https://example.test/api/analytics/bookings/overview?org_id=${orgId}&start_date=2026-12-01&end_date=2026-12-31&resource_id=${resourceId}`)
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.overview.total_bookings).toBe(1)
    expect(rpc).not.toHaveBeenCalled()
    expect(bookingsQuery.eq).toHaveBeenCalledWith('org_id', orgId)
    expect(bookingsQuery.gte).toHaveBeenCalledWith('start_time', '2026-12-01')
    expect(bookingsQuery.lte).toHaveBeenCalledWith('start_time', '2026-12-31')
    expect(bookingsQuery.eq).toHaveBeenCalledWith('resource_id', resourceId)
  })

  it('rejects unsafe overview date filters before querying', async () => {
    authorized.mockResolvedValue({ ok: true, db, userId: 'user_staff', orgId })
    const response = await bookingOverview(
      new NextRequest(`https://example.test/api/analytics/bookings/overview?org_id=${orgId}&start_date=2026-12-01'%20OR%201=1--`)
    )
    expect(response.status).toBe(400)
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('loads weekly reports with query filters and never interpolates exec_sql', async () => {
    authorized.mockResolvedValue({ ok: true, db, userId: 'user_staff', orgId })
    from.mockImplementation((table: string) => {
      if (table === 'organizations') {
        return thenable({ data: { name: 'Test Org', slug: 'test-org' }, error: null })
      }
      return thenable({ data: [], error: null })
    })

    const response = await weeklyReport(
      new NextRequest(`https://example.test/api/analytics/reports/weekly?org_id=${orgId}&week_start=2026-12-21`)
    )
    expect(response.status).toBe(200)
    expect(rpc).not.toHaveBeenCalled()
    expect(from).toHaveBeenCalledWith('bookings')
  })
})

describe('P0-A preserves public booking confirmation exception', () => {
  it('keeps GET /api/bookings/[id] public and strips reschedule_token', async () => {
    const maybeSingle = jest.fn().mockResolvedValue({
      data: {
        id: bookingId,
        title: 'Consultation',
        resource_id: resourceId,
        metadata: { artist_name: 'Synthetic', reschedule_token: 'secret-token' },
      },
      error: null,
    })
    const resourceMaybeSingle = jest.fn().mockResolvedValue({
      data: { id: resourceId, title: 'Print Room', location: 'Studio' },
      error: null,
    })
    from.mockImplementation((table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: table === 'resources' ? resourceMaybeSingle : maybeSingle,
        }),
      }),
    }))

    const response = await getBookingById(
      new NextRequest('https://example.test/api/bookings/' + bookingId),
      { params: Promise.resolve({ id: bookingId }) }
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.booking.metadata.reschedule_token).toBeUndefined()
    expect(authorized).not.toHaveBeenCalled()
  })
})
