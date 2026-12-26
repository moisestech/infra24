# PA06 Passport recovery matrix

Compared 2026-12-26. Hosted project `gpprdwgyllgintrxekzg` was inspected read-only. No hosted SQL was mutated.

Old Passport SQL and UI never landed on `main` because PRs **#87** and **#72** closed unmerged on 2026-12-15. Recovered files now live in this worktree from `/Users/moisessanabria/Documents/website/infra24-passport`.

| Contract | Provenance | Main before PA06 | Hosted 2026-12-26 | Decision |
| --- | --- | --- | --- | --- |
| `dcc_platform_member_bindings` unique `(clerk_instance, clerk_user_id)` | `20261124130727` | absent | present, 0 rows | reuse |
| `dcc_clerk_event_receipts` + `dcc_capture_clerk_membership_event` | same | absent | table present; RPC not confirmed in schema cache | reuse locally |
| Private drafts, sculpture snapshots | `20261124130801` | absent | present, 0 rows | adapt fields |
| Reconcile mutex/jobs | `20261124130802` | absent | `dcc_member_reconcile_mutex` hinted; queue table name differs | reuse, do not auto-run Airtable |
| Entry attribution | `20261124130804` | absent | not re-probed after first table inventory | reuse |
| Publication grants, audit, withdraw | `20261125205617` | absent | grants/audit present, 0 rows | reuse |
| `dcc_save_owner_passport` / `dcc_request_owner_publication` | `20261126021500` | absent | missing | reuse locally; hosted apply gated |
| `/network/your-profile` + `/api/dcc/me` | old passport worktree | absent | n/a | adapt into `/passport` + `/api/dcc/passport` |
| PA05 profile fields, help mode, Offer/Need/Show | PA05 localStorage | uncommitted | missing | additive local columns |
| `dcc_member_intents` one mode per binding, tenant `dcc` only | `infra24-passport-ux-08wx` | absent | unverified | defer; cannot store simultaneous Offer and Need |
| `org_memberships` | current main webhook | present | separate | reuse as org membership, not Person identity |
| Durable feedback | none | none | missing | additive `dcc_member_feedback` |
| Members visibility / second tenant | PA05 UI only | none | missing | additive membership + visibility |
| Clerk 7 `auth()` | old store + current app `7.15.3` | current | n/a | adapt and re-verify |
| Airtable People reconcile | old worker | issues remain | do not enable | defer |

Person reconciliation stays fail-closed. Email match is a candidate, not a merge. Private edits are allowed for `pending_reconciliation` and `active`. Public request still requires `active` plus explicit consent.
