import { createHash } from 'crypto'
import { execFileSync } from 'child_process'
import { readFileSync } from 'fs'

const PG = '/opt/homebrew/opt/postgresql@17/bin'
const DATA = '/tmp/dcc-ops-pg17'
const securityRoot = '/Users/moisessanabria/Documents/website/infra24-security/supabase/staged'
const expectedHashes = {
  '20261202160000_legacy_seven_table_containment.sql': '24be04a967899a760b9156aaf740e44c97b53e66d522458616a4e8446cb8f30f',
  '20261202170000_announcement_and_claim_containment.sql': '32965d1c4a543c9b410654a2679819e063425696f827cb9dc7166ef0f0377a48',
}

function check(condition, message) {
  if (!condition) throw new Error(message)
}

function psql(database, args) {
  return execFileSync(`${PG}/psql`, ['-h', '127.0.0.1', '-p', '55434', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', ...args], {
    encoding: 'utf8',
  })
}

function sql(database, statement) {
  return psql(database, ['-c', statement])
}

function file(database, path) {
  return psql(database, ['-f', path])
}

function fails(database, statement) {
  try {
    sql(database, statement)
    return ''
  } catch (error) {
    return `${error.stderr || ''}\n${error.message || ''}`
  }
}

function runtime(database, statement) {
  return execFileSync(`${PG}/psql`, ['-h', '127.0.0.1', '-p', '55434', '-U', 'ops_runtime', '-d', database, '-v', 'ON_ERROR_STOP=1', '-c', statement], {
    encoding: 'utf8',
  })
}

function runtimeFails(database, statement) {
  try {
    runtime(database, statement)
    return ''
  } catch (error) {
    return `${error.stderr || ''}\n${error.message || ''}`
  }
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

sql(
  'postgres',
  `DO $$ BEGIN
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
   END $$;`
)

const hashes = {}
for (const [name, expected] of Object.entries(expectedHashes)) {
  const digest = createHash('sha256').update(readFileSync(`${securityRoot}/${name}`)).digest('hex')
  check(digest === expected, `frozen hash mismatch for ${name}`)
  hashes[name] = digest
}

function recreate(name) {
  sql('postgres', `DROP DATABASE IF EXISTS ${name}`)
  sql('postgres', `CREATE DATABASE ${name}`)
}

function inventory(database) {
  const tables = sql(
    database,
    `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname LIKE 'institutional\\_%' AND c.relkind = 'r'`
  )
  const forced = sql(
    database,
    `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname LIKE 'institutional\\_%' AND c.relkind = 'r' AND c.relrowsecurity AND c.relforcerowsecurity`
  )
  const enabled = sql(
    database,
    `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname LIKE 'institutional\\_%' AND c.relkind = 'r' AND c.relrowsecurity`
  )
  const policies = sql(
    database,
    `SELECT count(*) FROM pg_policy pol JOIN pg_class c ON c.oid = pol.polrelid
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname LIKE 'institutional\\_%'`
  )
  const history = sql(database, `SELECT to_regclass('supabase_migrations.schema_migrations') IS NULL`)
  const number = (text) => Number(text.match(/\d+/)?.[0] || 0)
  return {
    institutionalTables: number(tables),
    rlsEnabled: number(enabled),
    rlsForced: number(forced),
    policies: number(policies),
    migrationHistoryAbsent: /t/.test(history),
  }
}

recreate('dcc_ops_fresh')
for (const name of [
  'supabase/staged/20261208120000_institutional_operations.sql',
  'supabase/staged/20261211130000_ops06b_coverage_and_identity.sql',
  'supabase/staged/20261211140000_ops06b_role_and_principal.sql',
  'supabase/staged/20261211150000_ops06d_tenant_rls.sql',
  'supabase/staged/20261212100000_ops06e_runtime_principal.sql',
]) {
  file('dcc_ops_fresh', new URL(`../../${name}`, import.meta.url).pathname)
}
const fresh = inventory('dcc_ops_fresh')
check(fresh.institutionalTables === 17, `fresh table count ${fresh.institutionalTables}`)
check(fresh.rlsForced === 17, `fresh forced count ${fresh.rlsForced}`)
check(fresh.policies >= 17, `fresh policy count ${fresh.policies}`)
check(fresh.migrationHistoryAbsent, 'fresh database recorded a migration history')

const orgA = '10000000-0000-4000-8000-000000000001'
const orgB = '10000000-0000-4000-8000-000000000009'
const venueA = '10000000-0000-4000-8000-000000000002'
const venueB = '10000000-0000-4000-8000-000000000012'
const roomA = '10000000-0000-4000-8000-000000000003'
const roomB = '10000000-0000-4000-8000-000000000013'
sql(
  'dcc_ops_fresh',
  `INSERT INTO organizations (id, slug) VALUES ('${orgA}', 'tenant-a'), ('${orgB}', 'tenant-b');
   INSERT INTO institutional_venues (id, org_id, name) VALUES ('${venueA}', '${orgA}', 'Venue A'), ('${venueB}', '${orgB}', 'Venue B');
   INSERT INTO institutional_rooms (id, org_id, venue_id, name) VALUES
     ('${roomA}', '${orgA}', '${venueA}', 'Room A'),
     ('${roomB}', '${orgB}', '${venueB}', 'Room B');
   INSERT INTO org_memberships (org_id, clerk_user_id, role, is_active) VALUES
     ('${orgA}', 'coordinator-a', 'coordinator', true),
     ('${orgA}', 'coordinator-b', 'coordinator', true),
     ('${orgA}', 'fellow-one', 'resident', true),
     ('${orgA}', 'reviewer-one', 'viewer', true),
     ('${orgB}', 'coordinator-c', 'coordinator', true);`
)
const visibleA = runtime(
  'dcc_ops_fresh',
  `BEGIN;
   SET LOCAL ROLE ops_app;
   SELECT session_user;
   SELECT set_config('ops.org_id', '${orgA}', true);
   SELECT count(*) FROM institutional_rooms;
   COMMIT;`
)
check(visibleA.includes('ops_runtime'), `session user was not ops_runtime\n${visibleA}`)
check(visibleA.match(/\n\s*1\s*\n/), `tenant A room count was not 1\n${visibleA}`)
const reused = runtime(
  'dcc_ops_fresh',
  `BEGIN;
   SET LOCAL ROLE ops_app;
   SELECT set_config('ops.org_id', '${orgA}', true);
   SELECT count(*) FROM institutional_rooms;
   COMMIT;
   BEGIN;
   SET LOCAL ROLE ops_app;
   SELECT current_setting('ops.org_id', true);
   SELECT count(*) FROM institutional_rooms;
   COMMIT;`
)
check(/\n\s*1\s*\n[\s\S]*\n\s*0\s*\n/.test(reused), `reused connection kept the previous tenant\n${reused}`)
const visibleB = runtime(
  'dcc_ops_fresh',
  `BEGIN;
   SET LOCAL ROLE ops_app;
   SELECT set_config('ops.org_id', '${orgB}', true);
   SELECT count(*) FROM institutional_rooms;
   COMMIT;`
)
check(visibleB.match(/\n\s*1\s*\n/), `tenant B room count was not 1\n${visibleB}`)
const forged = runtimeFails(
  'dcc_ops_fresh',
  `BEGIN;
   SET LOCAL ROLE ops_app;
   SELECT set_config('ops.org_id', '${orgA}', true);
   INSERT INTO institutional_rooms (org_id, venue_id, name) VALUES ('${orgB}', '${venueB}', 'forged');
   COMMIT;`
)
check(/row-level security|permission denied|cross-tenant/i.test(forged), `forged organization insert was allowed ${forged}`)
const crossed = runtimeFails(
  'dcc_ops_fresh',
  `BEGIN;
   SET LOCAL ROLE ops_app;
   SELECT set_config('ops.org_id', '${orgA}', true);
   INSERT INTO institutional_shift_assignments (org_id, room_id, starts_at, ends_at, state)
   VALUES ('${orgA}', '${roomB}', '2026-12-11T16:00:00Z', '2026-12-11T20:00:00Z', 'proposed');
   COMMIT;`
)
check(/cross-tenant/i.test(crossed), `cross-tenant room reference was allowed ${crossed}`)
const sameOrg = runtime(
  'dcc_ops_fresh',
  `BEGIN;
   SET LOCAL ROLE ops_app;
   SELECT set_config('ops.org_id', '${orgA}', true);
   INSERT INTO institutional_shift_assignments (org_id, room_id, starts_at, ends_at, state)
   VALUES ('${orgA}', '${roomA}', '2026-12-11T16:00:00Z', '2026-12-11T20:00:00Z', 'proposed');
   COMMIT;`
)
check(/INSERT 0 1/.test(sameOrg), `same-tenant assignment was rejected ${sameOrg}`)

recreate('dcc_ops_hosted_shape')
file('dcc_ops_hosted_shape', new URL('./hosted-shape.sql', import.meta.url).pathname)
const before = inventory('dcc_ops_hosted_shape')
check(before.institutionalTables === 14, `hosted-shaped table count ${before.institutionalTables}`)
check(before.rlsEnabled === 14, `hosted-shaped RLS count ${before.rlsEnabled}`)
check(before.rlsForced === 0, `hosted-shaped force count ${before.rlsForced}`)
check(before.policies === 0, `hosted-shaped policy count ${before.policies}`)
const anonDenied = fails('dcc_ops_hosted_shape', `BEGIN; SET LOCAL ROLE anon; SELECT count(*) FROM institutional_rooms; COMMIT;`)
check(/permission denied/i.test(anonDenied), `anonymous select was allowed ${anonDenied}`)
sql(
  'dcc_ops_hosted_shape',
  `INSERT INTO organizations (id, slug) VALUES ('${orgA}', 'tenant-a');
   INSERT INTO org_memberships (org_id, clerk_user_id, role, is_active)
   VALUES ('${orgA}', 'legacy-admin', 'super_admin', true);`
)
for (const name of [
  'supabase/staged/20261211130000_ops06b_coverage_and_identity.sql',
  'supabase/staged/20261211140000_ops06b_role_and_principal.sql',
  'supabase/staged/20261211150000_ops06d_tenant_rls.sql',
]) {
  file('dcc_ops_hosted_shape', new URL(`../../${name}`, import.meta.url).pathname)
}
const after = inventory('dcc_ops_hosted_shape')
const labels = sql(
  'dcc_ops_hosted_shape',
  `SELECT string_agg(enumlabel, ',' ORDER BY enumsortorder)
   FROM pg_enum
   WHERE enumtypid = (SELECT atttypid FROM pg_attribute WHERE attrelid = 'public.org_memberships'::regclass AND attname = 'role')`
)
const preserved = sql(
  'dcc_ops_hosted_shape',
  `SELECT role::text FROM org_memberships WHERE clerk_user_id = 'legacy-admin'`
)
check(after.institutionalTables === 17, `additive table count ${after.institutionalTables}`)
check(after.rlsForced === 17, `additive forced count ${after.rlsForced}`)
check(after.policies >= 17, `additive policy count ${after.policies}`)
check(after.migrationHistoryAbsent, 'additive candidate repaired migration history')
check(labels.includes('coordinator') && labels.includes('super_admin'), `enum labels ${labels}`)
check(preserved.includes('super_admin'), `existing membership changed ${preserved}`)

console.log(JSON.stringify({
  frozenHashesMatch: true,
  fresh,
  hostedShapeBefore: before,
  hostedShapeAfter: after,
  coordinatorLabelAdded: labels.includes('coordinator'),
  existingMembershipPreserved: preserved.includes('super_admin'),
  tenantReuseCleared: true,
  forgedOrganizationDenied: true,
  crossTenantRoomDenied: true,
}))
