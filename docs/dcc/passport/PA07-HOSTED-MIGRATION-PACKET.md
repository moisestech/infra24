# PA07 hosted Passport migration packet

Status: **approval-ready, not applied**. No hosted SQL was executed.

Project: `gpprdwgyllgintrxekzg`  
Inspected: 2026-12-26, read-only REST/OpenAPI  
Local rehearsal: `127.0.0.1:55434/dcc_passport_rehearse`

Do not reapply historical `202611*` files blindly. Those tables already exist on hosted and are empty except `dcc_member_reconcile_mutex` (1 row). Re-running them is unnecessary and risks function replacement.

## Preconditions

- Founder approval for hosted SQL.
- Backup or point-in-time recovery confirmed for `gpprdwgyllgintrxekzg`.
- Confirm current hosted counts remain 0 for bindings, drafts, grants, audit, receipts, jobs, and attribution.
- Confirm mutex lease is idle before any write.
- Passport runtime still refuses non-localhost `DCC_PASSPORT_DATABASE_URL` until a later approved cutover.
- No invitations, production deploy, or participant data load in this packet.

## Hosted observation, 2026-12-26

Present:

| Object | Rows | Notes |
| --- | --- | --- |
| `dcc_platform_member_bindings` | 0 | unique Clerk binding table |
| `dcc_clerk_event_receipts` | 0 | |
| `dcc_member_profile_drafts` | 0 | historical columns only; PA06 fields absent |
| `dcc_public_sculpture_snapshots` | 0 | |
| `dcc_member_publication_grants` | 0 | |
| `dcc_member_publication_audit` | 0 | |
| `dcc_member_reconcile_jobs` | 0 | |
| `dcc_member_reconcile_mutex` | 1 | do not dump lease token |
| `dcc_member_entry_attribution` | 0 | |
| `org_memberships` | 1 | organization membership, not Person identity |

Present RPCs: `dcc_capture_clerk_membership_event`, `dcc_capture_member_entry`, `dcc_claim_member_reconcile`, `dcc_finalize_member_reconcile`, `dcc_claim_steward_publication`, `dcc_finalize_steward_publication`, `dcc_return_steward_publication`, `dcc_withdraw_member_publication`.

Missing tables: `dcc_institutional_memberships`, `dcc_member_feedback`, `dcc_passport_steward_grants`.

Missing RPCs: `dcc_save_owner_passport`, `dcc_request_owner_publication`, `dcc_enroll_verified_clerk_member`, `dcc_save_owner_passport_pa06`, `dcc_request_owner_publication_pa06`, `dcc_withdraw_owner_passport_pa06`, `dcc_save_member_feedback`.

Hosted draft columns currently: `binding_id`, `display_name`, `summary`, `practices`, `interests`, `public_links`, `revision`, `public_request_state`, `request_disclosure_version`, `public_requested_at`, `updated_at`.

## Ordered files

Apply only the missing contracts, in this order:

1. `supabase/migrations/20261126021500_dcc_owner_passport_revision_cas.sql`  
   Creates `dcc_save_owner_passport` and `dcc_request_owner_publication`. Required by later PA06 wrappers and historical owner CAS.
2. `supabase/migrations/20261226180000_dcc_passport_pa06_durable_profile.sql`  
   Additive PA06 columns, memberships, steward grants, feedback, enrollment, PA06 save/publication/withdraw, and feedback RPCs.

Skip unless a later inspection shows they are actually absent:

- `20261124130727_dcc_platform_member_event_ledger_20261122220000.sql`
- `20261124130801_dcc_private_profile_and_sculpture_snapshots_20261122233000.sql`
- `20261124130802_dcc_member_reconciliation_queue_20261122235000.sql`
- `20261124130804_dcc_member_entry_attribution_20261122235500.sql`
- `20261125205617_dcc_steward_publication_grants_20261125214000.sql`

## SQL diff summary

`20261126021500` is function-only: two `SECURITY DEFINER` owner RPCs, execute granted to `service_role` only.

`20261226180000` adds:

- draft columns: `website`, `bio`, `practice`, `project`, `offer`, `need`, `show`, `help_mode`, `visibility`, `publication_consent`, `completed_at`, `started_at`, `tour_completed`, `tour_skipped`, `dismissed_milestones`, `tooltip_dismissed`
- checks for lengths, help mode, visibility, and public-requires-consent
- tables `dcc_institutional_memberships`, `dcc_passport_steward_grants`, `dcc_member_feedback`
- functions listed above
- RLS enabled; `anon`/`authenticated` revoked; `service_role` grants only

## Expected schema after apply

Drafts keep historical columns and gain the PA06 fields. One Person remains `(clerk_instance, clerk_user_id)`. Institutional membership is a separate row. Public listing still requires `active` binding, consent, and approved grant.

## Data impact

Hosted member tables are empty, so additive columns default safely. Mutex has one operational row and is not rewritten by these two files. No backfill of participant identities.

## Locks

- `ALTER TABLE ... ADD COLUMN` takes `ACCESS EXCLUSIVE` briefly on empty `dcc_member_profile_drafts`.
- New tables and functions do not rewrite existing member rows.
- Apply in a low-traffic window. Do not run Airtable reconciliation as part of this packet.

## Authorization

Keep fail-closed RLS. Do not grant table reads to `anon` or `authenticated`. Owner writes stay behind verified Clerk identity in the Next.js store, then `service_role` RPC execute. Public directory remains consent-and-review gated.

## Backup

Take a hosted backup or confirm PITR immediately before apply. Record backup id in the approval note.

## Rollback / forward recovery

Preferred recovery is forward-fix. If apply fails mid-file, restore from the pre-apply backup. Do not drop recovered `202611*` tables. PA06 columns can remain unused if runtime stays on localhost. Function rollback, if required after a successful apply, is a later approved `DROP FUNCTION` of only the newly added RPCs.

## Local rehearsal

`scripts/tools/dcc-passport-local-pg.sh` reapplied the recovered files plus PA06 on 2026-12-26. Second run was idempotent: existing relations and columns were skipped. Focused store tests passed, including anonymous denial, Member A/B isolation, synthetic `lab` tenant, consent, withdrawal, and steward grant checks.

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

Expect PA06 columns present, seven RPCs present, RLS enabled, and member counts still 0 until an approved enrollment path is enabled.

## Post-migration tests

- Anonymous `/api/dcc/passport` remains signed-in only.
- `/api/dcc/passport/public` returns only approved consented public profiles.
- Duplicate enrollment returns the same binding.
- Private drafts stay hidden from other members and from tenant `lab`.
- Withdrawal returns visibility to private and consent to false.
- Do not point production Passport at hosted until a separate cutover approval.
