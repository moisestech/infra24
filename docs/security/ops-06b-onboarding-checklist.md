# OPS-06B production onboarding checklist

These steps are not done. They need a separate approval. No production credential, hosted SQL change, or invitation is included in this branch.

1. Review `supabase/staged/20261211130000_ops06b_coverage_and_identity.sql` and `supabase/staged/20261211140000_ops06b_role_and_principal.sql`. Apply them only to the hosted project after that review. The role file adds the enum label `coordinator` when `org_memberships.role` is an enum. It does not rewrite existing rows. PostgreSQL cannot cheaply drop an enum label, so rollback is to leave the label unused.
2. Confirm the hosted pool verifies TLS (`rejectUnauthorized: true` in `lib/ops/database-ssl.mjs`) before any coordinator signs in. Do not turn certificate checks off.
3. Create the `ops_app` principal from the staged file on the hosted database only after approval. It is `NOLOGIN`, not a superuser, and does not bypass row security. Put its connection secret in the production environment as a later change. Do not commit a password.
4. Invite the two coordinators in the production Clerk instance. Copy each verified user id. Insert active `coordinator` memberships on the DMINTI organization only. Do not use `org_admin` as a substitute.
5. Register fellows as pending staff identities. Do not invent Clerk ids for people who have not signed up. Link a pending row only after that person has a verified account.
6. Confirm Today shows confirmed coverage, the next handoff, uncovered intervals, backup availability, and unknown attendance separately from scheduled hours.

Local proof uses synthetic ids on `127.0.0.1:55434`, database `dcc_ops_schema_test`.
