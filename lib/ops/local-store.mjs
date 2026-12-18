import { AsyncLocalStorage } from 'node:async_hooks'
import pg from 'pg'
import { sslForMode } from './database-ssl.mjs'
import { refusesShorterAcceptedEnd } from './schedule-core.mjs'

const tenantContext = new AsyncLocalStorage()

const LOOPBACK_URL = 'postgresql://ops_runtime@127.0.0.1:55434/dcc_ops_schema_test'
const HOSTED_HOSTS = new Set([
  'aws-1-us-east-2.pooler.supabase.com',
  'db.gpprdwgyllgintrxekzg.supabase.co',
])

let pool

export function assertOpsDatabase(url = process.env.OPS_DATABASE_URL || '') {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('OPS_DATABASE_URL is invalid')
  }
  if (parsed.username === 'postgres') {
    throw new Error('OPS_DATABASE_URL must not use the postgres principal')
  }
  if (url === LOOPBACK_URL) return 'local'
  if (process.env.VERCEL_ENV === 'preview') {
    throw new Error('OPS_DATABASE_URL must not be used in preview')
  }
  if (process.env.VERCEL_ENV !== 'production') {
    throw new Error('OPS_DATABASE_URL must be the loopback operations database')
  }
  if (!/^postgres(ql)?:$/.test(parsed.protocol) || !HOSTED_HOSTS.has(parsed.hostname)) {
    throw new Error('OPS_DATABASE_URL host is not the production operations database')
  }
  return 'hosted'
}

/** @deprecated use assertOpsDatabase */
export function assertLocalDatabase(url = process.env.OPS_DATABASE_URL || '') {
  assertOpsDatabase(url)
}

function getPool() {
  const mode = assertOpsDatabase()
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.OPS_DATABASE_URL,
      ssl: sslForMode(mode),
      max: 2,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    })
  }
  return pool
}

function firstCell(row) {
  if (!row) return ''
  const value = Object.values(row)[0]
  return value == null ? '' : String(value)
}

async function runQuery(sql, params = []) {
  const client = tenantContext.getStore()
  if (client) return client.query(sql, params)
  return getPool().query(sql, params)
}

export async function withRestrictedSession(fn) {
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const session = await client.query('SELECT session_user')
    if (session.rows[0]?.session_user !== 'ops_runtime') {
      throw new Error('operations session is not restricted')
    }
    await client.query('SET LOCAL ROLE ops_app')
    const who = await client.query('SELECT current_user, session_user')
    if (who.rows[0]?.current_user !== 'ops_app' || who.rows[0]?.session_user !== 'ops_runtime') {
      throw new Error('operations context is not restricted')
    }
    const result = await tenantContext.run(client, fn)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch {
      // The transaction is already closed.
    }
    throw error
  } finally {
    client.release()
  }
}

export async function setTenant(orgId, actorId, role) {
  await runQuery(`SELECT set_config('ops.org_id', $1, true)`, [orgId])
  await runQuery(`SELECT set_config('ops.actor_id', $1, true)`, [actorId || ''])
  await runQuery(`SELECT set_config('ops.role', $1, true)`, [role || ''])
}

export async function query(sql, params = []) {
  const result = await runQuery(sql, params)
  return firstCell(result.rows[0])
}

export async function queryAll(sql, params = []) {
  const result = await runQuery(sql, params)
  return result.rows.map(firstCell).filter((line) => line !== '')
}

export async function closeOpsPool() {
  if (!pool) return
  const current = pool
  pool = null
  await current.end()
}

export async function resolveOrganization(orgKey) {
  const row = await query(
    `SELECT id || '|' || slug FROM organizations
     WHERE slug = $1 OR id::text = $1`,
    [orgKey]
  )
  if (!row) return null
  const [id, slug] = row.split('|')
  return { id, slug }
}

export async function membership(orgId, clerkUserId) {
  const row = await query(
    `SELECT role || '|' || is_active FROM org_memberships
     WHERE org_id = $1 AND clerk_user_id = $2`,
    [orgId, clerkUserId]
  )
  if (!row) return null
  const [role, active] = row.split('|')
  return { role, active: active === 't' || active === 'true' }
}

export async function activeMemberIds(orgId) {
  return queryAll(
    `SELECT clerk_user_id FROM org_memberships
     WHERE org_id = $1 AND is_active`,
    [orgId]
  )
}

export async function sourceKeys(orgId) {
  return queryAll(
    `SELECT source_key FROM institutional_availability_submissions
     WHERE org_id = $1 AND source_key IS NOT NULL`,
    [orgId]
  )
}

export async function countSubmissions(orgId, sourceKey) {
  return Number(
    await query(
      `SELECT count(*) FROM institutional_availability_submissions
       WHERE org_id = $1 AND source_key = $2`,
      [orgId, sourceKey]
    ) || '0'
  )
}

export async function countAudits(orgId) {
  return Number(
    await query(
      `SELECT count(*) FROM institutional_audit_events WHERE org_id = $1`,
      [orgId]
    ) || '0'
  )
}

export async function readWorkspace(orgId) {
  const params = [orgId]
  return {
    rooms: await queryAll(
      `SELECT id || '|' || name || '|' || required_staff || '|' || coalesce(coverage_area_id::text, '')
       FROM institutional_rooms WHERE org_id = $1 ORDER BY name`,
      params
    ),
    areas: await queryAll(
      `SELECT id || '|' || name || '|' || time_zone FROM institutional_coverage_areas WHERE org_id = $1 ORDER BY name`,
      params
    ),
    requirements: await queryAll(
      `SELECT coverage_area_id || '|' || effective_on || '|' || required_staff || '|' ||
              coalesce(opens_at::text, '') || '|' || coalesce(closes_at::text, '')
       FROM institutional_staffing_requirements WHERE org_id = $1 ORDER BY effective_on`,
      params
    ),
    identities: await queryAll(
      `SELECT id || '|' || label || '|' || identity_state || '|' || coalesce(clerk_user_id, '')
       FROM institutional_staff_identities WHERE org_id = $1 ORDER BY label`,
      params
    ),
    operatingDays: await queryAll(
      `SELECT room_id || '|' || service_date || '|' || opens_at || '|' || closes_at
       FROM institutional_operating_days WHERE org_id = $1 ORDER BY service_date`,
      params
    ),
    assignments: await queryAll(
      `SELECT a.id || '|' || coalesce(a.clerk_user_id, '') || '|' ||
              to_char(a.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              to_char(a.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              a.state || '|' || a.revision || '|' || a.room_id || '|' ||
              coalesce(a.staff_identity_id::text, '') || '|' || coalesce(i.label, '')
       FROM institutional_shift_assignments a
       LEFT JOIN institutional_staff_identities i ON i.id = a.staff_identity_id
       WHERE a.org_id = $1 ORDER BY a.starts_at`,
      params
    ),
    submissions: await queryAll(
      `SELECT id || '|' || coalesce(clerk_user_id, '') || '|' || coalesce(source_key, '') || '|' ||
              verification_status || '|' ||
              coalesce(to_char(received_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '') || '|' ||
              coalesce(recorded_by, '') || '|' || source || '|' || coalesce(staff_identity_id::text, '')
       FROM institutional_availability_submissions WHERE org_id = $1 ORDER BY received_at`,
      params
    ),
    rules: await queryAll(
      `SELECT r.submission_id || '|' || coalesce(r.weekday::text, '') || '|' || coalesce(r.on_date::text, '') || '|' ||
              coalesce(r.starts_at::text, '') || '|' || coalesce(r.ends_at::text, '') || '|' || r.availability_state
       FROM institutional_availability_rules r
       JOIN institutional_availability_submissions s ON s.id = r.submission_id
       WHERE s.org_id = $1`,
      params
    ),
    exceptions: await queryAll(
      `SELECT e.submission_id || '|' || e.starts_on || '|' || e.ends_on || '|' || e.availability_state
       FROM institutional_availability_exceptions e
       JOIN institutional_availability_submissions s ON s.id = e.submission_id
       WHERE s.org_id = $1`,
      params
    ),
    closures: await queryAll(
      `SELECT starts_on || '|' || ends_on FROM institutional_closures
       WHERE org_id = $1 ORDER BY starts_on`,
      params
    ),
    members: await queryAll(
      `SELECT clerk_user_id || '|' || role || '|' || is_active FROM org_memberships WHERE org_id = $1`,
      params
    ),
    attendance: await queryAll(
      `SELECT id || '|' || room_id || '|' ||
              to_char(recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              entries || '|' || coalesce(reverses_event_id::text, '')
       FROM institutional_attendance_events WHERE org_id = $1 ORDER BY recorded_at`,
      params
    ),
    checklists: await queryAll(
      `SELECT id || '|' || room_id || '|' || service_date || '|' || kind || '|' || coalesce(completed_by, '')
       FROM institutional_checklist_records WHERE org_id = $1 ORDER BY service_date`,
      params
    ),
    incidents: await queryAll(
      `SELECT id || '|' || coalesce(room_id::text, '') || '|' || summary || '|' || state
       FROM institutional_incidents WHERE org_id = $1 ORDER BY summary`,
      params
    ),
    workingHours: await queryAll(
      `SELECT id || '|' || coalesce(clerk_user_id, '') || '|' || activity || '|' ||
              to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              to_char(ended_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' || review_state
       FROM institutional_working_hours WHERE org_id = $1 ORDER BY started_at`,
      params
    ),
  }
}

async function writeAvailabilityDetails(id, { weekday, onDate, startsAt, endsAt, state, exception }) {
  await query(`DELETE FROM institutional_availability_rules WHERE submission_id = $1`, [id])
  await query(`DELETE FROM institutional_availability_exceptions WHERE submission_id = $1`, [id])
  if (weekday != null || onDate || startsAt || endsAt || state) {
    await query(
      `INSERT INTO institutional_availability_rules
         (submission_id, weekday, on_date, starts_at, ends_at, availability_state)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, weekday, onDate, startsAt, endsAt, state || 'confirmed']
    )
  }
  if (exception?.startsOn && exception?.endsOn) {
    await query(
      `INSERT INTO institutional_availability_exceptions
         (submission_id, starts_on, ends_on, availability_state)
       VALUES ($1, $2, $3, $4)`,
      [id, exception.startsOn, exception.endsOn, exception.state || 'unavailable']
    )
  }
}

export async function createAvailability({
  orgId,
  actorId,
  subjectId,
  sourceKey,
  weekday,
  onDate,
  startsAt,
  endsAt,
  state,
  source,
  exception,
  staffIdentityId,
}) {
  const existing = await query(
    `SELECT id FROM institutional_availability_submissions
     WHERE org_id = $1 AND source_key = $2`,
    [orgId, sourceKey]
  )
  if (existing) {
    await writeAvailabilityDetails(existing, { weekday, onDate, startsAt, endsAt, state, exception })
    return { inserted: false, updated: true, id: existing }
  }
  const id = await query(
    `INSERT INTO institutional_availability_submissions
       (org_id, clerk_user_id, staff_identity_id, source, recorded_by, source_key, received_at)
     VALUES ($1, $2, $3, $4, $5, $6, now())
     RETURNING id`,
    [orgId, subjectId, staffIdentityId || null, source || 'coordinator', actorId, sourceKey]
  )
  await writeAvailabilityDetails(id, { weekday, onDate, startsAt, endsAt, state, exception })
  return { inserted: true, updated: false, id }
}

export async function resolveSubject(orgId, subjectId) {
  const member = await membership(orgId, subjectId)
  if (member?.active) return { clerkUserId: subjectId, staffIdentityId: null, kind: 'member' }
  const row = await query(
    `SELECT id || '|' || identity_state || '|' || coalesce(clerk_user_id, '')
     FROM institutional_staff_identities
     WHERE org_id = $1 AND label = $2`,
    [orgId, subjectId]
  )
  if (!row) return null
  const [id, state, clerkUserId] = row.split('|')
  return { clerkUserId: clerkUserId || null, staffIdentityId: id, kind: state }
}

export async function registerStaff({ orgId, label }) {
  const existing = await query(
    `SELECT id || '|' || identity_state || '|' || coalesce(clerk_user_id, '')
     FROM institutional_staff_identities WHERE org_id = $1 AND label = $2`,
    [orgId, label]
  )
  if (existing) {
    const [id, state, clerkUserId] = existing.split('|')
    return { id, identityState: state, clerkUserId: clerkUserId || null, inserted: false }
  }
  const id = await query(
    `INSERT INTO institutional_staff_identities (org_id, label, identity_state)
     VALUES ($1, $2, 'pending')
     RETURNING id`,
    [orgId, label]
  )
  return { id, identityState: 'pending', clerkUserId: null, inserted: true }
}

export async function proposeAssignment({ orgId, roomId, clerkUserId, staffIdentityId, startsAt, endsAt }) {
  const id = await query(
    `INSERT INTO institutional_shift_assignments
       (org_id, room_id, clerk_user_id, staff_identity_id, starts_at, ends_at, state)
     VALUES ($1, $2, $3, $4, $5, $6, 'proposed')
     RETURNING id`,
    [orgId, roomId, clerkUserId || null, staffIdentityId || null, startsAt, endsAt]
  )
  return { id, revision: 1, state: 'proposed' }
}

export async function readAssignment(orgId, assignmentId) {
  const row = await query(
    `SELECT state || '|' || revision || '|' ||
            to_char(ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
     FROM institutional_shift_assignments
     WHERE id = $1 AND org_id = $2`,
    [assignmentId, orgId]
  )
  if (!row) return null
  const [state, revision, endsAt] = row.split('|')
  return { state, revision: Number(revision), endsAt }
}

export async function editAssignment({ orgId, assignmentId, revision, endsAt }) {
  const current = await readAssignment(orgId, assignmentId)
  if (!current) {
    const error = new Error('assignment not found')
    error.code = 'missing'
    throw error
  }
  if (current.revision !== Number(revision)) {
    const error = new Error('stale revision')
    error.code = 'stale'
    throw error
  }
  if (refusesShorterAcceptedEnd(current.state, current.endsAt, endsAt)) {
    const error = new Error('accepted hours were not shortened')
    error.code = 'shorten'
    throw error
  }
  const next = await query(
    `UPDATE institutional_shift_assignments
     SET ends_at = $1, revision = revision + 1
     WHERE id = $2 AND org_id = $3 AND revision = $4
     RETURNING revision`,
    [endsAt, assignmentId, orgId, Number(revision)]
  )
  if (!next) {
    const error = new Error('stale revision')
    error.code = 'stale'
    throw error
  }
  return { revision: Number(next) }
}

async function transition({ orgId, assignmentId, revision, fromStates, toState }) {
  const next = await query(
    `UPDATE institutional_shift_assignments
     SET state = $1, revision = revision + 1
     WHERE id = $2 AND org_id = $3
       AND revision = $4 AND state = ANY($5::text[])
     RETURNING state || '|' || revision`,
    [toState, assignmentId, orgId, Number(revision), fromStates]
  )
  if (next) {
    const [state, rev] = next.split('|')
    return { state, revision: Number(rev) }
  }
  const current = await readAssignment(orgId, assignmentId)
  const error = new Error('assignment did not change')
  if (!current) error.code = 'missing'
  else if (current.revision !== Number(revision)) error.code = 'stale'
  else error.code = 'state'
  throw error
}

export async function acceptAssignment(input) {
  return transition({ ...input, fromStates: ['proposed'], toState: 'accepted' })
}

export async function approveAssignment(input) {
  return transition({ ...input, fromStates: ['accepted'], toState: 'approved' })
}

export async function publishAssignment(input) {
  return transition({ ...input, fromStates: ['approved'], toState: 'published' })
}

export async function cancelAssignment(input) {
  return transition({
    ...input,
    fromStates: ['proposed', 'accepted', 'approved', 'published'],
    toState: 'cancelled',
  })
}

export async function replaceAssignment({ orgId, assignmentId, revision, roomId, clerkUserId, staffIdentityId, startsAt, endsAt }) {
  const created = await query(
    `WITH marked AS (
       UPDATE institutional_shift_assignments
       SET state = 'replaced', revision = revision + 1
       WHERE id = $1
         AND org_id = $2
         AND revision = $3
         AND state = ANY($4::text[])
       RETURNING org_id
     )
     INSERT INTO institutional_shift_assignments
       (org_id, room_id, clerk_user_id, staff_identity_id, starts_at, ends_at, state)
     SELECT org_id, $5::uuid, $6, $9, $7::timestamptz, $8::timestamptz, 'proposed'
     FROM marked
     RETURNING id`,
    [
      assignmentId,
      orgId,
      Number(revision),
      ['proposed', 'accepted', 'approved', 'published'],
      roomId,
      clerkUserId || null,
      startsAt,
      endsAt,
      staffIdentityId || null,
    ]
  )
  if (created) return { id: created, revision: 1, state: 'proposed', replacedId: assignmentId }
  const current = await readAssignment(orgId, assignmentId)
  const error = new Error('assignment did not change')
  if (!current) error.code = 'missing'
  else if (current.revision !== Number(revision)) error.code = 'stale'
  else error.code = 'state'
  throw error
}

export async function recordAttendance({ orgId, roomId, entries, reversesEventId }) {
  const existing = await query(
    `SELECT id FROM institutional_attendance_events
     WHERE org_id = $1 AND room_id = $2 AND entries = $3
       AND reverses_event_id IS NOT DISTINCT FROM $4::uuid
       AND (recorded_at AT TIME ZONE 'America/New_York')::date = (now() AT TIME ZONE 'America/New_York')::date
     ORDER BY recorded_at DESC
     LIMIT 1`,
    [orgId, roomId, Number(entries), reversesEventId || null]
  )
  if (existing) return { id: existing, entries: Number(entries), duplicate: true }
  const id = await query(
    `INSERT INTO institutional_attendance_events (org_id, room_id, entries, reverses_event_id)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [orgId, roomId, Number(entries), reversesEventId || null]
  )
  return { id, entries: Number(entries), duplicate: false }
}

export async function saveChecklist({ orgId, roomId, serviceDate, kind, completedBy }) {
  const id = await query(
    `INSERT INTO institutional_checklist_records (org_id, room_id, service_date, kind, completed_by)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (room_id, service_date, kind)
     DO UPDATE SET completed_by = EXCLUDED.completed_by
     RETURNING id`,
    [orgId, roomId, serviceDate, kind, completedBy]
  )
  return { id, kind }
}

export async function recordIncident({ orgId, roomId, summary }) {
  const id = await query(
    `INSERT INTO institutional_incidents (org_id, room_id, summary)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [orgId, roomId || null, summary]
  )
  return { id, state: 'open' }
}

export async function recordWorkingHours({ orgId, clerkUserId, staffIdentityId, activity, startedAt, endedAt }) {
  const existing = await query(
    `SELECT id || '|' || review_state FROM institutional_working_hours
     WHERE org_id = $1 AND activity = $2
       AND started_at = $3::timestamptz AND ended_at = $4::timestamptz
       AND clerk_user_id IS NOT DISTINCT FROM $5
       AND staff_identity_id IS NOT DISTINCT FROM $6::uuid
     LIMIT 1`,
    [orgId, activity, startedAt, endedAt, clerkUserId || null, staffIdentityId || null]
  )
  if (existing) {
    const [id, reviewState] = existing.split('|')
    return { id, reviewState, duplicate: true }
  }
  const id = await query(
    `INSERT INTO institutional_working_hours
       (org_id, clerk_user_id, staff_identity_id, activity, started_at, ended_at)
     VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz)
     RETURNING id`,
    [orgId, clerkUserId || null, staffIdentityId || null, activity, startedAt, endedAt]
  )
  return { id, reviewState: 'submitted', duplicate: false }
}

export async function upsertOperatingDay({ orgId, roomId, serviceDate, opensAt, closesAt }) {
  const id = await query(
    `INSERT INTO institutional_operating_days (org_id, room_id, service_date, opens_at, closes_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (room_id, service_date)
     DO UPDATE SET opens_at = EXCLUDED.opens_at, closes_at = EXCLUDED.closes_at
     RETURNING id`,
    [orgId, roomId, serviceDate, opensAt, closesAt]
  )
  return { id }
}

export async function setRequiredStaff({ orgId, roomId, requiredStaff, effectiveOn }) {
  let areaId = await query(
    `SELECT coverage_area_id::text FROM institutional_rooms WHERE id = $1 AND org_id = $2`,
    [roomId, orgId]
  )
  if (areaId === '') areaId = null
  if (!areaId) {
    const room = await query(`SELECT id FROM institutional_rooms WHERE id = $1 AND org_id = $2`, [roomId, orgId])
    if (!room) {
      const error = new Error('invalid room')
      error.code = 'invalid'
      throw error
    }
    areaId = await query(
      `INSERT INTO institutional_coverage_areas (org_id, name) VALUES ($1, 'Shared coverage') RETURNING id`,
      [orgId]
    )
    await query(
      `UPDATE institutional_rooms SET coverage_area_id = $1 WHERE id = $2 AND org_id = $3`,
      [areaId, roomId, orgId]
    )
  }
  const date =
    effectiveOn ||
    (await query(
      `SELECT min(service_date)::text FROM institutional_operating_days WHERE org_id = $1 AND room_id = $2`,
      [orgId, roomId]
    )) ||
    new Date().toISOString().slice(0, 10)
  const next = await query(
    `INSERT INTO institutional_staffing_requirements
       (org_id, coverage_area_id, effective_on, required_staff)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (coverage_area_id, effective_on)
     DO UPDATE SET required_staff = EXCLUDED.required_staff
     RETURNING required_staff`,
    [orgId, areaId, date, Number(requiredStaff)]
  )
  return { requiredStaff: Number(next), effectiveOn: date, coverageAreaId: areaId }
}

export async function createClosure({ orgId, startsOn, endsOn }) {
  const id = await query(
    `INSERT INTO institutional_closures (org_id, starts_on, ends_on)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [orgId, startsOn, endsOn]
  )
  return { id }
}

export async function approveWorkingHours({ orgId, hoursId }) {
  const next = await query(
    `UPDATE institutional_working_hours
     SET review_state = 'approved'
     WHERE id = $1 AND org_id = $2 AND review_state = 'submitted'
     RETURNING id`,
    [hoursId, orgId]
  )
  if (!next) {
    const error = new Error('working hours were not approved')
    error.code = 'state'
    throw error
  }
  return { id: next, reviewState: 'approved' }
}

export async function readWorkingHourRows(orgId) {
  return queryAll(
    `SELECT coalesce(clerk_user_id, '') || '|' || activity || '|' ||
            to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
            to_char(ended_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' || review_state
     FROM institutional_working_hours
     WHERE org_id = $1
     ORDER BY started_at`,
    [orgId]
  )
}

export async function recordAudit(orgId, actor, action) {
  await query(
    `INSERT INTO institutional_audit_events (org_id, actor, action)
     VALUES ($1, $2, $3)`,
    [orgId, actor, action]
  )
}

export async function columnReady(tableName, columnName) {
  const found = await query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [tableName, columnName]
  )
  return found === columnName
}

export async function historicalSourceKeys(orgId) {
  const keys = [...(await sourceKeys(orgId))]
  const tables = [
    'institutional_shift_assignments',
    'institutional_attendance_events',
    'institutional_working_hours',
  ]
  for (const tableName of tables) {
    if (!(await columnReady(tableName, 'source_key'))) continue
    keys.push(
      ...(await queryAll(
        `SELECT source_key FROM ${tableName} WHERE org_id = $1 AND source_key IS NOT NULL`,
        [orgId]
      ))
    )
  }
  return keys
}

export async function reportIdentityKeys(orgId) {
  const members = await activeMemberIds(orgId)
  const labels = await queryAll(
    `SELECT label FROM institutional_staff_identities WHERE org_id = $1`,
    [orgId]
  )
  return [...members, ...labels]
}

export async function reportRooms(orgId) {
  const lines = await queryAll(
    `SELECT id::text || '|' || name FROM institutional_rooms WHERE org_id = $1 ORDER BY name`,
    [orgId]
  )
  return lines.map((line) => {
    const split = line.indexOf('|')
    return { id: line.slice(0, split), name: line.slice(split + 1) }
  })
}

export async function insertHistoricalSession(orgId, row) {
  const existing = await query(
    `SELECT id FROM institutional_shift_assignments WHERE org_id = $1 AND source_key = $2`,
    [orgId, row.sourceKey]
  )
  if (existing) return { id: existing, inserted: false }
  const id = await query(
    `INSERT INTO institutional_shift_assignments
       (org_id, room_id, clerk_user_id, staff_identity_id, starts_at, ends_at, state, source_key, actual_starts_at, actual_ends_at)
     VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7, $8, $9::timestamptz, $10::timestamptz)
     RETURNING id`,
    [
      orgId,
      row.roomId,
      row.clerkUserId || null,
      row.staffIdentityId || null,
      row.startsAt,
      row.endsAt,
      row.actualStartsAt ? 'completed' : 'published',
      row.sourceKey,
      row.actualStartsAt,
      row.actualEndsAt,
    ]
  )
  return { id, inserted: true }
}

export async function insertHistoricalAttendance(orgId, row) {
  const existing = await query(
    `SELECT id FROM institutional_attendance_events WHERE org_id = $1 AND source_key = $2`,
    [orgId, row.sourceKey]
  )
  if (existing) return { id: existing, inserted: false }
  const id = await query(
    `INSERT INTO institutional_attendance_events
       (org_id, room_id, entries, source_key, window_starts_at, window_ends_at, count_basis, report_status, lineage_key, room_label)
     VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7, $8, $9, $10)
     RETURNING id`,
    [
      orgId,
      row.roomId,
      row.entries,
      row.sourceKey,
      row.startsAt,
      row.endsAt,
      row.basis,
      row.status,
      row.lineage,
      row.room,
    ]
  )
  return { id, inserted: true }
}

export async function insertHistoricalHours(orgId, row) {
  const existing = await query(
    `SELECT id FROM institutional_working_hours WHERE org_id = $1 AND source_key = $2`,
    [orgId, row.sourceKey]
  )
  if (existing) return { id: existing, inserted: false }
  const id = await query(
    `INSERT INTO institutional_working_hours
       (org_id, clerk_user_id, staff_identity_id, activity, started_at, ended_at, review_state, source_key)
     VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, 'submitted', $7)
     RETURNING id`,
    [orgId, row.clerkUserId, row.staffIdentityId, row.activity, row.startedAt, row.endedAt, row.sourceKey]
  )
  return { id, inserted: true }
}

export async function saveReportSnapshot({ orgId, startsOn, endsOn, approvedBy, payload }) {
  const id = await query(
    `INSERT INTO institutional_report_snapshots
       (org_id, starts_on, ends_on, approved_by, payload)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     RETURNING id`,
    [orgId, startsOn, endsOn, approvedBy, JSON.stringify(payload)]
  )
  return { id }
}

export async function readReportSources(orgId) {
  const actualReady = await columnReady('institutional_shift_assignments', 'actual_starts_at')
  const attendanceReady = await columnReady('institutional_attendance_events', 'source_key')
  const sessions = await queryAll(
    actualReady
      ? `SELECT coalesce(i.label, a.clerk_user_id, '') || '|' || coalesce(r.name, '') || '|' ||
                to_char(a.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
                to_char(a.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
                coalesce(to_char(a.actual_starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '') || '|' ||
                coalesce(to_char(a.actual_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '') || '|' ||
                a.state
         FROM institutional_shift_assignments a
         LEFT JOIN institutional_staff_identities i ON i.id = a.staff_identity_id
         LEFT JOIN institutional_rooms r ON r.id = a.room_id
         WHERE a.org_id = $1
         ORDER BY a.starts_at`
      : `SELECT coalesce(i.label, a.clerk_user_id, '') || '|' || coalesce(r.name, '') || '|' ||
                to_char(a.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
                to_char(a.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|||' ||
                a.state
         FROM institutional_shift_assignments a
         LEFT JOIN institutional_staff_identities i ON i.id = a.staff_identity_id
         LEFT JOIN institutional_rooms r ON r.id = a.room_id
         WHERE a.org_id = $1
         ORDER BY a.starts_at`,
    [orgId]
  )
  const attendance = await queryAll(
    attendanceReady
      ? `SELECT coalesce(r.name, e.room_label, '') || '|' ||
                coalesce(to_char(e.window_starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), to_char(e.recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) || '|' ||
                coalesce(to_char(e.window_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '') || '|' ||
                coalesce(e.entries::text, '') || '|' ||
                coalesce(e.count_basis, 'unknown') || '|' ||
                coalesce(e.report_status, 'final') || '|' ||
                coalesce(e.lineage_key, e.id::text) || '|' ||
                coalesce(e.source_key, e.id::text)
         FROM institutional_attendance_events e
         LEFT JOIN institutional_rooms r ON r.id = e.room_id
         WHERE e.org_id = $1
         ORDER BY e.recorded_at`
      : `SELECT coalesce(r.name, '') || '|' ||
                to_char(e.recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '||' ||
                coalesce(e.entries::text, '') || '|unknown|final|' || e.id::text || '|' || e.id::text
         FROM institutional_attendance_events e
         LEFT JOIN institutional_rooms r ON r.id = e.room_id
         WHERE e.org_id = $1
         ORDER BY e.recorded_at`,
    [orgId]
  )
  const hours = await queryAll(
    `SELECT coalesce(i.label, h.clerk_user_id, '') || '|' || h.activity || '|' ||
            to_char(h.started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
            to_char(h.ended_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
            h.review_state
     FROM institutional_working_hours h
     LEFT JOIN institutional_staff_identities i ON i.id = h.staff_identity_id
     WHERE h.org_id = $1
     ORDER BY h.started_at`,
    [orgId]
  )
  return { sessions, attendance, hours }
}

export async function readLatestReport(orgId, startsOn, endsOn) {
  const payload = await query(
    `SELECT payload::text FROM institutional_report_snapshots
     WHERE org_id = $1
       AND starts_on <= $2::date
       AND ends_on >= $3::date
     ORDER BY approved_at DESC
     LIMIT 1`,
    [orgId, startsOn, endsOn]
  )
  if (!payload) return null
  return JSON.parse(payload)
}

function parseGrant(line) {
  if (!line) return null
  const [id, orgId, audience, startsOn, endsOn, includeHours, expiresAt, revokedAt] = line.split('|')
  return {
    id,
    orgId,
    audience,
    startsOn,
    endsOn,
    includeHours: includeHours === 't' || includeHours === 'true',
    expiresAt,
    revokedAt: revokedAt || null,
  }
}

const GRANT_COLUMNS = `id::text || '|' || org_id::text || '|' || audience || '|' || starts_on::text || '|' || ends_on::text || '|' || include_hours || '|' || to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' || coalesce(to_char(revoked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '')`

export async function readGrantByHash(hash) {
  return parseGrant(await query(`SELECT ${GRANT_COLUMNS} FROM public.ops_report_grant_by_hash($1)`, [hash]))
}

export async function readGrantById(id) {
  return parseGrant(await query(`SELECT ${GRANT_COLUMNS} FROM public.ops_report_grant_by_id($1::uuid)`, [id]))
}

export async function issueReportGrant({ orgId, tokenHash, audience, startsOn, endsOn, includeHours, expiresAt, createdBy }) {
  const id = await query(
    `INSERT INTO institutional_report_grants
       (org_id, token_hash, audience, starts_on, ends_on, include_hours, expires_at, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8)
     RETURNING id`,
    [orgId, tokenHash, audience, startsOn, endsOn, Boolean(includeHours), expiresAt, createdBy]
  )
  return { id }
}

export async function revokeReportGrant({ orgId, grantId }) {
  const id = await query(
    `UPDATE institutional_report_grants
     SET revoked_at = now()
     WHERE id = $1 AND org_id = $2 AND revoked_at IS NULL
     RETURNING id`,
    [grantId, orgId]
  )
  return { id: id || null }
}
