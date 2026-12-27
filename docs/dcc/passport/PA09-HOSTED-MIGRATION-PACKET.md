# PA09 hosted Passport migration packet

Status: **provisional, rehearsed locally, not applied**. No hosted SQL was executed.

Project: `gpprdwgyllgintrxekzg`  
Inspected: 2026-12-26, read-only REST/OpenAPI. Supabase MCP authentication was skipped, so hosted grants, advisors, and live function bodies were not re-read through MCP.  
Local historical rehearsal: `127.0.0.1:55434/dcc_passport_pa09_hosted_rehearse`

Do not reapply historical `202611*` files blindly. Those tables already exist on hosted.

## Preconditions

- Founder approval for hosted SQL.
- Backup or point-in-time recovery confirmed for `gpprdwgyllgintrxekzg`.
- Confirm current hosted counts remain 0 for bindings, drafts, and grants.
- Passport runtime still refuses non-localhost `DCC_PASSPORT_DATABASE_URL` until a later approved cutover.
- No invitations, production deploy, or participant data load in this packet.

## Hosted observation, 2026-12-26 PA09

Present:

| Object | Rows | Notes |
| --- | --- | --- |
| `dcc_platform_member_bindings` | 0 | unique Clerk binding table |
| `dcc_member_profile_drafts` | 0 | historical columns only |
| `dcc_member_publication_grants` | 0 | |

Missing tables: `dcc_institutional_memberships`, `dcc_member_feedback`, `dcc_passport_steward_grants`.

Missing RPCs: `dcc_save_owner_passport`, `dcc_request_owner_publication`, `dcc_enroll_verified_clerk_member`, `dcc_bind_verified_clerk_member`, `dcc_save_owner_passport_pa06`, `dcc_request_owner_publication_pa06`, `dcc_withdraw_owner_passport_pa06`, `dcc_save_member_feedback`.

Present RPC: `dcc_withdraw_member_publication`.

Hosted draft columns currently: `binding_id`, `display_name`, `summary`, `practices`, `interests`, `public_links`, `revision`, `public_request_state`, `request_disclosure_version`, `public_requested_at`, `updated_at`.

## Ordered files

Apply only the missing contracts, in this order:

1. `supabase/migrations/20261126021500_dcc_owner_passport_revision_cas.sql`  
   Creates `dcc_save_owner_passport` and `dcc_request_owner_publication`.
2. `supabase/migrations/20261226180000_dcc_passport_pa06_durable_profile.sql`  
   Additive PA06 columns, memberships, steward grants, feedback, and PA06 RPCs.
3. `supabase/migrations/20261226190000_dcc_passport_pa09_tenant_enrollment.sql`  
   Splits Person binding from institutional membership. DCC remains the configured open-enrollment tenant. Lab enrollment is denied unless an active membership already exists.

Skip unless a later inspection shows they are actually absent:

- `20261124130727_dcc_platform_member_event_ledger_20261122220000.sql`
- `20261124130801_dcc_private_profile_and_sculpture_snapshots_20261122233000.sql`
- `20261124130802_dcc_member_reconciliation_queue_20261122235000.sql`
- `20261124130804_dcc_member_entry_attribution_20261122235500.sql`
- `20261125205617_dcc_steward_publication_grants_20261125214000.sql`

## Provenance

- Historical membership SQL recovered from closed-unmerged PRs #72 and #87.
- PA06 durable profile recovered locally on checkpoint `1dd6499e`.
- PA09 enrollment correction is new and required before any hosted enrollment path is enabled.

## Authorization

Keep fail-closed RLS. Do not grant table reads to `anon` or `authenticated`. Bind and enroll execute stay granted to `service_role` only. Query-parameter tenant selection must not create membership.

## Data impact

Hosted member tables are empty, so additive columns default safely. No backfill of participant identities.

## Locks

- `ALTER TABLE ... ADD COLUMN` takes `ACCESS EXCLUSIVE` briefly on empty `dcc_member_profile_drafts`.
- New tables and functions do not rewrite existing member rows.
- Apply in a low-traffic window.

## Backup

Take a hosted backup or confirm PITR immediately before apply. Record backup id in the approval note.

## Rollback / forward recovery

Preferred recovery is forward-fix. If apply fails mid-file, restore from the pre-apply backup. Do not drop recovered `202611*` tables.

## Local rehearsal

On 2026-12-26 the isolated database first received the historical hosted tables and RPCs, then the three packet files. A second apply was idempotent. Verification:

- PA06 draft columns present
- eight packet RPCs present, including `dcc_bind_verified_clerk_member`
- RLS enabled on drafts, memberships, steward grants, and feedback
- DCC enroll succeeded for a synthetic subject
- lab enroll raised `enrollment_not_allowed`
- `anon` select on memberships was denied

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

Expect PA06 columns present, eight RPCs present, RLS enabled, and member counts still 0 until an approved enrollment path is enabled.

## Missing evidence

Supabase MCP remained unauthenticated after the founder skipped the authentication prompt. Hosted function bodies, grants, and advisors were not re-read through MCP. REST/OpenAPI confirmed table and RPC presence only. The packet stays provisional until that read-only MCP inspection succeeds or an equivalent hosted catalog dump is approved.
