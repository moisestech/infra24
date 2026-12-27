# INFRA24-PA10 execution report

Date: 2026-12-26  
Parents: PA09, candidate `a26b9ac86a95f2372e771d5c6418b579bcc11511`, remote branch head `20ccfef2a58859cc522821a793305ea7f5d23b1d`  
This report preserves PA10 evidence. The two new tenant tests are diagnostic reproductions of unresolved authorization behavior, not passing security acceptance. No hosted SQL, push, PR, deploy, invitation, or spending was performed.

Claim labels: **Verified**, **Implemented but unverified**, **Prepared**, **Blocked**, **Deferred**, **Unauthorized**.

Catalog inspection, migration readiness, and authorization to apply are separate.

## 1. Revalidated baseline

**Verified.** Branch `feat/dcc-passport-early-access-20261226`. HEAD `20ccfef2` matches origin. `main` remains `72c4abbc`. Candidate `a26b9ac8` is an ancestor of HEAD. Working tree started clean except untracked `node_modules`. Local Postgres `127.0.0.1:55434` and Next.js `http://localhost:3035` were up. Local Clerk publishable key is a development `pk_test` key. Passport store remains localhost-only.

## 2. Hosted catalog reconciliation

**Verified** from the ChatGPT inspection and a PA10 REST recheck. Details are in `docs/dcc/passport/PA09-HOSTED-MIGRATION-PACKET.md`.

- Twelve public DCC tables present, RLS enabled, FORCE RLS disabled, no policies
- Bindings, drafts, and grants remain 0
- Memberships, feedback, and steward grants remain absent
- Eight packet RPCs remain absent
- `dcc_withdraw_member_publication(uuid)` remains present and matches the recovered withdrawal body
- Recorded migration history contains the five `202611*` files and three earlier RSVP files. Packet versions `20261126021500`, `20261226180000`, and `20261226190000` are not recorded
- REST OpenAPI confirmed binding, grant, and audit columns required by the packet

**Blocked** for remaining ACL dumps on the nine non-core DCC tables and on DCC functions other than withdraw. Exact SELECT-only queries are in the packet.

## 3. Migration comparison

**Verified** against the hosted baseline. No SQL incompatibility required a packet rewrite.

- `20261126021500` creates save/request RPCs against existing binding and draft columns
- `20261226180000` adds PA06 columns and tables, and wraps the live withdraw RPC
- `20261226190000` must follow PA06 because PA06 enrolls both `dcc` and `lab`, while PA09 restores DCC-only open enrollment
- The five recorded `202611*` files must not be replayed

## 4. Backup and PITR

**Verified** read-only. `supabase backups list --project-ref gpprdwgyllgintrxekzg` returned `backups: []`, `pitr_enabled: false`, `walg_enabled: true`, region `us-east-2`. No backup was created. PITR was not enabled. A restore path is not confirmed.

## 5. Local rehearsal

**Verified** on rebuilt `dcc_passport_pa09_hosted_rehearse`. Historical Passport baseline applied, then the three packet files, then a second idempotent apply.

- PA06 columns present
- eight packet RPCs present
- RLS enabled on the packet tables
- DCC enroll succeeded
- lab enroll raised `enrollment_not_allowed`
- `anon` membership select denied
- withdraw set grant `withdrawn`; PA06 wrap returned the draft to private

Tenant and durable-store suites: 2 suites, 15 tests, passed. New local tests cover unverified email and withdrawn DCC membership.

## 6. Authorization findings

**Verified** locally, not patched:

- Unverified email: owner GET returns 409 `verify_account_first`, binding stays `pending_verification`, and DCC open enrollment still inserts an active `dcc` membership row
- Withdrawn DCC membership: members directory returns 403 `tenant_membership_required`; owner GET still returns 200 because `memberPassportContext()` does not re-check institutional membership state
- Duplicate DCC enrollment remains idempotent
- Cross-tenant directory isolation remains denied
- Publication withdrawal remains covered by the durable-store suite

## 7. Authenticated acceptance

**Verified** for the unsigned gate. `/passport/me` shows `Sign in to edit your private Passport.` Unsigned owner, members, lab, and steward APIs return 307 to sign-in. Public directory returns `{"profiles":[]}`. The development sign-in form rendered Google continue, email continue, and Development mode.

**Blocked** for independent sign-out and sign-in restore. The current browser is signed out. Clerk MCP `whoami` still requires authentication. No password, code, or token was requested or minted.

## 8. PostHog

**Verified** project DCC Miami `199174`. Event-definition reads work. `query-trends` and `execute-sql` are not available. `learn` is not available.

Nine observed definitions remain present: onboarding started/step/completed, help mode, tour started/completed, profile saved, resource opened, feedback submitted. `passport_tour_skipped`, `passport_tooltip_opened`, and `passport_introduction_requested` are absent. Localhost traffic stays excluded by the project test-account filter. Development events are not member activation.

## 9. Seven decisions

A GO in one category does not authorize another.

### A. Local founder review

**GO.** The founder can review the local Passport, unsigned gate, restored sign-in page, tenant tests, and updated packet.

### B. Secure, reproducible development candidate

**GO.** Candidate code remains `a26b9ac8`. PA10 added local tests and documentation only.

### C. Reviewed remote candidate preservation

**GO.** Remote branch head remains `20ccfef2`. No additional push was made.

### D. Internal authenticated acceptance

**NO-GO.** Independent sign-out and sign-in restore was not completed.

### E. Hosted migration readiness

**NO-GO.** Catalog inspection succeeded. Local rehearsal succeeded. Readiness is still withheld because the restore path is unconfirmed, remaining ACL queries are outstanding, and hosted apply is unauthorized.

### F. Fabiola and Angelo controlled review

**NO-GO.** Invitations remain unauthorized. Hosted persistence is unapplied. Internal acceptance is incomplete.

### G. Live ten-person pilot

**NO-GO.** Security acceptance, hosted persistence, consent operations, deployment, and invitations remain incomplete.

## 10. Founder decision packet

None of these were executed:

1. Complete local Clerk sign-in at `http://localhost:3035/sign-in?redirect_url=%2Fpassport%2Fme`, then allow independent restore verification
2. Optional ChatGPT SELECT-only ACL dump from the packet queries
3. Confirm a restore path before any hosted SQL approval
4. Hosted SQL apply, separately authorized, after that restore confirmation
5. PostHog `query:read`
6. Local docs commit, if wanted
7. Later: PR cap, production, invitations, public profiles, PKG push
