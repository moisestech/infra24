# DMINTI operations source inventory

Private record. The prototype archive was not recovered.

| Feature | Source path | Commit or archive | Latest known implementation | Deployed version | Test status | Integration status | Remaining work |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OPS-01A offline prototype | Not in this clone | Issue #92, open | GitHub issue only | Not verified | Not rerun | Not integrated | Need the local archive |
| OPS-02A coordinator review | Not in this clone | Issue #93, open | GitHub issue only | Not verified | 35 tests claimed in a zip that is not on disk | Reference only | Need `ops-02a-coordinator-source.zip` |
| Checkpoint 0c884eb | Absent | Not on GitHub, not in reflog | Unknown | Unknown | Unknown | Missing | Founder must supply the object |
| Checkpoint e1f91bf | Absent | Not on GitHub, not in reflog | Unknown | Unknown | Unknown | Missing | Founder must supply the object |
| dminti-ops.vercel.app | Alias not changed | Unknown deployment | Not inspected | Vercel access previously returned a permissions error | Not verified | Outdated relative to later local work, exact target unknown | Inspect with a credential that can read the project |
| Canonical app | `local/dminti-ops-consolidation` | Current fetched `origin/main` plus the local operations commits | Signed-in Schedule, Availability, and Actions over loopback Postgres | Not deployed | Public-route, role, schedule, and `scripts/ops/prove-coordinator-slice.mjs` | Separate from bookings | Import a local file only after confirmation |
| Security containment | `infra24-security` `d6e2795` | RC-A1 `8d46ae1`, RC-A2 `d6e2795` | Frozen locally | Not applied | Synthetic only | Hosted backup not restored | Blocks hosted migrations on `gpprdwgyllgintrxekzg` |

Searched: this clone, the security and Passport worktrees, reflog, GitHub, Downloads, and Spotlight. No coordinator zip and no git bundle containing those commits. `.local-reference/ops-02a-coordinator/` was checked again while the editable workspace was finished and was still absent, so implementation continued from this module. Commits `0c884eb` and `e1f91bf` stay unavailable and were not searched again.

The local schema candidate `supabase/staged/20261208120000_institutional_operations.sql` is applied only by `scripts/ops/prove-coordinator-slice.mjs` on loopback PostgreSQL 17.12, port 55434, database `dcc_ops_schema_test`. That proof reloads availability, lets a second coordinator edit the same assignment, rejects a stale revision, publishes one roster revision, limits the fellow, and denies anonymous, revoked, cross-tenant, and direct database writes. It was not applied to `gpprdwgyllgintrxekzg`.
