"""Synthetic reference classification. A detected id is not an import authorization."""
import json
import re
import unittest

DOMAINS = ("crm_audit_snapshots", "maker_atlas", "discovery_history", "life_os")
CLASSES = ("EXPECTED_HISTORICAL_LINK", "ACTIVE_DEPENDENCY_HOLD", "RETENTION_HOLD", "UNKNOWN")
LINK_TYPES = ("multipleRecordLinks", "singleRecordLink")
RETENTION_MARKERS = ("retention", "do not delete", "legal hold")
REC = re.compile(r"rec[A-Za-z0-9]{14}")
IDENTIFIER = re.compile(r"(?:app|tbl|rec|fld)[A-Za-z0-9]{14}")


class ClassificationStop(Exception):
    pass


def _path_key(path):
    return tuple(part for part in path if isinstance(part, str))


def _shape_for_string(value):
    matches = list(REC.finditer(value))
    if len(matches) == 1 and REC.fullmatch(value):
        return "other_identifier", matches
    return "textual_mention", matches


def walk(node, path=()):
    found = []
    if isinstance(node, dict):
        identifier_keys = [
            key for key, value in node.items()
            if isinstance(value, str) and REC.fullmatch(value)
        ]
        recorded = set()
        if len(identifier_keys) == 1:
            key = identifier_keys[0]
            recorded.add(key)
            found.append({
                "path": path + (key,),
                "record": node[key],
                "shape": "structured_link",
                "text": node[key],
            })
        for key, value in node.items():
            if key in recorded:
                continue
            found.extend(walk(value, path + (key,)))
        return found
    if isinstance(node, list):
        if node and all(isinstance(item, str) and REC.fullmatch(item) for item in node):
            for index, item in enumerate(node):
                found.append({
                    "path": path + (index,),
                    "record": item,
                    "shape": "structured_link",
                    "text": item,
                })
            return found
        for index, item in enumerate(node):
            found.extend(walk(item, path + (index,)))
        return found
    if isinstance(node, str):
        shape, matches = _shape_for_string(node)
        for match in matches:
            found.append({
                "path": path,
                "record": match.group(0),
                "shape": shape,
                "text": node,
            })
    return found


def _schema_proven(path, schema):
    keys = _path_key(path)
    if not keys:
        return False
    entry = (schema or {}).get((keys[0],))
    if not isinstance(entry, dict):
        return False
    return entry.get("type") in LINK_TYPES and isinstance(entry.get("linked_table"), str) and entry.get("linked_table") != ""


def classify_hit(hit, membership, schema, live_ids):
    text = hit.get("text") or ""
    lowered = text.lower()
    if any(marker in lowered for marker in RETENTION_MARKERS):
        return "RETENTION_HOLD"
    if hit["record"] in set(live_ids or ()):
        return "ACTIVE_DEPENDENCY_HOLD"
    outside = hit["record"] not in set(membership or ())
    if hit["shape"] == "structured_link" and outside and _schema_proven(hit["path"], schema):
        return "EXPECTED_HISTORICAL_LINK"
    return "UNKNOWN"


def classify_payload(payload, membership, schema=None, live_ids=None, domain="crm_audit_snapshots"):
    if domain not in DOMAINS:
        raise ClassificationStop("unknown authorization domain")
    if not isinstance(payload, str):
        raise ClassificationStop("payload must stay text")
    original = payload
    parsed = json.loads(payload)
    if payload != original:
        raise ClassificationStop("payload bytes changed")
    hits = walk(parsed)
    findings = []
    for hit in hits:
        findings.append({
            "classification": classify_hit(hit, membership, schema, live_ids),
            "domain": domain,
            "path": hit["path"],
            "record": hit["record"],
            "shape": hit["shape"],
            "target_proven": _schema_proven(hit["path"], schema),
        })
    return findings


def claim_import(finding):
    raise ClassificationStop("reference is not an import authorization")


def preinstall_gate(schema_present):
    if schema_present:
        raise ClassificationStop("preexisting schema refused")
    return {"drop": False, "ready": True}


def transactional_failure():
    return {"committed": False, "partial_schema": False}


def post_commit_reversal(approved, exclusive, dependents):
    if not approved:
        raise ClassificationStop("reversal requires separate approval")
    if not exclusive:
        raise ClassificationStop("shared schema refused")
    if dependents:
        raise ClassificationStop("dependent objects remain")
    return {"drop_authorized": True}


def apply_domain(finding, target_domain):
    if finding["domain"] != target_domain:
        raise ClassificationStop("authorization domains stay separate")
    return finding["domain"]


def public_aggregate(findings, source_tables=0):
    counts = {name: 0 for name in CLASSES}
    shapes = {"other_identifier": 0, "structured_link": 0, "textual_mention": 0}
    domains = {name: 0 for name in DOMAINS}
    unproven = 0
    for finding in findings:
        counts[finding["classification"]] += 1
        shapes[finding["shape"]] += 1
        domains[finding["domain"]] += 1
        if not finding["target_proven"]:
            unproven += 1
    report = {
        "active_dependency_hold": counts["ACTIVE_DEPENDENCY_HOLD"],
        "authorization_domains": len(DOMAINS),
        "expected_historical_link": counts["EXPECTED_HISTORICAL_LINK"],
        "hosted_import": False,
        "import_authorized": 0,
        "membership_expanded": False,
        "metadata_lookup_prepared": unproven > 0,
        "metadata_lookup_sent": False,
        "other_identifier": shapes["other_identifier"],
        "record_export": False,
        "reference_count": len(findings),
        "retention_hold": counts["RETENTION_HOLD"],
        "source_deletion": False,
        "source_tables": source_tables,
        "structured_link": shapes["structured_link"],
        "textual_mention": shapes["textual_mention"],
        "unknown": counts["UNKNOWN"],
        "unproven_references": unproven,
    }
    for domain in DOMAINS:
        report["domain_%s" % domain] = domains[domain]
    rendered = json.dumps(report, sort_keys=True)
    if IDENTIFIER.search(rendered) or "syn-" in rendered:
        raise ClassificationStop("report leaked an identifier")
    return report


def _record(number):
    return "rec" + f"{number:014d}"


def _payload(value):
    return json.dumps(value, separators=(",", ":"), sort_keys=True)


class ReferenceClassificationTests(unittest.TestCase):
    def test_unproven_structured_link_stays_unknown_and_cannot_expand_membership(self):
        payload = _payload({"People": [_record(1), _record(2)]})
        findings = classify_payload(payload, membership=[_record(9)], domain="crm_audit_snapshots")
        self.assertEqual(len(findings), 2)
        self.assertTrue(all(item["classification"] == "UNKNOWN" for item in findings))
        self.assertTrue(all(item["shape"] == "structured_link" for item in findings))
        self.assertTrue(all(item["target_proven"] is False for item in findings))
        for finding in findings:
            with self.assertRaises(ClassificationStop) as refused:
                claim_import(finding)
            self.assertEqual(str(refused.exception), "reference is not an import authorization")
        report = public_aggregate(findings, source_tables=1)
        self.assertEqual(report["unknown"], 2)
        self.assertEqual(report["import_authorized"], 0)
        self.assertFalse(report["membership_expanded"])
        self.assertTrue(report["metadata_lookup_prepared"])
        self.assertFalse(report["metadata_lookup_sent"])
        self.assertFalse(report["record_export"])

    def test_proven_historical_pointer_is_not_imported(self):
        schema = {("People",): {"linked_table": "tbl" + "S" * 14, "type": "multipleRecordLinks"}}
        payload = _payload({"People": [_record(3)]})
        findings = classify_payload(payload, membership=[_record(9)], schema=schema)
        self.assertEqual(findings[0]["classification"], "EXPECTED_HISTORICAL_LINK")
        self.assertTrue(findings[0]["target_proven"])
        with self.assertRaises(ClassificationStop):
            claim_import(findings[0])
        inside = classify_payload(payload, membership=[_record(3)], schema=schema)
        self.assertEqual(inside[0]["classification"], "UNKNOWN")
        nested = _payload({"fld" + "A" * 14: {"id": _record(3)}})
        nested_schema = {("fld" + "A" * 14,): {"linked_table": "tbl" + "S" * 14, "type": "multipleRecordLinks"}}
        nested_findings = classify_payload(nested, membership=[_record(9)], schema=nested_schema)
        self.assertEqual(nested_findings[0]["classification"], "EXPECTED_HISTORICAL_LINK")
        self.assertTrue(nested_findings[0]["target_proven"])

    def test_same_field_retention_and_live_relationship_hold(self):
        textual = _payload({"Notes": "see %s legal hold" % _record(4)})
        held = classify_payload(textual, membership=[], domain="discovery_history")
        self.assertEqual(held[0]["shape"], "textual_mention")
        self.assertEqual(held[0]["classification"], "RETENTION_HOLD")
        linked = _payload({"People": [_record(5)]})
        active = classify_payload(linked, membership=[], live_ids=[_record(5)], domain="maker_atlas")
        self.assertEqual(active[0]["classification"], "ACTIVE_DEPENDENCY_HOLD")

    def test_domains_stay_separate_and_the_report_has_counts_only(self):
        payload = _payload({"alias": _record(8), "external": _record(6), "note": "context %s" % _record(7)})
        findings = classify_payload(payload, membership=[], domain="life_os")
        self.assertEqual({item["shape"] for item in findings}, {"other_identifier", "textual_mention"})
        self.assertTrue(all(item["classification"] == "UNKNOWN" for item in findings))
        with self.assertRaises(ClassificationStop) as refused:
            apply_domain(findings[0], "maker_atlas")
        self.assertEqual(str(refused.exception), "authorization domains stay separate")
        self.assertEqual(apply_domain(findings[0], "life_os"), "life_os")
        report = public_aggregate(findings)
        self.assertEqual(report["authorization_domains"], 4)
        self.assertEqual(report["domain_life_os"], 3)
        self.assertEqual(report["domain_crm_audit_snapshots"], 0)
        self.assertIsNone(IDENTIFIER.search(json.dumps(report)))
        self.assertFalse(report["hosted_import"])
        self.assertFalse(report["source_deletion"])

    def test_rollback_checks_absence_before_install_and_approval_after_commit(self):
        gate = preinstall_gate(False)
        self.assertFalse(gate["drop"])
        self.assertTrue(gate["ready"])
        with self.assertRaises(ClassificationStop) as preexisting:
            preinstall_gate(True)
        self.assertEqual(str(preexisting.exception), "preexisting schema refused")
        self.assertEqual(transactional_failure(), {"committed": False, "partial_schema": False})
        self.assertTrue(post_commit_reversal(True, True, False)["drop_authorized"])
        with self.assertRaises(ClassificationStop) as unapproved:
            post_commit_reversal(False, True, False)
        self.assertEqual(str(unapproved.exception), "reversal requires separate approval")
        with self.assertRaises(ClassificationStop) as shared:
            post_commit_reversal(True, False, False)
        self.assertEqual(str(shared.exception), "shared schema refused")
        with self.assertRaises(ClassificationStop) as dependents:
            post_commit_reversal(True, True, True)
        self.assertEqual(str(dependents.exception), "dependent objects remain")

    def test_parsing_keeps_the_original_text(self):
        payload = _payload({"People": [_record(8)], "Notes": "unchanged"})
        before = payload
        classify_payload(payload, membership=[])
        self.assertEqual(payload, before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
