import 'server-only'
import { Pool } from 'pg'
import { auth, currentUser } from '@clerk/nextjs/server'
import { clerkMembershipCaptureConfig } from '@/lib/dcc/membership/clerk-event'
import type { PassportRecord, PassportVisibility } from './early-access'
import { emptyPassport } from './early-access'
import type { OwnerPassportSave } from './schema'
import { mayEditOwnerPassport } from './schema'
import {
  passportEnrollmentPolicy,
  resolvePassportTenant,
  type PassportTenant,
} from './tenant'

export const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store, max-age=0' }

export class PassportAccessError extends Error {
  constructor(public status: number, public code: string) {
    super(code)
  }
}

export type PassportBinding = {
  id: string
  state: string
  airtablePersonId: string | null
  clerkUserId: string
}

let pool: Pool | null = null

export function requireOwnerMutationOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    throw new PassportAccessError(403, 'origin_not_allowed')
  }
}

export function passportDatabaseUrl() {
  return process.env.DCC_PASSPORT_DATABASE_URL || ''
}

export function localPassportStoreEnabled() {
  return process.env.DCC_MEMBER_PROFILE_ENABLED === 'true' && Boolean(passportDatabaseUrl())
}

export async function closePassportStore() {
  if (!pool) return
  await pool.end()
  pool = null
}

function getPool() {
  const url = passportDatabaseUrl()
  if (!url) throw new PassportAccessError(503, 'store_unavailable')
  if (!url.includes('127.0.0.1') && !url.includes('localhost')) {
    throw new PassportAccessError(503, 'hosted_store_refused')
  }
  if (!pool) pool = new Pool({ connectionString: url, max: 4 })
  return pool
}

export async function queryPassport<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
) {
  return getPool().query<T>(text, values)
}

function clerkInstance() {
  try {
    const config = clerkMembershipCaptureConfig(process.env)
    if (config.enabled) return config.instance
  } catch {
    throw new PassportAccessError(503, 'membership_not_configured')
  }
  if (process.env.DCC_PASSPORT_LOCAL_STORE === 'true' && process.env.NODE_ENV !== 'production') {
    return process.env.DCC_CLERK_INSTANCE_ID || 'local-dev-instance'
  }
  throw new PassportAccessError(503, 'membership_not_enabled')
}

function emailVerified(user: Awaited<ReturnType<typeof currentUser>>) {
  if (!user) return false
  const primary = user.emailAddresses.find((item) => item.id === user.primaryEmailAddressId)
  return primary?.verification?.status === 'verified'
}

export function requestPassportTenant(request: { nextUrl: URL }): PassportTenant {
  try {
    return resolvePassportTenant(request.nextUrl.searchParams.get('tenant'))
  } catch {
    throw new PassportAccessError(400, 'invalid_tenant')
  }
}

async function requirePassportSession() {
  const { userId } = await auth()
  if (!userId) throw new PassportAccessError(401, 'sign_in_required')
  if (process.env.DCC_MEMBER_PROFILE_ENABLED !== 'true') {
    throw new PassportAccessError(503, 'profile_not_enabled')
  }
  if (!localPassportStoreEnabled()) throw new PassportAccessError(503, 'store_unavailable')
  return userId
}

async function loadPassportBinding(bindingId: string): Promise<PassportBinding> {
  const found = await queryPassport<{
    id: string
    state: string
    airtable_person_id: string | null
    clerk_user_id: string
  }>(
    `select id, state, airtable_person_id, clerk_user_id
       from public.dcc_platform_member_bindings
      where id = $1`,
    [bindingId],
  )
  const row = found.rows[0]
  if (!row) throw new PassportAccessError(409, 'membership_pending_sync')
  if (['withdrawn', 'suspended', 'deleted'].includes(row.state)) {
    throw new PassportAccessError(403, 'membership_restricted')
  }
  if (row.state === 'pending_verification') {
    throw new PassportAccessError(409, 'verify_account_first')
  }
  if (row.state === 'review_required') {
    throw new PassportAccessError(409, 'identity_review_required')
  }
  return {
    id: row.id,
    state: row.state,
    airtablePersonId: row.airtable_person_id,
    clerkUserId: row.clerk_user_id,
  }
}

export async function bindPassportPerson(): Promise<PassportBinding> {
  const userId = await requirePassportSession()
  const instance = clerkInstance()
  const user = await currentUser()
  const verified = emailVerified(user)
  const bound = await queryPassport<{ dcc_bind_verified_clerk_member: string }>(
    'select public.dcc_bind_verified_clerk_member($1,$2,$3) as dcc_bind_verified_clerk_member',
    [instance, userId, verified],
  )
  const bindingId = bound.rows[0]?.dcc_bind_verified_clerk_member
  if (!bindingId) throw new PassportAccessError(503, 'enrollment_failed')
  return loadPassportBinding(bindingId)
}

export async function requireActiveTenantMembership(binding: PassportBinding, tenant: PassportTenant) {
  const membership = await queryPassport(
    `select 1 from public.dcc_institutional_memberships
      where binding_id = $1 and tenant = $2 and state = 'active'`,
    [binding.id, tenant],
  )
  if (!membership.rows[0]) throw new PassportAccessError(403, 'tenant_membership_required')
}

export async function memberDirectoryContext(tenant: PassportTenant): Promise<{
  binding: PassportBinding
  tenant: PassportTenant
}> {
  const binding = await bindPassportPerson()
  await requireActiveTenantMembership(binding, tenant)
  return { binding, tenant }
}

async function membershipState(bindingId: string, tenant: PassportTenant) {
  const membership = await queryPassport<{ state: string }>(
    `select state from public.dcc_institutional_memberships
      where binding_id = $1 and tenant = $2`,
    [bindingId, tenant],
  )
  return membership.rows[0]?.state ?? null
}

async function enrollVerifiedDccMember() {
  const userId = await requirePassportSession()
  const instance = clerkInstance()
  const user = await currentUser()
  const verified = emailVerified(user)
  if (!verified) {
    const binding = await bindPassportPerson()
    return binding
  }
  const enrolled = await queryPassport<{ dcc_enroll_verified_clerk_member: string }>(
    'select public.dcc_enroll_verified_clerk_member($1,$2,$3,$4) as dcc_enroll_verified_clerk_member',
    [instance, userId, true, 'dcc'],
  )
  const bindingId = enrolled.rows[0]?.dcc_enroll_verified_clerk_member
  if (!bindingId) throw new PassportAccessError(503, 'enrollment_failed')
  return loadPassportBinding(bindingId)
}

export async function ownerPassportContext(): Promise<{
  binding: PassportBinding
  tenant: PassportTenant
}> {
  const user = await currentUser()
  if (!emailVerified(user)) {
    await bindPassportPerson()
    throw new PassportAccessError(409, 'verify_account_first')
  }

  const binding = await enrollVerifiedDccMember()
  const state = await membershipState(binding.id, 'dcc')
  if (state && state !== 'active') {
    const publication = await queryPassport<{ visibility: string; publication_consent: boolean; grant_state: string | null }>(
      `select d.visibility, d.publication_consent, g.state as grant_state
         from public.dcc_member_profile_drafts d
         left join public.dcc_member_publication_grants g on g.binding_id = d.binding_id
        where d.binding_id = $1`,
      [binding.id],
    )
    const row = publication.rows[0]
    if (row && (row.visibility !== 'private' || row.publication_consent || (row.grant_state && row.grant_state !== 'withdrawn'))) {
      await withdrawOwnerPassport(binding)
    }
  }
  return { binding, tenant: 'dcc' }
}

export async function memberPassportContext(tenant: PassportTenant = 'dcc'): Promise<{
  binding: PassportBinding
  tenant: PassportTenant
}> {
  if (passportEnrollmentPolicy(tenant) !== 'open') {
    const binding = await bindPassportPerson()
    await requireActiveTenantMembership(binding, tenant)
    return { binding, tenant }
  }

  const owner = await ownerPassportContext()
  await requireActiveTenantMembership(owner.binding, tenant)
  return owner
}

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

export function ownerPassportPayload(row: Record<string, unknown> | null, ownerId: string): PassportRecord & { revision: number } {
  const base = emptyPassport(ownerId)
  if (!row) return { ...base, revision: 0 }
  const visibility: PassportVisibility =
    row.visibility === 'members' || row.visibility === 'public' ? row.visibility : 'private'
  return {
    ...base,
    revision: typeof row.revision === 'number' ? row.revision : 0,
    displayName: typeof row.display_name === 'string' ? row.display_name : '',
    website: typeof row.website === 'string' ? row.website : '',
    bio: typeof row.bio === 'string' ? row.bio : '',
    practice: typeof row.practice === 'string' ? row.practice : '',
    project: typeof row.project === 'string' ? row.project : '',
    offer: typeof row.offer === 'string' ? row.offer : '',
    need: typeof row.need === 'string' ? row.need : '',
    show: typeof row.show === 'string' ? row.show : '',
    interests: asStringArray(row.interests) as PassportRecord['interests'],
    helpMode: row.help_mode === 'tour' || row.help_mode === 'assisted' || row.help_mode === 'independent'
      ? row.help_mode
      : null,
    visibility,
    publicationConsent: row.publication_consent === true && visibility === 'public',
    completedAt: row.completed_at instanceof Date
      ? row.completed_at.toISOString()
      : typeof row.completed_at === 'string' ? row.completed_at : null,
    startedAt: row.started_at instanceof Date
      ? row.started_at.toISOString()
      : typeof row.started_at === 'string' ? row.started_at : base.startedAt,
    tourCompleted: row.tour_completed === true,
    tourSkipped: row.tour_skipped === true,
    dismissedMilestones: asStringArray(row.dismissed_milestones),
    tooltipDismissed: asStringArray(row.tooltip_dismissed),
  }
}

export async function readOwnerPassport(binding: PassportBinding) {
  const result = await queryPassport(
    `select display_name, website, bio, practice, project, offer, need, show, interests,
            help_mode, visibility, publication_consent, completed_at, started_at,
            tour_completed, tour_skipped, dismissed_milestones, tooltip_dismissed,
            public_request_state, revision
       from public.dcc_member_profile_drafts
      where binding_id = $1`,
    [binding.id],
  )
  return ownerPassportPayload(result.rows[0] ?? null, binding.clerkUserId)
}

export async function saveOwnerPassport(binding: PassportBinding, draft: OwnerPassportSave) {
  if (!mayEditOwnerPassport(binding.state)) {
    throw new PassportAccessError(403, 'edit_not_allowed')
  }
  const result = await queryPassport<{ dcc_save_owner_passport_pa06: number | null }>(
    `select public.dcc_save_owner_passport_pa06(
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb
      ) as dcc_save_owner_passport_pa06`,
    [
      binding.id,
      draft.revision,
      draft.displayName,
      draft.website,
      draft.bio,
      draft.practice,
      draft.project,
      draft.offer,
      draft.need,
      draft.show,
      JSON.stringify(draft.interests),
      draft.helpMode,
      draft.visibility,
      draft.publicationConsent,
      draft.completedAt,
      draft.tourCompleted,
      draft.tourSkipped,
      JSON.stringify(draft.dismissedMilestones),
      JSON.stringify(draft.tooltipDismissed),
    ],
  )
  const revision = result.rows[0]?.dcc_save_owner_passport_pa06
  if (revision == null) throw new PassportAccessError(409, 'profile_revision_conflict')
  return { saved: true as const, revision, publication: 'private' as const }
}

export async function requestOwnerPublication(binding: PassportBinding, revision: number, disclosure: string) {
  const result = await queryPassport<{ dcc_request_owner_publication_pa06: number | null }>(
    'select public.dcc_request_owner_publication_pa06($1,$2,$3) as dcc_request_owner_publication_pa06',
    [binding.id, revision, disclosure],
  )
  const next = result.rows[0]?.dcc_request_owner_publication_pa06
  if (next == null) throw new PassportAccessError(409, 'publication_not_allowed')
  return { requested: true as const, revision: next }
}

export async function withdrawOwnerPassport(binding: PassportBinding) {
  await queryPassport('select public.dcc_withdraw_owner_passport_pa06($1)', [binding.id])
  return { withdrawn: true as const }
}

export async function saveMemberFeedback(
  binding: PassportBinding,
  tenant: string,
  input: {
    ease: string
    relevance: string
    useful: string
    confusing: string
    returnReason: string
    context: string
    releaseVersion: string
  },
) {
  const result = await queryPassport<{ dcc_save_member_feedback: string }>(
    'select public.dcc_save_member_feedback($1,$2,$3,$4,$5,$6,$7,$8,$9) as dcc_save_member_feedback',
    [
      binding.id,
      tenant,
      input.ease,
      input.relevance,
      input.useful,
      input.confusing,
      input.returnReason,
      input.context,
      input.releaseVersion,
    ],
  )
  return result.rows[0]?.dcc_save_member_feedback ?? null
}

export async function readMemberFeedback(binding: PassportBinding) {
  const result = await queryPassport(
    `select ease, relevance, useful, confusing, return_reason, context, release_version, created_at
       from public.dcc_member_feedback
      where binding_id = $1
      order by created_at desc
      limit 20`,
    [binding.id],
  )
  return result.rows
}

type DirectoryRow = {
  display_name: string
  practice: string
  website: string
  project: string
  offer: string
  show: string
  interests: unknown
  visibility: string
}

function directoryPayload(row: DirectoryRow) {
  return {
    displayName: row.display_name,
    practice: row.practice,
    website: row.website,
    project: row.project,
    offer: row.offer,
    show: row.show,
    interests: asStringArray(row.interests),
    visibility: row.visibility,
  }
}

export async function listMembersVisibleProfiles(viewer: PassportBinding, tenant: string) {
  const membership = await queryPassport(
    `select 1 from public.dcc_institutional_memberships
      where binding_id = $1 and tenant = $2 and state = 'active'`,
    [viewer.id, tenant],
  )
  if (!membership.rows[0]) throw new PassportAccessError(403, 'tenant_membership_required')

  const result = await queryPassport<DirectoryRow>(
    `select d.display_name, d.practice, d.website, d.project, d.offer, d.show, d.interests, d.visibility
       from public.dcc_member_profile_drafts d
       join public.dcc_institutional_memberships m on m.binding_id = d.binding_id
       join public.dcc_platform_member_bindings b on b.id = d.binding_id
      where m.tenant = $1
        and m.state = 'active'
        and b.state in ('active', 'pending_reconciliation')
        and d.visibility in ('members', 'public')
        and d.binding_id <> $2`,
    [tenant, viewer.id],
  )
  return result.rows.map(directoryPayload)
}

export async function listPublicProfiles() {
  const result = await queryPassport<DirectoryRow & { slug: string | null }>(
    `select d.display_name, d.practice, d.website, d.project, d.offer, d.show, d.interests, d.visibility, g.slug
       from public.dcc_member_profile_drafts d
       join public.dcc_platform_member_bindings b on b.id = d.binding_id
       join public.dcc_member_publication_grants g on g.binding_id = d.binding_id
      where b.state = 'active'
        and d.visibility = 'public'
        and d.publication_consent = true
        and g.state = 'approved'`,
  )
  return result.rows.map((row) => ({ ...directoryPayload(row), slug: row.slug }))
}

export async function stewardCanReview(clerkUserId: string, tenant: string) {
  const instance = clerkInstance()
  const result = await queryPassport(
    `select 1 from public.dcc_passport_steward_grants
      where clerk_instance = $1
        and steward_clerk_user_id = $2
        and tenant = $3
        and revoked_at is null
        and expires_at > now()`,
    [instance, clerkUserId, tenant],
  )
  return Boolean(result.rows[0])
}

export async function listStewardReviewQueue(clerkUserId: string, tenant: string) {
  if (!(await stewardCanReview(clerkUserId, tenant))) {
    throw new PassportAccessError(403, 'steward_grant_required')
  }
  const result = await queryPassport(
    `select d.binding_id, d.display_name, d.revision, d.public_request_state, d.visibility
       from public.dcc_member_profile_drafts d
       join public.dcc_institutional_memberships m on m.binding_id = d.binding_id
      where m.tenant = $1
        and d.public_request_state in ('pending_review', 'review_processing', 'withdrawal_requested')`,
    [tenant],
  )
  return result.rows
}
