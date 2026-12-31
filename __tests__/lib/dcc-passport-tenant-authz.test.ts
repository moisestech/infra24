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
import { GET as getOwner, PATCH as patchOwner } from '@/app/api/dcc/passport/route'
import { GET as getSteward } from '@/app/api/dcc/passport/steward/route'
import { GET as getPublic } from '@/app/api/dcc/passport/public/route'
import { DELETE as deletePublication, POST as requestPublication } from '@/app/api/dcc/passport/publication/route'
import { POST as postFeedback } from '@/app/api/dcc/passport/feedback/route'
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

function mutation(path: string, body: unknown, host = 'localhost:3035') {
  return new NextRequest(`http://${host}${path}`, {
    method: 'PATCH',
    headers: {
      host,
      origin: `http://${host}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

function ownerSave(profile: Record<string, unknown>) {
  return {
    revision: profile.revision ?? 0,
    displayName: profile.displayName ?? 'Portable Owner',
    website: profile.website ?? '',
    bio: profile.bio ?? 'Personal biography',
    practice: profile.practice ?? 'Sculpture',
    project: profile.project ?? '',
    offer: profile.offer ?? '',
    need: profile.need ?? '',
    show: profile.show ?? '',
    interests: profile.interests ?? ['making'],
    helpMode: profile.helpMode ?? 'independent',
    visibility: profile.visibility ?? 'private',
    publicationConsent: profile.publicationConsent ?? false,
    completedAt: profile.completedAt ?? new Date().toISOString(),
    tourCompleted: profile.tourCompleted ?? false,
    tourSkipped: profile.tourSkipped ?? true,
    dismissedMilestones: profile.dismissedMilestones ?? [],
    tooltipDismissed: profile.tooltipDismissed ?? [],
  }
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

  it('denies unverified signup and direct API enrollment without creating membership', async () => {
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
    const members = await getMembers(request('/api/dcc/passport/members?email_verified=true'))
    expect(members.status).toBe(409)
    const binding = await pool.query<{ state: string }>(
      `select state from public.dcc_platform_member_bindings
        where clerk_instance = 'local-dev-instance' and clerk_user_id = $1`,
      [subject],
    )
    expect(binding.rows[0]?.state).toBe('pending_verification')
    expect(await memberships(subject)).toEqual([])
    await pool.query(
      'select public.dcc_enroll_verified_clerk_member($1,$2,false,$3)',
      ['local-dev-instance', subject, 'dcc'],
    )
    expect(await memberships(subject)).toEqual([])
  })

  it('enrolls a verified identity idempotently under concurrent requests', async () => {
    const subject = `${stamp}_concurrent`
    await signIn(subject)
    const [first, second] = await Promise.all([getOwner(), getOwner()])
    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(await memberships(subject)).toEqual([{ tenant: 'dcc', state: 'active' }])
    const bindings = await pool.query(
      `select id from public.dcc_platform_member_bindings
        where clerk_instance = 'local-dev-instance' and clerk_user_id = $1`,
      [subject],
    )
    expect(bindings.rows).toHaveLength(1)
  })

  it('ignores tampered client verification claims', async () => {
    const subject = `${stamp}_tamper_verify`
    clerkAuth.mockResolvedValue({ userId: subject })
    clerkUser.mockResolvedValue({
      id: subject,
      primaryEmailAddressId: 'email_1',
      emailAddresses: [{ id: 'email_1', verification: { status: 'unverified' } }],
    })
    const owner = await getOwner()
    expect(owner.status).toBe(409)
    const patched = await patchOwner(mutation('/api/dcc/passport?email_verified=true', {
      ...ownerSave({}),
      emailVerified: true,
      email_verified: true,
    }))
    expect(patched.status).toBe(409)
    expect(await patched.json()).toEqual({ error: 'verify_account_first' })
    expect(await memberships(subject)).toEqual([])
  })

  it('keeps personal Passport ownership after DCC withdrawal and denies institutional access', async () => {
    const subject = `${stamp}_withdrawn_membership`
    const other = `${stamp}_other_owner`
    await signIn(subject)
    const enrolled = await getOwner()
    expect(enrolled.status).toBe(200)
    const enrolledBody = await enrolled.json()
    expect(enrolledBody.profile).toBeTruthy()
    expect(JSON.stringify(enrolledBody)).not.toContain(other)

    const saved = await patchOwner(mutation('/api/dcc/passport', ownerSave({
      ...enrolledBody.profile,
      displayName: 'Portable Owner',
      visibility: 'members',
    })))
    expect(saved.status).toBe(200)

    await pool.query(
      `update public.dcc_institutional_memberships m
          set state = 'withdrawn', updated_at = now()
         from public.dcc_platform_member_bindings b
        where m.binding_id = b.id
          and b.clerk_user_id = $1
          and m.tenant = 'dcc'`,
      [subject],
    )
    const bound = await pool.query<{ id: string }>(
      `select id from public.dcc_platform_member_bindings
        where clerk_instance = 'local-dev-instance' and clerk_user_id = $1`,
      [subject],
    )
    await pool.query(
      `insert into public.dcc_institutional_memberships (binding_id, tenant, state)
       values ($1, 'lab', 'active')
       on conflict (binding_id, tenant) do update set state = 'active', updated_at = now()`,
      [bound.rows[0].id],
    )

    const owner = await getOwner()
    const ownerBody = await owner.json()
    expect(owner.status).toBe(200)
    expect(ownerBody.profile.displayName).toBe('Portable Owner')
    expect(ownerBody.profile).not.toHaveProperty('email')
    expect(ownerBody.durable).toBe(true)

    const edited = await patchOwner(mutation('/api/dcc/passport', ownerSave({
      ...ownerBody.profile,
      displayName: 'Portable Owner Edited',
      visibility: 'private',
      publicationConsent: false,
    })))
    expect(edited.status).toBe(200)
    expect((await edited.json()).profile.displayName).toBe('Portable Owner Edited')

    const members = await getMembers(request('/api/dcc/passport/members'))
    expect(members.status).toBe(403)
    expect(await members.json()).toEqual({ error: 'tenant_membership_required' })

    const feedback = await postFeedback(mutation('/api/dcc/passport/feedback', {
      ease: 'easy',
      relevance: 'relevant',
    }))
    expect(feedback.status).toBe(403)

    const publication = await requestPublication(mutation('/api/dcc/passport/publication', {
      revision: 1,
      consent: true,
      disclosureVersion: 'dcc-public-profile-request-v1-2026-11-22',
    }))
    expect(publication.status).toBe(403)

    const withdrawn = await deletePublication(mutation('/api/dcc/passport/publication', {}))
    expect(withdrawn.status).toBe(200)

    const lab = await getMembers(request('/api/dcc/passport/members?tenant=lab'))
    expect(lab.status).toBe(200)
    expect(await memberships(subject)).toEqual([
      { tenant: 'dcc', state: 'withdrawn' },
      { tenant: 'lab', state: 'active' },
    ])

    await signIn(other)
    const otherOwner = await getOwner()
    const otherBody = await otherOwner.json()
    expect(otherOwner.status).toBe(200)
    expect(otherBody.profile.displayName).not.toBe('Portable Owner Edited')
    expect(JSON.stringify(otherBody)).not.toContain('Portable Owner Edited')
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
