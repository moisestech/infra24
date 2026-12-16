# OPS-06D schema reconciliation

`origin/main` is still `1b5705c0cb7d4cf4d2bc048e1957994a61ad7da8`. Hosted migration `20261125205617` is not in this repository. This pass did not connect to the hosted project and did not insert a migration-history row.

The hosted column below is the December 11 observation: eight registered migrations, fourteen institutional tables, row security enabled but not forced, zero policies, anonymous and authenticated `SELECT` denied, service role retained, owner `postgres`. The local columns were measured on `127.0.0.1:55434`.

Frozen containment files were hashed in place and were not copied:

- RC-A1 `supabase/staged/20261202160000_legacy_seven_table_containment.sql` at `8d46ae15ce7b8fa2ce7c161c2bc68809084e7d06`, SHA-256 `24be04a967899a760b9156aaf740e44c97b53e66d522458616a4e8446cb8f30f`
- RC-A2 `supabase/staged/20261202170000_announcement_and_claim_containment.sql` at `d6e2795e31b662e40729734bde29704255a820a3`, SHA-256 `32965d1c4a543c9b410654a2679819e063425696f827cb9dc7166ef0f0377a48`

`scripts/ops/hosted-shape.sql` is a synthetic stand-in for that observation. It is not a production dump.

## Classification

| Object | Hosted observation | Local candidate | Class |
| --- | --- | --- | --- |
| Migration `20261125205617` | Registered, source absent from this repo | Not invented | Unsafe or unresolved |
| Fourteen base `institutional_*` tables | Present, unregistered in `supabase/migrations` | Recreated by the local fixture | Present but unregistered |
| Row security enabled, not forced, zero policies | Observed | Reproduced on `dcc_ops_hosted_shape` before the additive files: 14 enabled, 0 forced, 0 policies | Unsafe or unresolved |
| Anonymous `SELECT` | Denied | Denied on the hosted-shaped database | Equivalent and verified |
| `org_memberships.role` | Enum without `coordinator` | Local fixture uses `text`; hosted-shaped uses the enum | Structurally divergent |
| `institutional_coverage_areas`, `institutional_staffing_requirements`, `institutional_staff_identities` | Absent | Added by `supabase/staged/20261211130000_ops06b_coverage_and_identity.sql` | Missing |
| Enum label `coordinator` | Absent | Added only when the column type is an enum; existing `super_admin` row preserved | Missing |
| Forced tenant policies | Absent | `supabase/staged/20261211150000_ops06d_tenant_rls.sql` | Missing |
| `supabase/staged/20261208120000_institutional_operations.sql` | Must not be replayed | Local fixture, includes shared organization tables | Structurally divergent |

## Measured additive result

Fresh database `dcc_ops_fresh` after the fixture plus the three staged files: 17 institutional tables, 17 with forced row security, 17 policies, no `supabase_migrations.schema_migrations` table.

Hosted-shaped database `dcc_ops_hosted_shape` before the additive files: 14 tables, row security enabled, 0 forced, 0 policies. After the three staged files: 17 tables, 17 forced, 17 policies, enum contains `coordinator`, and the pre-existing `super_admin` membership was unchanged. Migration history was not created.

Same-tenant assignment insert succeeded. A forged organization insert and a cross-tenant room reference were rejected. A second transaction on the same connection did not keep the previous organization.
