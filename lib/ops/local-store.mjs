import pg from 'pg'
import { refusesShorterAcceptedEnd } from './schedule-core.mjs'

const LOOPBACK_URL = 'postgresql://postgres@127.0.0.1:55434/dcc_ops_schema_test'
const HOSTED_HOSTS = new Set([
  'aws-1-us-east-2.pooler.supabase.com',
  'db.gpprdwgyllgintrxekzg.supabase.co',
])

let pool

export function assertOpsDatabase(url = process.env.OPS_DATABASE_URL || '') {
  if (url === LOOPBACK_URL) return 'local'
  if (process.env.VERCEL_ENV === 'preview') {
    throw new Error('OPS_DATABASE_URL must not be used in preview')
  }
  if (process.env.VERCEL_ENV !== 'production') {
    throw new Error('OPS_DATABASE_URL must be the loopback operations database')
  }
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('OPS_DATABASE_URL is invalid')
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
      ssl: mode === 'hosted' ? { rejectUnauthorized: false } : false,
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

export async function query(sql, params = []) {
  const result = await getPool().query(sql, params)
  return firstCell(result.rows[0])
}

export async function queryAll(sql, params = []) {
  const result = await getPool().query(sql, params)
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
      `SELECT id || '|' || name || '|' || required_staff FROM institutional_rooms WHERE org_id = $1 ORDER BY name`,
      params
    ),
    operatingDays: await queryAll(
      `SELECT room_id || '|' || service_date || '|' || opens_at || '|' || closes_at
       FROM institutional_operating_days WHERE org_id = $1 ORDER BY service_date`,
      params
    ),
    assignments: await queryAll(
      `SELECT id || '|' || coalesce(clerk_user_id, '') || '|' ||
              to_char(starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              to_char(ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              state || '|' || revision || '|' || room_id
       FROM institutional_shift_assignments WHERE org_id = $1 ORDER BY starts_at`,
      params
    ),
    submissions: await queryAll(
      `SELECT id || '|' || coalesce(clerk_user_id, '') || '|' || coalesce(source_key, '') || '|' ||
              verification_status || '|' ||
              coalesce(to_char(received_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '') || '|' ||
              coalesce(recorded_by, '') || '|' || source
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
      `SELECT id || '|' || clerk_user_id || '|' || activity || '|' ||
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
       (org_id, clerk_user_id, source, recorded_by, source_key, received_at)
     VALUES ($1, $2, $3, $4, $5, now())
     RETURNING id`,
    [orgId, subjectId, source || 'coordinator', actorId, sourceKey]
  )
  await writeAvailabilityDetails(id, { weekday, onDate, startsAt, endsAt, state, exception })
  return { inserted: true, updated: false, id }
}

export async function proposeAssignment({ orgId, roomId, subjectId, startsAt, endsAt }) {
  const id = await query(
    `INSERT INTO institutional_shift_assignments (org_id, room_id, clerk_user_id, starts_at, ends_at, state)
     VALUES ($1, $2, $3, $4, $5, 'proposed')
     RETURNING id`,
    [orgId, roomId, subjectId, startsAt, endsAt]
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

export async function replaceAssignment({ orgId, assignmentId, revision, roomId, subjectId, startsAt, endsAt }) {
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
       (org_id, room_id, clerk_user_id, starts_at, ends_at, state)
     SELECT org_id, $5::uuid, $6, $7::timestamptz, $8::timestamptz, 'proposed'
     FROM marked
     RETURNING id`,
    [
      assignmentId,
      orgId,
      Number(revision),
      ['proposed', 'accepted', 'approved', 'published'],
      roomId,
      subjectId,
      startsAt,
      endsAt,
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
  const id = await query(
    `INSERT INTO institutional_attendance_events (org_id, room_id, entries, reverses_event_id)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [orgId, roomId, Number(entries), reversesEventId || null]
  )
  return { id, entries: Number(entries) }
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

export async function recordWorkingHours({ orgId, clerkUserId, activity, startedAt, endedAt }) {
  const id = await query(
    `INSERT INTO institutional_working_hours
       (org_id, clerk_user_id, activity, started_at, ended_at)
     VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz)
     RETURNING id`,
    [orgId, clerkUserId, activity, startedAt, endedAt]
  )
  return { id, reviewState: 'submitted' }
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

export async function setRequiredStaff({ orgId, roomId, requiredStaff }) {
  const next = await query(
    `UPDATE institutional_rooms SET required_staff = $1
     WHERE id = $2 AND org_id = $3
     RETURNING required_staff`,
    [Number(requiredStaff), roomId, orgId]
  )
  if (!next) {
    const error = new Error('invalid room')
    error.code = 'invalid'
    throw error
  }
  return { requiredStaff: Number(next) }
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

export async function recordAudit(orgId, actor, action) {
  await query(
    `INSERT INTO institutional_audit_events (org_id, actor, action)
     VALUES ($1, $2, $3)`,
    [orgId, actor, action]
  )
}
