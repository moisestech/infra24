# DCC-03S local restore and containment proof

Accepted local checkpoint. This note does not authorize a hosted change.

The encrypted backup lives only in `~/.local/share/dcc-03s-recovery/`. The file that restored is `gpprdwgyllgintrxekzg-20261209T023031Z.dump.gpg`, 71,919 bytes. Two smaller files in that directory are earlier attempts and were not used. The passphrase is not recorded here.

## Backup and restoration

`pg_dump` read the hosted `public` schema through the session pooler. The dump was encrypted with AES-256 before the plaintext file was deleted. GnuPG opened `gpprdwgyllgintrxekzg-20261209T023031Z.dump.gpg` and `pg_restore` loaded it into disposable PostgreSQL 17.12 on `127.0.0.1:55435`, database `dcc_recovery_base`. The restored public table row counts matched the counts taken from the hosted database after the dump. No plaintext dump remained. The local server was stopped after the containment checks below.

Project `gpprdwgyllgintrxekzg` was not modified.

## Frozen SQL

Both files were applied only to `dcc_recovery_base`. Their checksums were the same before and after the run.

| File | Commit | SHA-256 |
| --- | --- | --- |
| `supabase/staged/20261202160000_legacy_seven_table_containment.sql` | `8d46ae15ce7b8fa2ce7c161c2bc68809084e7d06` | `24be04a967899a760b9156aaf740e44c97b53e66d522458616a4e8446cb8f30f` |
| `supabase/staged/20261202170000_announcement_and_claim_containment.sql` | `d6e2795e31b662e40729734bde29704255a820a3` | `32965d1c4a543c9b410654a2679819e063425696f827cb9dc7166ef0f0377a48` |

The files were not edited.

## Results on the restored copy

- Row security is enabled on `artist_tips`, `booking_participants`, `bookings`, `organization_donations`, `resources`, `submission_forms`, and `submissions`.
- `anon` cannot select `bookings`. The statement returned `permission denied for table bookings`.
- `service_role` can still select `bookings` and insert `artist_tips`.
- `announcements_feed` returned 12 rows. Those 12 are the published public Bakehouse rows that match the view predicate. The view returned no row with another status or visibility. `anon` can select the feed.
- `anon` cannot execute `test_as_user`, `test_clear_user`, `consume_claim_token`, or `ensure_membership`. `authenticated` cannot execute `ensure_membership`. `authenticated` and `service_role` can execute the claim and review functions.
- `current_clerk_id` and `is_admin_for_org` are still present. `trg_announcement_status` is still present. `enforce_announcement_transitions` keeps `search_path=""`.

The local server was stopped at the end of this check.
