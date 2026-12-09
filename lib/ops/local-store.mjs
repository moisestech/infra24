import { execFileSync } from 'child_process'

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
  const id = query(
    `INSERT INTO institutional_availability_submissions
       (org_id, clerk_user_id, source, recorded_by, source_key, received_at)
     VALUES (
       ${sqlLiteral(orgId)}, ${sqlLiteral(subjectId)}, ${sqlLiteral(source || 'coordinator')},
       ${sqlLiteral(actorId)}, ${sqlLiteral(sourceKey)}, now()
     )
     ON CONFLICT (org_id, source_key) DO NOTHING
     RETURNING id`
  )
  if (!id) return { inserted: false }
  if (weekday != null || onDate || startsAt || endsAt) {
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
  return { inserted: true, id }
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
