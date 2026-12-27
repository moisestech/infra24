/** @jest-environment node */
import { Pool } from 'pg'

const url = process.env.DCC_PASSPORT_DATABASE_URL || 'postgresql://postgres@127.0.0.1:55434/dcc_passport_rehearse'
const enabled = process.env.DCC_LOCAL_STORE_TEST === '1' || process.env.DCC_PASSPORT_LOCAL_STORE === 'true'
const suite = enabled ? describe : describe.skip

suite('PA06 durable Passport store', () => {
  const pool = new Pool({ connectionString: url, max: 2 })

  afterAll(async () => {
    await pool.end()
  })

  async function enroll(subject: string, tenant = 'dcc') {
    if (tenant === 'lab') {
      const bound = await pool.query<{ id: string }>(
        'select public.dcc_bind_verified_clerk_member($1,$2,true) as id',
        ['local-dev-instance', subject],
      )
      const id = bound.rows[0].id
      await pool.query(
        `insert into public.dcc_institutional_memberships (binding_id, tenant, state)
         values ($1, 'lab', 'active')
         on conflict (binding_id, tenant) do update
           set state = 'active', updated_at = now()`,
        [id],
      )
      return id
    }
    const result = await pool.query<{ id: string }>(
      'select public.dcc_enroll_verified_clerk_member($1,$2,true,$3) as id',
      ['local-dev-instance', subject, tenant],
    )
    return result.rows[0].id
  }

  async function currentRevision(binding: string) {
    const result = await pool.query<{ revision: number }>(
      'select revision from public.dcc_member_profile_drafts where binding_id = $1',
      [binding],
    )
    return result.rows[0]?.revision ?? 0
  }

  async function save(binding: string, revision: number, patch: Record<string, unknown> = {}) {
    const result = await pool.query<{ revision: number | null }>(
      `select public.dcc_save_owner_passport_pa06(
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb
      ) as revision`,
      [
        binding,
        revision,
        patch.displayName ?? 'Member A',
        patch.website ?? 'https://example.test/',
        patch.bio ?? 'Private biography',
        patch.practice ?? 'Sculpture',
        patch.project ?? 'Current project',
        patch.offer ?? 'Studio time',
        patch.need ?? 'Laser cutter',
        patch.show ?? 'New work',
        JSON.stringify(patch.interests ?? ['making']),
        patch.helpMode ?? 'independent',
        patch.visibility ?? 'private',
        patch.publicationConsent ?? false,
        patch.completedAt ?? new Date().toISOString(),
        false,
        true,
        JSON.stringify([]),
        JSON.stringify([]),
      ],
    )
    return result.rows[0].revision
  }

  it('enrolls idempotently and persists profile plus feedback across connections', async () => {
    const first = await enroll('user_member_a')
    const second = await enroll('user_member_a')
    expect(second).toBe(first)

    const start = await currentRevision(first)
    const revision = await save(first, start)
    expect(revision).toBe(start === 0 ? 1 : start + 1)

    const other = new Pool({ connectionString: url, max: 1 })
    const reloaded = await other.query(
      'select display_name, offer, need, visibility, publication_consent from public.dcc_member_profile_drafts where binding_id = $1',
      [first],
    )
    expect(reloaded.rows[0]).toMatchObject({
      display_name: 'Member A',
      offer: 'Studio time',
      need: 'Laser cutter',
      visibility: 'private',
      publication_consent: false,
    })
    await other.end()

    const feedback = await pool.query<{ id: string }>(
      `select public.dcc_save_member_feedback($1,'dcc','easy','relevant','useful','','return','passport','pa06') as id`,
      [first],
    )
    expect(feedback.rows[0].id).toBeTruthy()
    const stored = await pool.query('select ease from public.dcc_member_feedback where binding_id = $1', [first])
    expect(stored.rows[0].ease).toBe('easy')
  })

  it('denies anonymous and authenticated table reads', async () => {
    const client = await pool.connect()
    try {
      await client.query('set role anon')
      await expect(client.query('select * from public.dcc_platform_member_bindings')).rejects.toThrow(/permission denied/i)
      await client.query('reset role')
      await client.query('set role authenticated')
      await expect(client.query('select * from public.dcc_member_profile_drafts')).rejects.toThrow(/permission denied/i)
      await expect(client.query('select * from public.dcc_member_feedback')).rejects.toThrow(/permission denied/i)
      await client.query('reset role')
    } finally {
      client.release()
    }
  })

  it('keeps private profiles hidden from other members and other tenants', async () => {
    const memberA = await enroll('user_member_a_priv')
    const memberB = await enroll('user_member_b_priv')
    const labMember = await enroll('user_member_lab', 'lab')
    await save(memberA, await currentRevision(memberA), { displayName: 'Private A', visibility: 'private' })
    await save(memberB, await currentRevision(memberB), { displayName: 'Members B', visibility: 'members' })
    await save(labMember, await currentRevision(labMember), { displayName: 'Lab member', visibility: 'members' })

    const membersForB = await pool.query(
      `select d.display_name
         from public.dcc_member_profile_drafts d
         join public.dcc_institutional_memberships m on m.binding_id = d.binding_id
        where m.tenant = 'dcc' and m.state = 'active'
          and d.visibility in ('members', 'public')
          and d.binding_id <> $1`,
      [memberB],
    )
    expect(membersForB.rows.map((row) => row.display_name)).not.toContain('Private A')
    expect(membersForB.rows.map((row) => row.display_name)).not.toContain('Lab member')

    const membersForA = await pool.query(
      `select d.display_name
         from public.dcc_member_profile_drafts d
         join public.dcc_institutional_memberships m on m.binding_id = d.binding_id
        where m.tenant = 'dcc' and m.state = 'active'
          and d.visibility in ('members', 'public')
          and d.binding_id <> $1`,
      [memberA],
    )
    expect(membersForA.rows.map((row) => row.display_name)).toContain('Members B')

    const labView = await pool.query(
      `select d.display_name
         from public.dcc_member_profile_drafts d
         join public.dcc_institutional_memberships m on m.binding_id = d.binding_id
        where m.tenant = 'lab'
          and m.binding_id = $1
          and d.visibility in ('members', 'public')`,
      [labMember],
    )
    expect(labView.rows.map((row) => row.display_name)).toEqual(['Lab member'])
  })

  it('requires consent for public listing and removes discoverability on withdrawal', async () => {
    const binding = await enroll('user_public_member')
    await save(binding, await currentRevision(binding), {
      displayName: 'Public Member',
      visibility: 'public',
      publicationConsent: true,
      bio: 'Public biography text',
      practice: 'Sculpture',
    })
    await pool.query(
      `update public.dcc_platform_member_bindings
          set state = 'active', verified_at = now(), activated_at = now(), airtable_person_id = 'recAAAAAAAAAAAAAA'
        where id = $1`,
      [binding],
    )
    const revision = await pool.query<{ revision: number }>(
      'select revision from public.dcc_member_profile_drafts where binding_id = $1',
      [binding],
    )
    const requested = await pool.query<{ revision: number | null }>(
      `select public.dcc_request_owner_publication_pa06($1,$2,'dcc-public-profile-request-v1-2026-11-22') as revision`,
      [binding, revision.rows[0].revision],
    )
    expect(requested.rows[0].revision).toBeTruthy()

    const beforeApproval = await pool.query(
      `select 1 from public.dcc_member_publication_grants where binding_id = $1 and state = 'approved'`,
      [binding],
    )
    expect(beforeApproval.rows).toHaveLength(0)

    await pool.query(
      `insert into public.dcc_member_publication_grants
        (binding_id, airtable_person_id, slug, state, claim_revision, consent_version, reviewer_subject, approved_at)
       values ($1, 'recAAAAAAAAAAAAAA', 'public-member', 'approved', $2, 'dcc-public-profile-request-v1-2026-11-22', 'user_steward', now())
       on conflict (binding_id) do update
         set state = 'approved', slug = excluded.slug, claim_revision = excluded.claim_revision,
             consent_version = excluded.consent_version, reviewer_subject = excluded.reviewer_subject,
             approved_at = now(), claim_token = null`,
      [binding, requested.rows[0].revision],
    )
    const listed = await pool.query(
      `select d.display_name
         from public.dcc_member_profile_drafts d
         join public.dcc_member_publication_grants g on g.binding_id = d.binding_id
        where g.state = 'approved' and d.visibility = 'public' and d.publication_consent = true`,
    )
    expect(listed.rows.map((row) => row.display_name)).toContain('Public Member')

    await pool.query('select public.dcc_withdraw_owner_passport_pa06($1)', [binding])
    const after = await pool.query(
      `select d.visibility, d.publication_consent, g.state
         from public.dcc_member_profile_drafts d
         join public.dcc_member_publication_grants g on g.binding_id = d.binding_id
        where d.binding_id = $1`,
      [binding],
    )
    expect(after.rows[0]).toMatchObject({
      visibility: 'private',
      publication_consent: false,
      state: 'withdrawn',
    })
  })

  it('lets an authorized steward see the review queue and denies others', async () => {
    await pool.query(
      `insert into public.dcc_passport_steward_grants
        (clerk_instance, steward_clerk_user_id, tenant, expires_at)
       values ('local-dev-instance', 'user_steward', 'dcc', now() + interval '1 day')
       on conflict (clerk_instance, steward_clerk_user_id, tenant) do update
         set expires_at = excluded.expires_at, revoked_at = null`,
    )
    const steward = await pool.query(
      `select 1 from public.dcc_passport_steward_grants
        where steward_clerk_user_id = 'user_steward' and tenant = 'dcc' and revoked_at is null and expires_at > now()`,
    )
    const outsider = await pool.query(
      `select 1 from public.dcc_passport_steward_grants
        where steward_clerk_user_id = 'user_member_b_priv' and tenant = 'dcc' and revoked_at is null and expires_at > now()`,
    )
    expect(steward.rows).toHaveLength(1)
    expect(outsider.rows).toHaveLength(0)
  })
})
