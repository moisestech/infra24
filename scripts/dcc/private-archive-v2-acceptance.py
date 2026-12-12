"""Disposable PostgreSQL v2 acceptance. Synthetic only, no configurable destination."""
import concurrent.futures
import hashlib
import json
import os
import re
from pathlib import Path
import runpy
import subprocess
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[2]
v2 = runpy.run_path(str(ROOT / "scripts/dcc/private-archive-v2.py"))
v1 = runpy.run_path(str(ROOT / "scripts/dcc/private-archive-rehearsal.py"))
canonical, fixture = v2["canonical"], v2["fixture"]
validate, manifest_text = v2["validate"], v2["manifest_text"]
id_map = v2["id_map"]
DB = "dcc_archive_test"
RESTORE = "dcc_archive_restore_v2"
ENV = {"PATH": os.environ["PATH"], "PGPASSWORD": "archive-test-only",
       "PGCONNECT_TIMEOUT": "5", "PGCLIENTENCODING": "UTF8", "LC_ALL": "C.UTF-8"}


def cmd(program, database=DB):
    if database not in (DB, RESTORE):
        raise ValueError("disposable databases only")
    container = os.environ.get("DCC_ARCHIVE_TEST_CONTAINER")
    if container:
        if not re.fullmatch(r"[a-f0-9]{12,64}", container):
            raise ValueError("invalid disposable container id")
        return ["docker", "exec", "-i", "-e", "PGPASSWORD=archive-test-only", container, program,
                "-h", "127.0.0.1", "-p", "5432", "-U", "postgres", "-d", database]
    return [program, "-h", "127.0.0.1", "-p", "55432", "-U", "postgres", "-d", database]


def execute(sql, database=DB, error=None):
    out = subprocess.run(cmd("psql", database) + ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose"],
                         input=sql, text=True, capture_output=True, env=ENV, timeout=60)
    if error:
        if out.returncode == 0 or error not in out.stderr:
            raise AssertionError(f"expected SQLSTATE {error}: {out.stderr}")
    elif out.returncode:
        raise AssertionError(out.stderr)
    return out.stdout.strip()


def lit(value):
    return "'" + value.replace("'", "''") + "'"


def envelope(row):
    validate(row)
    return canonical(row).decode("ascii")


def raw_envelope(row):
    return canonical(row).decode("ascii")


def frozen_manifest(rows):
    text = manifest_text(rows)
    return text, hashlib.sha256(text.encode("ascii")).hexdigest()


def unvalidated_manifest(rows):
    entries = []
    for row in rows:
        encoded = raw_envelope(row)
        entries.append([row["base"], row["table"], row["record"], hashlib.sha256(encoded.encode("ascii")).hexdigest()])
    text = canonical(sorted(entries)).decode("ascii")
    return text, hashlib.sha256(text.encode("ascii")).hexdigest()


def import_sql(batch, rows, manifest=None, sha=None, function="dcc_archive_private.import_batch_v2", check=True):
    encoded = [envelope(row) if check else raw_envelope(row) for row in rows]
    if manifest is None or sha is None:
        text, digest = frozen_manifest(rows) if check else unvalidated_manifest(rows)
        manifest = text if manifest is None else manifest
        sha = digest if sha is None else sha
    array = "ARRAY[" + ",".join(lit(item) for item in encoded) + "]::text[]"
    return f"SELECT {function}({lit(batch)}::uuid,{lit(manifest)},{lit(sha)},{array});"


def restore(batch, database=DB):
    return json.loads(execute(f"SELECT dcc_archive_private.restore_batch_v2({lit(batch)}::uuid);", database))


def restore_map(batch, database=DB):
    return json.loads(execute(f"SELECT dcc_archive_private.restore_id_map_v2({lit(batch)}::uuid);", database))


def batch():
    return str(uuid.uuid4())


def with_payload(row, payload):
    changed = dict(row)
    changed["original_field_json"] = payload
    changed["original_field_json_sha256"] = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    return changed


class PostgresV2Acceptance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if execute("SELECT current_database();") != DB:
            raise AssertionError("not disposable database")
        # CI does not set the override, so the default remains PostgreSQL 17.4.
        # A local disposable cluster may set it when Docker 17.4 cannot start.
        expected = os.environ.get("DCC_ARCHIVE_SERVER_VERSION_NUM", "170004")
        actual = execute("SHOW server_version_num;")
        if actual != expected:
            raise AssertionError(f"disposable postgres {expected} required, found {actual}")
        execute("""
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'archive_untrusted') THEN CREATE ROLE archive_untrusted NOLOGIN; END IF;
END $$;
""")
        if execute("SELECT to_regnamespace('dcc_archive_private') IS NULL;") == "t":
            for name in ("dcc_private_archive_phase1.sql", "dcc_private_archive_phase2_import.sql"):
                execute((ROOT / "supabase/staged" / name).read_text())
        execute((ROOT / "supabase/staged/dcc_private_archive_phase3_v2.sql").read_text())

    def test_305_roundtrip_replay_and_id_map(self):
        rows = [fixture(i) for i in range(305)]
        text, digest = frozen_manifest(rows)
        self.assertEqual(digest, hashlib.sha256(text.encode("ascii")).hexdigest())
        identifier = batch()
        self.assertEqual(execute(import_sql(identifier, rows, text, digest)), "305")
        self.assertEqual(execute(import_sql(identifier, list(reversed(rows)), text, digest)), "0")
        restored = restore(identifier)
        self.assertEqual(restored, [envelope(row) for row in rows])
        for row in rows:
            encoded = json.loads(envelope(row))
            self.assertEqual(encoded["original_field_json"], row["original_field_json"])
            self.assertEqual(encoded["original_name"], row["original_name"])
            self.assertEqual(encoded["source_table_label"], row["source_table_label"])
            self.assertEqual(encoded["captured_at_raw"], row["captured_at_raw"])
            self.assertEqual(encoded["created_time_raw"], row["created_time_raw"])
        self.assertEqual(restore_map(identifier), id_map(rows))
        definition = execute(
            "SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'import_batches_manifest_version_check';")
        self.assertIn("manifest_version", definition)
        self.assertIn("1", definition)
        self.assertIn("2", definition)

    def test_bad_manifest_duplicate_schema_and_v1(self):
        rows = [fixture(310), fixture(311)]
        execute(import_sql(batch(), rows, sha="0" * 64), error="22023")
        other, other_sha = frozen_manifest([fixture(310), fixture(312)])
        execute(import_sql(batch(), rows, manifest=other, sha=other_sha), error="22023")
        execute(import_sql(batch(), [rows[0], rows[0]], check=False), error="22023")
        execute(import_sql(batch(), [dict(rows[0], extra="no")], check=False), error="22023")
        missing = dict(rows[0])
        del missing["snapshot_key"]
        execute(import_sql(batch(), [missing], check=False), error="22023")
        v1_row = v1["fixture"](1)
        v1_text = v1["canonical"](v1_row).decode("ascii")
        v1_manifest = canonical([[v1_row["base"], v1_row["table"], v1_row["record"],
                                  hashlib.sha256(v1_text.encode("ascii")).hexdigest()]]).decode("ascii")
        v1_sha = hashlib.sha256(v1_manifest.encode("ascii")).hexdigest()
        array = "ARRAY[" + lit(v1_text) + "]::text[]"
        execute(f"SELECT dcc_archive_private.import_batch_v2({lit(batch())}::uuid,{lit(v1_manifest)},{lit(v1_sha)},{array});",
                error="22023")
        v2_row = fixture(313)
        execute(import_sql(batch(), [v2_row], function="dcc_archive_private.import_batch"), error="22023")

    def test_malformed_payload_and_ambiguous_time(self):
        row = fixture(320)
        execute(import_sql(batch(), [with_payload(row, "[]")], check=False), error="22023")
        execute(import_sql(batch(), [with_payload(row, "{")], check=False), error="22P02")
        naive = dict(row, captured_at_raw="2026-01-01T00:00:00", captured_at="2026-01-01T00:00:00Z")
        execute(import_sql(batch(), [naive], check=False), error="22023")
        shifted = dict(row, captured_at="2026-01-02T00:00:00Z")
        execute(import_sql(batch(), [shifted], check=False), error="22023")

    def test_iana_parity_restore_replay_and_tamper(self):
        accepted = (
            ("2026-10-19 08:28 America/New_York", "2026-10-19T12:28:00Z"),
            ("2026-01-15 08:28 America/New_York", "2026-01-15T13:28:00Z"),
            ("2026-06-15T15:04:05-04:00", "2026-06-15T19:04:05Z"),
            ("2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z"),
            ("2024-11-02T13:45:10.000Z", "2024-11-02T13:45:10.000Z"),
        )
        for raw, expected in accepted:
            self.assertEqual(v2["canonical_timestamp"](raw), expected)
            self.assertEqual(execute(f"SELECT dcc_archive_private.canonical_timestamp({lit(raw)});"), expected)
        for raw in ("2026-03-08 02:30 America/New_York", "2026-11-01 01:30 America/New_York",
                    "2026-02-31 08:28 America/New_York", "2026-01-15 08:28 Not/AZone"):
            with self.assertRaises(ValueError):
                v2["canonical_timestamp"](raw)
            execute(f"SELECT dcc_archive_private.canonical_timestamp({lit(raw)});", error="22023")
        row = fixture(410)
        row["captured_at_raw"] = "2026-10-19 08:28 America/New_York"
        row["captured_at"] = "2026-10-19T12:28:00Z"
        row["created_time_raw"] = "2026-01-15 08:28 America/New_York"
        row["created_time"] = "2026-01-15T13:28:00Z"
        identifier = batch()
        self.assertEqual(execute(import_sql(identifier, [row])), "1")
        self.assertEqual(execute(import_sql(identifier, [row])), "0")
        restored = json.loads(restore(identifier)[0])
        self.assertEqual(restored["captured_at_raw"], row["captured_at_raw"])
        self.assertEqual(restored["created_time_raw"], row["created_time_raw"])
        self.assertEqual(restored["captured_at"], "2026-10-19T12:28:00Z")
        self.assertEqual(restored["created_time"], "2026-01-15T13:28:00Z")
        digest = hashlib.sha256(envelope(row).encode("ascii")).hexdigest()
        self.assertEqual(execute(
            f"SELECT row_sha256 FROM dcc_archive_private.source_rows WHERE source_record={lit(row['record'])};"), digest)
        tampered = dict(row, captured_at="2026-10-19T12:29:00Z")
        execute(import_sql(batch(), [tampered], check=False), error="22023")
        gap = fixture(411)
        gap["captured_at_raw"] = "2026-03-08 02:30 America/New_York"
        gap["captured_at"] = "2026-03-08T07:30:00Z"
        execute(import_sql(batch(), [gap], check=False), error="22023")
        fold = fixture(412)
        fold["captured_at_raw"] = "2026-11-01 01:30 America/New_York"
        fold["captured_at"] = "2026-11-01T05:30:00Z"
        execute(import_sql(batch(), [fold], check=False), error="22023")

    def test_conflict_rollback(self):
        row = fixture(330)
        identifier = batch()
        execute(import_sql(identifier, [row]))
        execute(import_sql(identifier, [fixture(331)]), error="23505")
        conflict = batch()
        changed = with_payload(row, "{}")
        execute(import_sql(conflict, [fixture(332), changed]), error="23505")
        self.assertEqual(execute(f"SELECT count(*) FROM dcc_archive_private.import_batches WHERE batch_id={lit(conflict)}::uuid;"), "0")
        self.assertEqual(execute(f"SELECT count(*) FROM dcc_archive_private.source_rows WHERE source_record={lit(fixture(332)['record'])};"), "0")
        self.assertEqual(restore(identifier), [envelope(row)])

    def test_concurrent_same_batch(self):
        rows = [fixture(i) for i in range(340, 350)]
        identifier = batch()
        sql = import_sql(identifier, rows)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(execute, [sql, sql]))
        self.assertEqual(sorted(map(int, results)), [0, 10])
        self.assertEqual(restore(identifier), [envelope(row) for row in rows])

    def test_concurrent_conflicting_batches(self):
        row = fixture(360)
        one, two = batch(), batch()
        statements = [import_sql(one, [row]), import_sql(two, [with_payload(row, "{}")])]

        def attempt(sql):
            try:
                return execute(sql)
            except AssertionError as exc:
                if "23505" not in str(exc):
                    raise
                return "conflict"

        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(attempt, statements))
        self.assertEqual(sorted(results), ["1", "conflict"])
        self.assertEqual(execute(
            f"SELECT count(*) FROM dcc_archive_private.import_batches WHERE batch_id IN ({lit(one)}::uuid,{lit(two)}::uuid);"), "1")

    def test_permission_denial(self):
        for role in ("anon", "authenticated", "service_role", "archive_untrusted"):
            for table in ("source_rows", "import_batches", "batch_rows"):
                for sql in (f"SELECT * FROM dcc_archive_private.{table};",
                            f"INSERT INTO dcc_archive_private.{table} DEFAULT VALUES;",
                            f"UPDATE dcc_archive_private.{table} SET {('source_base' if table == 'source_rows' else 'batch_id')}=DEFAULT;",
                            f"DELETE FROM dcc_archive_private.{table};"):
                    execute(f"SET ROLE {role}; {sql}", error="42501")
            for sql in (import_sql(batch(), [fixture(370)]),
                        f"SELECT dcc_archive_private.restore_batch_v2({lit(batch())}::uuid);",
                        f"SELECT dcc_archive_private.restore_id_map_v2({lit(batch())}::uuid);",
                        f"SELECT dcc_archive_private.import_batch_v2({lit(batch())}::uuid,NULL,NULL,NULL);",
                        "SELECT dcc_archive_private.canonical_timestamp('2026-01-01T00:00:00Z');"):
                execute(f"SET ROLE {role}; {sql}", error="42501")

    def test_v1_importer_remains_version_one(self):
        row = v1["fixture"](880)
        text = v1["canonical"](row).decode("ascii")
        manifest = canonical([[row["base"], row["table"], row["record"],
                               hashlib.sha256(text.encode("ascii")).hexdigest()]]).decode("ascii")
        digest = hashlib.sha256(manifest.encode("ascii")).hexdigest()
        identifier = batch()
        array = "ARRAY[" + lit(text) + "]::text[]"
        self.assertEqual(execute(
            f"SELECT dcc_archive_private.import_batch({lit(identifier)}::uuid,{lit(manifest)},{lit(digest)},{array});"), "1")
        self.assertEqual(execute(
            f"SELECT manifest_version FROM dcc_archive_private.import_batches WHERE batch_id={lit(identifier)}::uuid;"), "1")
        execute(f"SELECT dcc_archive_private.restore_batch_v2({lit(identifier)}::uuid);", error="22023")
        self.assertEqual(execute(f"SELECT dcc_archive_private.import_batch({lit(identifier)}::uuid,{lit(manifest)},{lit(digest)},{array});"), "0")

    def test_z_dump_restore(self):
        rows = [fixture(390), fixture(391)]
        identifier = batch()
        execute(import_sql(identifier, rows))
        execute("DROP DATABASE IF EXISTS dcc_archive_restore_v2;")
        execute("CREATE DATABASE dcc_archive_restore_v2;")
        dump = subprocess.run(cmd("pg_dump") + ["--schema=dcc_archive_private", "--no-owner"],
                              env=ENV, capture_output=True, check=True, timeout=60)
        subprocess.run(cmd("psql", RESTORE) + ["-X", "-q", "-v", "ON_ERROR_STOP=1"],
                       input=dump.stdout, env=ENV, capture_output=True, check=True, timeout=60)
        self.assertEqual(restore(identifier, RESTORE), [envelope(row) for row in rows])
        self.assertEqual(restore_map(identifier, RESTORE), restore_map(identifier))
        batches = execute("SELECT batch_id::text FROM dcc_archive_private.import_batches WHERE manifest_version = 2 ORDER BY 1;").splitlines()
        self.assertEqual(execute(
            "SELECT batch_id::text FROM dcc_archive_private.import_batches WHERE manifest_version = 2 ORDER BY 1;",
            RESTORE).splitlines(), batches)
        for table, order in (("source_rows", "source_base,source_table,source_record"),
                             ("import_batches", "batch_id"),
                             ("batch_rows", "batch_id,source_base,source_table,source_record")):
            query = f"SELECT jsonb_agg(to_jsonb(t) ORDER BY {order}) FROM dcc_archive_private.{table} t;"
            self.assertEqual(json.loads(execute(query, RESTORE)), json.loads(execute(query)))
        for role in ("anon", "authenticated", "service_role", "archive_untrusted"):
            execute(f"SET ROLE {role}; SELECT * FROM dcc_archive_private.source_rows;", RESTORE, error="42501")
            execute(f"SET ROLE {role}; SELECT dcc_archive_private.restore_batch_v2({lit(identifier)}::uuid);", RESTORE, error="42501")
            execute(f"SET ROLE {role}; SELECT dcc_archive_private.restore_id_map_v2({lit(identifier)}::uuid);", RESTORE, error="42501")


if __name__ == "__main__":
    unittest.main(verbosity=2)
