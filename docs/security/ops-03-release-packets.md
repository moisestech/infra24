# OPS-03 release packets

These packets are decisions. None of them is authorized by this document. Do not apply hosted SQL, change DNS, or retarget `dminti-ops.vercel.app` from this note.

Local checkpoint: backup `gpprdwgyllgintrxekzg-20261209T023031Z.dump.gpg` restored on `127.0.0.1:55435`, and both frozen containment files passed there. Evidence is [dcc-03s-local-restore-proof.md](dcc-03s-local-restore-proof.md). The hosted project `gpprdwgyllgintrxekzg` was not modified.

Branch checks on `local/dminti-ops-consolidation`, without production secrets:

- Ops Jest: 3 suites, 11 tests, passed.
- `node scripts/ops/prove-coordinator-slice.mjs`: two synthetic coordinators saved availability, edited one assignment, rejected a stale revision, and published it. A fellow could edit only their own availability. Anonymous, revoked, and cross-tenant writes were denied. Import wrote 3 rows once and 0 rows the second time.
- `tsc --noEmit`: 210 errors. None are in `lib/ops`, `components/ops`, or the operations route. The hits under `app/o/` are existing announcement and workshop pages.
- `next lint`: 111 warnings in existing marketing, workshop, and API files. The operations tab buttons now use `role="tab"` so the new workspace is not in that list.
- `npm run build` with placeholder Clerk and Supabase values failed while compiling `components/dcc/artwork/PeopleNetworkField.tsx` because `3d-force-graph` is not installed in the linked `node_modules`. That failure is outside the operations module.

GitHub Actions [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml) deploys with `--prod` only on a push to `main`. A push of this branch does not run that workflow. A pull request into `main` does run [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml), which injects the production Supabase and Clerk secrets into a build. The Vercel Git setting could not be read: the CLI is logged in as `ai24live` and refused to list projects until a team scope is chosen. No review branch was pushed.

## A. RC-A1 production containment

- Target: project `gpprdwgyllgintrxekzg`, file `supabase/staged/20261202160000_legacy_seven_table_containment.sql`, commit `8d46ae15ce7b8fa2ce7c161c2bc68809084e7d06`, SHA-256 `24be04a967899a760b9156aaf740e44c97b53e66d522458616a4e8446cb8f30f`.
- Dependencies: the encrypted backup above and a fresh statement that this production window is authorized. Local restore already passed.
- Changes: enable row security and revoke client privileges on the seven legacy tables. Grant DML to `service_role` only.
- Preflight: recompute the checksum, confirm `bookings.org_id` exists, and confirm the backup file still decrypts.
- Risks: client reads of those seven tables fail closed. A wrong target would change the hosted database.
- Execution: one transaction on the hosted database during an authorized window. Not from this branch push.
- Verification: `anon` select on `bookings` is denied. `service_role` select still succeeds. Row security is on for all seven tables.
- Rollback: restore the encrypted backup. Do not grant `anon` or `authenticated` those table privileges again.
- Recommendation: NO-GO.

## B. RC-A2 production containment

- Target: the same hosted project, file `supabase/staged/20261202170000_announcement_and_claim_containment.sql`, commit `d6e2795e31b662e40729734bde29704255a820a3`, SHA-256 `32965d1c4a543c9b410654a2679819e063425696f827cb9dc7166ef0f0377a48`.
- Dependencies: the same backup and a separate authorization. It does not require packet A.
- Changes: replace `announcements_feed` with the published public projection, revoke test-helper and `ensure_membership` execution from client roles, and set the announcement transition function `search_path` to empty.
- Preflight: recompute the checksum. Confirm `trg_announcement_status` and `enforce_announcement_transitions` exist.
- Risks: the public feed changes shape. Draft and internal announcements leave the feed.
- Execution: one transaction on the hosted database during an authorized window.
- Verification: the feed row count matches the published public Bakehouse predicate. `anon` cannot execute `test_as_user` or `ensure_membership`. The status trigger remains.
- Rollback: restore the encrypted backup. Do not grant the test helpers back to `anon`.
- Recommendation: NO-GO.

## C. Institutional operations schema

- Target: hosted project `gpprdwgyllgintrxekzg`. Source file `supabase/staged/20261208120000_institutional_operations.sql` on `local/dminti-ops-consolidation`. It stays out of `supabase/migrations`.
- Dependencies: packets A and B are not required for the file to parse. A separate authorization is required before any hosted apply. The local loopback proof already applied this file only to `dcc_ops_schema_test`.
- Changes: organizations, memberships, rooms, availability, assignments, closures, and related institutional tables, with client privileges revoked.
- Preflight: checksum the staged file, confirm the hosted backup still restores, and confirm the target project id.
- Risks: creating these tables on the hosted project starts a real institutional store before coordinators and import rules are approved.
- Execution: do not run this file against the hosted database as part of a deploy.
- Verification: on a disposable database, a reversed shift is rejected and `anon` cannot insert an assignment.
- Rollback: restore the encrypted backup if the file was applied. Leave the staged file unapplied if it was not.
- Recommendation: NO-GO.

## D. Authenticated coordinator preview

- Target: an isolated Vercel project, not `dminti-ops.vercel.app` and not the production infra24 deploy. Route `/o/{slug}/operations`. Footer stamp `0.1.0-ops` plus the release commit.
- Dependencies: a confirmed Vercel setting that a branch push cannot create a Preview or Production deployment with live env. Two active `org_admin` memberships on the DMINTI organization only. `OPS_DATABASE_URL` must not point at the hosted project until packet C is authorized.
- Changes: the coordinator workspace already on this branch.
- Preflight: read the Vercel Git deployment setting for the chosen team. Confirm GitHub `deploy.yml` still limits `--prod` to `main`.
- Risks: a Preview deployment would receive the project's live Clerk and Supabase environment. A pull request build currently receives those secrets from GitHub Actions even though it does not deploy.
- Execution: no deploy in this packet.
- Verification: the served footer matches `0.1.0-ops` and the release SHA. Two coordinator sessions edit one saved assignment.
- Rollback: remove the preview deployment. Do not point the production domain at the branch.
- Recommendation: NO-GO.

## E. Real institutional availability import and account provisioning

- Target: real Clerk users for the two coordinators, and a confirmed import of the private availability register into an authorized database.
- Dependencies: packets C and D. Written authorization to copy the private register. The register stays out of git.
- Changes: membership rows and availability submissions. No payroll, attendance, notifications, or calendar sync.
- Preflight: identities resolve to membership ids. The import preview reports duplicates, unresolved identities, provenance, and a summary. A second run inserts nothing.
- Risks: a real register in git or in a preview database exposes staff availability.
- Execution: do not fetch Google Drive and do not create hosted users from this branch.
- Verification: each source key exists once, and a fellow can edit only their own availability.
- Rollback: deactivate the memberships and delete the imported source keys in the authorized database.
- Recommendation: NO-GO.

The smallest next production decision is which Vercel team scope to inspect. After that setting is known, decide whether this branch may be pushed for review. Pushing is still not a merge and still not a hosted SQL change.
