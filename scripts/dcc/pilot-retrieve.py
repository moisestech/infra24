"""Restricted retrieval for the local ten-record pilot. No payloads are printed."""
import json
import re
import unittest
import uuid
from pathlib import Path
import runpy

CLASSIFIER = runpy.run_path(str(Path(__file__).with_name("reference-classification.py")))
IDENTIFIER = re.compile(r"(?:app|tbl|rec|fld)[A-Za-z0-9]{14}")
FIELDS = (
    "audit_batch",
    "captured_at_raw",
    "original_field_json",
    "original_name",
    "original_record_id",
    "snapshot_key",
    "source_table_label",
)


class RetrievalStop(Exception):
    pass


def retrieval_report(envelope, membership, schema=None):
    if not isinstance(envelope, dict):
        raise RetrievalStop("envelope rejected")
    present = [name for name in FIELDS if isinstance(envelope.get(name), str) and envelope.get(name) != ""]
    payload = envelope.get("original_field_json")
    if not isinstance(payload, str):
        raise RetrievalStop("payload must stay text")
    before = payload
    findings = CLASSIFIER["classify_payload"](payload, membership, schema=schema, domain="crm_audit_snapshots")
    if envelope.get("original_field_json") != before:
        raise RetrievalStop("payload bytes changed")
    provenance = envelope.get("original_record_id") == envelope.get("source_record") and envelope.get("original_record_id") in set(membership or ())
    report = {
        "fields_present": len(present),
        "fields_required": len(FIELDS),
        "hosted_import": False,
        "payload_printed": False,
        "provenance_bound": provenance,
        "reference_count": len(findings),
        "source_deletion": False,
        "unresolved_references": sum(1 for finding in findings if finding["classification"] == "UNKNOWN"),
    }
    if IDENTIFIER.search(json.dumps(report, sort_keys=True)):
        raise RetrievalStop("report leaked an identifier")
    return report


def lookup_installed():
    """Count a local restore without printing envelopes or identifiers."""
    pilot = runpy.run_path(str(Path(__file__).with_name("b01-local-pilot.py")))
    pilot["ensure_cluster"]()
    batches = [line for line in pilot["psql"](pilot["PILOT_DB"], "SELECT batch_id::text FROM dcc_archive_private.import_batches;").splitlines() if line]
    if len(batches) != 1:
        raise RetrievalStop("pilot batch unavailable")
    try:
        batch = str(uuid.UUID(batches[0]))
    except ValueError:
        raise RetrievalStop("pilot batch unavailable") from None
    mapping = json.loads(pilot["psql"](pilot["PILOT_DB"], "SELECT dcc_archive_private.restore_id_map_v2('%s'::uuid);" % batch))
    envelopes = json.loads(pilot["psql"](pilot["PILOT_DB"], "SELECT COALESCE(jsonb_agg(envelope_text::jsonb), '[]'::jsonb)::text FROM dcc_archive_private.source_rows;"))
    by_original = {row.get("original_record_id"): row for row in envelopes}
    if len(mapping) != len(envelopes):
        raise RetrievalStop("restore mismatch")
    reports = []
    for item in mapping:
        envelope = by_original.get(item.get("original_record_id"))
        if envelope is None or item.get("original_record_id") != envelope.get("source_record"):
            raise RetrievalStop("restore mismatch")
        reports.append(retrieval_report(envelope, [envelope["original_record_id"]]))
    if not reports or any(report["fields_present"] != report["fields_required"] for report in reports):
        raise RetrievalStop("fields incomplete")
    return {
        "fields_present": reports[0]["fields_required"],
        "hosted_import": False,
        "payload_printed": False,
        "provenance_bound": all(report["provenance_bound"] for report in reports),
        "restored_count": len(reports),
        "source_deletion": False,
        "unresolved_references": sum(report["unresolved_references"] for report in reports),
    }


class PilotRetrieveTests(unittest.TestCase):
    def test_synthetic_lookup_reports_fields_without_the_payload(self):
        original = "rec" + f"{1:014d}"
        payload = json.dumps({"People": ["rec" + f"{2:014d}"]}, separators=(",", ":"), sort_keys=True)
        envelope = {
            "audit_batch": "synthetic-batch",
            "captured_at_raw": "2026-10-19 08:28 America/New_York",
            "original_field_json": payload,
            "original_name": "Synthetic",
            "original_record_id": original,
            "snapshot_key": "synthetic-key",
            "source_record": original,
            "source_table_label": "Synthetic",
        }
        report = retrieval_report(envelope, [original])
        self.assertEqual(report["fields_present"], 7)
        self.assertTrue(report["provenance_bound"])
        self.assertEqual(report["reference_count"], 1)
        self.assertEqual(report["unresolved_references"], 1)
        self.assertFalse(report["payload_printed"])
        self.assertFalse(report["hosted_import"])
        self.assertEqual(envelope["original_field_json"], payload)


if __name__ == "__main__":
    unittest.main(verbosity=2)
