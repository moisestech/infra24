# OPS-08 client reporting — local checklist

Local review only. Production is NO-GO until the owner approves the audience, the records, token issuance, and deployment. The later hosted record is `docs/security/ops-08-hosted-evidence.md`. This checklist still does not merge, change DNS, or import real people.

## 08A audit

Recorded before the reporting code, against the operations candidate that was already running.

- Repository worktree: `/Users/moisessanabria/Documents/website/infra24-ops-pilot`
- Branch base: `local/ops-06e-pilot` at `ec5cf8133e788b84a5783c0144b0b8c9d7fa7e21`
- Implementation branch: `local/ops-08-client-reports`
- App: Next.js 14.2.25, Clerk `@clerk/nextjs` 7.10.10, dev server `http://localhost:3012`
- `OPS_DATABASE_URL` gate in `lib/ops/local-store.mjs`: outside production the only accepted URL is `postgresql://ops_runtime@127.0.0.1:55434/dcc_ops_schema_test`. The username `postgres` is rejected. Preview is refused. The hosted hosts `aws-1-us-east-2.pooler.supabase.com` and `db.gpprdwgyllgintrxekzg.supabase.co` are recognized only when `VERCEL_ENV=production`.
- Disposable database target for local proof: `dcc_ops_schema_test` on `127.0.0.1:55434` as `ops_runtime`. Hosted SQL is not applied.
- `vercel.json` `ignoreCommand` exits 0 only for `local/dminti-ops-consolidation`. On Vercel, exit 0 skips the build and exit 1 proceeds, so a push of this branch would build. Do not push.
- DMINTI hostname remains `dminti.infra24.com`. DNS and TLS stay the approval item in `docs/security/ops-05-identity-cutover.md`. No DNS change was made.
- `/o/{slug}/operations` and `/api/organizations/{org}/operations` stay signed-in in `lib/auth/public-routes.ts`. The client report lives under `/reports` and does not call those endpoints.

## Release gates still closed

1. Owner approves the limited audience, the records included, and token issuance.
2. Hosted SQL, `ops_app`, and `ops_runtime` are recorded in `docs/security/ops-08-hosted-evidence.md`. Hosted TLS still needs the pinned Supabase CA before production operations can connect. Certificate checks stay on.
3. DNS for `dminti.infra24.com` is confirmed. Do not edit it from this branch.
4. Clerk production, coordinator memberships, merge, and deploy remain separate approvals.
5. Free disk is large enough for an operations production build. The build stays BLOCKED while free space is near or below the previous 3.3 GiB webpack cache.

## Evidence

The local proofs below remain the review-branch record. Hosted backup, SQL apply, `ops_runtime`, and the production Secret are recorded later in `docs/security/ops-08-hosted-evidence.md`.

- Review branch: `release/ops-08-client-reports-20261218`
- Review base: `release/ops-runtime-20261216` at `8a546d664baf5aec26bf15c2eb524ce2fc90f5eb`
- Original implementation branch: `local/ops-08-client-reports` at `16dc635d1a1db50841ee8aea44be8346693076b5`
- Implementation SHA on the review branch: `1f09fe2e88be5ebd88527d5c591df1685f98b2dc`
- This checklist commit is recorded after the proofs below.
- Disposable database: `postgresql://ops_runtime@127.0.0.1:55434/dcc_ops_schema_test`
- Staged SQL applied only to that database: `supabase/staged/20261218120000_ops08_client_reports.sql`
- The previous cluster directory `/tmp/dcc-ops-pg17` was absent, so the disposable cluster was recreated with `scripts/ops/prove-coordinator-slice.mjs` before the OPS-08 SQL. Synthetic Clerk memberships for the two development accounts were restored on `dminti` after that rebuild.
- Free disk at evidence time: about 5.3 GiB. The operations production build was not run and stays BLOCKED.
- Production: NO-GO

### Files

- `lib/ops/schedule-core.mjs`
- `lib/ops/local-store.mjs`
- `lib/ops/operations-handler.mjs`
- `lib/ops/client-report.mjs`
- `lib/ops/report-access.mjs`
- `lib/ops/report-session.mjs`
- `components/ops/ClientReport.tsx`
- `components/ops/OperationsWorkspace.tsx`
- `app/reports/layout.tsx`
- `app/reports/page.tsx`
- `app/reports/view/page.tsx`
- `app/reports/view/export/route.ts`
- `app/reports/access/[token]/route.ts`
- `lib/auth/public-routes.ts`
- `middleware.ts`
- `.gitignore` (`reports/` had ignored `app/reports`)
- `docs/security/ops-import-template.md`
- `docs/security/ops-08-release-checklist.md`
- `supabase/staged/20261218120000_ops08_client_reports.sql`
- `__tests__/lib/ops-client-report.test.ts`
- `__tests__/lib/public-routes.test.ts`

Left uncommitted: `app/api/organizations/[orgId]/operations/route.ts`, `docs/security/ops-06e-acceptance-report.md`, `scripts/ops/today-preview.html`.

### Results

- Review-branch rerun of `npx jest __tests__/lib/ops-client-report.test.ts __tests__/lib/ops-access.test.ts __tests__/lib/public-routes.test.ts __tests__/lib/ops-schedule.test.ts --watchman=false --no-coverage`: 4 suites, 23 tests, PASS
- Review-branch `scripts/ops/prove-coordinator-slice.mjs`: PASS. Import written 3, second import written 0, cross-tenant denied, direct API denied.
- OPS-08 staged SQL applied only to disposable `dcc_ops_schema_test`. Report tables have row security forced. `anon` `SELECT` on `institutional_report_grants` was denied.
- Earlier local OPS-08 checks on `local/ops-08-client-reports`:
- Repeated source keys: preview wrote 0; second confirm wrote 0. PASS
- Interim tally replaced by the final tally of 3. PASS
- Missing Gallery count stayed null and rendered as Unknown. PASS
- Historical Gallery stayed beside Digital Room. PASS
- Unknown room Vault was an exception and was not inserted. PASS
- Fellow issue-report-link returned 403. PASS
- Expired link decision `expired`; browser page showed no private rows. PASS
- Revoked link decision `revoked`; browser page showed no private rows after the failed exchange cleared the cookie. PASS
- Other-tenant grant loaded `empty` and did not read the dminti snapshot. PASS
- `anon` and `authenticated` were denied `SELECT` on the report tables. PASS
- Unauthenticated `GET /api/organizations/dminti/operations` returned 401, including when the report cookie was sent. PASS
- Report page overflow at 320px and 390px: 0. PASS
- CSV export used the same projection, kept the null count, and omitted Clerk ids. PASS
- `/reports/view` without a cookie returned 200, `Cache-Control` private no-store, `noindex`, and no private rows. PASS

The development server access log records the exchange path, including the token. The application does not log the token. The shared root layout still mounts ClerkProvider; the report page itself renders no Clerk widget.

Overall local result: PASS. Production remains NO-GO.
