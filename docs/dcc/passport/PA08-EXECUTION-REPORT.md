# INFRA24-PA08 execution report

Date: 2026-12-26  
Parent: PA07, PA07M, PA07M.1  
Candidate: local uncommitted diff on checkpoint `1dd6499e`  
This uncommitted tree is not production-ready.

Claim labels: **verified**, **implemented-unverified**, **proposed**, **blocked**, **deferred**.

## 1. Original PR head and base SHAs

**Verified.**

| PR | Head | Base | Closed |
| --- | --- | --- | --- |
| #72 | `a718e07e01737cf01a3783c4c8a00d78b1dd31c4` | `6ea68a31d0a57b66319fcc2b22a29482c064aaf1` | 2026-12-15 unmerged |
| #87 | `a916cbbeefcae2598884273874fa6cc0a3805cdc` | `6ea68a31d0a57b66319fcc2b22a29482c064aaf1` | 2026-12-15 unmerged |

GitHub remains source of truth: `origin` = `https://github.com/moisestech/infra24.git`.

## 2. Verified local archival references

**Verified.** Local refs resolve independently of the original worktrees:

- `refs/archive/pr-72-a718e07e` → `a718e07e01737cf01a3783c4c8a00d78b1dd31c4`
- `refs/archive/pr-87-a916cbbe` → `a916cbbeefcae2598884273874fa6cc0a3805cdc`

Existing branches and historical worktrees were not rewritten or deleted. Archival refs were not pushed.

## 3. Recovery bundle location and integrity

**Verified.** Gitignored bundle `.data/pa08-pr-72-87.bundle`. `git bundle verify` succeeded. The bundle contains both archival heads and complete history. It was not uploaded.

## 4. Component-level recovery and disposition matrix

**Verified.** See `docs/dcc/passport/PA08-RECOVERY-MATRIX.md`. Components were classified as already recovered, superseded, useful and missing, incompatible, deferred, or security-sensitive. No cherry-pick was applied.

## 5. Useful implementation recovered versus already present

**Verified.** Membership SQL, Person binding, owner CAS, publication grants, enrollment, RLS, and the current `/passport` journey were already present on the PA06/PA07 candidate. Useful and missing #72 identity-review and approved-snapshot work stays deferred and security-sensitive. Old `/api/dcc/me` and Clerk 4 paths stay superseded. No missing #72/#87 component was required to finish local authenticated acceptance.

## 6. Permanent preservation rule documentation

**Verified.** `docs/dcc/passport/PA08-PR-PRESERVATION.md` records the founder-approved rule, retrospective #72/#87 dispositions, and the same format for open PRs #127 #55 #13 #88 #90 #94 #96. No PR was closed, merged, or opened. Seven open PRs still exceed the five-open-PR maximum.

## 7. Airtable authority reconciliation

**Verified** read-only. See `docs/dcc/passport/PA08-AIRTABLE-AUTHORITY.md`.

- Live DCC CRM `appWj8TFiOqUyQUfM` is readable and holds the located People and Prospect records.
- Documented DCC OS `appWoYBRdklcz2RJH` returned 403 with the current PAT.
- INFRA24 CRM `appYhQ7Hs6s5tFnZB` is a separate readable base.

Minimal local `.env.example` and dual-base docs now name those functions. Live env vars were not changed. No CRM records were created or updated.

## 8. Supabase connection status

**Blocked** for MCP. Plugin tools still expose only `mcp_auth`. `Unrecognized client_id` remains an OAuth registration failure. Founder intervention: targeted Supabase credential reset, then reconnect `https://mcp.supabase.com/mcp?project_ref=gpprdwgyllgintrxekzg&read_only=true`.

**Verified** read-only REST fallback against hosted project `gpprdwgyllgintrxekzg`. Historical membership tables remain present. `dcc_platform_member_bindings` count is 0. PA06 tables `dcc_institutional_memberships` and `dcc_member_feedback` remain absent. No hosted SQL was executed.

## 9. PostHog discrepancy resolution

**Verified** project DCC Miami `199174`, capture host `https://us.i.posthog.com`, session recording off, localhost `$host` test-account filter. Token fingerprint matches the local public key prefix `phc_Jtka…8DR`.

ChatGPT snapshot `2026-12-26T22:01:56Z` lacked Passport events because `passport_onboarding_started` was first seen at `2026-12-26T22:06:34Z`. Later taxonomy snapshots include onboarding, feedback, profile save, tour, help mode, and resource-open events. `passport_introduction_requested` is still absent.

PA08 browser capture to `/i/v0/e/` returned HTTP 200. Taxonomy `last_seen_at` for `passport_profile_saved` and `passport_feedback_submitted` had not advanced at the last check. Localhost traffic stays excluded from member-activation reporting.

**Blocked:** `query:read`. `query-trends` and `execute-sql` are not available on this MCP connection. Founder intervention: approve minimum `query:read` only.

## 10. Final cohort documentation

**Verified.** Ten founder-confirmed identities: nine People records and one prospect-only candidate, Elise Lopez. Incorrect provisional names Adrian Roche and Batche are retired. Restricted CRM locators stay in gitignored `.data/pa08-cohort-locators.md`. Repo-facing docs and `lib/dcc/passport/seed-manifest.ts` contain display names and identity status only. `memberDeclaredInterests` stays empty. Research-derived notes stay separate. Fabiola and Angelo remain editorial previews. Invitations stay unauthorized. Founder-confirmed identity is not enrollment, consent, membership, or publication approval.

## 11. Resource verification results

**Verified.** Catalog remains 36 resources.

| Resource | Catalog URL result | Classification | Current canonical publisher page |
| --- | --- | --- | --- |
| Blender | `/about/introduction.html` 404 | outdated | `https://docs.blender.org/manual/en/latest/getting_started/about/index.html` reachable |
| Rhizome ArtBase | `/wiki/Main_Page` redirected | outdated path, archive reachable | `https://artbase.rhizome.org/` reachable |
| Pure Data | `/docs/tutorials/pd-tutorial-01` 404 after bot interstitial | outdated; interstitial is access-restricted for automation | `https://puredata.info/docs/tutorials` reachable |
| Media Art Net | `medienkunstnetz.de` address unreachable | unavailable | unchanged; remains `candidate-unverified` |

Blender, Rhizome, and Pure Data catalog URLs were updated to the reachable canonical pages. Media Art Net was kept.

## 12. Authenticated acceptance results

**Verified** on `http://localhost:3035` against isolated Postgres `127.0.0.1:55434/dcc_passport_rehearse`, using the existing dedicated development Clerk test identity. No real participant accounts. No auth bypass.

Browser evidence:

- Existing Clerk development session restored the private Passport.
- Durable save wrote `PA08 Test Maker` at revision 8, then later revisions.
- Public visibility without consent saved as private.
- Public visibility with consent saved, but anonymous `/api/dcc/passport/public` stayed `{"profiles":[]}`.
- Publication request returned 409 `publication_not_allowed` because the binding remains `pending_reconciliation` with no Airtable Person id.
- Withdrawal returned private visibility and consent false.
- Private feedback stored; analytics text was not sent.
- Second browser tab restored the same server profile while the Clerk session was shared.
- Sign-out returned the unsigned `/passport/me` gate.
- Independent unsigned Chrome profile and anonymous HTTP did not leak the private name. Owner and members APIs returned 307.
- Members directory for the signed-in DCC identity listed `Members B` only.
- 390px and 1440px Passport pages had no horizontal overflow. Form labels were present. Keyboard Tab moved focus.

Database fixture tests, distinct from browser evidence: durable-store suite covered tenant isolation, consent/withdrawal, and steward denial.

Remaining acceptance gaps:

- Post-sign-out Clerk re-entry was not re-established in this pass. Clerk MCP stayed unauthenticated after repeated sign-in attempts. CLI `POST /sign_in_tokens` returned `resource_not_found`.
- Browser Member B isolation was not separately signed in.
- `GET /api/dcc/passport/members?tenant=lab` enrolled the signed-in identity into the synthetic `lab` tenant. Fixture tests still isolate lab vs DCC for invented users. This query-param enrollment is a remaining authorization gate.
- On 390px, the sticky Save bar overlapped Sign out.

## 13. Regression comparison

**Verified** for focused local checks.

- Early-access Jest: 5/5 passed.
- Durable-store Jest with local Postgres: 5/5 passed.
- Clerk authorized parties and public routes: 9/9 passed.
- Type-check: 13 inherited, 0 new.
- Full default Jest and production build were not re-run in PA08. PA07 recorded baseline `72c4abbc` at 20 failed / 109 passed suites and the PA07 candidate at 20 failed / 111 passed / 1 skipped suites, with matching failed-suite identities.

## 14. Exact local checkpoint and candidate state

**Verified.** Worktree `/Users/moisessanabria/Documents/website/infra24-pa05-20261226`, branch `feat/dcc-passport-early-access-20261226`, HEAD `1dd6499eba84bce8bec8f776d7988dccbfa68a1a`, parent `72c4abbc`. Checkpoint remains local and unpushed. PA07/PA08 work is an uncommitted dirty candidate. Nothing was committed in PA08.

## 15. PKG local changes and validation

**Verified.** Isolated clone `/Users/moisessanabria/Documents/website/pkg-dcc-ai24-moisesgpt-pa07` at `538235f`. Local uncommitted notes updated without personal data or CRM locators:

- `architecture/passport-collisions.md`
- `architecture/identity.md`
- `architecture/authority-map.md`
- `architecture/passport-steward-mapping.md` (pre-existing PA07 local edit retained)
- `methods/source-reconciliation.md`
- `scopes/dcc.md`

Validators: 07C 48/48, 07E 31/31, 07F 18/18, 07G 10/10, 08A 48/48. PKG was not committed or pushed. Collision boundaries were preserved.

## 16. Remaining founder approvals

- PA07/PA08 candidate commit
- Push
- Hosted SQL apply from the PA07 packet
- Targeted Supabase MCP credential reset
- PostHog `query:read`
- PAT read access to DCC OS `appWoYBRdklcz2RJH`, or confirmation that base is retired
- Clerk MCP reconnect, or another approved development sign-in path for post-sign-out restore
- Tenant query-param enrollment review
- PR rebase/close/merge, including the path from seven open PRs to five
- Production deploy
- Invitations to Fabiola, Angelo, or the remaining eight
- Public profiles
- Clerk/Smart Sign branding

## Authorization bounds observed

No remote push, hosted SQL mutation, CRM write, PR create/close/merge, production deploy, spending, invitation, public profile, or extra implementation commit.

## Decision: local founder review

**GO.** The founder can review the signed-in local Passport against isolated Postgres, including durable save, feedback, consent gating, withdrawal, and unsigned isolation.

## Decision: internal acceptance

**NO-GO.** The candidate is uncommitted. Hosted PA06 contracts are unapplied. PostHog `query:read` is still missing. Post-sign-out Clerk re-entry was not re-established in this pass. Tenant query-param enrollment remains unresolved.

## Decision: Fabiola and Angelo controlled review

**NO-GO.** Invitations are unauthorized. Hosted persistence is not applied. Controlled review should wait for founder approval and a durable non-local store.

## Decision: live ten-person pilot

**NO-GO.** Identities are founder-confirmed, but hosted contracts are incomplete and invitations remain unauthorized. Do not invite the cohort.
