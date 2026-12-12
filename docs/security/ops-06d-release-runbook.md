# OPS-06D release and rollback runbook

This runbook is not authorized for execution. No hosted SQL, DNS edit, Clerk invitation, credential change, or production deployment was performed.

`vercel.json` `ignoreCommand` exits 0 for `local/dminti-ops-consolidation` and exits 1 for every other branch. On Vercel, exit 0 skips the build and exit 1 proceeds, so a push of any other branch, including this one, would build. That command was not changed. Do not push this branch. Production deploy authority stays a separate approval.

## Before any hosted change

1. Take a fresh encrypted backup of project `gpprdwgyllgintrxekzg` and restore it to a disposable local database. Confirm the restore before applying anything.
2. Review the three staged files and apply only those, in order, in a maintenance window:
   - `supabase/staged/20261211130000_ops06b_coverage_and_identity.sql`
   - `supabase/staged/20261211140000_ops06b_role_and_principal.sql`
   - `supabase/staged/20261211150000_ops06d_tenant_rls.sql`
3. Do not replay `supabase/staged/20261208120000_institutional_operations.sql`.
4. Do not insert a row into hosted migration history to account for the fourteen existing tables. Do not invent migration `20261125205617`.
5. Rollback for the enum label is to leave `coordinator` unused. PostgreSQL cannot cheaply drop it. Rollback for the new tables is to stop using them; do not drop them in the same window as a failed application. Rollback for row security is to keep the policies and point the application back at the previous principal only with a separate approval. Do not set `rejectUnauthorized` to false.
6. Create `ops_app` on the hosted database only from the staged file. It is `NOLOGIN`, not a superuser, and does not bypass row security. Put any later connection secret in the production environment. Do not commit a password.
7. Confirm the hosted pool verifies the certificate chain and hostname before a coordinator signs in.

## Identity and import, still unexecuted

1. Create the production Clerk instance of the existing Passport application and list `dcc.miami` and `dminti.infra24.com` on it.
2. Point the Clerk webhook at that instance before relying on it. Do not rotate the webhook secret until that cutover is approved.
3. Replace production Clerk keys only in that approved window. Leave preview keys unchanged until a separate decision.
4. Invite two coordinators. Insert active `coordinator` memberships on the DMINTI organization only after the enum label exists. Do not use `org_admin`.
5. Private import stays outside git. A coordinator previews it. Founder approval is required before any real roster import.
6. DNS for `dminti.infra24.com` stays unchanged unless the host does not already route to this application. A missing route is a separate approval.

## Local evidence required before that window

The schedule Jest file, the access Jest file, `scripts/ops/prove-coordinator-slice.mjs`, and `scripts/ops/prove-schema-reconciliation.mjs` pass on the disposable local databases. The signed-in Clerk journey is blocked without a session; synthetic mobile and desktop screenshots are the UI evidence.
