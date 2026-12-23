# OPS-06D acceptance report

Branch `local/ops-06d-rc`, based on local OPS-06B commit `65baf3a97911c8a38d76bfc8866060808aaa5864`. `origin/main` is still `1b5705c0cb7d4cf4d2bc048e1957994a61ad7da8`. The branch is not pushed. No hosted SQL, DNS edit, Clerk invitation, credential change, or production deployment was performed.

## Local recommendation

GO for review of the local release candidate.

Production remains NO-GO until the founder approvals in `docs/security/ops-06d-release-runbook.md` are given.

## What was verified

- Schedule and access Jest: 12 tests passed in `__tests__/lib/ops-schedule.test.ts` and `__tests__/lib/ops-access.test.ts`.
- Shared coverage area stays 7 required, 7 covered, 0 gap. Two independent rooms from 11:00–18:00 are 14 required and 7 covered when only one room is staffed. Excess on one room does not cover the other. The same person on both rooms is a conflict. Adjacent 11:00–15:00 and 15:00–18:00 blocks cover 7 hours and are not a conflict. Backup, proposed, cancelled, declined, and replaced hours do not count. A two-person requirement with one accepted person stays half covered.
- New York daylight saving: 00:00–07:00 is 6 hours on 2026-03-08, 8 hours on 2026-11-01, and 7 hours on 2026-06-15.
- Approved working-hours export for December returned 4 hours for fellow-a. A submitted row and scheduled assignments were not included. A fellow could not record another person's hours. A reviewer could not export.
- `scripts/ops/prove-coordinator-slice.mjs` on `dcc_ops_schema_test`: required hours 21, different-people conflicts 0, personal conflicts 2, approved hours 4.
- `scripts/ops/prove-schema-reconciliation.mjs`: frozen RC-A1 and RC-A2 hashes matched and the files were not copied. Fresh database had 17 institutional tables, 17 forced policies, and no migration history. Hosted-shaped database started at 14 tables, row security enabled, 0 forced, 0 policies, and anonymous select denied. After the additive files it had 17 tables, 17 forced policies, the `coordinator` enum label, and the existing `super_admin` membership unchanged. A reused connection cleared the previous organization. A forged organization insert and a cross-tenant room reference were rejected.
- Typecheck: `type-check ok (87 inherited locations, no new file errors)`.
- ESLint: `npm run lint` exited 0. Warnings are in learn-canvas files, not in the operations module.
- Full Jest: 85 suites passed, 21 suites failed, 596 tests passed, 55 tests failed. The failed suites match the inherited set recorded in `docs/security/ops-05-identity-cutover.md` and are outside `lib/ops`, `components/ops`, and `app/o`.
- Production build: a clean worktree without environment variables stops while collecting page data because `supabaseUrl` is required. That failure is in admin routes, not the operations module. With the existing local environment loaded and not printed, `npm run build` exited 0.
- Signed-in Clerk journey: blocked without a session. UI evidence is the rendered synthetic board at mobile and desktop widths: `docs/security/ops-06d-today-mobile.png` and `docs/security/ops-06d-today-desktop.png`.

## Smallest remaining approvals

1. Review and apply the three staged SQL files after a fresh backup. Do not replay the local organization fixture and do not repair migration history.
2. Create `ops_app` on the hosted database and stop using the postgres principal for the application pool. Keep certificate verification on.
3. Create the production Clerk instance, invite two coordinators, and insert `coordinator` memberships only after the enum label exists.
4. Approve any real roster import after a private preview.
5. Authorize the single production deploy branch separately. `vercel.json` still ignores every other branch, including this one.
