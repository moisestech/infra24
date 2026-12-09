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

export function query(sql) {
  assertLocalDatabase()
  const lines = execFileSync(
    PSQL,
    ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', 'dcc_ops_schema_test', '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql],
    { encoding: 'utf8' }
  )
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^(INSERT|UPDATE|DELETE) /.test(line))
  return lines[0] || ''
}

export function membership(orgId, clerkUserId) {
  const row = query(
    `SELECT role || '|' || is_active FROM org_memberships WHERE org_id = ${sqlLiteral(orgId)} AND clerk_user_id = ${sqlLiteral(clerkUserId)}`
  )
  if (!row) return null
  const [role, active] = row.split('|')
  return { role, active: active === 't' || active === 'true' }
}

export function createAvailability({ orgId, actorId, subjectId, sourceKey, weekday, state }) {
  const id = query(
    `INSERT INTO institutional_availability_submissions (org_id, clerk_user_id, source, recorded_by, source_key)
     VALUES (${sqlLiteral(orgId)}, ${sqlLiteral(subjectId)}, 'coordinator', ${sqlLiteral(actorId)}, ${sqlLiteral(sourceKey)})
     ON CONFLICT (org_id, source_key) DO NOTHING
     RETURNING id`
  )
  if (!id) return { inserted: false }
  if (weekday != null) {
    query(
      `INSERT INTO institutional_availability_rules (submission_id, weekday, availability_state)
       VALUES (${sqlLiteral(id)}, ${Number(weekday)}, ${sqlLiteral(state)})`
    )
  }
  return { inserted: true, id }
}

export function proposeAssignment({ orgId, roomId, subjectId, startsAt, endsAt }) {
  const id = query(
    `INSERT INTO institutional_shift_assignments (org_id, room_id, clerk_user_id, starts_at, ends_at, state)
     VALUES (${sqlLiteral(orgId)}, ${sqlLiteral(roomId)}, ${sqlLiteral(subjectId)}, ${sqlLiteral(startsAt)}, ${sqlLiteral(endsAt)}, 'proposed')
     RETURNING id`
  )
  return { id, revision: 1 }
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

export function publishAssignment({ orgId, assignmentId, revision }) {
  const next = query(
    `UPDATE institutional_shift_assignments
     SET state = 'published', revision = revision + 1
     WHERE id = ${sqlLiteral(assignmentId)} AND org_id = ${sqlLiteral(orgId)} AND revision = ${Number(revision)}
       AND state IN ('accepted', 'approved', 'proposed')
     RETURNING state || '|' || revision`
  )
  if (!next) {
    const error = new Error('stale revision')
    error.code = 'stale'
    throw error
  }
  const [state, rev] = next.split('|')
  return { state, revision: Number(rev) }
}

export function acceptAssignment({ orgId, assignmentId, revision }) {
  const next = query(
    `UPDATE institutional_shift_assignments
     SET state = 'accepted', revision = revision + 1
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

export function readAssignment(orgId, assignmentId) {
  const row = query(
    `SELECT state || '|' || revision || '|' || ends_at FROM institutional_shift_assignments
     WHERE id = ${sqlLiteral(assignmentId)} AND org_id = ${sqlLiteral(orgId)}`
  )
  if (!row) return null
  const [state, revision, endsAt] = row.split('|')
  return { state, revision: Number(revision), endsAt }
}

export function countSubmissions(orgId, sourceKey) {
  return Number(
    query(
      `SELECT count(*) FROM institutional_availability_submissions
       WHERE org_id = ${sqlLiteral(orgId)} AND source_key = ${sqlLiteral(sourceKey)}`
    ) || '0'
  )
}
