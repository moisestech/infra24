# OPS-06E migration manifest

Do not apply these files to the hosted project in this sprint. Do not replay `supabase/staged/20261208120000_institutional_operations.sql`. Do not insert a row for migration `20261125205617`.

Hosted preflight, read only, before any later approval:

- Confirm eight registered migrations and that the latest version is still `20261125205617`.
- Confirm fourteen `institutional_*` tables, row security enabled, not forced, and zero policies.
- Confirm `org_memberships.role` is the enum without `coordinator`.
- Confirm anonymous and authenticated `SELECT` on those tables is denied.
- Take a fresh encrypted backup of project `gpprdwgyllgintrxekzg` and restore it to a disposable database before applying anything.

## Apply order

1. `supabase/staged/20261211130000_ops06b_coverage_and_identity.sql`
   - SHA-256 `0e8c8a83902c9c4de21a12900bdc0558085dcc7dc255d14aeeaee37992514ec5`
   - Depends on the existing fourteen institutional tables and `organizations`.
   - Adds coverage areas, effective staffing, pending staff identities, and `coverage_area_id` on rooms. Enables row security on the new tables and revokes anonymous access. Does not force row security.
2. `supabase/staged/20261211140000_ops06b_role_and_principal.sql`
   - SHA-256 `dc070e3ba538f10e13c1c655f7bc49de046944cbe633c396036c0f7787831744`
   - Depends on file 1 because it grants the new tables.
   - Adds the enum label `coordinator` only when the column is an enum. Does not rewrite membership rows. Creates `ops_app` as `NOLOGIN`, not a superuser, and without `BYPASSRLS`. Grants institutional DML and `SELECT` on `organizations` and `org_memberships`.
3. `supabase/staged/20261211150000_ops06d_tenant_rls.sql`
   - SHA-256 `fb732c7988a087a5477a6c84a9ba2faea5ec22b5f2fba1510f861ff9b3ae902d`
   - Depends on files 1 and 2.
   - Forces row security, adds tenant policies, and rejects cross-tenant room, venue, assignment, and staff references. Availability rules and exceptions follow their parent submission.

`supabase/staged/20261212100000_ops06e_runtime_principal.sql` is not in the hosted apply order. SHA-256 `0a2553e35ead63f1327e1641e45169387b4b58087a0b607142d1a8ae92adb12a`. It creates local `ops_runtime` as `LOGIN NOINHERIT`, not a superuser, and without `BYPASSRLS`, then grants `ops_app` to it. No password is in git. The application connects as `ops_runtime` and uses `SET LOCAL ROLE ops_app` inside one transaction. A hosted login secret, if approved later, stays outside git.

## Post-apply assertions

- Seventeen institutional tables.
- Seventeen forced policies.
- Enum contains `coordinator` and the previous membership rows are unchanged.
- `ops_app` is not a superuser, cannot bypass row security, and cannot log in.
- A second transaction on the same connection does not keep the previous organization.
- A forged organization insert and a cross-tenant room reference fail.
- `supabase_migrations.schema_migrations` was not rewritten by these files.

## Recovery

Rollback for the enum label is to leave `coordinator` unused. PostgreSQL cannot cheaply drop it. Do not drop the new tables or policies in the same window as a failed apply. Restore the encrypted backup taken in the preflight if the apply leaves the database unusable. Point the application back at the previous pool only with a separate approval, and do not disable certificate verification.

The local proof of this manifest is `scripts/ops/prove-schema-reconciliation.mjs` on `127.0.0.1:55434`. It does not open a hosted connection.
