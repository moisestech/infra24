# PA11 low-cost database recovery plan

Date: 2026-12-26  
Project: `gpprdwgyllgintrxekzg`  
Target: no additional recurring infrastructure spending.  
Status: **plan and synthetic local rehearsal only**. No hosted dump, backup creation, PITR enablement, or restore was performed.

A successful synthetic restoration does not establish that an actual hosted backup exists. Decision E remains **NO-GO** until a suitable hosted recovery artifact and restoration evidence exist.

Official sources used:

- [Database Backups](https://supabase.com/docs/guides/platform/backups)
- [Backup and Restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Download logical backups](https://supabase.com/kb/troubleshooting/download-logical-backups)
- Installed CLI help for `supabase db dump`, `supabase backups list`, and `supabase inspect db` on CLI `2.33.9`

Current official docs recommend `supabase db dump --remote=...`. The installed CLI still accepts `--db-url`, `--linked`, and `--local`. Both forms dump through `pg_dump`. Docker is required for the Supabase CLI dump path.

## Current hosted recovery facts

PA10 CLI read, not repeated as a write:

- `supabase backups list --project-ref gpprdwgyllgintrxekzg` returned `backups: []`
- `pitr_enabled: false`
- `walg_enabled: true`
- region `us-east-2`

Supabase documents that Free-plan projects should export regularly with `db dump` and keep off-site backups. Daily managed backups and PITR are paid-plan features. PITR is a paid add-on and is **not** proposed here.

Physical backups on current Postgres versions are not directly downloadable. A logical dump is the no-cost portable artifact.

## Proposed backup scope

Do not dump the hosted project until the founder separately approves a hosted personal-data export.

When that approval exists, take three logical files, matching the official CLI restore guide:

1. Roles: `supabase db dump --db-url "$DATABASE_URL" -f roles.sql --role-only`
2. Schema: `supabase db dump --db-url "$DATABASE_URL" -f schema.sql`
3. Data: `supabase db dump --db-url "$DATABASE_URL" -f data.sql --use-copy --data-only -x storage.buckets_vectors -x storage.vector_indexes`

Passport-specific objects that must be present after restore:

### Schemas

- `public` DCC tables and functions
- `supabase_migrations.schema_migrations` if the dump includes it; otherwise record migration history separately with a SELECT-only listing after approval
- Hosted platform schemas such as `auth` and `storage` are outside a Passport-only dump. A full-project dump includes them and is a broader personal-data export

### Hosted public DCC tables observed by ChatGPT

- `dcc_clerk_event_receipts`
- `dcc_event_mail_outbox`
- `dcc_event_rsvp_tokens`
- `dcc_event_rsvps`
- `dcc_member_entry_attribution`
- `dcc_member_profile_drafts`
- `dcc_member_publication_audit`
- `dcc_member_publication_grants`
- `dcc_member_reconcile_jobs`
- `dcc_member_reconcile_mutex`
- `dcc_platform_member_bindings`
- `dcc_public_sculpture_snapshots`

Packet tables still absent on hosted: `dcc_institutional_memberships`, `dcc_member_feedback`, `dcc_passport_steward_grants`.

### Functions, triggers, constraints, indexes, RLS, grants

Hosted ChatGPT inspection, PA11M:

- Thirteen existing public DCC functions, empty `search_path`, execute granted to `postgres` and `service_role` only
- Revision trigger function `dcc_bump_member_profile_revision()` is `SECURITY INVOKER`; the other twelve are `SECURITY DEFINER`
- Twelve existing public DCC tables: RLS enabled, FORCE RLS disabled, no policies, ACL `postgres` and `service_role` only
- Anonymous and authenticated DML and EXECUTE denied; service-role DML and EXECUTE allowed

Local reconstructed Passport baseline `dcc_passport_pa09_hosted_rehearse` after the four-file packet:

- schemas: `public` only
- extensions: `pgcrypto`, `plpgsql`
- sequences: `dcc_member_publication_audit_id_seq`
- indexes: 19
- constraints: 72
- triggers: `dcc_member_profile_revision_bump` on `dcc_member_profile_drafts`
- roles present: `anon`, `authenticated`, `postgres`, `service_role`
- RLS enabled, FORCE RLS disabled, 0 policies

This local baseline is not a full hosted clone. The RSVP and mail tables recorded on hosted were not required for the Passport packet rehearsal.

### External integrations and platform configuration not covered by a logical dump

Record these separately, without secrets:

- Clerk development application and instance identifiers
- Vercel project and environment-variable names
- PostHog project `199174` and capture host
- Airtable / CRM locators, which stay in gitignored `.data/`
- Storage object bytes: database backups store Storage metadata only
- Custom role passwords: managed backups do not store them
- Auth password hashes, MFA secrets, and refresh tokens appear in a full `data.sql` dump and must be treated as secrets

## Estimated storage

Synthetic local custom-format dump of the reconstructed Passport baseline: **84,878 bytes**. Encrypted copy: **84,896 bytes**.

Hosted project size was not measured. A hosted size read or dump requires separate approval. Until then, plan for a small Passport dump plus a larger full-project dump if `auth` users must be recovered.

## Required credentials and permissions

- Database password or connection string, stored outside Git and PKG
- Optional Supabase access token only if listing managed backups
- Encryption passphrase stored separately from the dump
- Restore target: disposable local PostgreSQL, not production
- No paid plan change, PITR enablement, or new hosted backup product

Never print connection strings, passwords, or dump contents in reports.

## Encrypted storage requirements

1. Write dumps to a directory outside the Git worktree, or to a gitignored path that is never committed.
2. Encrypt immediately: `openssl enc -aes-256-cbc -pbkdf2 -salt`.
3. Record SHA-256 of the encrypted file.
4. Keep the passphrase in a separate secret store.
5. Delete plaintext dumps after encryption and integrity check.
6. Do not commit dumps, encrypted dumps, or passphrases to GitHub or PKG.

`.gitignore` already excludes `*.backup` and `.data/`. Dump files must still be treated as secrets even if a new ignore rule is added later.

## Proposed commands, credentials omitted

Hosted dump, **unauthorized until founder approval**:

```bash
# DATABASE_URL must be supplied from a secret store. Do not echo it.
supabase db dump --db-url "$DATABASE_URL" -f roles.sql --role-only
supabase db dump --db-url "$DATABASE_URL" -f schema.sql
supabase db dump --db-url "$DATABASE_URL" -f data.sql --use-copy --data-only \
  -x storage.buckets_vectors -x storage.vector_indexes
openssl enc -aes-256-cbc -pbkdf2 -salt -in schema.sql -out schema.sql.enc
openssl dgst -sha256 schema.sql.enc
```

Local synthetic rehearsal, authorized:

```bash
pg_dump -h 127.0.0.1 -p 55434 -U postgres -Fc -f /tmp/passport-synthetic.dump dcc_passport_pa09_hosted_rehearse
openssl enc -aes-256-cbc -pbkdf2 -salt -in /tmp/passport-synthetic.dump -out /tmp/passport-synthetic.dump.enc
openssl dgst -sha256 /tmp/passport-synthetic.dump.enc
openssl enc -d -aes-256-cbc -pbkdf2 -in /tmp/passport-synthetic.dump.enc -out /tmp/passport-synthetic.restored.dump
createdb -h 127.0.0.1 -p 55434 -U postgres dcc_passport_pa11_restore
pg_restore -h 127.0.0.1 -p 55434 -U postgres -d dcc_passport_pa11_restore --no-owner /tmp/passport-synthetic.restored.dump
```

Restore into a disposable local database only. Do not point the restored database at Clerk webhooks, Resend, PostHog, Airtable, or hosted Supabase.

## Local rehearsal evidence, 2026-12-26

Source: synthetic `127.0.0.1:55434/dcc_passport_pa09_hosted_rehearse`  
Restore target: disposable `dcc_passport_pa11_restore`  
No hosted connection. No email, webhook, or external mutation.

| Step | Result |
| --- | --- |
| Backup creation | `pg_dump -Fc` succeeded |
| Encrypted storage | AES-256-CBC PBKDF2 copy created |
| Integrity | Decrypted SHA-256 matched the plaintext dump |
| Restoration | `pg_restore --no-owner` into a new local database |
| Schema comparison | Public table names matched; DCC function names matched |
| Data comparison | Binding counts matched: 4 and 4 |
| Migration application | Four-file packet reapplied twice on the source rehearsal database; PA11 enroll guard present |
| Failure recovery | Created `pa11_failure_probe`, dropped the restore database, restored again; probe table absent |
| Recovery time | Unencrypted dump/restore **0.995 s**; encrypted dump, decrypt, restore, failed-apply, and second restore **0.700 s** |
| Cleanup | Temporary dump files deleted from `/tmp` |

These times measure a tiny local synthetic database. They are not a hosted recovery-time objective.

## Recovery limitations

- No hosted backup artifact currently exists in the CLI listing
- PITR is disabled
- Logical dumps miss Storage object bytes and platform configuration
- Default privileges on a new target can grant more than the dump; official CLI docs say to revoke `anon` and `authenticated` defaults before restore
- A Passport-schema dump does not recover Clerk users or Airtable records
- Restoring onto hosted would replace current hosted state and is unauthorized
- Synthetic restoration does not prove a hosted backup exists

## Proposed retention policy

- Keep 7 daily encrypted logical dumps off-repo
- Keep one pre-migration dump immediately before any later approved hosted apply
- Delete dumps older than 7 days unless a restore investigation is open
- Never retain dumps in GitHub, PKG, or the application worktree

## Founder approval still required

A hosted backup **does** require further founder approval. It is a hosted personal-data export once any Auth, member, RSVP, or mail row exists, and PA11 authorizes the plan and local rehearsal only.

Until that artifact exists and a restore has been proven, hosted migration readiness remains **NO-GO**.
