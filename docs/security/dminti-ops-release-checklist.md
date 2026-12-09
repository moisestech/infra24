# DMINTI operations release checklist

This checklist does not authorize a production change. A backup by itself is not approval.

1. Staged migration: `supabase/staged/20261208120000_institutional_operations.sql` on branch `local/dminti-ops-consolidation`. It is not under `supabase/migrations`.
2. Hosted target remains project `gpprdwgyllgintrxekzg`. Do not apply this file until the DCC-03S encrypted backup restores and RC-A1 `8d46ae1` and RC-A2 `d6e2795` pass on that copy.
3. Authentication onboarding: create separate Clerk users for the two coordinators, then active `org_memberships` rows with role `org_admin` on the DMINTI organization only. A reviewer is `viewer`. A fellow is `resident` or `member`. Revocation sets `is_active` false.
4. Deployment isolation: the credential-free demo stays separate from this signed-in workspace. Do not point `dminti-ops.vercel.app` at this branch until the served build stamp matches `0.1.0-ops` and the commit of this release candidate.
5. Version check: the operations footer shows version, commit, environment, and schema `institutional-ops-0`.
6. Rollback: restore the hosted backup. Do not grant the removed client privileges back. Leave this staged file unapplied.

Local proof uses PostgreSQL 17.12 on `127.0.0.1:55434`, database `dcc_ops_schema_test`. Start it only for that proof. Do not use port 5432.
