"""Lossless synthetic snapshot envelope v2. Not a Life OS archive adapter."""
import hashlib
import json
import re
import unittest
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

FIELDS = {
    "audit_batch", "base", "captured_at", "captured_at_raw", "created_time", "created_time_raw",
    "field_catalog_json", "original_field_json", "original_field_json_sha256", "original_name",
    "original_record_id", "record", "snapshot_key", "source_record", "source_table_label", "table",
}
ID = re.compile(r"(?:app|tbl|rec)[A-Za-z0-9]{14}\Z")
TS = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})\Z")
IANA = re.compile(r"^([0-9]{4}-[0-9]{2}-[0-9]{2}) ([0-9]{2}:[0-9]{2}) ([A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)+)\Z")
SHA = re.compile(r"^[0-9a-f]{64}\Z")
FIELD_ID = "fld" + "S" * 14
BASE = "app" + "S" * 14
TABLE = "tbl" + "S" * 14
CATALOG = json.dumps(
    [{"id": FIELD_ID, "name": "Note", "type": "singleLineText"}],
    sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False,
)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False).encode("ascii")


def digest_bytes(data):
    return hashlib.sha256(data).hexdigest()


def reject_constant(_):
    raise ValueError("non-finite JSON number")


def canonical_timestamp(raw):
    if not isinstance(raw, str):
        raise ValueError("ambiguous timestamp")
    match = TS.fullmatch(raw)
    if match is not None:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if parsed.utcoffset() is None:
            raise ValueError("ambiguous timestamp")
        fraction = match.group(1) or ""
        rendered = parsed.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S") + fraction + "Z"
        if TS.fullmatch(rendered) is None:
            raise ValueError("ambiguous timestamp")
        return rendered
    named = IANA.fullmatch(raw)
    if named is None:
        raise ValueError("ambiguous timestamp")
    try:
        naive = datetime.strptime(named.group(1) + " " + named.group(2), "%Y-%m-%d %H:%M")
    except ValueError:
        raise ValueError("ambiguous timestamp") from None
    try:
        zone = ZoneInfo(named.group(3))
    except ZoneInfoNotFoundError:
        raise ValueError("ambiguous timestamp") from None
    first = naive.replace(tzinfo=zone, fold=0)
    second = naive.replace(tzinfo=zone, fold=1)
    if first.utcoffset() is None or first.utcoffset() != second.utcoffset():
        raise ValueError("ambiguous timestamp")
    utc = first.astimezone(timezone.utc)
    if utc.astimezone(zone).replace(tzinfo=None) != naive:
        raise ValueError("ambiguous timestamp")
    rendered = utc.strftime("%Y-%m-%dT%H:%M:%S") + "Z"
    if TS.fullmatch(rendered) is None:
        raise ValueError("ambiguous timestamp")
    return rendered


def payload_sha(text):
    if not isinstance(text, str):
        raise ValueError("invalid payload")
    return digest_bytes(text.encode("utf-8"))


def validate(row):
    if not isinstance(row, dict) or set(row) != FIELDS or any(not isinstance(value, str) for value in row.values()):
        raise ValueError("invalid envelope")
    for key, prefix in (("base", "app"), ("table", "tbl"), ("record", "rec"), ("source_record", "rec")):
        if not ID.fullmatch(row[key]) or not row[key].startswith(prefix):
            raise ValueError("invalid source identifier")
    if row["original_record_id"] != row["source_record"]:
        raise ValueError("original record id mismatch")
    for key in ("snapshot_key", "source_table_label", "original_name", "audit_batch"):
        if not row[key].strip():
            raise ValueError("missing metadata")
    if row["captured_at"] != canonical_timestamp(row["captured_at_raw"]):
        raise ValueError("ambiguous timestamp")
    if row["created_time"] != canonical_timestamp(row["created_time_raw"]):
        raise ValueError("ambiguous timestamp")
    if not SHA.fullmatch(row["original_field_json_sha256"]) or row["original_field_json_sha256"] != payload_sha(row["original_field_json"]):
        raise ValueError("payload hash mismatch")
    payload = json.loads(row["original_field_json"], parse_constant=reject_constant)
    if not isinstance(payload, dict):
        raise ValueError("payload must be object")
    catalog = json.loads(row["field_catalog_json"], parse_constant=reject_constant)
    if not isinstance(catalog, list) or not catalog:
        raise ValueError("invalid field catalog")
    for field in catalog:
        if not isinstance(field, dict) or set(field) != {"id", "name", "type"}:
            raise ValueError("invalid field catalog")
        if not isinstance(field["id"], str) or not re.fullmatch(r"fld[A-Za-z0-9]{14}", field["id"]):
            raise ValueError("invalid field catalog")
        if not isinstance(field["name"], str) or not isinstance(field["type"], str):
            raise ValueError("invalid field catalog")
        if not field["name"].strip() or not field["type"].strip():
            raise ValueError("invalid field catalog")
    return (row["base"], row["table"], row["record"])


def manifest_entries(rows):
    indexed = {}
    for row in rows:
        key = validate(row)
        if key in indexed:
            raise ValueError("duplicate source record")
        indexed[key] = digest_bytes(canonical(row))
    if not indexed:
        raise ValueError("empty batch")
    return [[*key, indexed[key]] for key in sorted(indexed)]


def manifest_text(rows):
    return canonical(manifest_entries(rows)).decode("ascii")


def manifest_sha(text):
    if not isinstance(text, str) or not text.isascii():
        raise ValueError("invalid manifest")
    return hashlib.sha256(text.encode("ascii")).hexdigest()


def id_map(rows):
    manifest_entries(rows)
    mapped = []
    for row in sorted(rows, key=lambda item: (item["base"], item["table"], item["record"])):
        mapped.append({
            "envelope_sha256": digest_bytes(canonical(row)),
            "original_record_id": row["original_record_id"],
            "record": row["record"],
            "snapshot_key": row["snapshot_key"],
        })
    return mapped


def field_json(i):
    field = "fld" + "S" * 14
    if i % 5 == 0:
        return '{"%s":null,"note":"  café  "}' % field
    if i % 5 == 1:
        return '{"%s":"","note":"line\\nbreak"}' % field
    if i % 5 == 2:
        return '{"note":"  leading"}'
    if i % 5 == 3:
        return '{ "%s" : " " }' % field
    return '{"%s":"synth-%d","emoji":"café"}' % (field, i)


def fixture(i):
    raw_captured = "2026-06-15T15:04:05-04:00" if i % 11 == 0 else "2026-01-01T00:00:00Z"
    raw_created = "2024-11-02T13:45:10.000Z"
    payload = field_json(i)
    return {
        "audit_batch": "synthetic-b01-v2",
        "base": BASE,
        "captured_at": canonical_timestamp(raw_captured),
        "captured_at_raw": raw_captured,
        "created_time": canonical_timestamp(raw_created),
        "created_time_raw": raw_created,
        "field_catalog_json": CATALOG,
        "original_field_json": payload,
        "original_field_json_sha256": payload_sha(payload),
        "original_name": "  café %d  " % i if i % 13 == 0 else "Synthetic %d" % i,
        "original_record_id": "rec" + f"{i + 500000:014d}",
        "record": "rec" + f"{i:014d}",
        "snapshot_key": "syn-snapshot-%04d" % i,
        "source_record": "rec" + f"{i + 500000:014d}",
        "source_table_label": "Synthetic Snapshot " if i % 7 == 0 else "Synthetic Snapshot",
        "table": TABLE,
    }


class EnvelopeTests(unittest.TestCase):
    def test_canonical_timestamps(self):
        self.assertEqual(canonical_timestamp("2026-01-01T00:00:00Z"), "2026-01-01T00:00:00Z")
        self.assertEqual(canonical_timestamp("2026-06-15T15:04:05-04:00"), "2026-06-15T19:04:05Z")
        self.assertEqual(canonical_timestamp("2026-01-01T01:30:00+05:00"), "2025-12-31T20:30:00Z")
        self.assertEqual(canonical_timestamp("2024-11-02T13:45:10.000Z"), "2024-11-02T13:45:10.000Z")
        self.assertEqual(canonical_timestamp("2026-10-19 08:28 America/New_York"), "2026-10-19T12:28:00Z")
        self.assertEqual(canonical_timestamp("2026-01-15 08:28 America/New_York"), "2026-01-15T13:28:00Z")
        for raw in ("2026-01-01", "2026-01-01T00:00:00", "", "2026-01-01T00:00:00+00",
                    "2026-03-08 02:30 America/New_York", "2026-11-01 01:30 America/New_York",
                    "2026-02-31 08:28 America/New_York", "2026-01-15 08:28 Not/AZone"):
            with self.assertRaises(ValueError):
                canonical_timestamp(raw)

    def test_offset_checksum_unchanged(self):
        self.assertEqual(digest_bytes(canonical(fixture(0))),
                         "f732aead20969456172ccca5bd4a25806fe1b00e6a3831ec7f196263fd1fbb8b")
        row = fixture(400)
        row["captured_at_raw"] = "2026-10-19 08:28 America/New_York"
        row["captured_at"] = "2026-10-19T12:28:00Z"
        validate(row)
        restored = json.loads(canonical(row).decode("ascii"))
        self.assertEqual(restored["captured_at_raw"], "2026-10-19 08:28 America/New_York")
        self.assertEqual(restored["captured_at"], "2026-10-19T12:28:00Z")
        shifted = dict(row, captured_at="2026-10-19T12:29:00Z")
        with self.assertRaises(ValueError):
            validate(shifted)

    def test_305_deterministic_manifest_and_fidelity(self):
        rows = [fixture(i) for i in range(305)]
        self.assertEqual(manifest_text(rows), manifest_text(list(reversed(rows))))
        self.assertEqual(len(manifest_entries(rows)), 305)
        self.assertEqual(id_map(rows), id_map(list(reversed(rows))))
        for row in rows:
            validate(row)
            restored = json.loads(canonical(row).decode("ascii"))
            self.assertEqual(restored["original_field_json"], row["original_field_json"])
            self.assertEqual(restored["original_name"], row["original_name"])
            self.assertEqual(restored["source_table_label"], row["source_table_label"])
            self.assertEqual(restored["captured_at_raw"], row["captured_at_raw"])
            self.assertNotEqual(restored["record"], restored["original_record_id"])
        missing = json.loads(rows[2]["original_field_json"])
        empty = json.loads(rows[1]["original_field_json"])
        absent = json.loads(rows[0]["original_field_json"])
        self.assertEqual(empty[FIELD_ID], "")
        self.assertIsNone(absent[FIELD_ID])
        self.assertNotIn(FIELD_ID, missing)
        self.assertIn("  café  ", rows[0]["original_field_json"])
        self.assertTrue(rows[0]["original_name"].startswith("  "))
        self.assertTrue(rows[0]["source_table_label"].endswith(" "))
        self.assertEqual(rows[3]["original_field_json"], '{ "%s" : " " }' % FIELD_ID)

    def test_rejections(self):
        row = fixture(1)
        with self.assertRaises(ValueError):
            manifest_entries([row, row])
        with self.assertRaises(ValueError):
            validate(dict(row, extra="x"))
        v1 = {"base": row["base"], "table": row["table"], "record": row["record"], "source_record": row["source_record"],
              "batch": "synthetic-v1", "captured_at": row["captured_at"], "original_name": row["original_name"], "raw_json": "{}"}
        with self.assertRaises(ValueError):
            validate(v1)
        shifted = dict(row, captured_at="2026-01-01T00:00:01Z")
        with self.assertRaises(ValueError):
            validate(shifted)
        with self.assertRaises(ValueError):
            validate(dict(row, original_field_json_sha256="0" * 64))
        with self.assertRaises(ValueError):
            validate(dict(row, original_field_json="[]", original_field_json_sha256=payload_sha("[]")))
        with self.assertRaises(ValueError):
            validate(dict(row, original_record_id="rec" + "9" * 14))


if __name__ == "__main__":
    unittest.main(verbosity=2)
