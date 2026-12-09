# DMINTI operations release checklist

This checklist does not authorize a production change. A backup by itself is not approval.

1. Staged migration: `supabase/staged/20261208120000_institutional_operations.sql` on branch `local/dminti-ops-consolidation`. It is not under `supabase/migrations`. The release candidate is the tip of that branch. Do not push it.
2. Hosted target remains project `gpprdwgyllgintrxekzg`. The local backup, restore, and RC-A1 `8d46ae1` / RC-A2 `d6e2795` checks passed on a disposable copy. See `docs/security/dcc-03s-local-restore-proof.md`. Do not apply the staged operations file to the hosted project until a separate production window is authorized. A backup by itself is not approval to release.
3. Authentication onboarding: create separate Clerk users for the two coordinators, then active `org_memberships` rows with role `org_admin` on the DMINTI organization only. A reviewer is `viewer`. A fellow is `resident` or `member`. Revocation sets `is_active` false.
4. Deployment isolation: the credential-free demo stays separate from this signed-in workspace. Do not point `dminti-ops.vercel.app` or DNS at this branch until the served build stamp matches `0.1.0-ops` and the commit of this release candidate.
5. Version check: the operations footer shows version, commit, environment, and schema `institutional-ops-0`.
6. Rollback: restore the hosted backup. Do not grant the removed client privileges back. Leave this staged file unapplied.
7. Local import reads a JSON file in the browser, previews duplicates, unresolved identities, provenance, and a summary, then writes to loopback Postgres only after Confirm import. It does not fetch Google Drive. Running it twice does not insert the same source key again.

Local proof: `node scripts/ops/prove-coordinator-slice.mjs` from this worktree. It uses PostgreSQL 17.12 on `127.0.0.1:55434`, database `dcc_ops_schema_test`, and stops nothing on the hosted project. Do not use port 5432. The signed-in page is `/o/{slug}/operations` and needs the existing Clerk session plus `OPS_DATABASE_URL=postgresql://postgres@127.0.0.1:55434/dcc_ops_schema_test`.
