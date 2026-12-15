# DCC private archive and commercial integrity — Phase 1
Status: synthetic rehearsal only; not a release candidate or hosted migration.

## Reproduce
Run from repository root using Python 3.10+:
```sh
python3 scripts/dcc/private-archive-rehearsal.py
python3 scripts/dcc/commercial-integrity-rehearsal.py
```
The offline scripts generate synthetic fixtures only, use no secrets or network, and test 305 archive records and a single-job USD cash movement contract. Local result: 7 archive + 5 commercial test cases passed. SQLite is not PostgreSQL or a permission test.

## Ownership
Airtable People remains relationship authority; Clerk is authentication authority; existing Passport tables own technical bindings, private drafts and publication permissions. Airtable Jobs & Quotes owns scope, assignment and human approval. Accounting owns verified invoice and payment evidence; private Drive owns agreements and files; Gmail owns correspondence. Archive storage is historical evidence, not another CRM, public Atlas or member identity system. No wholesale People or prospect import. No real identifiers, contact records, source payloads or credentials in this repository.

## Wave 1: historical snapshots only
Export an independently approved, exact record-ID allowlist for one historical snapshot batch, including all original field IDs/types, schema, source IDs, original names, captured timestamps, batch labels, original JSON text, Airtable snapshot row IDs, and private attachment/link references if present. Preserve raw JSON string byte-for-byte, including whitespace, unicode and null. Validate identifiers, payload object and timezone, and reject duplicate keys in the batch. Python canonical envelope v1 is sorted keys, compact JSON, ASCII escaping, UTF-8/ASCII bytes, finite numbers; manifest hashes the sorted arrays [base, table, record, row hash]. For actual export, retain exact manifest list bytes in restricted storage; the rehearsal presently returns only count/version/hash. Never trust a checksum generated solely by the importer; compare to an independently frozen export manifest. Check all fields and type fidelity, unresolved links, attachments and duplicate source identities. Verify the source schema/adapter mapping before using actual data.

The staged SQL is an unapplied design, deliberately not in supabase/migrations. It defines source rows, import batches and membership with unique IDs, checksums, foreign keys, RLS and deny-by-default privileges. No app runtime access, SECURITY DEFINER, public projection or default service-role access. Use a dedicated non-exposed schema, review Data API exposure, and create a separately approved least-privilege operator role with only necessary access and policies. Apply only on a disposable local PostgreSQL database containing stub anon/authenticated/service_role roles. Do not run against a linked project or with hosted credentials. Run the SQL ACL assertions and explicit role-based SELECT/INSERT/UPDATE/DELETE denial tests, RLS/catalog checks, hash tamper checks, transactional import/replay conflict tests, batch membership/count/hash verification, concurrency, and restored export byte equality. SQL has not been executed in Phase 1. Implement atomic PostgreSQL importer with row/batch locks and manifest membership verification before any real import; the Python SQLite rehearsal does not supply it. Confirm PostgreSQL UTF-8 handling and original payload edge cases including duplicate JSON object keys, null characters and precision before transfer; preserve raw text or use encoded bytes when necessary. Separate archived data retention and deletion policies, backup, access logging and restore authorization. Reference: Supabase securing your API / RLS docs.

## Commercial model
Use immutable canonical job identity (source base, table, job record ID); one job to many verified movements. Keep quote, invoice, accepted scope, deposit request and actual receipt distinct. A payment receipt has stable accounting-system + external movement ID, linked job, USD integer cents, settled date, type, settlement status, evidence reference and recorded/verified provenance. Replays of the same event must be no-ops; conflicting contents must fail and require human review. Refunds are distinct actual movements linked to original receipt in future ledger; no implicit reversal. Phase 1 synthetic function only handles single-job settled receipts, refunds, operator payouts, materials and fees. Reject nonsettled, unknown type, wrong job or currency, invalid amount and missing evidence. Multiple-job allocations, refund caps, currency conversion, global unique movement IDs across jobs, cross-provider deduplication, actual evidence validation and database persistence are out of scope; required before integration. An invoice is not cash. Deposits and final receipts are distinct payments, not duplicated invoice totals. Cash after direct payments is not accounting profit or earned revenue; track gross project value, earned DCC revenue, pass-throughs, accrued direct costs, founder labor/time, processing fees and collection separately. QuickBooks remains accounting source, not this rehearsal. Do not count unaccepted quotes, forecasts, pass-through amounts or job components as validated paid projects.

## Release gates
1. Full consumer inventory: exact-branch code and other branches, Airtable linked fields/formulas/automations/interfaces, Make/external integrations, webhooks, scripts, documents and manual workflows. Search misses are not proof of absence.
2. Local PostgreSQL acceptance with synthetic fixture only, tested role grants, transaction atomicity, batch integrity and restore. Pin runtime versions; no hosted secrets.
3. Confirm backup/restore and retention authority; approved restricted export of actual Wave 1 records with independent counts and checksum, encrypted at rest, no payloads in GitHub/chat. Dry-run source readback and verify full ID set.
4. Separate explicit approval for hosted archive import. Verify destination isolation, permissions, manifest, all records and restore in disposable environment; no source deletion.
5. Separate approval to remove Airtable originals only after tested restoration, dependency signoff, reconciliation of changes, and rollback plan. Deletion may change Airtable record IDs on restoration; verify mapping and links, not just text. Capacity relief occurs only after removal.
6. Atlas evidence and observations are Wave 2, with reciprocal links and source review caveats; separately migrate and validate links. No public or operator consent inferred from historical research.
7. Commercial integration only after source-of-truth and ledger contract approval; first real paid project remains manual, never invent payment or assign an unconsenting operator.

No hosted migrations, data transfers, Airtable deletes, main merge, production activation, paid provisioning or outbound communication in Phase 1. Preserve Passport release branch; independent branch from main. Full CI and protected preview are separate release gates. Do not run optional live-key evaluation for this synthetic workstream.

## Acceptance recorded at 58b9153
Head `58b9153` is the timestamp commit after `bf9960d`. Do not revert it. Re-ran the commands in `.github/workflows/dcc-archive-isolated-acceptance.yml` from this worktree. Offline scripts passed 25 tests: rehearsal 7, v2 envelope 4, LIFE OS adapter 2, LIFE OS pilot 2, migration manifest 5, commercial integrity 5. Disposable PostgreSQL passed 19 tests: phase 1 acceptance 9, v2 acceptance 10. Combined result at this head: 44 synthetic tests. The earlier recorded result at `bf9960d` was 38. The difference is this commit's adapter, pilot, and named-zone timestamp coverage.

Local PostgreSQL was 17.12 (`server_version_num` 170012) on `127.0.0.1:55432`, database `dcc_archive_test`, with `DCC_ARCHIVE_TEST_CONTAINER` unset. The v2 script's documented local override `DCC_ARCHIVE_SERVER_VERSION_NUM=170012` was set because this machine did not run the CI image `postgres:17.4` (`170004`). No hosted database was used. Both suites include `test_z_dump_restore`: `pg_dump --schema=dcc_archive_private --no-owner` of the synthetic database, restore into a second disposable database (`dcc_archive_restore`, then `dcc_archive_restore_v2`), then equality of restored envelopes, v2 id maps, batch ids, and `jsonb_agg` of `source_rows`, `import_batches`, and `batch_rows`. Client roles stay denied after restore.

## Restore and source-id reconstruction
Dump only the private archive schema from the disposable database. Restore that dump into another empty disposable database and compare the three tables above before treating the copy as intact. Do not point the dump at a hosted project.

An Airtable restore can mint new record ids. Rebuild links from the stored source identity, not from the new `rec` id. For a v2 row the stored `original_record_id` must equal `source_record`. `restore_id_map_v2` returns `original_record_id`, the snapshot `record` id, `snapshot_key`, and `envelope_sha256`. Join restored Airtable rows to the archive with that map. A newly minted Airtable id is a different identifier even when the field text matches.

## In-repo Airtable readers
This audit is the git tree on this branch. It does not prove that Airtable interfaces, Airtable automations, or Daily Reset are absent. `scripts/dcc/life-os-pilot-acceptance.py` states Daily Reset is outside this repository; the pilot test is a stand-in and does not modify an automation. Interfaces, automations, Make scenarios, and other webhooks are external and not proven absent.

In-repo readers and writers that call Airtable, grouped so a later allowlist can see them:

- Shared client and org config: `lib/airtable/` (`client`, alumni, budget, CRM graph, programming, Oolite CRM people).
- DCC operating reads and signup writes: `lib/dcc/jobs.ts`, `bookings.ts`, `machines.ts`, `services.ts`, `transactions.ts`, `credits.ts`, `mbos.ts`, `change-log.ts`, `os-config.ts`, `fabrication/sprint/live-jobs.ts`, `backoffice/crm-reads.ts`, `community/airtable-atlas.ts`, `signup/upsert-person.ts`.
- Public and org surfaces: alumni directory pages and `/api/organizations/by-slug/[slug]/alumni/airtable`, budget routes, `/api/signage`, `/api/marketing/dcc-network-graph`, DCC signup routes, character-lab interest.
- Memory agent and LIFE OS: `lib/memory-agent/airtable-programming.ts`, `airtable-crm-people.ts`, `lib/life-os/tasks.ts`, `scripts/tools/life-os-tasks.ts`.
- Network builder contact reads and approval writes: `lib/network-builder/read-contacts.ts`, `write-approvals.ts`.
- Oolite import scripts that can write people, programming, sites, workshops, and cohort rows. Those scripts are not the archive importer.

People stays out of Wave 1. The smallest batch is one historical snapshot allowlist.

## Wave 1 approval template
`docs/dcc/wave1-snapshot-allowlist.manifest.json` is one synthetic snapshot row. It is produced by `inventory()` in `scripts/dcc/migration-manifest.py`, so `validate_manifest` accepts it. Counts: `entry_count` 1, disposition `ARCHIVE` 1, lifecycle `inventoried` 1. `approval_state` is `unapproved`. `source_sha256` and `destination_sha256` are null until an independently checked export exists. The `digest` is the checksum of the canonical manifest body. The source key uses the synthetic tokens `appSYNTHSNAP00001`, `tblSYNTHSNAP00001`, and `recSYNTHSNAP00001`. It is not a live record id. Do not export, transfer, or delete source records from this template. Removal stays refused until a separate approval digest matches and the disabled removal executor is replaced on purpose.
