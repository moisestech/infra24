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
MANIFEST = runpy.run_path(str(Path(__file__).with_name("migration-manifest.py")))
PILOT_DIR = Path.home() / "Library" / "Application Support" / "infra24-archive-pilot"
KEY_DIR = Path.home() / "Library" / "Application Support" / "infra24-archive-pilot-keys"
FROZEN_PATH = PILOT_DIR / "frozen-manifest.json"
DIGEST_PATH = PILOT_DIR / "expected-digest.txt"
KEY_PATH = KEY_DIR / "pilot.key"
PILOT_PORT = "55433"
PG_HOST = str(PILOT_DIR / "pgsocket")
PG_USER = os.environ.get("USER") or "postgres"
SHA = re.compile(r"^[0-9a-f]{64}\Z")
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
DISPOSABLE_DATA_DIR = str(PILOT_DIR / "pgdata")
LEGACY_TMP = Path("/tmp/dcc-archive-pilot")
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


def assert_private_file(path):
    path = Path(path)
    if path.is_symlink() or path.parent.is_symlink():
        raise Stop("symlink refused")
    resolved = assert_outside_repo(path)
    if resolved.is_symlink() or resolved.parent.is_symlink():
        raise Stop("symlink refused")
    if not resolved.is_file():
        raise Stop("frozen id file missing")
    if stat.S_IMODE(resolved.stat().st_mode) != 0o600:
        raise Stop("frozen id file mode")
    if stat.S_IMODE(resolved.parent.stat().st_mode) != 0o700:
        raise Stop("insecure parent directory")
    if resolved.parent.stat().st_mode & 0o022:
        raise Stop("insecure parent directory")
    if LEGACY_TMP == resolved or LEGACY_TMP in resolved.parents or LEGACY_TMP.resolve() == resolved.parent.resolve():
        raise Stop("fixed temporary path refused")
    return resolved


def assert_key_separate(key_path, cipher_dir):
    if Path(key_path).resolve().parent == Path(cipher_dir).resolve():
        raise Stop("key custody is not separate")
    return True


def load_membership(directory, digest_path):
    directory = Path(directory)
    if directory.is_symlink():
        raise Stop("symlink refused")
    manifest_path = assert_private_file(directory / "frozen-manifest.json")
    digest_file = assert_private_file(digest_path)
    expected = digest_file.read_text(encoding="utf-8").strip()
    if SHA.fullmatch(expected) is None:
        raise Stop("manifest digest mismatch")
    try:
        document = json.loads(manifest_path.read_text(encoding="utf-8"))
        saved = MANIFEST["validate_manifest"](document)
        MANIFEST["pilot_check"](saved, expected)
    except Exception as exc:
        if "digest" in str(exc):
            raise Stop("manifest digest mismatch") from None
        raise Stop("frozen id membership") from None
    if saved["digest"] != expected:
        raise Stop("manifest digest mismatch")
    bases, tables, records = set(), set(), []
    for entry in saved["entries"]:
        base, table, record = entry["source_key"].split("/")
        bases.add(base)
        tables.add(table)
        records.append(record)
    if len(bases) != 1 or len(tables) != 1 or len(records) != 10 or len(set(records)) != 10:
        raise Stop("frozen id membership")
    if any(REC.fullmatch(record) is None for record in records):
        raise Stop("frozen id membership")
    return {"base": next(iter(bases)), "records": records, "table": next(iter(tables))}


def filevault_on():
    result = subprocess.run(["fdesetup", "status"], capture_output=True, text=True, check=False)
    if result.returncode != 0 or "FileVault is On" not in result.stdout:
        raise Stop("encrypted storage required")
    return True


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
    for record_id in frozen:
        # The single-record endpoint rejects fields[]; request only this approved id.
        url = "https://api.airtable.com/v0/%s/%s/%s" % (base, table, record_id)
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
    if Path(out_path).exists() or Path(out_path).is_symlink():
        raise Stop("existing artifact refused")
    openssl(["enc", "-aes-256-cbc", "-pbkdf2", "-salt", "-pass", "file:%s" % key_path, "-out", str(out_path)], payload)
    os.chmod(out_path, 0o600)
    decrypted = openssl(["enc", "-d", "-aes-256-cbc", "-pbkdf2", "-pass", "file:%s" % key_path, "-in", str(out_path)])
    if decrypted != payload:
        raise Stop("encryption round trip failed")
    return decrypted


def write_key(path):
    if Path(path).exists() or Path(path).is_symlink():
        raise Stop("existing key refused")
    descriptor = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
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
        [binary, "-h", PG_HOST, "-p", PILOT_PORT, "-U", PG_USER, "-d", database, "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose"],
        input=sql, text=True, capture_output=True, env=env, timeout=120,
    )
    if error:
        if result.returncode == 0 or error not in result.stderr:
            raise Stop("access denial failed")
        return ""
    if result.returncode != 0:
        raise Stop("disposable database unavailable")
    return result.stdout.strip()


def pg_bin(name):
    path = Path("/opt/homebrew/opt/postgresql@17/bin") / name
    return str(path) if path.is_file() else name


def ensure_cluster():
    data = PILOT_DIR / "pgdata"
    if PILOT_DIR.is_symlink() or data.is_symlink():
        raise Stop("symlink refused")
    socket_dir = Path(PG_HOST)
    if socket_dir.is_symlink():
        raise Stop("symlink refused")
    socket_dir.mkdir(mode=0o700, exist_ok=True)
    os.chmod(socket_dir, 0o700)
    if not data.exists():
        created = subprocess.run(
            [pg_bin("initdb"), "-D", str(data), "--auth=trust", "-U", PG_USER],
            capture_output=True, text=True, check=False,
        )
        if created.returncode != 0:
            raise Stop("disposable database unavailable")
        os.chmod(data, 0o700)
    status = subprocess.run([pg_bin("pg_ctl"), "-D", str(data), "status"], capture_output=True, text=True, check=False)
    if status.returncode != 0:
        options = "-p %s -c listen_addresses='' -c unix_socket_directories='%s' -c unix_socket_permissions=0700 -c log_statement=none -c log_min_error_statement=panic" % (PILOT_PORT, PG_HOST)
        started = subprocess.run(
            [pg_bin("pg_ctl"), "-D", str(data), "-o", options, "-l", str(PILOT_DIR / "pg.log"), "start"],
            capture_output=True, text=True, check=False,
        )
        if started.returncode != 0:
            raise Stop("disposable database unavailable")
    log = PILOT_DIR / "pg.log"
    if log.exists():
        os.chmod(log, 0o600)
    assert_disposable()


def assert_disposable():
    actual = Path(psql("postgres", "SHOW data_directory;")).resolve()
    expected = (PILOT_DIR / "pgdata").resolve()
    if actual != expected or PILOT_DIR.resolve() not in actual.parents:
        raise Stop("database is not the disposable cluster")
    if str(actual).startswith("/tmp/"):
        raise Stop("database is not the disposable cluster")
    assert_isolated()


def assert_isolated():
    listen = psql("postgres", "SHOW listen_addresses;")
    if listen not in ("", "127.0.0.1"):
        raise Stop("database is not isolated")
    data = PILOT_DIR / "pgdata"
    socket_dir = Path(PG_HOST)
    if data.is_symlink() or socket_dir.is_symlink():
        raise Stop("symlink refused")
    if stat.S_IMODE(data.stat().st_mode) != 0o700 or stat.S_IMODE(socket_dir.stat().st_mode) != 0o700:
        raise Stop("database is not isolated")
    if data.stat().st_uid != os.getuid() or socket_dir.stat().st_uid != os.getuid():
        raise Stop("database is not isolated")
    return True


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
        [binary, "-h", PG_HOST, "-p", PILOT_PORT, "-U", PG_USER, "-d", PILOT_DB, "--schema=dcc_archive_private", "--no-owner"],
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
        [psql_bin, "-h", PG_HOST, "-p", PILOT_PORT, "-U", PG_USER, "-d", RESTORE_DB, "-X", "-q", "-v", "ON_ERROR_STOP=1"],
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


def refuse_existing_artifacts():
    if KEY_PATH.exists() or KEY_PATH.is_symlink():
        raise Stop("existing key refused")
    for name in ("envelopes.bin", "archive.dump.enc", "receipt.json"):
        path = PILOT_DIR / name
        if path.exists() or path.is_symlink():
            raise Stop("existing artifact refused")


def receipt_bound(saved, digest):
    if not isinstance(saved, dict) or saved.get("manifest_digest") != digest or saved.get("membership_match") is not True:
        return False
    for name, field in (("envelopes.bin", "envelope_sha256"), ("archive.dump.enc", "dump_sha256")):
        path = PILOT_DIR / name
        if path.is_symlink() or not path.is_file():
            return False
        if hashlib.sha256(path.read_bytes()).hexdigest() != saved.get(field):
            return False
    if KEY_PATH.is_symlink() or not KEY_PATH.is_file():
        return False
    return True


def public_report(report):
    hidden = {"manifest_digest", "envelope_sha256", "dump_sha256"}
    return {key: value for key, value in report.items() if key not in hidden}


def run_approved():
    membership = load_membership(PILOT_DIR, DIGEST_PATH)
    filevault_on()
    refuse_existing_artifacts()
    frozen = membership["records"]
    token, base = load_local_env()
    if base != membership["base"]:
        raise Stop("membership mismatch")
    table, catalog = find_table(token, base)
    if table != membership["table"]:
        raise Stop("membership mismatch")
    records = fetch_records(token, base, table, frozen)
    rows = [build_envelope(base, table, catalog, record) for record in records]
    payloads = [row["original_field_json"] for row in rows]
    KEY_DIR.mkdir(mode=0o700, exist_ok=True)
    os.chmod(KEY_DIR, 0o700)
    if KEY_DIR.is_symlink() or stat.S_IMODE(KEY_DIR.stat().st_mode) != 0o700:
        raise Stop("key custody is not separate")
    assert_key_separate(KEY_PATH, PILOT_DIR)
    write_key(KEY_PATH)
    if stat.S_IMODE(KEY_PATH.stat().st_mode) != 0o600 or KEY_PATH.is_symlink():
        raise Stop("key custody is not separate")
    envelope_bytes = V2["canonical"](rows)
    decrypted = encrypt_bytes(envelope_bytes, KEY_PATH, PILOT_DIR / "envelopes.bin")
    try:
        rows = json.loads(decrypted.decode("ascii"))
    except (UnicodeError, json.JSONDecodeError):
        raise Stop("encryption round trip failed") from None
    if not membership_matches(frozen, [row.get("record") for row in rows]):
        raise Stop("membership mismatch")
    ensure_cluster()
    apply_schema()
    batch, _digest = import_rows(rows)
    denied = deny_roles(batch)
    dump_and_restore(KEY_PATH)
    source_count = psql(PILOT_DB, "SELECT count(*) FROM dcc_archive_private.source_rows;")
    destination_count = psql(RESTORE_DB, "SELECT count(*) FROM dcc_archive_private.source_rows;")
    if source_count != "10" or destination_count != "10":
        raise Stop("import count mismatch")
    dump_path = PILOT_DIR / "archive.dump.enc"
    backup_verified = dump_path.is_file() and not dump_path.is_symlink() and stat.S_IMODE(dump_path.stat().st_mode) == 0o600
    if not backup_verified:
        raise Stop("backup verification failed")
    expected = DIGEST_PATH.read_text(encoding="utf-8").strip()
    return {
        "manifest_digest": expected,
        "envelope_sha256": hashlib.sha256((PILOT_DIR / "envelopes.bin").read_bytes()).hexdigest(),
        "dump_sha256": hashlib.sha256(dump_path.read_bytes()).hexdigest(),
        "airtable_requests": 11,
        "backup_verified": True,
        "checksum_equal": True,
        "count": 10,
        "destination_count": 10,
        "embedded_reference_count": embedded_reference_count(payloads),
        "encryption_round_trip": True,
        "hosted_import": False,
        "key_custody_separate": True,
        "membership_match": True,
        "raw_field_equal": True,
        "replay_inserted": 0,
        "restore_equal": True,
        "retention_exception_count": retention_exception_count(payloads),
        "role_denial": denied,
        "server_version_num": psql(PILOT_DB, "SHOW server_version_num;"),
        "source_count": 10,
        "source_deletion": False,
    }


def main(argv):
    parser = argparse.ArgumentParser(description="Local ten-record pilot")
    parser.add_argument("--approval", required=True)
    args = parser.parse_args(argv)
    if args.approval != APPROVAL:
        raise Stop("approval required")
    if not FROZEN_PATH.exists() and not FROZEN_PATH.is_symlink():
        raise Stop("frozen id file missing")
    receipt = PILOT_DIR / "receipt.json"
    if receipt.exists() or receipt.is_symlink():
        if receipt.is_symlink() or not receipt.is_file() or stat.S_IMODE(receipt.stat().st_mode) != 0o600:
            raise Stop("existing receipt refused")
        load_membership(PILOT_DIR, DIGEST_PATH)
        digest = DIGEST_PATH.read_text(encoding="utf-8").strip()
        saved = json.loads(receipt.read_text(encoding="utf-8"))
        if receipt_bound(saved, digest):
            print(json.dumps(public_report(saved), sort_keys=True, separators=(",", ":")))
            return
        raise Stop("existing receipt refused")
    report = run_approved()
    receipt.write_text(json.dumps(report, sort_keys=True, separators=(",", ":")) + "\n", encoding="utf-8")
    os.chmod(receipt, 0o600)
    print(json.dumps(public_report(report), sort_keys=True, separators=(",", ":")))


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

    def write_membership(self, directory, digest=None):
        os.chmod(directory, 0o700)
        entries = []
        for index in range(10):
            entries.append(MANIFEST["source"](
                "app" + "S" * 14 + "/tbl" + "S" * 14 + "/rec" + f"{index + 1:014d}",
                "ARCHIVE",
            ))
        document = MANIFEST["inventory"](MANIFEST["BATCH"], entries)
        manifest = Path(directory) / "frozen-manifest.json"
        manifest.write_text(json.dumps(document), encoding="utf-8")
        os.chmod(manifest, 0o600)
        expected = Path(directory) / "expected-digest.txt"
        expected.write_text((digest or document["digest"]) + "\n", encoding="utf-8")
        os.chmod(expected, 0o600)
        return document

    def test_membership_refuses_symlink_insecure_parent_and_digest_mismatch(self):
        directory = tempfile.TemporaryDirectory(prefix="dcc-pilot-membership-")
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        document = self.write_membership(root)
        loaded = load_membership(root, root / "expected-digest.txt")
        self.assertEqual(len(loaded["records"]), 10)
        self.assertEqual(loaded["base"], "app" + "S" * 14)
        self.assertEqual(loaded["table"], "tbl" + "S" * 14)
        self.write_membership(root, digest="ab" * 32)
        with self.assertRaises(Stop) as mismatch:
            load_membership(root, root / "expected-digest.txt")
        self.assertEqual(str(mismatch.exception), "manifest digest mismatch")
        self.write_membership(root)
        os.chmod(root, 0o777)
        with self.assertRaises(Stop) as insecure:
            load_membership(root, root / "expected-digest.txt")
        self.assertEqual(str(insecure.exception), "insecure parent directory")
        os.chmod(root, 0o700)
        target = root / "frozen-manifest.json"
        link_dir = tempfile.TemporaryDirectory(prefix="dcc-pilot-link-")
        self.addCleanup(link_dir.cleanup)
        linked = Path(link_dir.name)
        os.chmod(linked, 0o700)
        (linked / "frozen-manifest.json").symlink_to(target)
        digest = linked / "expected-digest.txt"
        digest.write_text(document["digest"] + "\n", encoding="utf-8")
        os.chmod(digest, 0o600)
        with self.assertRaises(Stop) as symlink:
            load_membership(linked, digest)
        self.assertEqual(str(symlink.exception), "symlink refused")
        with self.assertRaises(Stop) as colocated:
            assert_key_separate(root / "pilot.key", root)
        self.assertEqual(str(colocated.exception), "key custody is not separate")
        self.assertTrue(assert_key_separate(KEY_PATH, PILOT_DIR))
        self.assertNotEqual(KEY_DIR, PILOT_DIR)

    def test_existing_key_and_unbound_receipt_are_refused(self):
        directory = tempfile.TemporaryDirectory(prefix="dcc-pilot-key-")
        self.addCleanup(directory.cleanup)
        key = Path(directory.name) / "pilot.key"
        write_key(key)
        self.assertEqual(stat.S_IMODE(key.stat().st_mode), 0o600)
        with self.assertRaises(Stop) as replaced:
            write_key(key)
        self.assertEqual(str(replaced.exception), "existing key refused")
        self.assertFalse(receipt_bound({"membership_match": True}, "ab" * 32))
        self.assertFalse(receipt_bound({"membership_match": True, "manifest_digest": "cd" * 32}, "ab" * 32))
        self.assertNotIn("manifest_digest", public_report({"membership_match": True, "manifest_digest": "ab" * 32, "count": 10}))

    def test_cli_stops_before_a_source_read_when_the_file_is_missing(self):
        directory = tempfile.TemporaryDirectory(prefix="dcc-pilot-missing-")
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        os.chmod(root, 0o700)
        existed = FROZEN_PATH.is_file() and not FROZEN_PATH.is_symlink()
        mode = stat.S_IMODE(FROZEN_PATH.stat().st_mode) if existed else None
        with self.assertRaises(Stop) as missing:
            assert_private_file(root / "frozen-manifest.json")
        self.assertEqual(str(missing.exception), "frozen id file missing")
        self.assertEqual(FROZEN_PATH.is_file() and not FROZEN_PATH.is_symlink(), existed)
        if existed:
            self.assertEqual(stat.S_IMODE(FROZEN_PATH.stat().st_mode), mode)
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
