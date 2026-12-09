import { execFileSync } from 'child_process'
import { refusesShorterAcceptedEnd } from './schedule-core.mjs'

const PSQL = process.env.OPS_PSQL || '/opt/homebrew/opt/postgresql@17/bin/psql'

export function assertLocalDatabase(url = process.env.OPS_DATABASE_URL || '') {
  if (!/^postgresql:\/\/postgres@127\.0\.0\.1:55434\/dcc_ops_schema_test$/.test(url)) {
    throw new Error('OPS_DATABASE_URL must be the loopback operations database')
  }
}

function sqlLiteral(value) {
  if (value == null) return 'NULL'
  return `'${String(value).replace(/'/g, "''")}'`
}

function run(sql) {
  assertLocalDatabase()
  return execFileSync(
    PSQL,
    ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', 'dcc_ops_schema_test', '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql],
    { encoding: 'utf8' }
  )
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^(INSERT|UPDATE|DELETE) /.test(line))
}

export function query(sql) {
  return run(sql)[0] || ''
}

export function queryAll(sql) {
  return run(sql)
}

export function resolveOrganization(orgKey) {
  const row = query(
    `SELECT id || '|' || slug FROM organizations
     WHERE slug = ${sqlLiteral(orgKey)} OR id::text = ${sqlLiteral(orgKey)}`
  )
  if (!row) return null
  const [id, slug] = row.split('|')
  return { id, slug }
}

export function membership(orgId, clerkUserId) {
  const row = query(
    `SELECT role || '|' || is_active FROM org_memberships
     WHERE org_id = ${sqlLiteral(orgId)} AND clerk_user_id = ${sqlLiteral(clerkUserId)}`
  )
  if (!row) return null
  const [role, active] = row.split('|')
  return { role, active: active === 't' || active === 'true' }
}

export function activeMemberIds(orgId) {
  return queryAll(
    `SELECT clerk_user_id FROM org_memberships
     WHERE org_id = ${sqlLiteral(orgId)} AND is_active`
  )
}

export function sourceKeys(orgId) {
  return queryAll(
    `SELECT source_key FROM institutional_availability_submissions
     WHERE org_id = ${sqlLiteral(orgId)} AND source_key IS NOT NULL`
  )
}

export function countSubmissions(orgId, sourceKey) {
  return Number(
    query(
      `SELECT count(*) FROM institutional_availability_submissions
       WHERE org_id = ${sqlLiteral(orgId)} AND source_key = ${sqlLiteral(sourceKey)}`
    ) || '0'
  )
}

export function countAudits(orgId) {
  return Number(
    query(
      `SELECT count(*) FROM institutional_audit_events WHERE org_id = ${sqlLiteral(orgId)}`
    ) || '0'
  )
}

export function readWorkspace(orgId) {
  return {
    rooms: queryAll(
      `SELECT id || '|' || name || '|' || required_staff FROM institutional_rooms WHERE org_id = ${sqlLiteral(orgId)} ORDER BY name`
    ),
    operatingDays: queryAll(
      `SELECT room_id || '|' || service_date || '|' || opens_at || '|' || closes_at
       FROM institutional_operating_days WHERE org_id = ${sqlLiteral(orgId)} ORDER BY service_date`
    ),
    assignments: queryAll(
      `SELECT id || '|' || coalesce(clerk_user_id, '') || '|' ||
              to_char(starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              to_char(ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              state || '|' || revision || '|' || room_id
       FROM institutional_shift_assignments WHERE org_id = ${sqlLiteral(orgId)} ORDER BY starts_at`
    ),
    submissions: queryAll(
      `SELECT id || '|' || coalesce(clerk_user_id, '') || '|' || coalesce(source_key, '') || '|' ||
              verification_status || '|' ||
              coalesce(to_char(received_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '') || '|' ||
              coalesce(recorded_by, '') || '|' || source
       FROM institutional_availability_submissions WHERE org_id = ${sqlLiteral(orgId)} ORDER BY received_at`
    ),
    rules: queryAll(
      `SELECT r.submission_id || '|' || coalesce(r.weekday::text, '') || '|' || coalesce(r.on_date::text, '') || '|' ||
              coalesce(r.starts_at::text, '') || '|' || coalesce(r.ends_at::text, '') || '|' || r.availability_state
       FROM institutional_availability_rules r
       JOIN institutional_availability_submissions s ON s.id = r.submission_id
       WHERE s.org_id = ${sqlLiteral(orgId)}`
    ),
    exceptions: queryAll(
      `SELECT e.submission_id || '|' || e.starts_on || '|' || e.ends_on || '|' || e.availability_state
       FROM institutional_availability_exceptions e
       JOIN institutional_availability_submissions s ON s.id = e.submission_id
       WHERE s.org_id = ${sqlLiteral(orgId)}`
    ),
    closures: queryAll(
      `SELECT starts_on || '|' || ends_on FROM institutional_closures
       WHERE org_id = ${sqlLiteral(orgId)} ORDER BY starts_on`
    ),
    members: queryAll(
      `SELECT clerk_user_id || '|' || role || '|' || is_active FROM org_memberships WHERE org_id = ${sqlLiteral(orgId)}`
    ),
    attendance: queryAll(
      `SELECT id || '|' || room_id || '|' ||
              to_char(recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              entries || '|' || coalesce(reverses_event_id::text, '')
       FROM institutional_attendance_events WHERE org_id = ${sqlLiteral(orgId)} ORDER BY recorded_at`
    ),
    checklists: queryAll(
      `SELECT id || '|' || room_id || '|' || service_date || '|' || kind || '|' || coalesce(completed_by, '')
       FROM institutional_checklist_records WHERE org_id = ${sqlLiteral(orgId)} ORDER BY service_date`
    ),
    incidents: queryAll(
      `SELECT id || '|' || coalesce(room_id::text, '') || '|' || summary || '|' || state
       FROM institutional_incidents WHERE org_id = ${sqlLiteral(orgId)} ORDER BY summary`
    ),
    workingHours: queryAll(
      `SELECT id || '|' || clerk_user_id || '|' || activity || '|' ||
              to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' ||
              to_char(ended_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '|' || review_state
       FROM institutional_working_hours WHERE org_id = ${sqlLiteral(orgId)} ORDER BY started_at`
    ),
  }
}

function writeAvailabilityDetails(id, { weekday, onDate, startsAt, endsAt, state, exception }) {
  query(`DELETE FROM institutional_availability_rules WHERE submission_id = ${sqlLiteral(id)}`)
  query(`DELETE FROM institutional_availability_exceptions WHERE submission_id = ${sqlLiteral(id)}`)
  if (weekday != null || onDate || startsAt || endsAt || state) {
    query(
      `INSERT INTO institutional_availability_rules
         (submission_id, weekday, on_date, starts_at, ends_at, availability_state)
       VALUES (
         ${sqlLiteral(id)}, ${weekday == null ? 'NULL' : Number(weekday)}, ${sqlLiteral(onDate)},
         ${sqlLiteral(startsAt)}, ${sqlLiteral(endsAt)}, ${sqlLiteral(state || 'confirmed')}
       )`
    )
  }
  if (exception?.startsOn && exception?.endsOn) {
    query(
      `INSERT INTO institutional_availability_exceptions
         (submission_id, starts_on, ends_on, availability_state)
       VALUES (
         ${sqlLiteral(id)}, ${sqlLiteral(exception.startsOn)}, ${sqlLiteral(exception.endsOn)},
         ${sqlLiteral(exception.state || 'unavailable')}
       )`
    )
  }
}

export function createAvailability({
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
  const existing = query(
    `SELECT id FROM institutional_availability_submissions
     WHERE org_id = ${sqlLiteral(orgId)} AND source_key = ${sqlLiteral(sourceKey)}`
  )
  if (existing) {
    writeAvailabilityDetails(existing, { weekday, onDate, startsAt, endsAt, state, exception })
    return { inserted: false, updated: true, id: existing }
  }
  const id = query(
    `INSERT INTO institutional_availability_submissions
       (org_id, clerk_user_id, source, recorded_by, source_key, received_at)
     VALUES (
       ${sqlLiteral(orgId)}, ${sqlLiteral(subjectId)}, ${sqlLiteral(source || 'coordinator')},
       ${sqlLiteral(actorId)}, ${sqlLiteral(sourceKey)}, now()
     )
     RETURNING id`
  )
  writeAvailabilityDetails(id, { weekday, onDate, startsAt, endsAt, state, exception })
  return { inserted: true, updated: false, id }
}

export function proposeAssignment({ orgId, roomId, subjectId, startsAt, endsAt }) {
  const id = query(
    `INSERT INTO institutional_shift_assignments (org_id, room_id, clerk_user_id, starts_at, ends_at, state)
     VALUES (
       ${sqlLiteral(orgId)}, ${sqlLiteral(roomId)}, ${sqlLiteral(subjectId)},
       ${sqlLiteral(startsAt)}, ${sqlLiteral(endsAt)}, 'proposed'
     )
     RETURNING id`
  )
  return { id, revision: 1, state: 'proposed' }
}

export function readAssignment(orgId, assignmentId) {
  const row = query(
    `SELECT state || '|' || revision || '|' ||
            to_char(ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
     FROM institutional_shift_assignments
     WHERE id = ${sqlLiteral(assignmentId)} AND org_id = ${sqlLiteral(orgId)}`
  )
  if (!row) return null
  const [state, revision, endsAt] = row.split('|')
  return { state, revision: Number(revision), endsAt }
}

export function editAssignment({ orgId, assignmentId, revision, endsAt }) {
  const current = readAssignment(orgId, assignmentId)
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
  const next = query(
    `UPDATE institutional_shift_assignments
     SET ends_at = ${sqlLiteral(endsAt)}, revision = revision + 1
     WHERE id = ${sqlLiteral(assignmentId)} AND org_id = ${sqlLiteral(orgId)} AND revision = ${Number(revision)}
     RETURNING revision`
  )
  if (!next) {
    const error = new Error('stale revision')
    error.code = 'stale'
    throw error
  }
  return { revision: Number(next) }
}

function transition({ orgId, assignmentId, revision, fromStates, toState }) {
  const allowed = fromStates.map((state) => sqlLiteral(state)).join(', ')
  const next = query(
    `UPDATE institutional_shift_assignments
     SET state = ${sqlLiteral(toState)}, revision = revision + 1
     WHERE id = ${sqlLiteral(assignmentId)} AND org_id = ${sqlLiteral(orgId)}
       AND revision = ${Number(revision)} AND state IN (${allowed})
     RETURNING state || '|' || revision`
  )
  if (next) {
    const [state, rev] = next.split('|')
    return { state, revision: Number(rev) }
  }
  const current = readAssignment(orgId, assignmentId)
  const error = new Error('assignment did not change')
  if (!current) error.code = 'missing'
  else if (current.revision !== Number(revision)) error.code = 'stale'
  else error.code = 'state'
  throw error
}

export function acceptAssignment(input) {
  return transition({ ...input, fromStates: ['proposed'], toState: 'accepted' })
}

export function approveAssignment(input) {
  return transition({ ...input, fromStates: ['accepted'], toState: 'approved' })
}

export function publishAssignment(input) {
  return transition({ ...input, fromStates: ['approved'], toState: 'published' })
}

export function cancelAssignment(input) {
  return transition({
    ...input,
    fromStates: ['proposed', 'accepted', 'approved', 'published'],
    toState: 'cancelled',
  })
}

export function replaceAssignment({ orgId, assignmentId, revision, roomId, subjectId, startsAt, endsAt }) {
  const created = query(
    `WITH marked AS (
       UPDATE institutional_shift_assignments
       SET state = 'replaced', revision = revision + 1
       WHERE id = ${sqlLiteral(assignmentId)}
         AND org_id = ${sqlLiteral(orgId)}
         AND revision = ${Number(revision)}
         AND state IN ('proposed', 'accepted', 'approved', 'published')
       RETURNING org_id
     )
     INSERT INTO institutional_shift_assignments
       (org_id, room_id, clerk_user_id, starts_at, ends_at, state)
     SELECT org_id, ${sqlLiteral(roomId)}::uuid, ${sqlLiteral(subjectId)},
            ${sqlLiteral(startsAt)}::timestamptz, ${sqlLiteral(endsAt)}::timestamptz, 'proposed'
     FROM marked
     RETURNING id`
  )
  if (created) return { id: created, revision: 1, state: 'proposed', replacedId: assignmentId }
  const current = readAssignment(orgId, assignmentId)
  const error = new Error('assignment did not change')
  if (!current) error.code = 'missing'
  else if (current.revision !== Number(revision)) error.code = 'stale'
  else error.code = 'state'
  throw error
}

export function recordAttendance({ orgId, roomId, entries, reversesEventId }) {
  const id = query(
    `INSERT INTO institutional_attendance_events (org_id, room_id, entries, reverses_event_id)
     VALUES (
       ${sqlLiteral(orgId)}, ${sqlLiteral(roomId)}, ${Number(entries)},
       ${reversesEventId ? sqlLiteral(reversesEventId) : 'NULL'}
     )
     RETURNING id`
  )
  return { id, entries: Number(entries) }
}

export function saveChecklist({ orgId, roomId, serviceDate, kind, completedBy }) {
  const id = query(
    `INSERT INTO institutional_checklist_records (org_id, room_id, service_date, kind, completed_by)
     VALUES (
       ${sqlLiteral(orgId)}, ${sqlLiteral(roomId)}, ${sqlLiteral(serviceDate)},
       ${sqlLiteral(kind)}, ${sqlLiteral(completedBy)}
     )
     ON CONFLICT (room_id, service_date, kind)
     DO UPDATE SET completed_by = EXCLUDED.completed_by
     RETURNING id`
  )
  return { id, kind }
}

export function recordIncident({ orgId, roomId, summary }) {
  const id = query(
    `INSERT INTO institutional_incidents (org_id, room_id, summary)
     VALUES (${sqlLiteral(orgId)}, ${roomId ? sqlLiteral(roomId) : 'NULL'}, ${sqlLiteral(summary)})
     RETURNING id`
  )
  return { id, state: 'open' }
}

export function recordWorkingHours({ orgId, clerkUserId, activity, startedAt, endedAt }) {
  const id = query(
    `INSERT INTO institutional_working_hours
       (org_id, clerk_user_id, activity, started_at, ended_at)
     VALUES (
       ${sqlLiteral(orgId)}, ${sqlLiteral(clerkUserId)}, ${sqlLiteral(activity)},
       ${sqlLiteral(startedAt)}::timestamptz, ${sqlLiteral(endedAt)}::timestamptz
     )
     RETURNING id`
  )
  return { id, reviewState: 'submitted' }
}

export function upsertOperatingDay({ orgId, roomId, serviceDate, opensAt, closesAt }) {
  const id = query(
    `INSERT INTO institutional_operating_days (org_id, room_id, service_date, opens_at, closes_at)
     VALUES (
       ${sqlLiteral(orgId)}, ${sqlLiteral(roomId)}, ${sqlLiteral(serviceDate)},
       ${sqlLiteral(opensAt)}, ${sqlLiteral(closesAt)}
     )
     ON CONFLICT (room_id, service_date)
     DO UPDATE SET opens_at = EXCLUDED.opens_at, closes_at = EXCLUDED.closes_at
     RETURNING id`
  )
  return { id }
}

export function setRequiredStaff({ orgId, roomId, requiredStaff }) {
  const next = query(
    `UPDATE institutional_rooms SET required_staff = ${Number(requiredStaff)}
     WHERE id = ${sqlLiteral(roomId)} AND org_id = ${sqlLiteral(orgId)}
     RETURNING required_staff`
  )
  if (!next) {
    const error = new Error('invalid room')
    error.code = 'invalid'
    throw error
  }
  return { requiredStaff: Number(next) }
}

export function createClosure({ orgId, startsOn, endsOn }) {
  const id = query(
    `INSERT INTO institutional_closures (org_id, starts_on, ends_on)
     VALUES (${sqlLiteral(orgId)}, ${sqlLiteral(startsOn)}, ${sqlLiteral(endsOn)})
     RETURNING id`
  )
  return { id }
}

export function recordAudit(orgId, actor, action) {
  query(
    `INSERT INTO institutional_audit_events (org_id, actor, action)
     VALUES (${sqlLiteral(orgId)}, ${sqlLiteral(actor)}, ${sqlLiteral(action)})`
  )
}
