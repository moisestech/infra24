# OPS-06E acceptance report

## 1. Branch and commit

Branch `local/ops-06e-pilot`, continued from `58baf2b9ce08bb3f19f78006dd15edbcfca4d2b9`. The exact commit SHA is the local commit that contains this report. `origin/main` remains `1b5705c0cb7d4cf4d2bc048e1957994a61ad7da8`. This branch was not pushed.

## 2. Files changed

- `lib/supabase.ts`, `lib/clerk-server.ts`, `lib/supabase/lazy-supabase-js.js`, and `next.config.js` create Supabase clients on first use so a credential-free build can collect page data. A real call without a URL or key throws `Supabase client is unavailable`.
- `lib/email/lazy-resend.ts` and the four email modules do the same for Resend. A send without `RESEND_API_KEY` throws `Email client is unavailable`.
- `lib/ops/local-store.mjs` and `lib/ops/operations-handler.mjs` connect as `ops_runtime`, switch to `ops_app` inside the transaction, and read membership only after the organization is set.
- `supabase/staged/20261212100000_ops06e_runtime_principal.sql` defines that local login. It was applied only to the local proof database.
- `components/ops/TodayBoard.tsx` and `components/ops/OperationsWorkspace.tsx` show the current fellow, opening checklist, attendance, maintenance, hours submission, and coordinator checklist control.
- `lib/ops/schedule-core.mjs`, `lib/ops/schedule.ts`, and `__tests__/lib/ops-schedule.test.ts` add the weekly report, attendance reversal total, and current-fellow selection.
- `docs/security/ops-06e-migration-manifest.md`, `docs/security/ops-import-template.md`, and `docs/security/ops-06d-release-runbook.md` record the apply order and the Vercel ignore behavior.
- `docs/security/ops-06e-today-320.png`, `ops-06e-today-390.png`, and `ops-06e-today-desktop.png` are synthetic screenshots.

## 3. Tests

- Typecheck: `type-check ok (87 inherited locations, no new file errors)`. The baseline is `scripts/typecheck-baseline.txt`, which is the stored `origin/main` comparison.
- Operations Jest: 2 suites, 13 tests passed.
- Full Jest: 85 suites passed, 21 failed, 597 tests passed, 55 failed. The failed suites are the inherited set outside operations. The extra passing test is the weekly report.
- Lint exited 0. Warnings are inherited and outside operations.
- Schema proof: frozen hashes match, fresh 17/17/17, hosted-shape after 17/17/17, forged organization denied, cross-tenant room denied, tenant reuse cleared. Isolation checks ran as `ops_runtime`.
- Coordinator proof as `ops_runtime`: availability persisted, stale revision rejected, published, fellow limited, cross-tenant denied, direct API denied, import written 3 then 0, required hours 21, approved hours 4.

## 4. Clean build

A build with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `RESEND_API_KEY` unset exited 0. A build with the existing local environment loaded, and not printed, exited 0. Calling the lazy client without a URL throws `Supabase client is unavailable`.

## 5. Authenticated coordinator acceptance

`GET /o/dminti/operations` redirected to `/sign-in?redirect_url=%2Fo%2Fdminti%2Foperations`. The page showed the Clerk sign-in form. No development session was present, so the two coordinator journeys were not completed.

Founder action: open `http://127.0.0.1:3018/sign-in?redirect_url=/o/dminti/operations`, sign in with an existing development coordinator, and repeat in a second browser context with the second existing development coordinator. Do not create accounts. Handler checks still cover permissions, stale revisions, fellow denial, cross-tenant denial, and revoked membership.

## 6. Migration manifest

See `docs/security/ops-06e-migration-manifest.md`. The three hosted candidate files, their SHA-256 values, apply order, preflight, backup, assertions, and recovery are recorded there. The base fixture was not replayed. Hosted SQL was not applied. Migration history was not repaired.

## 7. Restricted runtime principal

The local pool URL uses `ops_runtime`. A `postgres` username is rejected. `ops_app` stays `NOLOGIN`. `ops_runtime` is `LOGIN NOINHERIT`, not a superuser, and without `BYPASSRLS`. Each transaction asserts `session_user` is `ops_runtime` and `current_user` is `ops_app`. Hosted TLS verification was not changed and no hosted connection was opened. The hosted role was not created.

## 8. Mobile screenshots

- `docs/security/ops-06e-today-320.png`
- `docs/security/ops-06e-today-390.png`
- `docs/security/ops-06e-today-desktop.png`

The screens use synthetic labels only. Unknown attendance and a measured zero are both shown.

## 9. Remaining blockers

- Two development coordinator sessions: founder.
- Hosted backup and apply of the three staged files: founder approval.
- Hosted `ops_runtime` login and pool secret: founder approval.
- Production Clerk instance, DNS, and TLS for `dminti.infra24.com`: founder approval.
- Real availability import: founder approval after a preview. No staff records were imported.

## 10. Founder decisions, in order

1. Sign in the two existing development coordinators and repeat the authenticated checklist.
2. Approve a hosted backup and the three-file apply order. Do not replay the base fixture. Do not repair migration history.
3. Approve creation of the hosted restricted login and point the pool at it with verified TLS.
4. Approve the production Clerk instance and organization routing.
5. Approve DNS and TLS for `dminti.infra24.com`.
6. Approve a private import preview, then any real rows.
7. Approve merge and deploy on the single production path. A push of this branch would currently build on Vercel, because `ignoreCommand` exits 1 for every branch except `local/dminti-ops-consolidation`.

## 11. Local review

GO. The clean build, restricted-role proof, and operations tests passed.

## 12. Private institutional pilot

NO-GO. The authenticated coordinator sessions and the hosted database steps are still founder gates.

## 13. Production

NO-GO. DNS, Clerk production configuration, hosted SQL, and deploy approval have not been granted.
