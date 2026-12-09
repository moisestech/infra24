import { execFileSync } from 'child_process'
import {
  acceptAssignment,
  countSubmissions,
  createAvailability,
  editAssignment,
  membership,
  proposeAssignment,
  publishAssignment,
  readAssignment,
} from '../../lib/ops/local-store.mjs'

const PG = '/opt/homebrew/opt/postgresql@17/bin'
const DATA = '/tmp/dcc-ops-pg17'
process.env.OPS_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55434/dcc_ops_schema_test'

function psqlAdmin(database, sql) {
  return execFileSync(
    `${PG}/psql`,
    ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-c', sql],
    { encoding: 'utf8' }
  )
}

try {
  execFileSync(`${PG}/pg_isready`, ['-h', '127.0.0.1', '-p', '55434'], { stdio: 'ignore' })
} catch {
  try {
    execFileSync(`${PG}/pg_ctl`, ['-D', DATA, '-l', '/tmp/dcc-ops-pg17.log', '-o', '-p 55434 -h 127.0.0.1', 'start'])
  } catch {
    execFileSync(`${PG}/initdb`, ['-D', DATA, '-U', 'postgres', '--auth=trust'])
    execFileSync(`${PG}/pg_ctl`, ['-D', DATA, '-l', '/tmp/dcc-ops-pg17.log', '-o', '-p 55434 -h 127.0.0.1', 'start'])
    psqlAdmin('postgres', "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;")
  }
}
psqlAdmin('postgres', 'DROP DATABASE IF EXISTS dcc_ops_schema_test')
psqlAdmin('postgres', 'CREATE DATABASE dcc_ops_schema_test')
execFileSync(
  `${PG}/psql`,
  ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', 'dcc_ops_schema_test', '-v', 'ON_ERROR_STOP=1', '-f', new URL('../../supabase/staged/20261208120000_institutional_operations.sql', import.meta.url).pathname],
  { encoding: 'utf8' }
)

const org = '10000000-0000-4000-8000-000000000001'
const other = '10000000-0000-4000-8000-000000000009'
const venue = '10000000-0000-4000-8000-000000000002'
const room = '10000000-0000-4000-8000-000000000003'
psqlAdmin(
  'dcc_ops_schema_test',
  `INSERT INTO organizations (id, slug) VALUES ('${org}', 'dminti'), ('${other}', 'other');
   INSERT INTO institutional_venues (id, org_id, name) VALUES ('${venue}', '${org}', 'Synthetic venue');
   INSERT INTO institutional_rooms (id, org_id, venue_id, name, required_staff) VALUES ('${room}', '${org}', '${venue}', 'Gallery', 2);
   INSERT INTO org_memberships (org_id, clerk_user_id, role, is_active) VALUES
     ('${org}', 'coordinator-a', 'org_admin', true),
     ('${org}', 'coordinator-b', 'org_admin', true),
     ('${org}', 'fellow-one', 'resident', true),
     ('${org}', 'reviewer-one', 'viewer', true),
     ('${org}', 'revoked-one', 'org_admin', false),
     ('${other}', 'outsider', 'org_admin', true);`
)

const created = createAvailability({
  orgId: org,
  actorId: 'coordinator-a',
  subjectId: 'fellow-one',
  sourceKey: 'synthetic-weekend',
  weekday: 6,
  state: 'confirmed',
})
if (!created.inserted) throw new Error('availability was not inserted')
const reloaded = countSubmissions(org, 'synthetic-weekend')
if (reloaded !== 1) throw new Error('availability did not persist')

const proposed = proposeAssignment({
  orgId: org,
  roomId: room,
  subjectId: 'fellow-one',
  startsAt: '2026-12-12T16:00:00Z',
  endsAt: '2026-12-12T20:00:00Z',
})
const seenByOther = readAssignment(org, proposed.id)
if (seenByOther.state !== 'proposed') throw new Error('second coordinator cannot read the assignment')
const edited = editAssignment({
  orgId: org,
  assignmentId: proposed.id,
  revision: seenByOther.revision,
  endsAt: '2026-12-12T21:00:00Z',
})
let staleRejected = false
try {
  editAssignment({ orgId: org, assignmentId: proposed.id, revision: 1, endsAt: '2026-12-12T22:00:00Z' })
} catch (error) {
  staleRejected = error.code === 'stale'
}
if (!staleRejected) throw new Error('stale revision was accepted')
const accepted = acceptAssignment({ orgId: org, assignmentId: proposed.id, revision: edited.revision })
const published = publishAssignment({ orgId: org, assignmentId: proposed.id, revision: accepted.revision })
if (published.state !== 'published') throw new Error('publish failed')
const again = createAvailability({
  orgId: org,
  actorId: 'coordinator-b',
  subjectId: 'fellow-one',
  sourceKey: 'synthetic-weekend',
  weekday: 6,
  state: 'confirmed',
})
if (again.inserted || countSubmissions(org, 'synthetic-weekend') !== 1) throw new Error('import duplicated a row')
const coordinatorB = membership(org, 'coordinator-b')
const fellow = membership(org, 'fellow-one')
const revoked = membership(org, 'revoked-one')
const outsider = membership(org, 'outsider')
if (!coordinatorB?.active || fellow?.role !== 'resident' || revoked?.active || outsider) {
  throw new Error('membership isolation failed')
}

console.log(JSON.stringify({
  availabilityPersisted: reloaded,
  assignmentId: proposed.id,
  editedRevision: edited.revision,
  staleRejected,
  published: published.state,
  duplicateIgnored: true,
}))
