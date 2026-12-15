"""Synthetic operating queues. Daily Reset stays outside this repository."""
import json
import re
import unittest

IDENTIFIER = re.compile(r"(?:app|tbl|rec|fld)[A-Za-z0-9]{14}")
QUEUES = (
    "founder_command_center",
    "revenue_pipeline",
    "institutional_partnerships",
    "community_activation",
    "production_capacity",
    "exceptions_decisions",
)
SOURCES = {
    "founder_command_center": "decisions",
    "revenue_pipeline": "jobs_and_quotes",
    "institutional_partnerships": "institutional_records",
    "community_activation": "network_signals",
    "production_capacity": "capacity_nodes",
    "exceptions_decisions": "exceptions",
}
ACTIONABLE = {"qualified_opportunity", "active_relationship", "confirmed_member", "commercial"}
HELD = {"discovery", "unqualified", "dormant", "closed"}


class HandoffStop(Exception):
    pass


def _missing(record, field):
    if field not in record or record[field] in (None, ""):
        return "unknown"
    return None


def route(record):
    if record.get("conflict"):
        raise HandoffStop("conflicting source refused")
    category = record.get("category")
    if category in HELD:
        return {"actionable": False, "missing_next_action": _missing(record, "next_action"), "queue": None}
    if record.get("blocked"):
        queue = "exceptions_decisions"
    elif category == "commercial":
        queue = "revenue_pipeline"
    elif category == "active_relationship" and record.get("institutional"):
        queue = "institutional_partnerships"
    elif category == "confirmed_member":
        queue = "community_activation"
    elif record.get("capacity"):
        queue = "production_capacity"
    elif category == "qualified_opportunity" and record.get("founder_attention"):
        queue = "founder_command_center"
    elif category in ACTIONABLE:
        queue = "founder_command_center"
    else:
        raise HandoffStop("queue is not defined")
    if _missing(record, "owner") == "unknown" and queue != "production_capacity":
        raise HandoffStop("actionable record has no owner")
    return {
        "actionable": True,
        "missing_due": _missing(record, "due"),
        "missing_next_action": _missing(record, "next_action"),
        "queue": queue,
        "sort": (0 if record.get("priority") == "high" else 1, record.get("due") is None, record.get("due") or ""),
        "source": SOURCES[queue],
    }


def daily_brief(records):
    grouped = {queue: [] for queue in QUEUES}
    for record in records:
        routed = route(record)
        if not routed["queue"]:
            continue
        grouped[routed["queue"]].append({
            "label": record["label"],
            "missing_due": routed["missing_due"],
            "missing_next_action": routed["missing_next_action"],
            "source": routed["source"],
        })
    report = {
        "actionable": sum(len(items) for items in grouped.values()),
        "discovery_promoted": 0,
        "hosted_import": False,
        "queues": {queue: len(grouped[queue]) for queue in QUEUES},
        "source_deletion": False,
    }
    rendered = json.dumps(report, sort_keys=True)
    if IDENTIFIER.search(rendered) or "syn-" in rendered:
        raise HandoffStop("report leaked an identifier")
    return report, grouped


class OperationalHandoffTests(unittest.TestCase):
    def test_discovery_stays_out_of_the_queues_and_missing_data_is_unknown(self):
        discovery = route({"category": "discovery", "label": "research-note", "next_action": None})
        self.assertFalse(discovery["actionable"])
        self.assertIsNone(discovery["queue"])
        self.assertEqual(discovery["missing_next_action"], "unknown")
        commercial = route({
            "category": "commercial",
            "due": None,
            "label": "fabrication-inquiry",
            "next_action": "confirm scope",
            "owner": "operator",
            "priority": "high",
        })
        self.assertEqual(commercial["queue"], "revenue_pipeline")
        self.assertEqual(commercial["source"], "jobs_and_quotes")
        self.assertEqual(commercial["missing_due"], "unknown")
        with self.assertRaises(HandoffStop) as unowned:
            route({"category": "commercial", "label": "unowned", "next_action": "price", "owner": None})
        self.assertEqual(str(unowned.exception), "actionable record has no owner")

    def test_representative_records_route_without_overwriting_a_conflict(self):
        records = [
            {"category": "qualified_opportunity", "founder_attention": True, "label": "founder-decision", "next_action": "decide", "owner": "founder"},
            {"category": "commercial", "label": "fabrication-inquiry", "next_action": "confirm scope", "owner": "operator", "priority": "high"},
            {"category": "active_relationship", "institutional": True, "label": "institutional-milestone", "next_action": "qualify", "owner": "founder"},
            {"category": "confirmed_member", "label": "community-introduction", "next_action": "connect", "owner": "operator"},
            {"blocked": True, "category": "qualified_opportunity", "label": "introduction-approval", "next_action": "approve", "owner": "founder"},
            {"capacity": True, "category": "active_relationship", "label": "capacity-match", "next_action": "match request", "owner": "operator"},
            {"category": "discovery", "label": "historical-note"},
        ]
        report, grouped = daily_brief(records)
        self.assertEqual(set(grouped), set(QUEUES))
        self.assertEqual(grouped["founder_command_center"][0]["source"], "decisions")
        self.assertEqual(grouped["revenue_pipeline"][0]["label"], "fabrication-inquiry")
        self.assertEqual(grouped["institutional_partnerships"][0]["source"], "institutional_records")
        self.assertEqual(grouped["community_activation"][0]["source"], "network_signals")
        self.assertEqual(grouped["exceptions_decisions"][0]["label"], "introduction-approval")
        self.assertEqual(grouped["production_capacity"][0]["source"], "capacity_nodes")
        self.assertEqual(report["discovery_promoted"], 0)
        self.assertEqual(report["actionable"], 6)
        with self.assertRaises(HandoffStop) as conflict:
            route({"category": "commercial", "conflict": True, "label": "two-sources", "owner": "operator"})
        self.assertEqual(str(conflict.exception), "conflicting source refused")
        self.assertIsNone(IDENTIFIER.search(json.dumps(report)))


if __name__ == "__main__":
    unittest.main(verbosity=2)
