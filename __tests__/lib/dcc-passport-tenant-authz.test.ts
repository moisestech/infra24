/** @jest-environment node */
jest.mock('server-only', () => ({}))
jest.mock('@clerk/nextjs/server', () => ({
  auth: jest.fn(),
  currentUser: jest.fn(),
}))

import { NextRequest } from 'next/server'
import { Pool } from 'pg'
import { auth, currentUser } from '@clerk/nextjs/server'
import { GET as getMembers } from '@/app/api/dcc/passport/members/route'
import { GET as getOwner } from '@/app/api/dcc/passport/route'
import { GET as getSteward } from '@/app/api/dcc/passport/steward/route'
import { GET as getPublic } from '@/app/api/dcc/passport/public/route'
import {
  passportEnrollmentPolicy,
  resolvePassportTenant,
  tenantSelectionCreatesMembership,
} from '@/lib/dcc/passport/tenant'
import { resolveDccHost } from '@/lib/tenant-host'
import { closePassportStore } from '@/lib/dcc/passport/store'

const url = process.env.DCC_PASSPORT_DATABASE_URL || 'postgresql://postgres@127.0.0.1:55434/dcc_passport_rehearse'
const enabled = process.env.DCC_LOCAL_STORE_TEST === '1' || process.env.DCC_PASSPORT_LOCAL_STORE === 'true'
const suite = enabled ? describe : describe.skip

const clerkAuth = auth as unknown as jest.Mock
const clerkUser = currentUser as unknown as jest.Mock

function verifiedUser(id: string) {
  return {
    id,
    primaryEmailAddressId: 'email_1',
    emailAddresses: [{ id: 'email_1', verification: { status: 'verified' } }],
  }
}

function request(path: string, host = 'localhost:3035') {
  return new NextRequest(`http://${host}${path}`, { headers: { host } })
}

suite('PA09 tenant enrollment authorization', () => {
  const pool = new Pool({ connectionString: url, max: 2 })
  const stamp = `pa09_${Date.now()}`

  beforeAll(() => {
    process.env.DCC_MEMBER_PROFILE_ENABLED = 'true'
    process.env.DCC_PASSPORT_LOCAL_STORE = 'true'
    process.env.DCC_PASSPORT_DATABASE_URL = url
    process.env.DCC_MEMBER_EVENT_CAPTURE_ENABLED = 'false'
    process.env.DCC_CLERK_INSTANCE_ID = 'local-dev-instance'
  })

  afterAll(async () => {
    await closePassportStore()
    await pool.end()
  })

  beforeEach(() => {
    clerkAuth.mockReset()
    clerkUser.mockReset()
  })

  async function memberships(subject: string) {
    const result = await pool.query<{ tenant: string; state: string }>(
      `select m.tenant, m.state
         from public.dcc_institutional_memberships m
         join public.dcc_platform_member_bindings b on b.id = m.binding_id
        where b.clerk_user_id = $1
        order by m.tenant`,
      [subject],
    )
    return result.rows
  }

  async function signIn(subject: string) {
    clerkAuth.mockResolvedValue({ userId: subject })
    clerkUser.mockResolvedValue(verifiedUser(subject))
  }

  it('keeps tenant selection from granting membership and denies unknown tenants', () => {
    expect(resolvePassportTenant(null)).toBe('dcc')
    expect(resolvePassportTenant('lab')).toBe('lab')
    expect(() => resolvePassportTenant('moonlighter')).toThrow()
    expect(passportEnrollmentPolicy('dcc')).toBe('open')
    expect(passportEnrollmentPolicy('lab')).toBe('deny')
    expect(tenantSelectionCreatesMembership('lab')).toBe(false)
  })

  it('denies anonymous directory, owner, and steward access', async () => {
    clerkAuth.mockResolvedValue({ userId: null })
    const members = await getMembers(request('/api/dcc/passport/members'))
    const owner = await getOwner()
    const steward = await getSteward(request('/api/dcc/passport/steward'))
    expect(members.status).toBe(401)
    expect(owner.status).toBe(401)
    expect(steward.status).toBe(401)
    const publicDirectory = await getPublic()
    expect(publicDirectory.status).toBe(200)
    expect(await publicDirectory.json()).toEqual({ profiles: [] })
  })

  it('does not enroll an authenticated non-member through the members directory', async () => {
    const subject = `${stamp}_anonish`
    await signIn(subject)
    const response = await getMembers(request('/api/dcc/passport/members'))
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: 'tenant_membership_required' })
    expect(await memberships(subject)).toEqual([])
  })

  it('lets a DCC member read the DCC directory after Passport enrollment', async () => {
    const subject = `${stamp}_dcc`
    await signIn(subject)
    const owner = await getOwner()
    expect(owner.status).toBe(200)
    const members = await getMembers(request('/api/dcc/passport/members'))
    expect(members.status).toBe(200)
    expect(await memberships(subject)).toEqual([{ tenant: 'dcc', state: 'active' }])
  })

  it('lets an authorized synthetic lab member read lab and denies unauthorized lab enrollment', async () => {
    const labSubject = `${stamp}_lab`
    const outsider = `${stamp}_outsider`
    const bound = await pool.query<{ id: string }>(
      'select public.dcc_bind_verified_clerk_member($1,$2,true) as id',
      ['local-dev-instance', labSubject],
    )
    await pool.query(
      `insert into public.dcc_institutional_memberships (binding_id, tenant, state)
       values ($1, 'lab', 'active')`,
      [bound.rows[0].id],
    )

    await signIn(labSubject)
    const allowed = await getMembers(request('/api/dcc/passport/members?tenant=lab'))
    expect(allowed.status).toBe(200)

    await signIn(outsider)
    await getOwner()
    const denied = await getMembers(request('/api/dcc/passport/members?tenant=lab'))
    expect(denied.status).toBe(403)
    expect(await denied.json()).toEqual({ error: 'tenant_membership_required' })
    expect(await memberships(outsider)).toEqual([{ tenant: 'dcc', state: 'active' }])
    await expect(
      pool.query('select public.dcc_enroll_verified_clerk_member($1,$2,true,$3)', [
        'local-dev-instance',
        outsider,
        'lab',
      ]),
    ).rejects.toThrow(/enrollment_not_allowed/)
  })

  it('keeps cross-tenant profile access and membership mutation isolated', async () => {
    const dccSubject = `${stamp}_cross_dcc`
    const labSubject = `${stamp}_cross_lab`
    await signIn(dccSubject)
    await getOwner()
    const labBound = await pool.query<{ id: string }>(
      'select public.dcc_bind_verified_clerk_member($1,$2,true) as id',
      ['local-dev-instance', labSubject],
    )
    await pool.query(
      `insert into public.dcc_institutional_memberships (binding_id, tenant, state)
       values ($1, 'lab', 'active')`,
      [labBound.rows[0].id],
    )
    await pool.query(
      `insert into public.dcc_member_profile_drafts (binding_id, display_name, visibility)
       values ($1, 'Lab Visible', 'members')
       on conflict (binding_id) do update set display_name = 'Lab Visible', visibility = 'members'`,
      [labBound.rows[0].id],
    )

    await signIn(dccSubject)
    const dccView = await getMembers(request('/api/dcc/passport/members?tenant=dcc'))
    const dccBody = await dccView.json()
    expect(dccView.status).toBe(200)
    expect(JSON.stringify(dccBody)).not.toContain('Lab Visible')

    const labDenied = await getMembers(request('/api/dcc/passport/members?tenant=lab'))
    expect(labDenied.status).toBe(403)
    expect(await memberships(dccSubject)).toEqual([{ tenant: 'dcc', state: 'active' }])
  })

  it('rejects tampered tenant parameters and ignores hostname for Passport membership', async () => {
    const subject = `${stamp}_tamper`
    await signIn(subject)
    await getOwner()
    const tampered = await getMembers(request('/api/dcc/passport/members?tenant=moonlighter'))
    expect(tampered.status).toBe(400)
    expect(await tampered.json()).toEqual({ error: 'invalid_tenant' })

    const host = resolveDccHost('lab.dcc.miami')
    expect(host.kind).toBe('tenant')
    const conflict = await getMembers(request('/api/dcc/passport/members?tenant=lab', 'lab.dcc.miami'))
    expect(conflict.status).toBe(403)
    expect(await memberships(subject)).toEqual([{ tenant: 'dcc', state: 'active' }])
  })

  // PA10 diagnostic reproduction, not security acceptance: HTTP 409 still left an active DCC membership.
  it('denies an unverified email and does not treat the session as a verified member', async () => {
    const subject = `${stamp}_unverified`
    clerkAuth.mockResolvedValue({ userId: subject })
    clerkUser.mockResolvedValue({
      id: subject,
      primaryEmailAddressId: 'email_1',
      emailAddresses: [{ id: 'email_1', verification: { status: 'unverified' } }],
    })
    const owner = await getOwner()
    expect(owner.status).toBe(409)
    expect(await owner.json()).toEqual({ error: 'verify_account_first' })
    const binding = await pool.query<{ state: string }>(
      `select state from public.dcc_platform_member_bindings
        where clerk_instance = 'local-dev-instance' and clerk_user_id = $1`,
      [subject],
    )
    expect(binding.rows[0]?.state).toBe('pending_verification')
    expect(await memberships(subject)).toEqual([{ tenant: 'dcc', state: 'active' }])
  })

  // PA10 diagnostic reproduction, not security acceptance: owner GET returned 200 after DCC withdrawal.
  it('records owner and directory behavior after DCC membership is withdrawn', async () => {
    const subject = `${stamp}_withdrawn_membership`
    await signIn(subject)
    const enrolled = await getOwner()
    expect(enrolled.status).toBe(200)
    await pool.query(
      `update public.dcc_institutional_memberships m
          set state = 'withdrawn', updated_at = now()
         from public.dcc_platform_member_bindings b
        where m.binding_id = b.id
          and b.clerk_user_id = $1
          and m.tenant = 'dcc'`,
      [subject],
    )
    const owner = await getOwner()
    const members = await getMembers(request('/api/dcc/passport/members'))
    expect(members.status).toBe(403)
    expect(await members.json()).toEqual({ error: 'tenant_membership_required' })
    expect(await memberships(subject)).toEqual([{ tenant: 'dcc', state: 'withdrawn' }])
    expect(owner.status).toBe(200)
  })

  it('repeats DCC enrollment idempotently and keeps steward grants explicit', async () => {
    const subject = `${stamp}_repeat`
    await signIn(subject)
    const first = await getOwner()
    const second = await getOwner()
    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(await memberships(subject)).toEqual([{ tenant: 'dcc', state: 'active' }])

    const ordinary = await getSteward(request('/api/dcc/passport/steward'))
    expect(ordinary.status).toBe(403)
    expect(await ordinary.json()).toEqual({ error: 'steward_grant_required' })

    await pool.query(
      `insert into public.dcc_passport_steward_grants
        (clerk_instance, steward_clerk_user_id, tenant, expires_at)
       values ('local-dev-instance', $1, 'dcc', now() + interval '1 day')
       on conflict (clerk_instance, steward_clerk_user_id, tenant) do update
         set expires_at = excluded.expires_at, revoked_at = null`,
      [subject],
    )
    const steward = await getSteward(request('/api/dcc/passport/steward'))
    expect(steward.status).toBe(200)
    const labSteward = await getSteward(request('/api/dcc/passport/steward?tenant=lab'))
    expect(labSteward.status).toBe(403)
  })
})
