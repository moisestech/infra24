"""Approval-gated local pilot for ten snapshot records.

The default manifest commands still refuse live reads. This runner fetches
nothing unless --approval B01-02N-10 is present and the frozen id file is a
mode 600 file outside the repository.
"""
import argparse
import hashlib
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
import unittest
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[2]
V2 = runpy.run_path(str(Path(__file__).with_name("private-archive-v2.py")))
FROZEN_PATH = Path("/tmp/dcc-archive-pilot/frozen-ids.txt")
PILOT_DIR = Path("/tmp/dcc-archive-pilot")
APPROVAL = "B01-02N-10"
TABLE_NAME = "CRM Audit Snapshots"
SNAPSHOT_FIELDS = (
    "Snapshot Key", "Source Table", "Original Record ID", "Original Name",
    "Captured At", "Original Field JSON", "Audit Batch",
)
REC = re.compile(r"rec[A-Za-z0-9]{14}\Z")
REC_FIND = re.compile(r"rec[A-Za-z0-9]{14}")
ID = re.compile(r"(?:app|tbl|rec)[A-Za-z0-9]{14}\Z")
RETENTION_MARKERS = ("retention", "do not delete", "legal hold")
ENV_PATH = Path("/Users/moisessanabria/Documents/website/infra24/.env.local")
DISPOSABLE_DATA_DIR = "/tmp/dcc-archive-pg17"
PILOT_DB = "dcc_archive_pilot"
RESTORE_DB = "dcc_archive_pilot_restore"


class Stop(Exception):
    pass


def assert_outside_repo(path):
    resolved = path.resolve()
    root = ROOT.resolve()
    if resolved == root or root in resolved.parents:
        raise Stop("frozen id file is inside the repo")
    return resolved


def load_frozen(path):
    resolved = assert_outside_repo(Path(path))
    if not resolved.is_file():
        raise Stop("frozen id file missing")
    if stat.S_IMODE(resolved.stat().st_mode) != 0o600:
        raise Stop("frozen id file mode")
    lines = [line.strip() for line in resolved.read_text(encoding="utf-8").splitlines() if line.strip()]
    if len(lines) != 10 or len(set(lines)) != 10 or any(REC.fullmatch(line) is None for line in lines):
        raise Stop("frozen id membership")
    return lines


def embedded_reference_count(payloads):
    return sum(len(REC_FIND.findall(text)) for text in payloads)


def retention_exception_count(payloads):
    count = 0
    for text in payloads:
        lowered = text.lower()
        if any(marker in lowered for marker in RETENTION_MARKERS):
            count += 1
    return count


def catalog_text(fields):
    catalog = []
    for field in fields:
        if field.get("name") not in SNAPSHOT_FIELDS:
            continue
        if not isinstance(field.get("id"), str) or not isinstance(field.get("type"), str):
            raise Stop("field catalog")
        catalog.append({"id": field["id"], "name": field["name"], "type": field["type"]})
    if sorted(item["name"] for item in catalog) != sorted(SNAPSHOT_FIELDS):
        raise Stop("field catalog")
    catalog.sort(key=lambda item: item["id"])
    return json.dumps(catalog, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def build_envelope(base, table, catalog, record):
    if not isinstance(record, dict) or set(record) < {"id", "createdTime", "fields"}:
        raise Stop("source record shape")
    fields = record["fields"]
    if not isinstance(fields, dict):
        raise Stop("source record shape")
    payload = fields.get("Original Field JSON")
    if not isinstance(payload, str):
        raise Stop("raw json is not text")
    try:
        parsed = json.loads(payload)
    except json.JSONDecodeError:
        raise Stop("raw json is not text") from None
    if not isinstance(parsed, dict):
        raise Stop("raw json is not text")
    try:
        captured = V2["canonical_timestamp"](fields.get("Captured At"))
        created = V2["canonical_timestamp"](record.get("createdTime"))
    except (TypeError, ValueError):
        raise Stop("timestamp rejected") from None
    row = {
        "audit_batch": fields.get("Audit Batch"),
        "base": base,
        "captured_at": captured,
        "captured_at_raw": fields.get("Captured At"),
        "created_time": created,
        "created_time_raw": record.get("createdTime"),
        "field_catalog_json": catalog,
        "original_field_json": payload,
        "original_field_json_sha256": V2["payload_sha"](payload),
        "original_name": fields.get("Original Name"),
        "original_record_id": fields.get("Original Record ID"),
        "record": record.get("id"),
        "snapshot_key": fields.get("Snapshot Key"),
        "source_record": fields.get("Original Record ID"),
        "source_table_label": fields.get("Source Table"),
        "table": table,
    }
    if any(not isinstance(value, str) for value in row.values()):
        raise Stop("source record shape")
    try:
        V2["validate"](row)
    except ValueError:
        raise Stop("envelope rejected") from None
    return row


def membership_matches(frozen, returned):
    return set(frozen) == set(returned) and len(frozen) == 10


def load_local_env(path=ENV_PATH):
    if not path.is_file():
        raise Stop("credential missing")
    values = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    token = values.get("AIRTABLE_API_KEY")
    base = values.get("AIRTABLE_BASE_ID_DCC_CRM")
    if not token or not base or ID.fullmatch(base) is None or not base.startswith("app"):
        raise Stop("credential missing")
    return token, base


def airtable_json(token, url):
    request = urllib.request.Request(url, headers={"Authorization": "Bearer " + token})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise Stop("source read failed status %s" % exc.code) from None
    except (urllib.error.URLError, json.JSONDecodeError, TimeoutError):
        raise Stop("source read failed") from None


def find_table(token, base):
    payload = airtable_json(token, "https://api.airtable.com/v0/meta/bases/%s/tables" % base)
    matches = [table for table in payload.get("tables", []) if table.get("name") == TABLE_NAME]
    if len(matches) != 1 or ID.fullmatch(str(matches[0].get("id", ""))) is None:
        raise Stop("snapshot table")
    return matches[0]["id"], catalog_text(matches[0].get("fields", []))


def fetch_records(token, base, table, frozen):
    records = []
    query = urllib.parse.urlencode([("fields[]", name) for name in SNAPSHOT_FIELDS])
    for record_id in frozen:
        url = "https://api.airtable.com/v0/%s/%s/%s?%s" % (base, table, record_id, query)
        payload = airtable_json(token, url)
        if payload.get("id") != record_id:
            raise Stop("membership mismatch")
        records.append(payload)
    if not membership_matches(frozen, [record["id"] for record in records]):
        raise Stop("membership mismatch")
    return records


def openssl(args, data=None):
    result = subprocess.run(["openssl", *args], input=data, capture_output=True, check=False)
    if result.returncode != 0:
        raise Stop("encryption failed")
    return result.stdout


def encrypt_bytes(payload, key_path, out_path):
    openssl(["enc", "-aes-256-cbc", "-pbkdf2", "-salt", "-pass", "file:%s" % key_path, "-out", str(out_path)], payload)
    os.chmod(out_path, 0o600)
    decrypted = openssl(["enc", "-d", "-aes-256-cbc", "-pbkdf2", "-pass", "file:%s" % key_path, "-in", str(out_path)])
    if decrypted != payload:
        raise Stop("encryption round trip failed")
    return decrypted


def write_key(path):
    descriptor = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(descriptor, hashlib.sha256(os.urandom(32)).hexdigest().encode("ascii") + b"\n")
    finally:
        os.close(descriptor)


def psql(database, sql, error=None):
    if database not in ("postgres", PILOT_DB, RESTORE_DB):
        raise Stop("database is not disposable")
    env = os.environ.copy()
    env.update({"PGPASSWORD": "archive-test-only", "PGCONNECT_TIMEOUT": "5", "PGCLIENTENCODING": "UTF8", "LC_ALL": "C"})
    binary = "/opt/homebrew/opt/postgresql@17/bin/psql"
    if not Path(binary).is_file():
        binary = "psql"
    result = subprocess.run(
        [binary, "-h", "127.0.0.1", "-p", "55432", "-U", "postgres", "-d", database, "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose"],
        input=sql, text=True, capture_output=True, env=env, timeout=120,
    )
    if error:
        if result.returncode == 0 or error not in result.stderr:
            raise Stop("access denial failed")
        return ""
    if result.returncode != 0:
        raise Stop("disposable database unavailable")
    return result.stdout.strip()


def assert_disposable():
    if psql("postgres", "SHOW data_directory;") != DISPOSABLE_DATA_DIR:
        raise Stop("database is not the disposable cluster")


def lit(value):
    return "'" + value.replace("'", "''") + "'"


def apply_schema():
    assert_disposable()
    psql("postgres", "DROP DATABASE IF EXISTS %s;" % RESTORE_DB)
    psql("postgres", "DROP DATABASE IF EXISTS %s;" % PILOT_DB)
    psql("postgres", "CREATE DATABASE %s;" % PILOT_DB)
    psql("postgres", """
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'archive_untrusted') THEN CREATE ROLE archive_untrusted NOLOGIN; END IF;
END $$;
""")
    for name in ("dcc_private_archive_phase1.sql", "dcc_private_archive_phase2_import.sql", "dcc_private_archive_phase3_v2.sql"):
        psql(PILOT_DB, (ROOT / "supabase/staged" / name).read_text(encoding="utf-8"))


def import_rows(rows):
    try:
        encoded = [V2["canonical"](row).decode("ascii") for row in rows]
        text = V2["manifest_text"](rows)
    except (TypeError, ValueError, UnicodeError):
        raise Stop("envelope rejected") from None
    digest = hashlib.sha256(text.encode("ascii")).hexdigest()
    batch = str(uuid.uuid4())
    array = "ARRAY[" + ",".join(lit(item) for item in encoded) + "]::text[]"
    inserted = psql(PILOT_DB, "SELECT dcc_archive_private.import_batch_v2(%s::uuid,%s,%s,%s);" % (lit(batch), lit(text), lit(digest), array))
    replay = psql(PILOT_DB, "SELECT dcc_archive_private.import_batch_v2(%s::uuid,%s,%s,%s);" % (lit(batch), lit(text), lit(digest), array))
    if inserted != "10" or replay != "0":
        raise Stop("import count mismatch")
    try:
        restored = json.loads(psql(PILOT_DB, "SELECT dcc_archive_private.restore_batch_v2(%s::uuid);" % lit(batch)))
    except json.JSONDecodeError:
        raise Stop("restore mismatch") from None
    expected = [V2["canonical"](row).decode("ascii") for row in sorted(rows, key=lambda item: (item["base"], item["table"], item["record"]))]
    if restored != expected:
        raise Stop("restore mismatch")
    try:
        mapping = json.loads(psql(PILOT_DB, "SELECT dcc_archive_private.restore_id_map_v2(%s::uuid);" % lit(batch)))
    except json.JSONDecodeError:
        raise Stop("restore mismatch") from None
    by_record = {row["record"]: row for row in rows}
    if len(mapping) != 10:
        raise Stop("restore mismatch")
    for item in mapping:
        source = by_record.get(item.get("record"))
        if source is None or item.get("original_record_id") != source["original_record_id"]:
            raise Stop("restore mismatch")
        if item.get("envelope_sha256") != hashlib.sha256(V2["canonical"](source)).hexdigest():
            raise Stop("restore mismatch")
    return batch, digest


def deny_roles(batch):
    for role in ("anon", "authenticated", "service_role"):
        psql(PILOT_DB, "SET ROLE %s; SELECT * FROM dcc_archive_private.source_rows;" % role, error="42501")
        psql(PILOT_DB, "SET ROLE %s; SELECT dcc_archive_private.restore_batch_v2(%s::uuid);" % (role, lit(batch)), error="42501")
        psql(PILOT_DB, "SET ROLE %s; SELECT dcc_archive_private.restore_id_map_v2(%s::uuid);" % (role, lit(batch)), error="42501")
    return True


def dump_and_restore(key_path):
    env = os.environ.copy()
    env.update({"PGPASSWORD": "archive-test-only", "PGCONNECT_TIMEOUT": "5", "PGCLIENTENCODING": "UTF8", "LC_ALL": "C"})
    binary = "/opt/homebrew/opt/postgresql@17/bin/pg_dump"
    if not Path(binary).is_file():
        binary = "pg_dump"
    dump = subprocess.run(
        [binary, "-h", "127.0.0.1", "-p", "55432", "-U", "postgres", "-d", PILOT_DB, "--schema=dcc_archive_private", "--no-owner"],
        capture_output=True, env=env, timeout=120, check=False,
    )
    if dump.returncode != 0:
        raise Stop("disposable database rejected the import")
    out_path = PILOT_DIR / "archive.dump.enc"
    encrypt_bytes(dump.stdout, key_path, out_path)
    psql("postgres", "DROP DATABASE IF EXISTS %s;" % RESTORE_DB)
    psql("postgres", "CREATE DATABASE %s;" % RESTORE_DB)
    restored = openssl(["enc", "-d", "-aes-256-cbc", "-pbkdf2", "-pass", "file:%s" % key_path, "-in", str(out_path)])
    if restored != dump.stdout:
        raise Stop("encryption round trip failed")
    psql_bin = "/opt/homebrew/opt/postgresql@17/bin/psql"
    if not Path(psql_bin).is_file():
        psql_bin = "psql"
    loaded = subprocess.run(
        [psql_bin, "-h", "127.0.0.1", "-p", "55432", "-U", "postgres", "-d", RESTORE_DB, "-X", "-q", "-v", "ON_ERROR_STOP=1"],
        input=restored, env=env, capture_output=True, timeout=120, check=False,
    )
    if loaded.returncode != 0:
        raise Stop("disposable database rejected the import")
    for table, order in (
        ("source_rows", "source_base,source_table,source_record"),
        ("import_batches", "batch_id"),
        ("batch_rows", "batch_id,source_base,source_table,source_record"),
    ):
        query = "SELECT jsonb_agg(to_jsonb(t) ORDER BY %s) FROM dcc_archive_private.%s t;" % (order, table)
        if psql(RESTORE_DB, query) != psql(PILOT_DB, query):
            raise Stop("restore mismatch")
    return True


def run_approved():
    frozen = load_frozen(FROZEN_PATH)
    token, base = load_local_env()
    table, catalog = find_table(token, base)
    records = fetch_records(token, base, table, frozen)
    rows = [build_envelope(base, table, catalog, record) for record in records]
    payloads = [row["original_field_json"] for row in rows]
    PILOT_DIR.mkdir(mode=0o700, exist_ok=True)
    os.chmod(PILOT_DIR, 0o700)
    key_path = PILOT_DIR / "pilot.key"
    write_key(key_path)
    envelope_bytes = V2["canonical"](rows)
    decrypted = encrypt_bytes(envelope_bytes, key_path, PILOT_DIR / "envelopes.bin")
    try:
        rows = json.loads(decrypted.decode("ascii"))
    except (UnicodeError, json.JSONDecodeError):
        raise Stop("encryption round trip failed") from None
    if not membership_matches(frozen, [row.get("record") for row in rows]):
        raise Stop("membership mismatch")
    apply_schema()
    batch, _digest = import_rows(rows)
    denied = deny_roles(batch)
    dump_and_restore(key_path)
    return {
        "airtable_requests": 11,
        "checksum_equal": True,
        "count": 10,
        "embedded_reference_count": embedded_reference_count(payloads),
        "encryption_round_trip": True,
        "hosted_import": False,
        "membership_match": True,
        "replay_inserted": 0,
        "restore_equal": True,
        "retention_exception_count": retention_exception_count(payloads),
        "role_denial": denied,
        "server_version_num": psql(PILOT_DB, "SHOW server_version_num;"),
        "source_deletion": False,
    }


def main(argv):
    parser = argparse.ArgumentParser(description="Local ten-record pilot")
    parser.add_argument("--approval", required=True)
    args = parser.parse_args(argv)
    if args.approval != APPROVAL:
        raise Stop("approval required")
    if not FROZEN_PATH.is_file():
        raise Stop("frozen id file missing")
    report = run_approved()
    print(json.dumps(report, sort_keys=True, separators=(",", ":")))


class PilotGateTests(unittest.TestCase):
    def test_frozen_file_must_be_private_and_outside_the_repo(self):
        with self.assertRaises(Stop) as inside:
            load_frozen(ROOT / "scripts/dcc/b01-local-pilot.py")
        self.assertEqual(str(inside.exception), "frozen id file is inside the repo")
        directory = tempfile.TemporaryDirectory(prefix="dcc-pilot-gate-")
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "frozen-ids.txt"
        ids = ["rec" + f"{index:014d}" for index in range(10)]
        path.write_text("\n".join(ids) + "\n", encoding="utf-8")
        os.chmod(path, 0o644)
        with self.assertRaises(Stop) as mode:
            load_frozen(path)
        self.assertEqual(str(mode.exception), "frozen id file mode")
        os.chmod(path, 0o600)
        self.assertEqual(len(load_frozen(path)), 10)
        path.write_text("\n".join(ids[:9]) + "\n", encoding="utf-8")
        os.chmod(path, 0o600)
        with self.assertRaises(Stop) as short:
            load_frozen(path)
        self.assertEqual(str(short.exception), "frozen id membership")
        path.write_text("\n".join(ids[:9] + [ids[0]]) + "\n", encoding="utf-8")
        os.chmod(path, 0o600)
        with self.assertRaises(Stop) as duplicate:
            load_frozen(path)
        self.assertEqual(str(duplicate.exception), "frozen id membership")

    def test_envelope_preserves_raw_text_and_counts_references(self):
        payload = '{"owner":"rec00000000000001","note":"legal hold"}'
        record = {
            "id": "rec" + "1" * 14,
            "createdTime": "2026-10-19T12:28:00.000Z",
            "fields": {
                "Snapshot Key": "synthetic-key",
                "Source Table": "Synthetic",
                "Original Record ID": "rec" + "2" * 14,
                "Original Name": "Synthetic",
                "Captured At": "2026-10-19 08:28 America/New_York",
                "Original Field JSON": payload,
                "Audit Batch": "synthetic-batch",
            },
        }
        catalog = catalog_text([
            {"id": "fld" + "A" * 14, "name": name, "type": "singleLineText"}
            for name in SNAPSHOT_FIELDS
        ])
        row = build_envelope("app" + "A" * 14, "tbl" + "B" * 14, catalog, record)
        self.assertEqual(row["original_field_json"], payload)
        self.assertEqual(row["captured_at_raw"], "2026-10-19 08:28 America/New_York")
        self.assertEqual(row["captured_at"], "2026-10-19T12:28:00Z")
        self.assertEqual(embedded_reference_count([payload]), 1)
        self.assertEqual(retention_exception_count([payload]), 1)
        self.assertTrue(membership_matches(["rec" + f"{index:014d}" for index in range(10)], ["rec" + f"{index:014d}" for index in range(9, -1, -1)]))

    def test_cli_stops_before_a_source_read_when_the_file_is_missing(self):
        if FROZEN_PATH.exists():
            self.skipTest("frozen file is present")
        result = subprocess.run([sys.executable, str(Path(__file__).resolve()), "--approval", APPROVAL], capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertEqual(result.stderr.strip(), "frozen id file missing")
        self.assertNotIn("rec", result.stdout)
        self.assertNotIn("http", result.stderr)
        refused = subprocess.run([sys.executable, str(Path(__file__).resolve()), "--enable-live-read"], capture_output=True, text=True)
        self.assertEqual(refused.returncode, 2)
        self.assertNotIn("rec", refused.stdout)
        self.assertNotIn("http", refused.stderr)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        try:
            main(sys.argv[1:])
        except Stop as exc:
            print(str(exc), file=sys.stderr)
            raise SystemExit(2)
        except Exception:
            print("pilot stopped", file=sys.stderr)
            raise SystemExit(2)
    else:
        unittest.main(verbosity=2)
