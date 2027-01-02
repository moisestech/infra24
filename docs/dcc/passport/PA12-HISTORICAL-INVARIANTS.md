# PA12 historical enrollment invariants

Date: 2026-12-31  
Scope: local `127.0.0.1:55434/dcc_passport_rehearse` only.  
Hosted Passport tables were not inspected for writes and were not remediated.

Invariant: **active institutional membership cannot belong to an unverified identity.**

An unverified identity is a binding with `state = 'pending_verification'` or `verified_at is null`.

## Leftover PA10 diagnostic subjects

These rows were created by PA10 diagnostic runs on 2026-12-26, before the PA11 enroll correction. They remain in the local rehearsal database as evidence. They were not deleted.

| Clerk subject | Binding | Binding state | verified_at | Membership |
| --- | --- | --- | --- | --- |
| `pa09_1798342089133_unverified` | `87fb1dde-e7a0-40b6-a796-7ede7c4c404c` | `pending_verification` | null | `dcc/active` |
| `pa09_1798342098015_unverified` | `c720edbf-0979-4c3a-89a3-c5929cdc67ee` | `pending_verification` | null | `dcc/active` |

Later PA11 and PA12 unverified subjects on the same database have `pending_verification` and no membership row. That is current behavior, not leftover residue.

`dcc_passport_pa09_hosted_rehearse` had no matching leftover rows at inspection time.

## Local invariant check

Read-only query:

- [`scripts/sql/dcc-passport-local-invariant-check.sql`](../../../scripts/sql/dcc-passport-local-invariant-check.sql)

Runner, localhost only:

```bash
bash scripts/tools/dcc-passport-local-invariants.sh
```

The runner:

- refuses a non-local database URL
- lists every active membership whose identity is unverified
- treats the two PA10 subjects above as preserved diagnostic leftovers
- exits non-zero if any other unverified identity has an active membership
- does not update or delete rows

Historical leftovers do not make current PA11 writes unsafe. They do keep the local database from being a clean post-invariant snapshot until approved remediation.

## Proposed local remediation SQL

File: [`scripts/sql/dcc-passport-local-proposed-remediation.sql`](../../../scripts/sql/dcc-passport-local-proposed-remediation.sql)

The proposal withdraws the two leftover `dcc/active` memberships and leaves the `pending_verification` bindings in place. It does not `DELETE` historical rows. The file ends in `rollback` so a casual apply cannot commit.

This SQL was **not executed**. Hosted remediation remains unauthorized. Decision E is unchanged.

## PA11 enroll-path verification

Current local `dcc_enroll_verified_clerk_member` includes the PA11 guard `p_email_verified is not true`. Direct SQL enroll with `p_email_verified=false` binds `pending_verification` and writes no membership. The leftover PA10 rows stay unchanged.

Local bootstrap [`scripts/tools/dcc-passport-local-pg.sh`](../../../scripts/tools/dcc-passport-local-pg.sh) now applies the additive PA11 file after PA09 so a local rebuild cannot restore the pre-correction enroll body.
