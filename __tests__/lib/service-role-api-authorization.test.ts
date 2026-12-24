/** @jest-environment node */
import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { GET as listBookings, PATCH as updateBooking, DELETE as deleteBooking } from '@/app/api/admin/bookings/route'
import { GET as getDonations, POST as postDonation } from '@/app/api/donations/route'
import { GET as getTips, POST as postTip } from '@/app/api/tips/route'
import { createClient } from '@supabase/supabase-js'
import { GET as listLegacyBookings } from '@/app/api/bookings/route'
import { GET as getBookingById } from '@/app/api/bookings/[id]/route'
import { POST as createResource } from '@/app/api/organizations/[orgId]/resources/route'
import { GET as listFullResources, POST as createFullResource } from '@/app/api/organizations/by-id/resources/route'
import { GET as listSubmissions } from '@/app/api/organizations/by-id/submissions/route'
import { GET as listForms, POST as createForm } from '@/app/api/organizations/by-id/submission-forms/route'

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn() }))
jest.mock('@/lib/security/require-organization-staff', () => ({ requireOrganizationStaff: jest.fn() }))
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => ({ from: jest.fn() })) }))
jest.mock('@/lib/supabase', () => ({
  getSupabaseAdmin: jest.fn(() => ({ from: (...args: unknown[]) => from(...args) })),
  supabaseClient: { from: jest.fn() },
  createClient: jest.fn(),
}))
jest.mock('@/lib/email/email-service', () => ({ sendBookingConfirmationEmail: jest.fn(), sendHostNotificationEmail: jest.fn() }))

const clerk = auth as unknown as jest.Mock
const authorized = requireOrganizationStaff as jest.Mock
const clients = (createClient as jest.Mock).mock.results.map(result => result.value)
const insert = jest.fn()
const single = jest.fn()
const select = jest.fn()
const from = jest.fn()
const orgId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'

beforeEach(() => {
  jest.clearAllMocks()
  clerk.mockReturnValue({ userId: null })
  authorized.mockResolvedValue({ ok: false, error: 'Sign in required', status: 401 })
  single.mockResolvedValue({ data: { id:'created', status:'pending' }, error:null })
  select.mockReturnValue({ single })
  insert.mockReturnValue({ select })
  from.mockReturnValue({ insert })
  for (const db of clients) {
    db.from.mockReset()
    db.from.mockImplementation((...args: unknown[]) => from(...args))
  }
})

describe('service-role endpoint boundary', () => {
  it('blocks anonymous booking list/update/delete before touching the database', async () => {
    const list = await listBookings(new NextRequest('https://example.test/api/admin/bookings?organization_id=' + orgId))
    expect(list.status).toBe(401)
    const patch = await updateBooking(new NextRequest('https://example.test/api/admin/bookings', {
      method:'PATCH', body:JSON.stringify({ id:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb', status:'cancelled' }),
    }))
    expect(patch.status).toBe(401)
    const del = await deleteBooking(new NextRequest('https://example.test/api/admin/bookings?id=bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'))
    expect(del.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })

  it('rejects anonymous donation/tip GET even when org is explicitly supplied', async () => {
    const donations = await getDonations(new NextRequest('https://example.test/api/donations?org_id=' + orgId))
    const tips = await getTips(new NextRequest('https://example.test/api/tips?org_id=' + orgId))
    expect(donations.status).toBe(401)
    expect(tips.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })

  it('never accepts caller-supplied paid status on a donation intent', async () => {
    const response = await postDonation(new NextRequest('https://example.test/api/donations', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({org_id:orgId,amount:10,status:'paid'}),
    }))
    expect(response.status).toBe(201)
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({status:'pending'}))
  })

  it('never accepts caller-supplied paid status on a tip intent', async () => {
    const response = await postTip(new NextRequest('https://example.test/api/tips', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({org_id:orgId,artist_profile_id:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',amount:10,status:'paid'}),
    }))
    expect(response.status).toBe(201)
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({status:'pending'}))
  })
})

describe('legacy tenant boundaries', () => {
  it.each([401, 403])('denies unapproved staff access (%i) before tenant data is read or written', async (status) => {
    authorized.mockResolvedValue({ ok: false, status, error: 'denied' })
    const req = new NextRequest('https://example.test/api/bookings?org_id=' + orgId)
    const write = () => new NextRequest('https://example.test/api/resources', {
      method: 'POST',
      body: JSON.stringify({ title: 'Synthetic', type: 'space', org_id: 'other' }),
    })
    const params = { params: Promise.resolve({ orgId }) }
    const responses = await Promise.all([
      listLegacyBookings(req),
      createResource(write(), { params: Promise.resolve({ orgId }) }),
      listFullResources(req, params),
      createFullResource(write(), params),
      listSubmissions(req, params),
      listForms(req, params),
      createForm(write(), params),
    ])
    expect(responses.map((response) => response.status)).toEqual(Array(7).fill(status))
    expect(from).not.toHaveBeenCalled()
  })

  it('does not throw when a by-id route is called without a path organization ID', async () => {
    authorized.mockResolvedValue({ ok: false, status: 401, error: 'Sign in required' })
    const req = new NextRequest('https://example.test/api/organizations/by-id/resources')
    const response = await listFullResources(req, {})
    expect(response.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })
})

describe('public booking confirmation read', () => {
  it('returns one booking by ID and strips the cancel token', async () => {
    const bookingId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'
    const maybeSingle = jest.fn().mockResolvedValue({
      data: {
        id: bookingId,
        title: 'Consultation',
        resource_id: 'cccccccc-cccc-4ccc-cccc-cccccccccccc',
        metadata: { artist_name: 'Synthetic', reschedule_token: 'secret-token' },
      },
      error: null,
    })
    const resourceMaybeSingle = jest.fn().mockResolvedValue({
      data: { id: 'cccccccc-cccc-4ccc-cccc-cccccccccccc', title: 'Print Room', location: 'Studio' },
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
    expect(body.booking.id).toBe(bookingId)
    expect(body.booking.resources.title).toBe('Print Room')
    expect(body.booking.metadata.reschedule_token).toBeUndefined()
    expect(authorized).not.toHaveBeenCalled()
  })
})
