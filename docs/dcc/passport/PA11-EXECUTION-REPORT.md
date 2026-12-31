# INFRA24-PA11 execution report

Date: 2026-12-26  
Parents: PA09, PA09S, PA10, PA10M, PA11M  
This report records local PA11 work. No hosted SQL, production deployment, invitation, publication, paid upgrade, PR operation, or unauthorized remote write was performed.

Claim labels: **Verified**, **Implemented but unverified**, **Prepared**, **Blocked**, **Deferred**, **Unauthorized**.

Catalog inspection, migration readiness, and authorization to apply remain separate. PA11 implementation is prepared and tested locally. It is **not committed**. A separate implementation commit still requires explicit approval.

## 1. Actual starting and ending Git state

**Verified.**

Starting state, revalidated at PA11 begin:

- Branch `feat/dcc-passport-early-access-20261226`
- HEAD `20ccfef2a58859cc522821a793305ea7f5d23b1d`, matching origin
- Candidate code `a26b9ac86a95f2372e771d5c6418b579bcc11511`
- Working tree clean except untracked `node_modules`
- Local app `http://localhost:3035`
- PKG local checkpoint `e42e740`, ahead of origin by 1, not pushed

Ending state:

- HEAD `a3f0b4b7f80e62abdcb8a071242e3b92ee6ae8e2`
- Branch ahead of origin by 1 because of the authorized PA10 evidence commit
- Origin remains `20ccfef2a58859cc522821a793305ea7f5d23b1d`
- Uncommitted PA11 implementation, tests, packet update, recovery plan, and this report
- Untracked `node_modules` remains
- PKG remains `e42e740`, not committed further, not pushed

The previously preserved remote checkpoint is `20ccfef2`. It does **not** include the PA10 evidence commit or the PA11 corrections.

## 2. PA10 evidence commit SHA

**Verified.** Scoped local commit, not pushed:

```
a3f0b4b7f80e62abdcb8a071242e3b92ee6ae8e2
docs(passport): preserve PA10 hosted reconciliation and acceptance evidence
```

Included:

- `docs/dcc/passport/PA09-HOSTED-MIGRATION-PACKET.md`
- `docs/dcc/passport/PA10-EXECUTION-REPORT.md`
- `docs/dcc/passport/PA10M-ACCEPTANCE-MATRIX.md`
- `__tests__/lib/dcc-passport-tenant-authz.test.ts`

The PA10 tenant tests were documented as diagnostic reproductions of unresolved authorization behavior, not passing security acceptance. Credentials, CRM locators, personal information, local database artifacts, backups, caches, and environment files were excluded.

## 3. Authorization root causes

**Verified** from PA10 reproduction and the PA09 enroll body.

Unverified-email enrollment:

1. Clerk `auth()` established a session.
2. `currentUser()` supplied the primary email verification status.
3. `dcc_enroll_verified_clerk_member` bound the Person, then inserted active DCC membership without checking `p_email_verified`.
4. `loadPassportBinding()` then threw HTTP 409 `verify_account_first` because the binding was `pending_verification`.
5. The membership row remained. HTTP 409 and an active membership coexisted.

The application already treated verification as a trusted Clerk `currentUser()` check. The SQL enroll path ignored that flag after bind.

Withdrawn membership:

- Directory access correctly required active DCC membership and returned 403.
- Owner GET still returned 200 because the previous owner path did not re-check institutional membership.
- Founder policy now treats personal Passport ownership as independent of institutional membership. The 200 itself is not a defect if the response contains only authorized personal Passport data.

## 4. Exact local corrections

**Implemented and locally verified.** Uncommitted.

Additive migration, created with `supabase migration new dcc_passport_pa11_verified_enrollment`:

- `supabase/migrations/20261227034338_dcc_passport_pa11_verified_enrollment.sql`
- SHA-256 `d965356102d18f8fae842fdc988880160b09dbf571a0d042acef4cc218aebdd2`

The preserved PA09 file `20261226190000` was not rewritten.

SQL contract:

- Bind first
- If `p_email_verified is not true`, return the binding and write no membership
- Insert DCC membership only when no DCC row exists
- Active membership only updates `updated_at`
- Withdrawn or suspended membership stays unchanged
- Lab still requires an existing active membership
- Execute remains granted to `service_role` only

Application contract:

- Verification comes from Clerk `currentUser()` primary email `verification.status === 'verified'`
- Client verification flags are ignored
- Unverified owner requests bind as `pending_verification`, then return 409, and never enroll
- Verified owner requests enroll DCC, then keep personal Passport access if DCC membership is later withdrawn
- Directory, feedback, and publication request require active DCC membership
- Publication DELETE remains a personal privacy control
- If membership is inactive and the draft is still members-visible or consented, owner context withdraws publication without re-enrolling
- Repeated publication withdrawal is skipped when the draft is already private, so later personal edits do not hit a revision conflict

Owner GET/PATCH now use `ownerPassportContext`. Institutional routes keep `memberPassportContext`.

Local release fallback changed from `pa05-local-20261226` to `pa11-local-20261227`. Analytics still prefers `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` when present.

## 5. Database-state test results

**Verified** against `127.0.0.1:55434/dcc_passport_rehearse`. Passing HTTP responses were not treated as sufficient.

| Case | HTTP | Database state |
| --- | --- | --- |
| Unverified signup / owner GET | 409 `verify_account_first` | Binding `pending_verification`; no membership row |
| Unverified direct members API | 409 | Same binding; no membership row |
| Unverified SQL enroll with `p_email_verified=false` | n/a | No membership row |
| Tampered PATCH with `emailVerified` / `email_verified` | 409 `verify_account_first` | No membership row |
| Verified signup | 200 | One `dcc/active` membership |
| Repeated verified enrollment | 200 / 200 | One `dcc/active` row |
| Concurrent owner GET | 200 / 200 | One binding; one `dcc/active` row |
| Previously withdrawn DCC membership | Owner 200; directory 403 | DCC remains `withdrawn`; no silent re-enrollment |
| Unauthorized lab enrollment | 403 / SQL `enrollment_not_allowed` | No lab membership created by tenant selection |
| Cross-person owner read | Other owner 200 | Other profile does not contain the first owner's edited name |

Latest PA11 subjects after the focused suite:

- unverified and tamper-verify: `pending_verification`, membership empty
- withdrawn subject: DCC `withdrawn`, lab `active`, draft `private`, consent false, grant `withdrawn`

Historical leftover from PA10 diagnostic runs remains in the local rehearsal database: earlier `*_unverified` subjects still have `pending_verification` plus a leftover `dcc/active` row created before the PA11 correction. Those rows are pre-correction residue, not current PA11 behavior.

Packet rehearsal on `dcc_passport_pa09_hosted_rehearse`:

- unverified enroll: `pending_verification`, no membership
- verified enroll: `pending_reconciliation` + `dcc/active`
- lab enroll: `enrollment_not_allowed`

## 6. Portable Passport acceptance

**Verified** locally for implemented routes.

After DCC withdrawal:

- Personal profile read: 200, personal fields only, `durable: true`
- Personal profile edit: 200
- Privacy withdrawal DELETE: 200
- DCC directory: 403 `tenant_membership_required`
- Feedback POST: 403
- Publication request POST: 403
- Lab directory: 200 because the synthetic lab membership remained active
- No automatic DCC re-enrollment
- Cross-person profile access: the other owner did not receive the withdrawn owner's edited name

Owner GET fields after withdrawal: `membership` is the Person binding state, plus `profile`, `persistence: 'server'`, and `durable: true`. Profile fields are `ownerId`, `displayName`, `website`, `bio`, `practice`, `project`, `offer`, `need`, `show`, `interests`, `helpMode`, `visibility`, `publicationConsent`, onboarding flags, and `revision`. No email, membership list, or directory payload is returned.

Directory payloads, when membership is active, contain `displayName`, `practice`, `website`, `project`, `offer`, `show`, `interests`, and `visibility`. They omit bio, need, and email.

Unimplemented protected features and their required authorization contract, without expanding product scope:

- DCC member introductions are not implemented. Required contract: verified identity, active DCC membership, mutual consent, human review, no automated outreach. `passport_introduction_requested` remains absent and was not fabricated.
- Public member profiles remain unauthorized. Public listing still requires consent, review, and an approved grant.
- Steward review remains an explicit grant, not owner enrollment.

## 7. Clerk fresh-session acceptance

**Verified** for development configuration from ChatGPT's independent connector, and for the unsigned local gate.

ChatGPT verified:

- Email required for signup: true
- Email used for signup: true
- Email used for sign-in: true
- Sign-in strategy: `email_code`
- Verification strategy: `email_code`
- Verify at signup: true
- Email immutable: false
- Session configuration returned null

Email verification was not weakened. Local publishable key prefix remains `pk_test`. Cursor Clerk MCP `whoami` still requires authentication. Authentication was not looped.

Unsigned gate after PA11:

- `/passport/me` shows `Sign in to edit your private Passport.`
- Unsigned owner and members APIs return 307
- Public directory returns `{"profiles":[]}`
- Sign-in page rendered Google continue, email continue, and Development mode

**Blocked** for the remaining authenticated sequence. The current browser is signed out. Founder sign-in is required at `http://localhost:3035/sign-in?redirect_url=%2Fpassport%2Fme`. No password or verification code was requested. Clerk was not bypassed. A second tab was not treated as an independent session.

Dependent steps still open: real sign-in, verified identity resolution, authorized DCC enrollment, onboarding, profile save, private feedback, sign-out, fresh independent browser sign-in, same Person and membership restoration, same durable profile restoration, and live privacy/withdrawal acceptance.

## 8. PostHog queryability and attribution

**Verified** for project DCC Miami `199174` from Cursor event-definition reads and ChatGPT's independent query evidence. No PostHog configuration change was made. Cursor `learn`, `query-trends`, and `execute-sql` remain unavailable. Permissions were not broadened.

ChatGPT independently executed `SELECT 1 AS permission_probe` and received `1`. ChatGPT can run read-only HogQL against project `199174`. No permission change was necessary.

ChatGPT queried nine records from the previous two days:

- Six `passport_profile_saved` with `persistence=server`
- Two `passport_feedback_submitted` with `persistence=server`
- One `passport_feedback_submitted` with `persistence=browser-local`
- All `environment=development`, `release_version=pa05-local-20261226`, `tenant=dcc`
- Eight desktop events and one mobile event

Cursor re-read definitions:

- `passport_profile_saved` present, last seen `2026-12-26T23:06:28.478691Z`
- `passport_feedback_submitted` present, last seen `2026-12-26T23:08:20.719524Z`
- `passport_introduction_requested` absent

Code review:

- Profile-save capture runs only after `saved.persisted`, and the save path sets `persisted` only after a successful server PATCH
- Signed-in feedback captures `persistence=server` only after a successful POST
- Unsigned feedback captures `persistence=browser-local`
- `distinct_id` is the Clerk user id when signed in, otherwise a local `anon:` id
- Blocked analytics properties include email, bio, and feedback text
- Session recording remains off in project settings
- Localhost traffic remains excluded by the `$host` test filter and is not member activation
- Historical ChatGPT events still show `pa05-local-20261226`. New local events will use `pa11-local-20261227` unless a Vercel commit SHA is present

Privacy recommendations, not applied:

- Enable IP anonymization. Project setting `anonymize_ips` is currently false
- Review GeoIP properties observed by ChatGPT, including city, postal code, and approximate coordinates, and disable them if they are not required
- Keep console-log and performance capture off unless a later review needs them
- Do not connect the member database to PostHog
- Do not enable session recording
- Keep development traffic separate from member activation
- Prefer commit SHA attribution on deployed builds

## 9. Recovery plan and rehearsal evidence

**Prepared and locally rehearsed.** See `docs/dcc/passport/PA11-RECOVERY-PLAN.md`.

- Proposed scope: roles, schema, and data logical dumps; Passport DCC objects; migration history; platform configuration recorded separately
- Estimated synthetic dump size: 84,878 bytes plaintext, 84,896 bytes encrypted
- Hosted size: unknown without an approved dump or inspect
- Required credentials: database connection secret and a separate encryption passphrase, neither stored in Git
- Measured local encrypted recovery cycle: **0.700 s**
- Measured local unencrypted dump/restore: **0.995 s**
- Proposed retention: 7 daily encrypted dumps off-repo, plus one pre-migration dump before any later approved apply
- Hosted backup requires further founder approval because it is a hosted personal-data export
- Synthetic restoration does not prove a hosted backup exists
- Decision E remains **NO-GO**

No hosted dump was executed. Temporary dump files were deleted after the rehearsal.

## 10. Migration packet hashes and readiness

**Verified** locally. No hosted execution.

| File | SHA-256 |
| --- | --- |
| `20261126021500_dcc_owner_passport_revision_cas.sql` | `8ebf450f251dc7396855adf326db4c064f2fe0e09a3b43f56a9af27b286b0022` |
| `20261226180000_dcc_passport_pa06_durable_profile.sql` | `16eaae14c059613b35678c2c4e660f198797515103b0a732a683ab1e00271cea` |
| `20261226190000_dcc_passport_pa09_tenant_enrollment.sql` | `3e92368a76c7f50f8e04d92efced5f72175cae7b3483e2a67d6b8871efb55462` |
| `20261227034338_dcc_passport_pa11_verified_enrollment.sql` | `d965356102d18f8fae842fdc988880160b09dbf571a0d042acef4cc218aebdd2` |

The five already-applied historical `202611*` files remain skipped. The four-file packet was applied twice on the reconstructed hosted baseline. Ordering, withdrawal semantics, ACL compatibility, idempotency, verified enrollment, portable ownership tests, tenant isolation, and local restore-after-failure were checked. Historical hosted data preservation cannot be proven beyond the ChatGPT counts of 0 for bindings, drafts, and grants.

PA11M closed the remaining DCC table and function ACL inspection. Packet readiness is still not claimed.

## 11. Regression results

**Verified.**

Tests passed:

- Focused Passport suites with local store: 3 suites, 22 tests
- CI-equivalent Jest subset: 23 suites, 141 tests
- Type-check: 13 inherited locations, 0 new
- Secret scan: ok
- `next lint --quiet`: no warnings or errors
- Production build: success after stopping the competing local Next.dev process; Passport pages and `/api/dcc/passport/*` emitted

New failures: none in the focused Passport suites or the CI-equivalent subset.

Inherited failures: full default Jest remains 20 failed / 111 passed / 2 skipped suites and 61 failed / 750 passed / 17 skipped tests. Failed suite identities match the PA09 baseline. The skip count rose from 13 to 17 because the local-store suites now contain 12 tenant tests and 5 durable-store tests, and those suites skip unless `DCC_LOCAL_STORE_TEST=1`.

The first production build timed out on unrelated marketing workshop and journal pages while Next.dev was still serving port 3035. That attempt is environmental, not a Passport regression. The rebuild after stopping Next.dev succeeded. Next.dev was restarted on `http://localhost:3035`.

Security acceptance outcomes:

- Unverified enrollment: accepted locally
- Portable personal Passport after withdrawal: accepted locally
- Tenant isolation and lab deny-by-default: accepted locally
- PA10 diagnostic reproductions are no longer the current tests

Unresolved blockers:

- Founder Clerk sign-in and fresh-session restore
- Hosted recovery artifact
- Hosted apply authorization
- PA11 implementation commit approval
- Remote preservation of PA10/PA11 work, which remains unauthorized to push

## 12. Remaining founder interventions

None of these were executed:

1. Complete local Clerk sign-in at `http://localhost:3035/sign-in?redirect_url=%2Fpassport%2Fme`, then allow independent restore verification
2. Approve a hosted personal-data export if a logical backup is to be taken
3. Confirm a restore path before any hosted SQL approval
4. Hosted SQL apply, separately authorized, after that restore confirmation
5. Approve a local PA11 implementation commit, if wanted
6. Later: remote push, PR cap, production, invitations, public profiles, PKG commit/push

## 13. Independent decisions A–G

A GO in one category does not authorize another.

### A. Local founder review

**GO.** The founder can review the local Passport, unsigned gate, PA11 authorization tests, recovery plan, and updated packet.

### B. Secure reproducible development candidate

**GO** for the local uncommitted PA11 candidate. The corrections are present and tested on this machine. They are not a committed or remote candidate.

### C. Reviewed remote candidate preservation

**GO** for the previously preserved remote checkpoint `20ccfef2`. The local branch is ahead by the unpushed PA10 evidence commit `a3f0b4b7`. The remote candidate does not include PA11 corrections.

### D. Internal authenticated acceptance

**NO-GO.** Independent sign-out and sign-in restore was not completed.

### E. Hosted migration readiness

**NO-GO.** Catalog and ACL inspection succeeded. Local four-file rehearsal succeeded. Synthetic restoration succeeded. Readiness is still withheld because no hosted recovery artifact exists, hosted apply is unauthorized, and a synthetic restore is not hosted backup evidence.

### F. Fabiola and Angelo controlled review

**NO-GO.** Invitations remain unauthorized. Hosted persistence is unapplied. Internal acceptance is incomplete.

### G. Live ten-person pilot

**NO-GO.** Security acceptance on a live authenticated session, hosted persistence, consent operations, deployment, and invitations remain incomplete.

## GitHub and PKG convergence

Existing issues reused, not mutated: #47, #79, #80, #73, #50, #70, #75, #99. No new issues or PRs were created.

Prepared non-personal PKG deltas, not written into the PKG clone and not committed:

- Verified-before-enrollment: unverified identity may bind as `pending_verification` and cannot acquire active institutional membership. Verification comes from trusted Clerk server data.
- Portable personal Passport ownership: one verified identity may keep personal Passport access after institutional withdrawal. Directory, feedback, publication request, and introductions remain membership-gated. Withdrawal does not re-enroll.
- Independent ChatGPT connector verification: hosted ACL inspection and PostHog `SELECT 1` succeeded on ChatGPT while Cursor connectors remained limited.
- Recovery requirements: no-cost logical dump, encrypted off-repo storage, local restore rehearsal, hosted dump still requires separate approval. Decision E stays NO-GO without a hosted artifact.
- Analytics privacy and release attribution: development events are not member activation; localhost remains filtered; release fallback is now `pa11-local-20261227`; GeoIP and IP anonymization need a later privacy review; session recording stays off.

PKG remains at local commit `e42e740`.
