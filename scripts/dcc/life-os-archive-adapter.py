"""Independent Life OS historical archive adapter. Synthetic only.

This is not the DCC snapshot envelope and it does not call import_batch_v2.
Source files stay in restricted storage. This module does not read or write them.
"""
import hashlib
import json
import re
import unittest
from datetime import datetime

PROFILES = (
    "archived_actions",
    "archived_opportunities",
    "archived_inbox",
    "archived_money_pipeline",
)
KEYS = {
    "archive_record_id", "field_schema_json", "notes", "payload_json", "payload_sha256",
    "profile", "source_base", "source_id", "source_table", "status_at_archive",
}
SNAPSHOT_MARKERS = {"snapshot_key", "captured_at_raw", "original_field_json", "audit_batch"}
RECORD_ID = re.compile(r"rec[A-Za-z0-9]{14}\Z")
DATE_PRECISION = {
    "date": (re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}\Z"), "%Y-%m-%d"),
    "minute": (re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}\Z"), "%Y-%m-%d %H:%M"),
    "timestamp": (re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})\Z"), None),
}
STRING_TYPES = {"text": "text", "reference": "text", "date": None, "number": "exact", "boolean": "exact"}

ACTIONS_ARCHIVED = ("id", "title", "status", "state", "domain", "due", "prio", "type", "project", "created", "archive_reason")
ACTIONS_DONE = (
    "Record ID", "Created Time", "Due Date", "Draft Output", "Status", "Type", "Priority", "Action Title",
    "Energy", "Action State", "Last Updated By AI", "Action Domain", "Project", "Project Name (from Project)",
    "AI Draft Needed?", "Visible in Agency OS?", "Current Bottleneck", "Action Brief Version", "Client-Facing?",
    "Confidence Level", "Billing Notes", "Agency OS Sort", "Agency OS Homepage Section", "Action Summary Status",
    "This Week?", "Today?", "Estimated Hours", "Direct Agency OS Client", "Billable?", "Reply Needed?",
    "Waiting On", "Follow-up Date",
)
ACTIONS_REVIEW = ("id", "title", "status", "state", "domain", "due", "prio", "type", "project", "created")
OPPORTUNITIES_ALL = (
    "Record ID", "Created Time", "Weighted Value", "Source Record ID", "Next Action", "Decision",
    "Opportunity Type", "Notes", "Stage", "Opportunity Name", "Source Base", "Potential Value", "Deadline",
    "Missed Deadline?", "Days Until Deadline", "Next Action Date", "URL", "Eligibility Notes", "Why This Matters",
    "Decision Date", "Docs Status", "End Date", "Start Date", "Probability %", "Objective Alignment", "Actions",
    "Interactions", "Organization", "Application Cost",
)
OPPORTUNITIES_CLOSED = (
    "Record ID", "Created Time", "Weighted Value", "Source Record ID", "Deadline", "Decision", "Missed Deadline?",
    "Days Until Deadline", "Opportunity Type", "Notes", "Stage", "Opportunity Name", "Source Base", "Next Action",
    "Eligibility Notes", "Potential Value", "URL", "Application Cost", "Why This Matters", "Interactions",
    "Next Action Date", "Decision Date", "Objective Alignment", "Organization",
)
INBOX = (
    "Record ID", "Raw Input", "People", "Type", "Urgency", "Project", "Org", "Needs AI?", "Processed?",
    "Created", "Suggested Action", "Suggested Summary",
)
BACKUP_COVERAGE = {
    "archived_actions": {
        "backup_present": True,
        "assessed_on": "2026-09-26",
        "header_sets": [list(ACTIONS_ARCHIVED), list(ACTIONS_DONE), list(ACTIONS_REVIEW)],
        "recovery_limit": "Three Actions extracts do not share one schema. The short extracts omit fields present on the full grid. JSON siblings were not parsed. The set is not a current replica.",
    },
    "archived_opportunities": {
        "backup_present": True,
        "assessed_on": "2026-09-26",
        "header_sets": [list(OPPORTUNITIES_ALL), list(OPPORTUNITIES_CLOSED)],
        "recovery_limit": "The snapshot and closed extract use different columns and column order. Source Base and Source Record ID are present. JSON siblings were not parsed. The set is not a current replica.",
    },
    "archived_inbox": {
        "backup_present": True,
        "assessed_on": "2026-09-26",
        "header_sets": [list(INBOX)],
        "recovery_limit": "The Inbox extract has no source-base column. Relationship columns are names or text. JSON siblings were not parsed. The set is not a current replica.",
    },
    "archived_money_pipeline": {
        "backup_present": False,
        "assessed_on": "2026-09-26",
        "header_sets": [],
        "recovery_limit": "No Money Pipeline file is in the assessed backup set, so that archive cannot be restored from it.",
    },
}


class Refusal(Exception):
    pass


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False).encode("ascii")


def digest_bytes(data):
    return hashlib.sha256(data).hexdigest()


def reject_constant(_):
    raise ValueError("non-finite JSON number")


def read_source(_path):
    raise Refusal("source files stay in restricted storage")


def write_payload(_path, _envelope):
    raise Refusal("payloads stay in restricted storage")


def backup_coverage():
    return json.loads(json.dumps(BACKUP_COVERAGE))


def _check_value(field, value):
    if value is None:
        return
    kind = field["type"]
    precision = field["precision"]
    if kind in ("text", "reference"):
        if not isinstance(value, str):
            raise ValueError("field type mismatch")
        return
    if kind == "date":
        if not isinstance(value, str):
            raise ValueError("field type mismatch")
        if value == "":
            return
        pattern, layout = DATE_PRECISION[precision]
        if pattern.fullmatch(value) is None:
            raise ValueError("date precision mismatch")
        if layout is not None:
            datetime.strptime(value, layout)
        else:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.utcoffset() is None:
                raise ValueError("date precision mismatch")
        return
    if kind == "number":
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("field type mismatch")
        return
    if kind == "boolean":
        if not isinstance(value, bool):
            raise ValueError("field type mismatch")
        return
    raise ValueError("invalid field schema")


def validate(row):
    if not isinstance(row, dict):
        raise ValueError("invalid life os envelope")
    if SNAPSHOT_MARKERS & set(row) or set(row) != KEYS or any(not isinstance(value, str) for value in row.values()):
        raise ValueError("invalid life os envelope")
    if row["profile"] not in PROFILES or not RECORD_ID.fullmatch(row["archive_record_id"]):
        raise ValueError("invalid life os envelope")
    for key in ("source_id", "source_base", "source_table", "status_at_archive"):
        if not row[key].strip():
            raise ValueError("missing attribution")
    schema = json.loads(row["field_schema_json"], parse_constant=reject_constant)
    if not isinstance(schema, list) or not schema:
        raise ValueError("invalid field schema")
    rendered = json.dumps(schema, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)
    if rendered != row["field_schema_json"]:
        raise ValueError("invalid field schema")
    names = []
    for field in schema:
        if not isinstance(field, dict) or set(field) != {"name", "precision", "type"}:
            raise ValueError("invalid field schema")
        if not isinstance(field["name"], str) or not field["name"].strip() or field["name"] in names:
            raise ValueError("invalid field schema")
        if STRING_TYPES.get(field["type"]) != field["precision"] and not (
            field["type"] == "date" and field["precision"] in DATE_PRECISION
        ):
            raise ValueError("invalid field schema")
        names.append(field["name"])
    payload = json.loads(row["payload_json"], parse_constant=reject_constant)
    if not isinstance(payload, dict):
        raise ValueError("payload must be object")
    if row["payload_sha256"] != digest_bytes(row["payload_json"].encode("utf-8")):
        raise ValueError("payload hash mismatch")
    known = {field["name"]: field for field in schema}
    for name, value in payload.items():
        if name not in known:
            raise ValueError("unknown field")
        _check_value(known[name], value)
    return row


def build(profile, archive_record_id, source_id, source_base, source_table, status, schema, payload_text, notes):
    row = {
        "archive_record_id": archive_record_id,
        "field_schema_json": json.dumps(schema, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False),
        "notes": notes,
        "payload_json": payload_text,
        "payload_sha256": digest_bytes(payload_text.encode("utf-8")),
        "profile": profile,
        "source_base": source_base,
        "source_id": source_id,
        "source_table": source_table,
        "status_at_archive": status,
    }
    return validate(row)


def checksum(row):
    validate(row)
    return digest_bytes(canonical(row))


def restore(row):
    validate(row)
    return {
        "archive_record_id": row["archive_record_id"],
        "notes": row["notes"],
        "payload_json": row["payload_json"],
        "source_base": row["source_base"],
        "source_id": row["source_id"],
        "source_table": row["source_table"],
        "status_at_archive": row["status_at_archive"],
    }


def sample_schema():
    return [
        {"name": "title", "type": "text", "precision": "text"},
        {"name": "status", "type": "text", "precision": "text"},
        {"name": "due", "type": "date", "precision": "date"},
        {"name": "when", "type": "date", "precision": "minute"},
        {"name": "project", "type": "reference", "precision": "text"},
    ]


class AdapterTests(unittest.TestCase):
    def test_four_profiles_keep_sparse_dates_and_references(self):
        payloads = (
            '{"due":null,"project":"North Studio","status":"done","title":"caf\u00e9"}',
            '{"due":"","project":"recSYNTHETIC0001","status":"done","title":"caf\u00e9"}',
            '{"project":"North Studio","status":"done","title":"caf\u00e9","when":"2026-10-19 08:28"}',
        )
        digests = []
        for index, profile in enumerate(PROFILES):
            row = build(
                profile, "recLOS" + f"{index:011d}", "source-%d" % index, "Synthetic Base",
                "Synthetic " + profile, "archived", sample_schema(), payloads[index % 3],
                "note\ncaf\u00e9 %d" % index,
            )
            digests.append(checksum(row))
            self.assertEqual(checksum(row), digests[-1])
            restored = restore(row)
            self.assertEqual(restored["payload_json"], row["payload_json"])
            self.assertEqual(restored["notes"], row["notes"])
            self.assertEqual(restored["source_id"], row["source_id"])
            self.assertNotIn("T", json.loads(restored["payload_json"]).get("when", ""))
        self.assertEqual(len(set(digests)), 4)
        missing = json.loads(payloads[2])
        empty = json.loads(payloads[1])
        absent = json.loads(payloads[0])
        self.assertNotIn("due", missing)
        self.assertEqual(empty["due"], "")
        self.assertIsNone(absent["due"])
        self.assertIsInstance(empty["project"], str)

    def test_rejections_and_backup_coverage(self):
        row = build(
            "archived_actions", "recLOS" + "0" * 11, "source-0", "Synthetic Base", "Synthetic Table",
            "archived", sample_schema(), '{"status":"done","title":"one"}', "note",
        )
        with self.assertRaises(ValueError):
            validate(dict(row, payload_sha256="0" * 64))
        with self.assertRaises(ValueError):
            validate(dict(row, snapshot_key="x"))
        with self.assertRaises(ValueError):
            build("archived_actions", "recLOS" + "1" * 11, "source-1", "Synthetic Base", "Synthetic Table",
                  "archived", sample_schema(), '{"due":"2026-10-19T12:28:00Z","status":"done","title":"one"}', "note")
        with self.assertRaises(ValueError):
            build("archived_actions", "recLOS" + "2" * 11, "source-2", "Synthetic Base", "Synthetic Table",
                  "archived", sample_schema(), '{"project":{"id":"recSYNTHETIC0001"},"status":"done","title":"one"}', "note")
        with self.assertRaises(Refusal):
            read_source("restricted.csv")
        with self.assertRaises(Refusal):
            write_payload("restricted.json", row)
        coverage = backup_coverage()
        self.assertEqual(set(coverage), set(PROFILES))
        self.assertFalse(coverage["archived_money_pipeline"]["backup_present"])
        self.assertEqual(coverage["archived_money_pipeline"]["header_sets"], [])
        self.assertTrue(coverage["archived_actions"]["backup_present"])
        self.assertEqual(len(coverage["archived_actions"]["header_sets"]), 3)
        self.assertEqual(len(coverage["archived_actions"]["header_sets"][0]), 11)
        self.assertEqual(len(coverage["archived_actions"]["header_sets"][1]), 32)
        self.assertEqual(len(coverage["archived_actions"]["header_sets"][2]), 10)
        self.assertEqual(len(coverage["archived_opportunities"]["header_sets"][0]), 29)
        self.assertEqual(len(coverage["archived_opportunities"]["header_sets"][1]), 24)
        self.assertNotEqual(coverage["archived_opportunities"]["header_sets"][0], coverage["archived_opportunities"]["header_sets"][1])
        self.assertNotIn("Source Base", coverage["archived_inbox"]["header_sets"][0])
        self.assertIn("Source Base", coverage["archived_opportunities"]["header_sets"][0])
        self.assertIn("Source Record ID", coverage["archived_opportunities"]["header_sets"][1])


if __name__ == "__main__":
    unittest.main(verbosity=2)
