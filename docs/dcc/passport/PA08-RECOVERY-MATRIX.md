# PA08 PR #72 and #87 recovery matrix

Compared 2026-12-26 against current `main` `72c4abbc`, PA06 checkpoint `1dd6499e`, and the uncommitted PA07/PA08 candidate. No cherry-pick was applied. No hosted SQL was mutated.

Archival refs:

- `refs/archive/pr-72-a718e07e` → `a718e07e01737cf01a3783c4c8a00d78b1dd31c4`
- `refs/archive/pr-87-a916cbbe` → `a916cbbeefcae2598884273874fa6cc0a3805cdc`

Bundle: `.data/pa08-pr-72-87.bundle`

## Component disposition

| Component | Source | Classification | Current candidate | Decision |
| --- | --- | --- | --- | --- |
| Person binding `(clerk_instance, clerk_user_id)` | #72 #87 `20261124130727` | Already recovered | present locally | keep |
| Clerk event receipts and capture RPC | #72 #87 | Already recovered | present locally | keep |
| Private drafts and sculpture snapshots | #72 #87 `20261124130801` | Already recovered, then adapted | PA06 additive columns | keep current adaptation |
| Reconcile mutex/jobs | #72 #87 `20261124130802` | Already recovered | present locally; Airtable worker deferred | do not auto-run |
| Entry attribution | #72 #87 `20261124130804` | Already recovered | present locally | keep |
| Publication grants, audit, withdraw | #72 `20261125205617` | Already recovered | present locally | keep |
| Owner CAS `dcc_save_owner_passport` | #72 #87 `20261126021500` | Already recovered | present locally; hosted apply gated | keep |
| `/network/your-profile` and `/api/dcc/me` | #72 #87 | Already superseded | `/passport` and `/api/dcc/passport` | do not restore old routes |
| PA05/PA06 `/passport` journey, public directory, feedback | PA05 PA06 PA07 | Already present | current candidate | keep |
| Institutional memberships separate from Person | PA06 | Already recovered | `dcc_institutional_memberships` local | keep |
| `org_memberships` as org membership | current main | Already present | not Person identity | keep |
| Clerk 7 `auth()` | current app | Already superseded Clerk 4 from #72 | `@clerk/nextjs` 7 | do not restore Clerk 4 |
| Enrollment idempotency | #87 + PA06 | Already recovered | local store tests | keep |
| RLS and function grants | #72 #87 + PA06 | Already recovered locally | local RLS enabled | keep; hosted apply gated |
| Tenant isolation and members visibility | PA06 | Already recovered | durable-store tests | keep |
| Feedback persistence | PA06 | Already recovered | `dcc_member_feedback` | keep |
| Directory / Atlas boundary | PA07 public route | Already recovered | anonymous public list empty | keep |
| `dcc_member_intents` one mode per binding | later UX worktree | Deferred requirement | cannot store Offer+Need+Show | defer |
| Airtable People reconcile worker | #72 #87 | Deferred requirement | issue #80 | do not enable |
| Founder identity review tables and APIs | #72 `20261126110000` | Useful and missing; security-sensitive | absent | defer; needs separate review |
| Approved passport snapshots | #72 `20261126140000` | Useful and missing; security-sensitive | current publication uses grants | defer; do not add a second public projection now |
| Steward identity queue / decision routes | #72 | Useful and missing; security-sensitive | current steward route is review-queue only | defer |
| Historical steward publication service | #72 | Already superseded | PA06 publication/withdrawal path | do not restore old service |
| PR #72 typecheck/CI repairs | #72 | Already superseded | current main already moved | do not cherry-pick |
| PR #87 Next 15 extraction repairs | #87 | Already superseded | current main already moved | do not cherry-pick |

## Recovery decision

No missing component is required to finish authenticated acceptance on the current local candidate. Identity-review and approved-snapshot work from #72 stays archived and deferred. Restoring `/api/dcc/me` or Clerk 4 would create a competing identity path.

Successor issues: #75 #79 #80 #100.
