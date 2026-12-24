# OPS-08 hosted evidence

This note records the hosted operations work that followed the local OPS-08 review. It does not contain passwords, connection URLs, dump passphrases, cookies, or recovery scripts. Those stay outside git. Clerk production, DNS, coordinator memberships, merge, and deploy remain closed.

## Branch and project

- Review worktree: `/Users/moisessanabria/Documents/website/infra24-release-ops-08`
- Branch: `release/ops-08-client-reports-20261218`
- Pull request: https://github.com/moisestech/infra24/pull/109
- Commit at the start of this evidence: `438ac6cade0ae28e1a9956e6343b7a7c7d0708c7`
- Hosted project: `gpprdwgyllgintrxekzg`
- Session pooler host: `aws-1-us-east-2.pooler.supabase.com`
- Direct host: `db.gpprdwgyllgintrxekzg.supabase.co`

Historical notes in `docs/security/ops-05-identity-cutover.md`, `docs/security/ops-06e-acceptance-report.md`, and `docs/security/ops-08-release-checklist.md` still describe the earlier local-only state. This file is the later hosted record.

## Approvals already given

1. Read-only hosted preflight.
2. Encrypted backup, disposable restore, and local rehearsal of the four staged SQL files.
3. Hosted apply of those four files.
4. Hosted apply with the two `ALTER ROLE ops_app NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;` lines skipped, because hosted `postgres` is not a superuser.
5. Create hosted `ops_runtime` and set production `OPS_DATABASE_URL`.

Not approved: Clerk production, DNS changes, coordinator memberships, merge, or deploy.

## Backup and restore

- Encrypted dump: `~/.local/share/dcc-03s-recovery/gpprdwgyllgintrxekzg-20261219T014452Z.dump.gpg`
- Dump size: 76983 bytes
- Dump SHA-256: `80c89d72a2b4341cbad612c384359949837a3eecd773c6b38fce7d6442118477`
- Disposable restore target: `dcc_ops08_restore` on `127.0.0.1:55435`
- Local rehearsal of the four staged files passed before the hosted apply.
- Recovery scripts and the dump passphrase stay outside git.

## Hosted SQL

The base fixture `supabase/staged/20261208120000_institutional_operations.sql` was not replayed. Migration history was not repaired. `supabase/staged/20261212100000_ops06e_runtime_principal.sql` was not applied as a hosted password file.

Apply order:

1. `supabase/staged/20261211130000_ops06b_coverage_and_identity.sql`
   - SHA-256 `0e8c8a83902c9c4de21a12900bdc0558085dcc7dc255d14aeeaee37992514ec5`
2. `supabase/staged/20261211140000_ops06b_role_and_principal.sql`
   - SHA-256 `dc070e3ba538f10e13c1c655f7bc49de046944cbe633c396036c0f7787831744`
   - Hosted apply used a copy with the `ALTER ROLE` line removed.
3. `supabase/staged/20261211150000_ops06d_tenant_rls.sql`
   - SHA-256 `fb732c7988a087a5477a6c84a9ba2faea5ec22b5f2fba1510f861ff9b3ae902d`
   - Hosted apply used a copy with the `ALTER ROLE` line removed.
4. `supabase/staged/20261218120000_ops08_client_reports.sql`
   - SHA-256 `8618b98d679376fe5aea228b54bdd8b9d31b67a73f118d988c4c5644ec189f51`

The first hosted file-2 attempt failed on `ALTER ROLE` and rolled back. The later apply skipped those two lines, then verified `ops_app` directly.

## Post-apply assertions

Measured again on 18 December 2026 after the runtime login was created:

- 19 `institutional_*` tables
- 19 with row security enabled
- 19 with row security forced
- 19 tenant policies
- Enum `role_type` contains `coordinator`
- Migration history still has 8 rows, latest `20261125205617`
- `ops_app` is `NOLOGIN`, `NOINHERIT`, not a superuser, and without `BYPASSRLS`, `CREATEDB`, or `CREATEROLE`
- `anon` and `authenticated` cannot `SELECT` `institutional_report_grants`
- `ops_app` can `SELECT` that table
- One membership row remains: active `super_admin` on `bakehouse`
- No coordinator memberships were written

## Runtime principal

Hosted `ops_runtime` was created outside git:

- `LOGIN`
- `NOINHERIT`
- not a superuser
- no `BYPASSRLS`, `CREATEDB`, or `CREATEROLE`
- granted `ops_app`
- password stored only in the recovery directory

The application username on the session pooler is `ops_runtime.gpprdwgyllgintrxekzg`. `lib/ops/local-store.mjs` still rejects the username `postgres`, refuses preview, and accepts the hosted hosts only when `VERCEL_ENV=production`. Each transaction asserts `session_user` is `ops_runtime` and `current_user` is `ops_app`.

A session-pooler login as `ops_runtime` succeeded with TLS 1.3 when the official Supabase CA was supplied. Inside a transaction, `SET LOCAL ROLE ops_app` made `current_user` `ops_app`. After commit, `current_user` returned to `ops_runtime`. `ops_runtime` is a member of `ops_app` and does not inherit it. As `ops_app`, 19 institutional tables were visible.

## Production environment

- Vercel project: `infra24` in `moises-sanabrias-projects`
- `OPS_DATABASE_URL` is a Production Secret
- Preview has no `OPS_DATABASE_URL`
- Development has no `OPS_DATABASE_URL`
- The Secret value was not pulled back and is not recorded here

## TLS

The session pooler and the direct host present `Supabase Root 2021 CA`. System and Node trust stores do not include that CA.

- Official CA file SHA-256: `700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7`
- Official CA certificate SHA-256 fingerprint: `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`
- OpenSSL verification of the pooler with that CA returned `Verify return code: 0 (ok)`
- The earlier app helper `{ rejectUnauthorized: true }` without the CA failed with `self-signed certificate in certificate chain`
- Certificate checks were not turned off
- Hosted mode now loads `lib/ops/certs/prod-ca-2021.crt`, pins the file SHA-256 above, and keeps `rejectUnauthorized: true`
- A later login using that app helper succeeded over TLS 1.3 as `ops_runtime`, switched to `ops_app` inside the transaction, and returned to `ops_runtime` after commit
- The helper without the CA still failed with `self-signed certificate in certificate chain`

## Remaining gates

1. Create the Clerk production instance, confirm DNS, and write coordinator memberships. Separate approval.
2. Verify production operations and report access on the Clerk 4 baseline already merged to `main`. Separate approval.
3. Production remains NO-GO.
