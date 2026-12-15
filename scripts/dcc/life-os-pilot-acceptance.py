"""Synthetic restore procedure for a bounded staged-source pilot.

Daily Reset is not in this repository. The resolver below is the acceptance
stand-in. It does not modify an automation, and it does not recreate a staged copy.
"""
import json
import runpy
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
adapter = runpy.run_path(str(ROOT / "scripts/dcc/life-os-archive-adapter.py"))
v2 = runpy.run_path(str(ROOT / "scripts/dcc/private-archive-v2.py"))
Refusal = adapter["Refusal"]
PILOT_COUNT = 31


def schema():
    return [
        {"name": "title", "type": "text", "precision": "text"},
        {"name": "status", "type": "text", "precision": "text"},
        {"name": "due", "type": "date", "precision": "date"},
        {"name": "project", "type": "reference", "precision": "text"},
    ]


def pilot_actions():
    rows = []
    for index in range(PILOT_COUNT):
        source_id = "syn-pilot-%02d" % index
        payload = json.dumps({
            "due": "2026-09-01",
            "project": "Synthetic Project",
            "status": "done",
            "title": "Synthetic pilot %s" % source_id,
        }, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
        staged = adapter["build"](
            "archived_actions", "recPLT" + f"{index:011d}", source_id, "Synthetic Base",
            "Archived Actions", "done", schema(), payload, "synthetic archive note %s" % source_id,
        )
        rows.append({
            "disposition": "ARCHIVE",
            "inbound_links": [],
            "source_id": source_id,
            "staged": staged,
            "status": "done",
        })
    return rows


class Archive:
    def __init__(self, actions):
        self.copies = {}
        for action in actions:
            if action["source_id"] in self.copies:
                raise Refusal("duplicate staged copy")
            self.copies[action["source_id"]] = action["staged"]

    def count(self, source_id):
        return 1 if source_id in self.copies else 0


def stage(store, action):
    if store.count(action["source_id"]) != 1:
        raise Refusal("staged copy required")
    return store.copies[action["source_id"]]


def active_commitments(actions, projects, money):
    commitments = []
    for row in actions:
        if row["status"] != "done":
            commitments.append({"kind": "action", "source_id": row["source_id"]})
    for row in projects:
        if row["status"] == "active":
            commitments.append({"kind": "project", "source_id": row["source_id"]})
    for row in money:
        if row["status"] == "open":
            commitments.append({"kind": "money", "source_id": row["source_id"]})
    return commitments


def historical_evidence(store, source_id):
    return adapter["restore"](store.copies[source_id])


def remove(_store):
    raise Refusal("removal executor disabled")


class PilotTests(unittest.TestCase):
    def test_existing_copies_are_not_recreated(self):
        actions = pilot_actions()
        store = Archive(actions)
        self.assertEqual(len(actions), PILOT_COUNT)
        before = {action["source_id"]: adapter["checksum"](action["staged"]) for action in actions}
        for action in actions:
            self.assertEqual(action["status"], "done")
            self.assertEqual(action["inbound_links"], [])
            self.assertEqual(action["disposition"], "ARCHIVE")
            self.assertIs(stage(store, action), action["staged"])
            self.assertEqual(store.count(action["source_id"]), 1)
        self.assertEqual({action["source_id"]: adapter["checksum"](store.copies[action["source_id"]]) for action in actions}, before)
        with self.assertRaises(ValueError):
            v2["validate"](actions[0]["staged"])

    def test_daily_reset_keeps_active_commitments_and_history(self):
        actions = pilot_actions()
        store = Archive(actions)
        live_actions = [{"source_id": action["source_id"], "status": "done"} for action in actions]
        live_actions.append({"source_id": "syn-live-open", "status": "open"})
        projects = [
            {"source_id": "syn-project-active", "status": "active"},
            {"source_id": "syn-project-done", "status": "done"},
        ]
        money = [
            {"source_id": "syn-money-open", "status": "open"},
            {"source_id": "syn-money-closed", "status": "closed"},
        ]
        self.assertEqual(active_commitments(live_actions, projects, money), [
            {"kind": "action", "source_id": "syn-live-open"},
            {"kind": "project", "source_id": "syn-project-active"},
            {"kind": "money", "source_id": "syn-money-open"},
        ])
        evidence = historical_evidence(store, "syn-pilot-00")
        self.assertEqual(evidence["status_at_archive"], "done")
        self.assertEqual(json.loads(evidence["payload_json"])["status"], "done")
        self.assertEqual(evidence["notes"], "synthetic archive note syn-pilot-00")
        self.assertNotIn("syn-pilot-00", {item["source_id"] for item in active_commitments(live_actions, projects, money)})
        changed = dict(actions[0]["staged"], payload_json=actions[0]["staged"]["payload_json"] + " ")
        with self.assertRaises(ValueError):
            adapter["validate"](changed)
        with self.assertRaises(Refusal):
            remove(store)


if __name__ == "__main__":
    unittest.main(verbosity=2)
