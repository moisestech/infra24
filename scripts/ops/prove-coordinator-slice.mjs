import { execFileSync } from 'child_process'
import { writeFileSync } from 'fs'
import { closeOpsPool } from '../../lib/ops/local-store.mjs'
import { handleOperations } from '../../lib/ops/operations-handler.mjs'

const PG = '/opt/homebrew/opt/postgresql@17/bin'
const DATA = '/tmp/dcc-ops-pg17'
process.env.OPS_DATABASE_URL = 'postgresql://ops_runtime@127.0.0.1:55434/dcc_ops_schema_test'

const org = '10000000-0000-4000-8000-000000000001'
const other = '10000000-0000-4000-8000-000000000009'
const venue = '10000000-0000-4000-8000-000000000002'
const room = '10000000-0000-4000-8000-000000000003'

function psqlAdmin(database, sql) {
  return execFileSync(
    `${PG}/psql`,
    ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-c', sql],
    { encoding: 'utf8' }
  )
}

function check(condition, message) {
  if (!condition) throw new Error(message)
}

async function call(userId, method, body) {
  return handleOperations({ userId, orgKey: 'dminti', method, body })
}

function submissionCount(orgId, sourceKey) {
  const text = psqlAdmin(
    'dcc_ops_schema_test',
    `SELECT count(*) FROM institutional_availability_submissions WHERE org_id = '${orgId}' AND source_key = '${sourceKey}'`
  )
  return Number(text.match(/\n\s*(\d+)\s*\n/)?.[1] || 0)
}

try {
  execFileSync(`${PG}/pg_isready`, ['-h', '127.0.0.1', '-p', '55434'], { stdio: 'ignore' })
} catch {
  try {
    execFileSync(`${PG}/pg_ctl`, ['-D', DATA, '-l', '/tmp/dcc-ops-pg17.log', '-o', '-p 55434 -h 127.0.0.1', 'start'])
  } catch {
    execFileSync(`${PG}/initdb`, ['-D', DATA, '-U', 'postgres', '--auth=trust'])
    execFileSync(`${PG}/pg_ctl`, ['-D', DATA, '-l', '/tmp/dcc-ops-pg17.log', '-o', '-p 55434 -h 127.0.0.1', 'start'])
  }
}

psqlAdmin(
  'postgres',
  `DO $$ BEGIN
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
   END $$;`
)
psqlAdmin('postgres', 'DROP DATABASE IF EXISTS dcc_ops_schema_test')
psqlAdmin('postgres', 'CREATE DATABASE dcc_ops_schema_test')
execFileSync(
  `${PG}/psql`,
  ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', 'dcc_ops_schema_test', '-v', 'ON_ERROR_STOP=1', '-f', new URL('../../supabase/staged/20261208120000_institutional_operations.sql', import.meta.url).pathname],
  { encoding: 'utf8' }
)
for (const file of [
  '20261211130000_ops06b_coverage_and_identity.sql',
  '20261211140000_ops06b_role_and_principal.sql',
  '20261211150000_ops06d_tenant_rls.sql',
  '20261212100000_ops06e_runtime_principal.sql',
]) {
  execFileSync(
    `${PG}/psql`,
    ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', 'dcc_ops_schema_test', '-v', 'ON_ERROR_STOP=1', '-f', new URL(`../../supabase/staged/${file}`, import.meta.url).pathname],
    { encoding: 'utf8' }
  )
}
psqlAdmin(
  'dcc_ops_schema_test',
  `INSERT INTO organizations (id, slug) VALUES ('${org}', 'dminti'), ('${other}', 'other');
   INSERT INTO institutional_venues (id, org_id, name) VALUES ('${venue}', '${org}', 'Synthetic venue');
   INSERT INTO institutional_rooms (id, org_id, venue_id, name, required_staff) VALUES ('${room}', '${org}', '${venue}', 'Gallery', 2);
   INSERT INTO org_memberships (org_id, clerk_user_id, role, is_active) VALUES
     ('${org}', 'coordinator-a', 'coordinator', true),
     ('${org}', 'coordinator-b', 'coordinator', true),
     ('${org}', 'fellow-one', 'resident', true),
     ('${org}', 'fellow-two', 'resident', true),
     ('${org}', 'reviewer-one', 'viewer', true),
     ('${org}', 'legacy-admin', 'org_admin', true),
     ('${org}', 'revoked-one', 'coordinator', false),
     ('${other}', 'outsider', 'coordinator', true);`
)


async function main() {
const saved = (await call('coordinator-a', 'POST', {
  action: 'availability',
  subjectId: 'fellow-one',
  sourceKey: 'synthetic-weekend',
  weekday: 6,
  state: 'confirmed',
}))
check(saved.status === 201 && saved.body.inserted, 'availability was not inserted')
const reloaded = (await call('coordinator-a', 'GET', null))
check(
  reloaded.body.availability.some((row) => row.sourceKey === 'synthetic-weekend'),
  'availability did not persist after reload'
)
check((await submissionCount(org, 'synthetic-weekend')) === 1, 'availability count changed')
const editedAvailability = (await call('coordinator-b', 'POST', {
  action: 'availability',
  subjectId: 'fellow-one',
  sourceKey: 'synthetic-weekend',
  weekday: 6,
  startsAt: '12:00',
  endsAt: '16:00',
  state: 'tentative',
}))
check(editedAvailability.status === 200 && editedAvailability.body.updated === true, 'availability was not updated')
check((await submissionCount(org, 'synthetic-weekend')) === 1, 'availability update duplicated the source key')

const hours = (await call('coordinator-a', 'POST', {
  action: 'operating-day',
  roomId: room,
  serviceDate: '2026-12-12',
  opensAt: '11:00',
  closesAt: '18:00',
}))
check(hours.status === 200, `operating hours failed ${hours.status}`)
const before = (await call('coordinator-a', 'GET', null))
check(before.body.coverage.requiredHours === 14, `required hours ${before.body.coverage.requiredHours}`)
check(before.body.coverage.proposedHours === 0, 'proposed hours were not zero')

const proposed = (await call('coordinator-a', 'POST', {
  action: 'propose',
  roomId: room,
  subjectId: 'fellow-one',
  startsAt: '2026-12-12T16:00:00Z',
  endsAt: '2026-12-12T20:00:00Z',
}))
check(proposed.status === 201, 'propose failed')
const seenByOther = (await call('coordinator-b', 'GET', null))
const row = seenByOther.body.assignments.find((item) => item.id === proposed.body.id)
check(row?.state === 'proposed' && seenByOther.body.coverage.proposedHours === 4, 'second coordinator did not see the proposed coverage change')
const edited = (await call('coordinator-b', 'POST', {
  action: 'edit',
  assignmentId: proposed.body.id,
  revision: row.revision,
  endsAt: '2026-12-12T21:00:00Z',
}))
check(edited.status === 200 && edited.body.revision === 2, 'second coordinator could not edit the assignment')
const stale = (await call('coordinator-a', 'POST', {
  action: 'edit',
  assignmentId: proposed.body.id,
  revision: 1,
  endsAt: '2026-12-12T22:00:00Z',
}))
check(stale.status === 409, 'stale revision was accepted')
const afterEdit = (await call('coordinator-a', 'GET', null))
const editedRow = afterEdit.body.assignments.find((item) => item.id === proposed.body.id)
check(editedRow.endsAt === '2026-12-12T21:00:00Z' && afterEdit.body.coverage.proposedHours === 5, 'edited hours did not persist')
check(
  afterEdit.body.actions.map((item) => item.key).includes('unconfirmed') &&
    afterEdit.body.actions.map((item) => item.key).includes('availability-missing'),
  'actions were not derived from the saved records'
)
const fellowBefore = (await call('fellow-one', 'GET', null))
check(
  !fellowBefore.body.assignments.some((item) => item.id === proposed.body.id),
  'fellow saw an unpublished assignment'
)

const accepted = (await call('coordinator-a', 'POST', {
  action: 'accept',
  assignmentId: proposed.body.id,
  revision: edited.body.revision,
}))
const approved = (await call('coordinator-b', 'POST', {
  action: 'approve',
  assignmentId: proposed.body.id,
  revision: accepted.body.revision,
}))
const published = (await call('coordinator-a', 'POST', {
  action: 'publish',
  assignmentId: proposed.body.id,
  revision: approved.body.revision,
}))
check(published.status === 200 && published.body.state === 'published', 'publish failed')
const fellowAfter = (await call('fellow-one', 'GET', null))
check(
  fellowAfter.body.assignments.some((item) => item.id === proposed.body.id && item.state === 'published'),
  'fellow could not see the published assignment'
)
const ownAvailability = (await call('fellow-one', 'POST', {
  action: 'availability',
  sourceKey: 'fellow-note',
  weekday: 2,
  state: 'tentative',
}))
check(ownAvailability.status === 201, 'fellow could not edit own availability')
const otherAvailability = (await call('fellow-one', 'POST', {
  action: 'availability',
  subjectId: 'fellow-two',
  sourceKey: 'fellow-other',
  weekday: 3,
  state: 'confirmed',
}))
check(otherAvailability.status === 403, 'fellow edited another availability record')
check((await call('fellow-one', 'POST', { action: 'propose', roomId: room, subjectId: 'fellow-one', startsAt: '2026-12-13T16:00:00Z', endsAt: '2026-12-13T18:00:00Z' })).status === 403, 'fellow edited the schedule')
check((await call(null, 'GET', null)).status === 401, 'anonymous read was allowed')
check((await call('revoked-one', 'POST', { action: 'propose', roomId: room, subjectId: 'fellow-one', startsAt: '2026-12-13T16:00:00Z', endsAt: '2026-12-13T18:00:00Z' })).status === 403, 'revoked coordinator wrote')
check((await call('outsider', 'GET', null)).status === 403, 'cross-tenant read was allowed')
check((await handleOperations({ userId: 'coordinator-a', orgKey: 'other', method: 'POST', body: { action: 'closure', startsOn: '2026-12-24', endsOn: '2026-12-26' } })).status === 403, 'cross-tenant write was allowed')
check((await call('reviewer-one', 'POST', { action: 'publish', assignmentId: proposed.body.id, revision: published.body.revision })).status === 403, 'reviewer published')
check((await call('legacy-admin', 'GET', null)).status === 403, 'org_admin read the operations workspace')
check((await call('legacy-admin', 'POST', { action: 'propose', roomId: room, subjectId: 'fellow-one', startsAt: '2026-12-13T16:00:00Z', endsAt: '2026-12-13T18:00:00Z' })).status === 403, 'org_admin wrote the schedule')

const overlap = (await call('coordinator-b', 'POST', {
  action: 'propose',
  roomId: room,
  subjectId: 'fellow-two',
  startsAt: '2026-12-12T18:00:00Z',
  endsAt: '2026-12-12T22:00:00Z',
}))
const overlapAccepted = (await call('coordinator-b', 'POST', {
  action: 'accept',
  assignmentId: overlap.body.id,
  revision: overlap.body.revision,
}))
check(overlapAccepted.status === 200, 'overlap accept failed')
const conflicted = (await call('coordinator-a', 'GET', null))
const firstEnds = conflicted.body.assignments.find((item) => item.id === proposed.body.id).endsAt
check(firstEnds === '2026-12-12T21:00:00Z', 'accepted overlap shortened the saved shift')
check(
  !conflicted.body.conflicts.includes(proposed.body.id) && !conflicted.body.conflicts.includes(overlap.body.id),
  'different fellows were treated as one personal conflict'
)
const personal = (await call('coordinator-a', 'POST', {
  action: 'propose',
  roomId: room,
  subjectId: 'fellow-one',
  startsAt: '2026-12-12T19:00:00Z',
  endsAt: '2026-12-12T22:00:00Z',
}))
const personalAccepted = (await call('coordinator-b', 'POST', {
  action: 'accept',
  assignmentId: personal.body.id,
  revision: personal.body.revision,
}))
check(personalAccepted.status === 200, 'personal overlap accept failed')
const personalView = (await call('coordinator-a', 'GET', null))
check(
  personalView.body.conflicts.includes(proposed.body.id) && personalView.body.conflicts.includes(personal.body.id),
  'same fellow overlap was not flagged'
)
const shorten = (await call('coordinator-a', 'POST', {
  action: 'edit',
  assignmentId: proposed.body.id,
  revision: published.body.revision,
  endsAt: '2026-12-12T20:00:00Z',
}))
check(shorten.status === 409, 'published hours were shortened')
const disposable = (await call('coordinator-a', 'POST', {
  action: 'propose',
  roomId: room,
  subjectId: 'fellow-one',
  startsAt: '2026-12-13T16:00:00Z',
  endsAt: '2026-12-13T18:00:00Z',
}))
const cancelled = (await call('coordinator-b', 'POST', {
  action: 'cancel',
  assignmentId: disposable.body.id,
  revision: disposable.body.revision,
}))
check(cancelled.status === 200 && cancelled.body.state === 'cancelled', 'cancel failed')
const replaced = (await call('coordinator-a', 'POST', {
  action: 'replace',
  assignmentId: overlap.body.id,
  revision: overlapAccepted.body.revision,
  roomId: room,
  subjectId: 'fellow-one',
  startsAt: '2026-12-14T16:00:00Z',
  endsAt: '2026-12-14T20:00:00Z',
}))
check(replaced.status === 201 && replaced.body.state === 'proposed', 'replace failed')
const history = (await call('coordinator-b', 'GET', null))
check(history.body.assignments.find((item) => item.id === overlap.body.id)?.state === 'replaced', 'replaced history missing')
check(history.body.assignments.find((item) => item.id === proposed.body.id)?.endsAt === '2026-12-12T21:00:00Z', 'published hours changed')
check(history.body.members.some((item) => item.clerkUserId === 'coordinator-a' && item.role === 'coordinator'), 'team membership missing')
const registered = (await call('coordinator-a', 'POST', { action: 'register-fellow', label: 'fellow-c' }))
check(registered.status === 201 && registered.body.identityState === 'pending' && !registered.body.clerkUserId, 'pending fellow was not kept separate')
const backup = (await call('coordinator-b', 'POST', {
  action: 'availability',
  subjectId: 'fellow-c',
  sourceKey: 'fellow-c-backup',
  onDate: '2026-12-18',
  state: 'confirmed',
}))
check(backup.status === 201, 'backup availability failed')
const pendingShift = (await call('coordinator-a', 'POST', {
  action: 'propose',
  roomId: room,
  subjectId: 'fellow-c',
  startsAt: '2026-12-18T16:00:00Z',
  endsAt: '2026-12-18T20:00:00Z',
}))
check(pendingShift.status === 201, 'pending fellow assignment failed')
const invented = (await call('coordinator-a', 'POST', {
  action: 'propose',
  roomId: room,
  subjectId: 'user_invented',
  startsAt: '2026-12-18T16:00:00Z',
  endsAt: '2026-12-18T18:00:00Z',
}))
check(invented.status === 400, 'an invented clerk id was accepted')
const counted = (await call('coordinator-a', 'POST', { action: 'attendance', roomId: room, entries: 4 }))
check(counted.status === 201, 'attendance failed')
const corrected = (await call('coordinator-b', 'POST', {
  action: 'attendance',
  roomId: room,
  entries: 1,
  reversesEventId: counted.body.id,
}))
check(corrected.status === 201, 'attendance correction failed')
const checklist = (await call('coordinator-a', 'POST', {
  action: 'checklist',
  roomId: room,
  serviceDate: '2026-12-12',
  kind: 'opening',
}))
check(checklist.status === 200, 'checklist failed')
const incident = (await call('coordinator-a', 'POST', {
  action: 'incident',
  roomId: room,
  summary: 'Synthetic projector fault',
}))
check(incident.status === 201, 'incident failed')
const recordedHours = (await call('coordinator-b', 'POST', {
  action: 'working-hours',
  subjectId: 'fellow-one',
  activity: 'shift',
  startedAt: '2026-12-12T16:00:00Z',
  endedAt: '2026-12-12T20:00:00Z',
}))
check(recordedHours.status === 201, 'working hours failed')

const closure = (await call('coordinator-a', 'POST', { action: 'closure', startsOn: '2026-12-24', endsOn: '2026-12-26' }))
check(closure.status === 201, 'closure failed')
const exception = (await call('coordinator-a', 'POST', {
  action: 'availability',
  subjectId: 'fellow-one',
  sourceKey: 'holiday-exception',
  weekday: 6,
  state: 'confirmed',
  exceptionStartsOn: '2026-12-24',
  exceptionEndsOn: '2026-12-26',
  exceptionState: 'unavailable',
}))
check(exception.status === 201, 'exception failed')
const staff = (await call('coordinator-a', 'POST', { action: 'required-staff', roomId: room, requiredStaff: 3 }))
check(staff.status === 200, 'staffing failed')
const configured = (await call('coordinator-b', 'GET', null))
check(configured.body.coverage.requiredHours === 21, `staffing did not change coverage ${configured.body.coverage.requiredHours}`)
check(configured.body.closures.some((item) => item.startsOn === '2026-12-24' && item.endsOn === '2026-12-26'), 'closure did not persist')
check(
  configured.body.availability.some((item) => item.sourceKey === 'holiday-exception' && item.exceptions.length === 1),
  'exception did not persist'
)

const importFile = {
  provenance: 'local-synthetic.json',
  rows: [
    { sourceKey: 'synthetic-weekend', identity: 'fellow-one', weekday: 6, state: 'confirmed' },
    { sourceKey: 'weekday-mon', identity: 'fellow-one', weekday: 1, startsAt: '11:00', endsAt: '15:00', state: 'confirmed' },
    { sourceKey: 'date-specific', identity: 'fellow-two', onDate: '2026-12-20', state: 'tentative' },
    { sourceKey: 'unknown-hours', identity: 'fellow-one', onDate: '2026-01-03', state: 'unknown' },
    { sourceKey: 'loose', identity: 'not-a-member', weekday: 4, state: 'confirmed' },
    { sourceKey: 'weekday-mon', identity: 'fellow-one', weekday: 1, state: 'confirmed' },
  ],
}
writeFileSync('/tmp/dcc-ops-import.json', JSON.stringify(importFile))
const localFile = JSON.parse(execFileSync('cat', ['/tmp/dcc-ops-import.json'], { encoding: 'utf8' }))
const beforeImport = (await submissionCount(org, 'weekday-mon'))
const remote = (await call('coordinator-a', 'POST', {
  action: 'import-confirm',
  confirm: true,
  url: 'https://example.invalid/register',
  rows: [],
}))
check(remote.status === 400, 'remote import was accepted')
const preview = (await call('coordinator-a', 'POST', { action: 'import-preview', ...localFile }))
check(preview.status === 200 && preview.body.written === 0, 'preview wrote rows')
check((await submissionCount(org, 'weekday-mon')) === beforeImport, 'preview changed the database')
check(preview.body.provenance === 'local-synthetic.json', 'provenance missing')
check(preview.body.unresolved.includes('loose'), 'unresolved identity missing')
check(preview.body.duplicate.includes('synthetic-weekend') && preview.body.duplicate.includes('weekday-mon'), 'duplicates missing')
const unconfirmed = (await call('coordinator-a', 'POST', { action: 'import-confirm', ...localFile }))
check(unconfirmed.status === 400, 'import wrote without confirmation')
const confirmed = (await call('coordinator-b', 'POST', { action: 'import-confirm', confirm: true, ...localFile }))
check(confirmed.status === 200 && confirmed.body.written === 3, `import wrote ${confirmed.body?.written}`)
const again = (await call('coordinator-a', 'POST', { action: 'import-confirm', confirm: true, ...localFile }))
check(again.status === 200 && again.body.written === 0, 'second import duplicated rows')
check((await submissionCount(org, 'weekday-mon')) === 1, 'source key was duplicated')
const imported = (await call('coordinator-a', 'GET', null))
const monday = imported.body.availability.find((item) => item.sourceKey === 'weekday-mon')
const specific = imported.body.availability.find((item) => item.sourceKey === 'date-specific')
const unknown = imported.body.availability.find((item) => item.sourceKey === 'unknown-hours')
check(monday?.rules[0]?.startsAt?.slice(0, 5) === '11:00' && monday.rules[0].endsAt.slice(0, 5) === '15:00', 'partial shift was not saved')
check(specific?.rules[0]?.onDate === '2026-12-20' && specific.rules[0].state === 'tentative', 'specific date was not saved')
check(unknown?.rules[0]?.state === 'unknown', 'unknown hours were changed')

function expectRoleDenied(roleName) {
  let detail = ''
  try {
    execFileSync(
      `${PG}/psql`,
      ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', 'dcc_ops_schema_test', '-v', 'ON_ERROR_STOP=1', '-c',
        `BEGIN; SET LOCAL ROLE ${roleName}; INSERT INTO institutional_shift_assignments (org_id, room_id, clerk_user_id, starts_at, ends_at, state) VALUES ('${org}', '${room}', 'fellow-one', '2026-12-13T16:00:00Z', '2026-12-13T18:00:00Z', 'proposed'); COMMIT;`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    )
  } catch (error) {
    detail = `${error.stderr || ''}\n${error.message || ''}`
  }
  check(/permission denied|insufficient_privilege/i.test(detail), `${roleName} direct insert was allowed ${detail}`)
}
expectRoleDenied('anon')
expectRoleDenied('authenticated')
const principal = psqlAdmin(
  'dcc_ops_schema_test',
  `SELECT rolsuper::text || '|' || rolbypassrls::text || '|' || rolcanlogin::text FROM pg_roles WHERE rolname = 'ops_app'`
)
check(principal.includes('false|false|false'), `ops_app privileges ${principal}`)
function expectOpsDenied(sql, label) {
  let detail = ''
  try {
    execFileSync(
      `${PG}/psql`,
      ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', 'dcc_ops_schema_test', '-v', 'ON_ERROR_STOP=1', '-c', `BEGIN; SET LOCAL ROLE ops_app; ${sql}; COMMIT;`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    )
  } catch (error) {
    detail = `${error.stderr || ''}\n${error.message || ''}`
  }
  check(/permission denied|insufficient_privilege/i.test(detail), `${label} ${detail}`)
}
expectOpsDenied(`INSERT INTO organizations (id, slug) VALUES ('20000000-0000-4000-8000-000000000001', 'blocked')`, 'ops_app inserted an organization')
const visible = psqlAdmin(
  'dcc_ops_schema_test',
  `BEGIN; SET LOCAL ROLE ops_app; SELECT count(*) FROM organizations; ROLLBACK;`
)
check(Number(visible.match(/\d+/)?.[0] || 0) >= 1, 'ops_app could not read organizations')

const submittedHours = await call('fellow-one', 'POST', {
  action: 'working-hours',
  subjectId: 'fellow-one',
  activity: 'opening',
  startedAt: '2026-12-12T16:00:00Z',
  endedAt: '2026-12-12T20:00:00Z',
})
check(submittedHours.status === 201, `fellow hours were not recorded ${submittedHours.status}`)
const foreignHours = await call('fellow-one', 'POST', {
  action: 'working-hours',
  subjectId: 'fellow-two',
  activity: 'shift',
  startedAt: '2026-12-12T16:00:00Z',
  endedAt: '2026-12-12T18:00:00Z',
})
check(foreignHours.status === 403, 'fellow recorded another person')
const pendingHours = await call('fellow-one', 'POST', {
  action: 'working-hours',
  subjectId: 'fellow-one',
  activity: 'break',
  startedAt: '2026-12-12T20:00:00Z',
  endedAt: '2026-12-12T21:00:00Z',
})
check(pendingHours.status === 201, 'pending hours were not recorded')
const approvedHours = await call('coordinator-a', 'POST', {
  action: 'approve-hours',
  hoursId: submittedHours.body.id,
})
check(approvedHours.status === 200 && approvedHours.body.reviewState === 'approved', 'hours were not approved')
const exportedHours = await call('coordinator-a', 'POST', {
  action: 'export-hours',
  startsOn: '2026-12-01',
  endsOn: '2026-12-31',
})
check(exportedHours.status === 200 && exportedHours.body.source === 'approved-working-hours', 'hours export was not approved hours')
check(exportedHours.body.report.length === 1 && exportedHours.body.report[0].hours === 4, `approved hours export ${JSON.stringify(exportedHours.body.report)}`)
const reviewerExport = await call('reviewer-one', 'POST', { action: 'export-hours', startsOn: '2026-12-01', endsOn: '2026-12-31' })
check(reviewerExport.status === 403, 'reviewer exported hours')

console.log(JSON.stringify({
  availabilityPersisted: true,
  assignmentId: proposed.body.id,
  editedRevision: edited.body.revision,
  staleRejected: true,
  published: published.body.state,
  fellowLimited: true,
  crossTenantDenied: true,
  directApiDenied: true,
  importWritten: confirmed.body.written,
  secondImportWritten: again.body.written,
  requiredHours: configured.body.coverage.requiredHours,
  differentPeopleConflicts: conflicted.body.conflicts.length,
  personalConflicts: personalView.body.conflicts.length,
  approvedHours: exportedHours.body.report[0].hours,
}))

}

await main()
await closeOpsPool()
