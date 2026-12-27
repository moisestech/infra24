# INFRA24-PA09 execution report

Date: 2026-12-26  
Parents: PA05, PA06, PA07, PA07M, PA07M.1, PA08  
Candidate code: `a26b9ac86a95f2372e771d5c6418b579bcc11511`  
This candidate is a secure development checkpoint. It is not production-ready.

Claim labels: **Verified**, **Implemented but unverified**, **Prepared**, **Blocked**, **Deferred**, **Unauthorized**.

## 1. Starting repository and environment state

**Verified.** Worktree `/Users/moisessanabria/Documents/website/infra24-pa05-20261226`, branch `feat/dcc-passport-early-access-20261226`. PA09 started from checkpoint `1dd6499eba84bce8bec8f776d7988dccbfa68a1a`, parent `72c4abbc7e2693f6e07cdf3cf9322cadf667d1af`, tracking `origin/main`. GitHub remains source of truth: `origin` = `https://github.com/moisestech/infra24.git`.

Local store stayed on isolated Postgres `127.0.0.1:55434/dcc_passport_rehearse` with `DCC_PASSPORT_LOCAL_STORE=true`. Passport runtime still refuses non-localhost database URLs. Next.js ran on `http://localhost:3035`. Clerk publishable key is a development `pk_test` key. `node_modules` remains an untracked symlink and was excluded from commits.

PKG clone `/Users/moisessanabria/Documents/website/pkg-dcc-ai24-moisesgpt-pa07` started at `538235f` with uncommitted non-personal notes.

## 2. Historical PR preservation verification

**Verified.** Original objects still resolve:

| PR | Head | Archive |
| --- | --- | --- |
| #72 | `a718e07e01737cf01a3783c4c8a00d78b1dd31c4` | `refs/archive/pr-72-a718e07e` |
| #87 | `a916cbbeefcae2598884273874fa6cc0a3805cdc` | `refs/archive/pr-87-a916cbbe` |

`git bundle verify .data/pa08-pr-72-87.bundle` succeeded. The bundle contains both archival heads and complete history. Archival refs and the bundle were not pushed. Identity-review and approved-snapshot work from #72 stays **Deferred**.

The founder-approved significant-PR preservation rule remains in `docs/dcc/passport/PA08-PR-PRESERVATION.md`.

## 3. Tenant authorization root cause and correction

**Verified.** `GET /api/dcc/passport/members?tenant=lab` was an authorization bypass, not intentional lab open enrollment. The members route passed the query tenant into `memberPassportContext()`, which always called `dcc_enroll_verified_clerk_member`. That RPC inserted an active membership for any allowed tenant, after which the directory check succeeded. Hostname tenancy in `lib/tenant-host.ts` is unused by Passport APIs. The UI never requested `tenant=lab`.

Smallest correction, without a second identity system:

- Person binding and institutional membership are separate.
- `dcc_bind_verified_clerk_member` creates or returns one Person on `(clerk_instance, clerk_user_id)`.
- DCC Passport entry remains the configured open-enrollment path.
- Lab is deny-by-default unless an active membership already exists.
- Members directory binds the Person, then requires existing active membership. Query parameters cannot create membership.
- Unknown tenants return 400 `invalid_tenant`.
- Steward `?tenant=` only scopes grant checks.
- Missing or ambiguous tenant policy denies enrollment.

Additive local migration: `supabase/migrations/20261226190000_dcc_passport_pa09_tenant_enrollment.sql`. Bind and enroll execute remain granted to `service_role` only.

The accidental PA08 Clerk-bound lab membership was withdrawn locally. Remaining active lab rows are synthetic fixtures.

## 4. Clerk repair outcome

**Verified** for the development sign-in surface. After a stale Next.js RSC cache error, the local server was restarted. `http://localhost:3035/sign-in?redirect_url=%2Fpassport%2Fme` rendered the Clerk development form: Google continue, email continue, and Development mode. Expected development instance remains `relieved-akita-40`.

**Blocked** for independent session restore. Clerk MCP still requires authentication. Sign-in token minting was not used. Human sign-in is required at the URL above. No password, code, or secret was requested.

## 5. Authenticated browser acceptance

**Verified** earlier on this local candidate against isolated Postgres, using the dedicated development Clerk test identity: durable save, consent gating, publication denial while pending reconciliation, withdrawal, private feedback, unsigned isolation, and members listing.

**Blocked** in this PA09 close: the current browser is signed out on `/passport/me`. Independent sign-out and sign-in restore was not completed. Internal acceptance therefore cannot close.

Unsigned `/passport/me` shows `Sign in to edit your private Passport.` and does not show a private display name.

## 6. Durable persistence evidence

**Verified** by local durable-store tests against `127.0.0.1:55434/dcc_passport_rehearse`. Owner save, revision, consent, withdrawal, tenant isolation, and steward denial remain covered by `__tests__/lib/dcc-passport-durable-store.test.ts`.

**Implemented but unverified** for a fresh PA09 signed-in save after the current sign-out. Hosted persistence remains unapplied.

## 7. Privacy and tenant authorization matrix

**Verified** with synthetic fixtures in `__tests__/lib/dcc-passport-tenant-authz.test.ts`. Focused Passport, tenant, durable-store, Clerk authorized-parties, and public-route suites: 5/5 passed, 27/27 tests.

| Case | Expected | Actual |
| --- | --- | --- |
| 1. Anonymous access | Owner, members, steward deny; public directory empty | Unsigned HTTP 307 to sign-in; public `{"profiles":[]}` |
| 2. Authenticated non-member | Directory deny; no membership created | 403 `tenant_membership_required`; memberships `[]` |
| 3. DCC member | Owner Passport enrolls DCC; directory readable | 200; membership `dcc/active` |
| 4. Authorized synthetic lab member | Lab directory readable | 200 |
| 5. Unauthorized lab enrollment | Deny; no lab membership | 403; enroll RPC `enrollment_not_allowed` |
| 6. Cross-tenant profile access | DCC member cannot see lab `Lab Visible` | DCC directory omitted the lab name |
| 7. Cross-tenant membership mutation | DCC member `?tenant=lab` does not create lab membership | 403; membership stayed `dcc/active` |
| 8. Tampered query parameter | `tenant=moonlighter` rejected | 400 `invalid_tenant` |
| 9. Hostname and query conflict | `lab.dcc.miami` plus `?tenant=lab` does not grant lab | 403; membership stayed `dcc/active` |
| 10. Repeated enrollment | Second DCC owner GET is idempotent | One `dcc/active` membership |
| 11. Steward versus ordinary member | Ordinary member 403; explicit DCC grant 200; lab grant absent | Matched |
| 12. Direct API requests bypassing UI | Same server denials without UI | HTTP and route tests exercised the APIs directly |

Public discovery stays separate from membership creation. Unsigned viewports 390, 430, 768, 1024, and 1440 had no horizontal overflow.

## 8. Supabase MCP recovery

**Blocked.** Plugin tools still expose only `mcp_auth`. The founder previously skipped MCP authentication. PA09 kept the read-only REST fallback and did not clear unrelated MCP credentials.

**Verified** REST/OpenAPI against hosted project `gpprdwgyllgintrxekzg`:

- `dcc_platform_member_bindings`, `dcc_member_profile_drafts`, `dcc_member_publication_grants`: count 0
- `dcc_institutional_memberships`, `dcc_member_feedback`, `dcc_passport_steward_grants`: absent
- PA06/PA09 RPCs absent
- `dcc_withdraw_member_publication` present

No hosted SQL was executed.

## 9. Hosted migration packet and rehearsal

**Prepared.** `docs/dcc/passport/PA09-HOSTED-MIGRATION-PACKET.md` is provisional, rehearsed locally, and not applied.

Ordered files:

1. `20261126021500_dcc_owner_passport_revision_cas.sql`
2. `20261226180000_dcc_passport_pa06_durable_profile.sql`
3. `20261226190000_dcc_passport_pa09_tenant_enrollment.sql`

Isolated local rehearsal database `dcc_passport_pa09_hosted_rehearse` first received the historical hosted schema, then the packet. A second apply was idempotent. DCC enroll succeeded. Lab enroll raised `enrollment_not_allowed`. Anonymous membership select was denied.

Hosted apply remains **Unauthorized**.

## 10. PostHog permission and event verification

**Verified** project DCC Miami `199174`. Event-definition reads still work.

| Event | Definition | Notes |
| --- | --- | --- |
| `passport_profile_saved` | present | `last_seen_at` still `2026-12-26T23:06:28.478691Z` |
| `passport_introduction_requested` | absent | Not fabricated |

**Blocked:** `query:read`. `query-trends` and `execute-sql` are not available on this MCP connection. `learn` is also unavailable. Localhost traffic stays excluded from member-activation reporting. Development events are not counted as member activation.

Event contract, emission, HTTP capture, ingestion, queryability, and pilot eligibility remain distinct. Queryability is still blocked.

## 11. Airtable authority status

**Verified** read-only.

| Base | Result | Role |
| --- | --- | --- |
| Live DCC CRM `appWj8TFiOqUyQUfM` | 200, 38 tables | Current People and Prospect authority |
| Documented DCC OS `appWoYBRdklcz2RJH` | 403 | Separate staff-product default; not retired |
| INFRA24 CRM `appYhQ7Hs6s5tFnZB` | 200, 4 tables | Separate base |

No live env change, CRM write, import, or DCC OS retirement.

## 12. Resource and cohort readiness

**Verified.** Catalog remains 36 resources. Media Art Net remains `candidate-unverified`. Blender, Rhizome, and Pure Data keep the PA08 canonical URLs.

Ten founder-confirmed identities remain: nine People records and one prospect-only candidate. Fabiola Larios and Angelo Caruso remain editorial previews. `memberDeclaredInterests` stays empty. Restricted CRM locators stay in gitignored `.data/`. Tracked Passport docs and `seed-manifest.ts` contain display names and identity status only. Invitations remain **Unauthorized**.

## 13. Regression and build results

**Verified.**

- Focused Passport/tenant/durable/auth suites: 27/27 passed
- CI-equivalent Jest subset: 23/23 suites, 141/141 tests
- Type-check: 13 inherited locations, 0 new
- Secret scan: ok
- Production build: success; Passport pages and `/api/dcc/passport/*` emitted
- Full default Jest: 20 failed / 111 passed / 2 skipped suites; 61 failed / 750 passed / 13 skipped tests

Failed suite identities match the inherited baseline:

- `__tests__/api/availability.test.ts`
- `__tests__/api/bookings.test.ts`
- `__tests__/components/BookingForm.test.tsx`
- `__tests__/integration/booking-flow.test.ts`
- `__tests__/integration/dcc-culture-layer.spec.ts`
- `__tests__/integration/dcc-network-theme.spec.ts`
- `__tests__/integration/resin-workshop.spec.ts`
- `__tests__/lib/dcc-crm-graph-route-security.test.ts`
- `__tests__/lib/dcc-culture.test.ts`
- `__tests__/lib/network-builder.test.ts`
- `__tests__/lib/network-graph-3d-layout.test.ts`
- `__tests__/setup.ts`
- `__tests__/utils/ics-generator.test.ts`
- `features/learn-canvas/components/__tests__/chapter-visibility.test.tsx`
- `features/learn-canvas/components/__tests__/course-components.test.tsx`
- `features/learn-canvas/components/interactive/__tests__/FilmstripTimeline.test.tsx`
- `features/learn-canvas/components/interactive/__tests__/MiniMapDensity.test.tsx`
- `features/learn-canvas/data/__tests__/aiVideoTimelineData.test.ts`
- `features/learn-canvas/services/__tests__/workshopService.test.ts`
- `lib/airtable/crm-graph-transform.test.ts`

No candidate-specific Passport suite failed.

## 14. Candidate commit SHA

**Verified.** Scoped candidate commit:

```
a26b9ac86a95f2372e771d5c6418b579bcc11511
feat(passport): secure tenant enrollment and preserve durable early-access candidate
```

Parent: `1dd6499eba84bce8bec8f776d7988dccbfa68a1a`  
32 files, +1472/-83. Excluded `node_modules`, `.data/`, env files, and secrets.

This report is a subsequent documentation commit on the same branch.

## 15. Remote push result and CI state

**Verified.** Normal non-force push of `feat/dcc-passport-early-access-20261226` to `moisestech/infra24`. The reviewed code candidate `a26b9ac86a95f2372e771d5c6418b579bcc11511` was pushed first. This report was then committed and pushed on the same branch. `main` remains `72c4abbc7e2693f6e07cdf3cf9322cadf667d1af`. No PR was created. Archival refs were not pushed.

Push side effects inspected before push:

- Vercel project `moises-sanabrias-projects/infra24`, Git production branch `main`
- `autoAssignCustomDomains` is false
- `vercel.json` ignoreCommand skips only `local/dminti-ops-consolidation`
- GitHub CI runs on `main` / `develop` / `career/**` and pull requests

After push:

- GitHub Actions did not start for either feature-branch push
- Code candidate preview `dpl_GQG26DBQE6BwBZ4HyBd7YrzEJ7Ew` completed Ready at `https://infra24-buvp1aufk-moises-sanabrias-projects.vercel.app`
- Docs commit preview completed Ready at `https://infra24-cjcd3r7yf-moises-sanabrias-projects.vercel.app`
- Branch alias: `https://infra24-git-feat-dcc-passport-8b1986-moises-sanabrias-projects.vercel.app`
- Production remains `dpl_GZmwVBiST3EUiNgmHJyQYU8UMmVy` on `main` `72c4abbc`

The preview is not a production promotion. Passport runtime on that preview still refuses a hosted database URL.

## 16. PKG commit SHA and validators

**Verified.** Local PKG commit, not pushed:

```
e42e740d89e0df52c2431079e644bfbfc617a334
docs(passport): preserve engineering lineage and release authorization contracts
```

Updated existing nodes only: identity, collisions, steward mapping, authority map, source reconciliation, DCC scope. No personal data or CRM locators.

Validators: 07C 48/48, 07E 31/31, 07F 18/18, 07G 10/10, 08A 48/48. PKG working tree clean and ahead of `origin/main` by 1.

## 17. PR convergence decision packet

**Prepared.** Seven open PRs revalidated 2026-12-26. No PR was closed, merged, reopened, or created. Drafts still count toward the five-slot cap.

| PR | Head | Draft | Mergeable | CI | Recommended disposition |
| --- | --- | --- | --- | --- | --- |
| [#127](https://github.com/moisestech/infra24/pull/127) | `68b279dfad191750806971a7bd3727b414fe8344` | no | MERGEABLE / BEHIND | CI success, Vercel success | Keep. Rebase after founder approval. Separate from Passport. |
| [#55](https://github.com/moisestech/infra24/pull/55) | `245b539378f071c8d551523b713a627297d74860` | no | CONFLICTING / DIRTY | Vercel success; no current `test` check | Preserve. Rebase after Passport. |
| [#13](https://github.com/moisestech/infra24/pull/13) | `7a4c28fd0e3ba42f0f1f7b34effaa89c3d4b542e` | no | CONFLICTING / DIRTY | Vercel comments only | Preserve SHA. Retirement candidate after a preservation record. |
| [#88](https://github.com/moisestech/infra24/pull/88) | `05735b367590c88a37af6136fa291c9a87d76663` | yes | MERGEABLE / CLEAN | archive-postgres success | Keep as archive evidence. Base is not `main`. |
| [#90](https://github.com/moisestech/infra24/pull/90) | `477c936dedeaf6c4538194851d325a03d0ea5faf` | yes | MERGEABLE / BEHIND | CI failure 2026-11-28 | Preserve SHA. Resume later. |
| [#94](https://github.com/moisestech/infra24/pull/94) | `62d985d6968ac18c45a7f76a3160ef14e05bccd2` | yes | MERGEABLE / BEHIND | CI failure 2026-12-08 | Preserve SHA. Resume later. |
| [#96](https://github.com/moisestech/infra24/pull/96) | `a8621ac10506cdf7f2e30931ce556d5922841c9c` | yes | MERGEABLE / BEHIND | CI failure 2026-12-09 | Preserve SHA. Resume later. |

Smallest evidence-supported path from seven to five, after approval only: retire or convert #13 and one of #90 / #94 / #96, each with a preservation record. A future Passport PR would need an additional free slot before it is created.

Founder decisions requested, not executed:

1. Approve retirement of #13 after a preservation record, or keep it open.
2. Approve retirement or conversion of one of #90, #94, or #96.
3. Keep #127, #55, and #88 open.

## 18. Seven independent GO/NO-GO decisions

A GO in one category does not authorize another category.

### A. Local founder review

**GO.** The founder can review the local Passport against isolated Postgres, including the unsigned gate, the restored Clerk development sign-in page, tenant authorization tests, and the committed candidate.

### B. Secure, reproducible development candidate

**GO.** Tenant enrollment is corrected, focused security tests passed, the candidate is committed, and the branch is preserved on GitHub. This is a development checkpoint, not an accepted internal release.

### C. Reviewed remote candidate preservation

**GO.** Remote branch SHA matches the reviewed candidate. Production stayed on `main`. Preview deployment completed without promoting production.

### D. Internal authenticated acceptance

**NO-GO.** Independent sign-out and sign-in restore was not completed. Hosted contracts remain unapplied. PostHog `query:read` is still missing.

### E. Hosted migration readiness

**NO-GO.** Isolated rehearsal succeeded, but the packet remains provisional because Supabase MCP inspection is still blocked. Hosted apply remains unauthorized.

### F. Fabiola and Angelo controlled review

**NO-GO.** Invitations are unauthorized. Hosted persistence is not applied. Internal authenticated acceptance is incomplete.

### G. Live ten-person pilot

**NO-GO.** Identities are founder-confirmed, but security acceptance, hosted persistence, consent operations, deployment, and invitations are incomplete.

## 19. Exact remaining founder interventions

- Complete human Clerk development sign-in at `http://localhost:3035/sign-in?redirect_url=%2Fpassport%2Fme` on instance `relieved-akita-40`, then re-run independent sign-out/sign-in restore. Do not send passwords or codes here.
- Targeted Supabase MCP authentication for project-scoped read-only inspection, or approve an equivalent hosted catalog dump.
- Minimum PostHog `query:read` for project `199174`.
- Hosted SQL apply from the PA09 packet, after backup/PITR confirmation.
- PAT read access to DCC OS `appWoYBRdklcz2RJH`, or confirmation that base is retired.
- PR dispositions that restore the five-open-PR cap.
- Production deploy.
- Invitations to Fabiola, Angelo, or the remaining eight.
- Public profiles.
- PKG remote push, if later desired.

## 20. Recommended next Cursor and mobile sprint

Next Cursor sprint: PA10 controlled infrastructure activation, only after founder approval of hosted SQL and a staging environment. Do not invite members in that sprint.

Parallel mobile sprint: PA09M community activation. Use the 36-resource catalog and founder-confirmed identities to prepare personalized pathways and January Ratcliffe gathering onboarding. Do not treat localhost Passport traffic as member activation. Do not send invitations until PA11 is separately approved.

## Authorization bounds observed

No hosted SQL, PR create/close/merge, production deploy, invitation, public profile, PKG push, force push, archival ref push, CRM write, DNS change, or spending.
