# PA09 hosted Passport migration packet

Status: **catalog inspected, rehearsed locally, not ready to apply**. No hosted SQL was executed.

Project: `gpprdwgyllgintrxekzg`  
Catalog inspection: ChatGPT Supabase connection, 2026-12-26 about 9:21 PM ET. Cursor Supabase MCP remained unauthenticated.  
REST/OpenAPI recheck: 2026-12-26 PA10, service-role read only.  
PA11M ACL inspection: ChatGPT SELECT-only PostgreSQL catalog queries, 2026-12-26. No hosted writes.  
Local historical rehearsal: `127.0.0.1:55434/dcc_passport_pa09_hosted_rehearse`

Catalog inspection, migration readiness, and authorization to apply are separate. A successful catalog dump does not make this packet ready to apply, and it does not authorize hosted SQL. ACL inspection alone does not prove that every privileged application route is safe.

Do not reapply historical `202611*` files. Those tables already exist on hosted, and their recorded versions are already in `supabase_migrations.schema_migrations`.

## Preconditions

- Founder approval for hosted SQL.
- A confirmed restore path for `gpprdwgyllgintrxekzg`. PA10 CLI read of `supabase backups list --project-ref gpprdwgyllgintrxekzg` returned `backups: []` and `pitr_enabled: false`. `walg_enabled` was true. No backup was created, and PITR was not enabled. See `docs/dcc/passport/PA11-RECOVERY-PLAN.md`.
- Confirm current hosted counts remain 0 for bindings, drafts, and grants.
- Passport runtime still refuses non-localhost `DCC_PASSPORT_DATABASE_URL` until a later approved cutover.
- No invitations, production deploy, or participant data load in this packet.

## Hosted observation, 2026-12-26 PA10 / PA11M

Independently retrieved by ChatGPT:

- Name `infra24`, status `ACTIVE_HEALTHY`, PostgreSQL `17.4.1.074`, region `us-east-2`
- No hosted writes

Present public tables, all with RLS enabled, FORCE RLS disabled, and no RLS policies:

- `dcc_clerk_event_receipts`
- `dcc_event_mail_outbox`
- `dcc_event_rsvp_tokens`
- `dcc_event_rsvps`
- `dcc_member_entry_attribution`
- `dcc_member_profile_drafts`
- `dcc_member_publication_audit`
- `dcc_member_publication_grants`
- `dcc_member_reconcile_jobs`
- `dcc_member_reconcile_mutex`
- `dcc_platform_member_bindings`
- `dcc_public_sculpture_snapshots`

Exact SQL counts:

| Object | Rows |
| --- | --- |
| `dcc_platform_member_bindings` | 0 |
| `dcc_member_profile_drafts` | 0 |
| `dcc_member_publication_grants` | 0 |

PA10 REST recheck matched those three counts and the three missing tables.

### PA11M table ACL closure

All twelve existing public DCC tables have:

- RLS enabled
- FORCE RLS disabled
- No RLS policies
- Explicit ACL entries for `postgres` and `service_role` only
- Anonymous SELECT, INSERT, UPDATE, and DELETE denied
- Authenticated SELECT, INSERT, UPDATE, and DELETE denied
- Service-role SELECT, INSERT, UPDATE, and DELETE allowed

### PA11M function ACL closure

All thirteen existing public DCC functions have:

- Explicit `postgres` and `service_role` EXECUTE grants
- Anonymous EXECUTE denied
- Authenticated EXECUTE denied
- Service-role EXECUTE allowed
- Explicit empty `search_path`

Functions:

- `dcc_bump_member_profile_revision()`
- `dcc_capture_clerk_membership_event(text,text,text,text,timestamptz,boolean,timestamptz)`
- `dcc_capture_member_entry(uuid,text,text)`
- `dcc_claim_member_reconcile()`
- `dcc_claim_steward_publication(uuid,integer,text,text)`
- `dcc_event_claim_mail(integer)`
- `dcc_event_finish_mail(uuid,uuid,boolean,text)`
- `dcc_event_register_and_queue(text,text,text,text,text,text)`
- `dcc_event_verify_and_queue(text,text,text,text)`
- `dcc_finalize_member_reconcile(uuid,uuid,text,text,text)`
- `dcc_finalize_steward_publication(uuid,uuid,boolean)`
- `dcc_return_steward_publication(uuid,integer,text,text)`
- `dcc_withdraw_member_publication(uuid)`

The revision trigger function is `SECURITY INVOKER`. The remaining twelve are `SECURITY DEFINER`.

This closes the missing DCC-prefixed table and function ACL inspection. It does not by itself prove that every privileged application route is safe.

Missing tables: `dcc_institutional_memberships`, `dcc_member_feedback`, `dcc_passport_steward_grants`.

Present RPC: `dcc_withdraw_member_publication(p_binding uuid)`, returns `text`, PL/pgSQL, SECURITY DEFINER, empty `search_path`. ACL `postgres=X/postgres,service_role=X/postgres`. Anonymous EXECUTE false. Authenticated EXECUTE false. Service-role EXECUTE true.

Live body locks the binding `FOR UPDATE`, raises `binding_missing` with SQLSTATE `23514` if absent, upserts the publication grant to `withdrawn`, clears `claim_token` and `approved_at`, sets the profile draft `public_request_state` to `withdrawal_requested`, clears disclosure version and request timestamp, inserts a withdrawal audit entry, and returns `withdrawn`. That matches the recovered function in `supabase/migrations/20261125205617_dcc_steward_publication_grants_20261125214000.sql`.

Missing RPCs: `dcc_save_owner_passport`, `dcc_request_owner_publication`, `dcc_bind_verified_clerk_member`, `dcc_enroll_verified_clerk_member`, `dcc_save_owner_passport_pa06`, `dcc_request_owner_publication_pa06`, `dcc_withdraw_owner_passport_pa06`, `dcc_save_member_feedback`.

Hosted draft columns: `binding_id uuid NOT NULL`, `display_name text NOT NULL DEFAULT ''`, `summary text NOT NULL DEFAULT ''`, `practices jsonb NOT NULL DEFAULT '[]'`, `interests jsonb NOT NULL DEFAULT '[]'`, `public_links jsonb NOT NULL DEFAULT '[]'`, `revision integer NOT NULL DEFAULT 1`, `public_request_state text NOT NULL DEFAULT 'private'`, `request_disclosure_version text NULL`, `public_requested_at timestamptz NULL`, `updated_at timestamptz NOT NULL DEFAULT now()`.

PA10 REST OpenAPI columns, not previously in the ChatGPT dump:

- `dcc_platform_member_bindings`: `id`, `clerk_instance`, `clerk_user_id`, `state`, `verified_at`, `airtable_person_id`, `account_created_at`, `activated_at`, `created_at`, `updated_at`
- `dcc_member_publication_grants`: `binding_id`, `airtable_person_id`, `slug`, `state`, `claim_token`, `claim_revision`, `consent_version`, `reviewer_subject`, `approved_at`, `updated_at`
- `dcc_member_publication_audit`: `id`, `binding_id`, `action`, `revision`, `reviewer_subject`, `created_at`

## Applied migration history

`supabase_migrations.schema_migrations` exists. Recorded versions:

| Version | Name | Embedded original timestamp |
| --- | --- | --- |
| `20261028225700` | `dcc_event_rsvp` | filename timestamp |
| `20261029011652` | `dcc_event_atomic_mail` | filename timestamp |
| `20261029014731` | `dcc_event_atomic_registration` | filename timestamp |
| `20261124130727` | `dcc_platform_member_event_ledger_20261122220000` | `20261122220000` |
| `20261124130801` | `dcc_private_profile_and_sculpture_snapshots_20261122233000` | `20261122233000` |
| `20261124130802` | `dcc_member_reconciliation_queue_20261122235000` | `20261122235000` |
| `20261124130804` | `dcc_member_entry_attribution_20261122235500` | `20261122235500` |
| `20261125205617` | `dcc_steward_publication_grants_20261125214000` | `20261125214000` |

The five `202611*` names embed earlier original timestamps. Those recovered files are already applied under the later recorded versions. Do not replay them.

Not recorded, and still required:

- `20261126021500_dcc_owner_passport_revision_cas.sql` — RPCs absent
- `20261226180000_dcc_passport_pa06_durable_profile.sql` — tables, columns, and RPCs absent
- `20261226190000_dcc_passport_pa09_tenant_enrollment.sql` — bind RPC absent; enroll RPC absent
- `20261227034338_dcc_passport_pa11_verified_enrollment.sql` — additive PA11 correction; not applied on hosted

## Ordered files

Apply only the missing contracts, in this order:

1. `supabase/migrations/20261126021500_dcc_owner_passport_revision_cas.sql`  
   SHA-256 `8ebf450f251dc7396855adf326db4c064f2fe0e09a3b43f56a9af27b286b0022`  
   Creates `dcc_save_owner_passport` and `dcc_request_owner_publication`. Depends on hosted binding columns `state`, `verified_at`, `airtable_person_id` and draft column `public_request_state`.
2. `supabase/migrations/20261226180000_dcc_passport_pa06_durable_profile.sql`  
   SHA-256 `16eaae14c059613b35678c2c4e660f198797515103b0a732a683ab1e00271cea`  
   Additive PA06 columns, memberships, steward grants, feedback, and PA06 RPCs. `dcc_withdraw_owner_passport_pa06` calls the existing hosted withdraw RPC, then sets draft visibility private, consent false, and `public_request_state` private.
3. `supabase/migrations/20261226190000_dcc_passport_pa09_tenant_enrollment.sql`  
   SHA-256 `3e92368a76c7f50f8e04d92efced5f72175cae7b3483e2a67d6b8871efb55462`  
   Must follow PA06. PA06 creates `dcc_enroll_verified_clerk_member` with open enrollment for both `dcc` and `lab`. PA09 replaces that function, adds bind-only `dcc_bind_verified_clerk_member`, keeps DCC open enrollment, and denies lab enrollment unless an active membership already exists. This preserved file is **not rewritten**. Its enroll function still inserts DCC membership without checking `p_email_verified`.
4. `supabase/migrations/20261227034338_dcc_passport_pa11_verified_enrollment.sql`  
   SHA-256 `d965356102d18f8fae842fdc988880160b09dbf571a0d042acef4cc218aebdd2`  
   Additive PA11 correction created with `supabase migration new dcc_passport_pa11_verified_enrollment`. Replaces the enroll RPC so unverified identity can bind as `pending_verification` and cannot acquire institutional membership. Withdrawn or suspended DCC membership is not reactivated. Lab remains deny-by-default. Execute stays granted to `service_role` only.

Skip:

- `20261124130727_dcc_platform_member_event_ledger_20261122220000.sql`
- `20261124130801_dcc_private_profile_and_sculpture_snapshots_20261122233000.sql`
- `20261124130802_dcc_member_reconciliation_queue_20261122235000.sql`
- `20261124130804_dcc_member_entry_attribution_20261122235500.sql`
- `20261125205617_dcc_steward_publication_grants_20261125214000.sql`

## Compatibility notes

- Hosted withdrawal semantics stay in place. PA06 wraps them and then returns the draft to private.
- Packet RPCs use `SECURITY DEFINER` and empty `search_path`, matching the live withdraw function.
- Bind and enroll execute stay granted to `service_role` only.
- New tables enable RLS and revoke `public`, `anon`, and `authenticated`. Fail-closed access is the ACL revoke, not a public policy. The twelve existing DCC tables already have RLS enabled and no policies.
- Hosted draft `public_request_state` check currently allows `private`, `pending_review`, and `withdrawal_requested`. Packet files do not change that check.
- `20261126021500` is not idempotent on function replace alone in the sense of a first create; `create or replace` makes a second apply safe after the first success.
- PA11 does not rewrite the preserved PA09 lineage. The unexecuted PA09 enroll body remains in `20261226190000` and is replaced only by the later additive file.

## Security advisors

ChatGPT returned informational RLS-enabled-no-policy findings for the twelve public DCC tables. No other DCC-prefixed public object findings were returned.

Project-wide findings, not remediated in this packet:

- 94 RLS enabled without policies INFO
- 1 security definer view ERROR: `public.announcements_feed`
- 20 mutable function search path WARN
- 17 anonymous GraphQL table exposure WARN
- 17 authenticated GraphQL table exposure WARN
- 1 anonymous security definer function executable WARN
- 4 authenticated security definer function executable WARN
- 1 vulnerable PostgreSQL version WARN

Issue [#73](https://github.com/moisestech/infra24/issues/73) remains the existing gate: audit seven legacy public tables without RLS before DCC membership launch. It is adjacent to these advisor findings. It is not Passport apply authorization. Existing containment notes stay in `docs/security/ops-03-release-packets.md`. The `announcements_feed` finding belongs to that earlier containment work.

Hosted PostgreSQL is `17.4.1.074`. The 2026-09-25 changelog describes a later 17.11 minor release. This packet does not upgrade Postgres.

The 2026-04-28 changelog notes that new tables may not be exposed to the Data API automatically. Packet tables are intentionally unexposed to `anon` and `authenticated`.

## Provenance

- Historical membership SQL recovered from closed-unmerged PRs #72 and #87.
- PA06 durable profile recovered locally on checkpoint `1dd6499e`.
- PA09 enrollment correction is required before any hosted enrollment path is enabled.
- PA10 catalog evidence is the ChatGPT inspection plus the PA10 REST recheck.
- PA11M closes the remaining DCC table and function ACL inspection.
- PA11 verified-enrollment correction is additive file `20261227034338`, not a rewrite of `20261226190000`.

## Authorization

Keep fail-closed RLS. Do not grant table reads to `anon` or `authenticated`. Bind and enroll execute stay granted to `service_role` only. Query-parameter tenant selection must not create membership. Unverified identity must not acquire active institutional membership. Verification must come from trusted server-side Clerk data.

## Data impact

Hosted member tables are empty, so additive columns default safely. No backfill of participant identities.

## Locks

- `ALTER TABLE ... ADD COLUMN` takes `ACCESS EXCLUSIVE` briefly on empty `dcc_member_profile_drafts`.
- New tables and functions do not rewrite existing member rows.
- Apply in a low-traffic window.

## Backup

CLI read on 2026-12-26: no listed backups, PITR disabled. Take a hosted backup or confirm another restore path immediately before any later approved apply. Record the backup id in the approval note. Do not enable PITR from this packet. The no-cost logical-dump plan is in `docs/dcc/passport/PA11-RECOVERY-PLAN.md`. A hosted dump still requires separate founder approval.

## Rollback / forward recovery

Preferred recovery is forward-fix. If apply fails mid-file, restore from the pre-apply backup. Do not drop recovered `202611*` tables.

## Local rehearsal

On 2026-12-26 PA10 the isolated database `dcc_passport_pa09_hosted_rehearse` was rebuilt from the five historical Passport files, then received the three packet files. The RSVP tables recorded on hosted were not required for this Passport packet. A second apply was idempotent.

On 2026-12-26 PA11 the same database received the additive fourth file and a second apply of all four packet files. Verification:

- PA06 draft columns present
- packet RPCs present, including `dcc_bind_verified_clerk_member` and the PA11 enroll replacement
- RLS enabled on drafts, memberships, steward grants, and feedback
- unverified enroll created `pending_verification` and no membership row
- verified DCC enroll succeeded
- lab enroll raised `enrollment_not_allowed`
- `anon` select on memberships was denied
- hosted-style `dcc_withdraw_member_publication` set `public_request_state` to `withdrawal_requested`
- `dcc_withdraw_owner_passport_pa06` then set visibility private, consent false, request state private, and grant `withdrawn`
- enroll ACL remained `postgres=X/postgres,service_role=X/postgres` with empty `search_path`

## Verification queries after hosted apply

```sql
select column_name
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'dcc_member_profile_drafts'
 order by ordinal_position;

select proname
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and proname in (
     'dcc_save_owner_passport',
     'dcc_request_owner_publication',
     'dcc_bind_verified_clerk_member',
     'dcc_enroll_verified_clerk_member',
     'dcc_save_owner_passport_pa06',
     'dcc_request_owner_publication_pa06',
     'dcc_withdraw_owner_passport_pa06',
     'dcc_save_member_feedback'
   )
 order by 1;

select relname, relrowsecurity
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and relname in (
     'dcc_member_profile_drafts',
     'dcc_institutional_memberships',
     'dcc_passport_steward_grants',
     'dcc_member_feedback'
   );

select count(*) from public.dcc_platform_member_bindings;
select count(*) from public.dcc_member_profile_drafts;
```

Expect PA06 columns present, eight RPCs present, RLS enabled, and member counts still 0 until an approved enrollment path is enabled. After PA11, unverified enroll must not insert membership.

## Readiness

Catalog inspection: received, including PA11M ACL closure.  
Local four-file rehearsal: succeeded.  
Migration readiness: not claimed. Backup restore path is unconfirmed, hosted apply is unauthorized, and a synthetic local restore is not a hosted recovery artifact.
