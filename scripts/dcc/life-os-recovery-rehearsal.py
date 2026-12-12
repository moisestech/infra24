"""Disposable synthetic restoration rehearsal for one staged Life OS batch.

Named-zone scope already accepted, and not retested here:
explicit offsets and Z, including fractions, stay unchanged. One named-zone
shape is accepted, YYYY-MM-DD HH:MM Zone/Name, at minute precision and only
when the instant is unique. America/New_York gaps and one-hour folds are
rejected. General non-hour daylight-saving folds are not proven.

The staged note is the source wrapper. This rehearsal does not call the
snapshot importer, does not create a second archive copy, and does not edit
a live automation.
"""
import json
import runpy
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
adapter = runpy.run_path(str(ROOT / "scripts/dcc/life-os-archive-adapter.py"))
pilot = runpy.run_path(str(ROOT / "scripts/dcc/life-os-pilot-acceptance.py"))
v2 = runpy.run_path(str(ROOT / "scripts/dcc/private-archive-v2.py"))
local_pilot = runpy.run_path(str(ROOT / "scripts/dcc/b01-local-pilot.py"))

TIMESTAMP_SCOPE = (
    "Explicit offsets and Z, including fractions, stay unchanged. "
    "One named-zone shape is accepted: YYYY-MM-DD HH:MM Zone/Name, minute precision, unique instant only. "
    "America/New_York gaps and one-hour folds are rejected. "
    "General non-hour daylight-saving folds are not proven."
)
PILOT_COUNT = 31
PASS_COUNT = 20
RETAIN_COUNT = 11
QUEUE_COUNT = 21
CREATED = "2026-01-15T13:28:00.000Z"
WRAPPER_KEYS = {"sourceBase", "sourceTable", "record"}
RECORD_KEYS = {"id", "createdTime", "fields"}


def dumps(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def field_schema():
    return [
        {"name": "title", "type": "text", "precision": "text"},
        {"name": "status", "type": "text", "precision": "text"},
        {"name": "state", "type": "text", "precision": "text"},
        {"name": "due", "type": "date", "precision": "date"},
        {"name": "follow_up", "type": "date", "precision": "date"},
        {"name": "waiting", "type": "text", "precision": "text"},
        {"name": "project", "type": "reference", "precision": "text"},
        {"name": "opportunities", "type": "reference", "precision": "text"},
        {"name": "interactions", "type": "reference", "precision": "text"},
    ]


def original_id(index):
    return "recRCV" + f"{index:011d}"


def archive_id(index):
    return "recARC" + f"{index:011d}"


def destination_id(index):
    return "recDST" + f"{index:011d}"


def source_fields(index):
    fields = {
        "title": "Synthetic recovery %02d" % index,
        "status": "done",
        "state": "done",
        "follow_up": "",
        "waiting": "",
        "project": "",
        "opportunities": "",
        "interactions": "",
    }
    if index % 3 == 0:
        pass
    elif index % 3 == 1:
        fields["due"] = None
    else:
        fields["due"] = ""
    if index == 2:
        fields["due"] = "2026-09-01"
    if 20 <= index <= 23:
        fields["follow_up"] = "2026-10-01"
    elif 24 <= index <= 27:
        fields["waiting"] = "Synthetic waiting"
    elif index >= 28:
        fields["state"] = "open"
    return fields


def wrapper_text(index, fields):
    wrapped = {
        "sourceBase": "Synthetic Base",
        "sourceTable": "Actions",
        "record": {"id": original_id(index), "createdTime": CREATED, "fields": fields},
    }
    return dumps(wrapped)


def parse_wrapper(notes):
    parsed = json.loads(notes)
    if not isinstance(parsed, dict) or set(parsed) != WRAPPER_KEYS:
        raise ValueError("wrapper keys")
    record = parsed["record"]
    if not isinstance(record, dict) or set(record) != RECORD_KEYS:
        raise ValueError("record keys")
    if not isinstance(record["fields"], dict) or not isinstance(record["createdTime"], str) or not record["createdTime"]:
        raise ValueError("record body")
    return parsed


def pilot_actions():
    rows = []
    for index in range(PILOT_COUNT):
        fields = source_fields(index)
        payload = dumps(fields)
        notes = wrapper_text(index, fields)
        if json.loads(payload) != parse_wrapper(notes)["record"]["fields"]:
            raise ValueError("payload diverges from wrapper")
        staged = adapter["build"](
            "archived_actions", archive_id(index), original_id(index), "Synthetic Base",
            "Actions", "done", field_schema(), payload, notes,
        )
        rows.append({
            "disposition": "ARCHIVE",
            "inbound_links": [],
            "outbound_links": [],
            "source_id": original_id(index),
            "staged": staged,
            "status": "done",
        })
    return rows


def flag_reasons(fields):
    reasons = []
    if fields.get("follow_up"):
        reasons.append("follow_up")
    if fields.get("waiting"):
        reasons.append("waiting")
    if fields.get("status") == "done" and fields.get("state") != "done":
        reasons.append("inconsistent_state")
    return reasons


def queue(prefix):
    return ["syn-%s-%02d" % (prefix, index) for index in range(QUEUE_COUNT)]


def live_references():
    return {
        "projects": [{"source_id": "syn-project-01", "action_ids": ["recOTHER00000001"]}],
        "opportunities": [{"source_id": "syn-opp-01", "action_ids": ["recOTHER00000002"]}],
        "interactions": [{"source_id": "syn-int-01", "action_ids": ["recOTHER00000003"]}],
    }


def active_lookup(live_actions):
    return [row["source_id"] for row in live_actions if row["status"] != "done"]


class Rehearsal:
    def __init__(self, actions):
        self.store = pilot["Archive"](actions)
        self.destinations = {}
        self.index_by_source = {action["source_id"]: index for index, action in enumerate(actions)}

    def restore_all(self):
        for source_id in self.store.copies:
            self.restore_one(source_id)
        return self.destinations

    def restore_one(self, source_id):
        if source_id in self.destinations:
            return self.destinations[source_id]
        staged = pilot["stage"](self.store, {"source_id": source_id})
        wrapped = parse_wrapper(staged["notes"])
        fields = json.loads(staged["payload_json"])
        if fields != wrapped["record"]["fields"]:
            raise ValueError("payload diverges from wrapper")
        if wrapped["record"]["id"] != source_id:
            raise ValueError("original id mismatch")
        destination = destination_id(self.index_by_source[source_id])
        if destination == source_id:
            raise ValueError("destination reused the original id")
        self.destinations[source_id] = {
            "attachments_restored": False,
            "comments_restored": False,
            "createdTime": wrapped["record"]["createdTime"],
            "destination_id": destination,
            "fields": fields,
            "original_id": source_id,
        }
        return self.destinations[source_id]

    def rollback(self):
        self.destinations.clear()

    def resolve(self, queried):
        for source_id, restored in self.destinations.items():
            if queried in (source_id, restored["destination_id"]):
                return source_id
        if queried in self.store.copies:
            return queried
        raise KeyError(queried)

    def historical(self, source_id):
        wrapped = parse_wrapper(self.store.copies[source_id]["notes"])
        return wrapped["record"]


def field_values_equal(rehearsal, source_id):
    restored = rehearsal.destinations[source_id]
    wrapped = parse_wrapper(rehearsal.store.copies[source_id]["notes"])
    return restored["fields"] == wrapped["record"]["fields"] and restored["createdTime"] == wrapped["record"]["createdTime"]


def full_source_restored(restored):
    return restored["destination_id"] == restored["original_id"] and restored["comments_restored"] and restored["attachments_restored"]


def observe(rehearsal, live_actions, references, wip, execution):
    return {
        "active": active_lookup(live_actions),
        "archive_counts": {source_id: rehearsal.store.count(source_id) for source_id in rehearsal.store.copies},
        "execution": list(execution),
        "historical": {source_id: rehearsal.historical(source_id)["id"] for source_id in rehearsal.store.copies},
        "references": json.loads(dumps(references)),
        "wip": list(wip),
    }


class RecoveryTests(unittest.TestCase):
    def test_wrapper_equality_is_not_full_restoration(self):
        self.assertIn("not proven", TIMESTAMP_SCOPE)
        actions = pilot_actions()
        rehearsal = Rehearsal(actions)
        self.assertEqual(len(actions), PILOT_COUNT)
        before = {action["source_id"]: adapter["checksum"](action["staged"]) for action in actions}
        missing = json.loads(actions[0]["staged"]["payload_json"])
        dated = json.loads(actions[2]["staged"]["payload_json"])
        absent = json.loads(actions[1]["staged"]["payload_json"])
        blank = json.loads(actions[5]["staged"]["payload_json"])
        self.assertNotIn("due", missing)
        self.assertEqual(dated["due"], "2026-09-01")
        self.assertIsNone(absent["due"])
        self.assertEqual(blank["due"], "")
        for action in actions:
            wrapped = parse_wrapper(action["staged"]["notes"])
            self.assertEqual(set(wrapped), WRAPPER_KEYS)
            self.assertEqual(wrapped["record"]["createdTime"], CREATED)
            self.assertEqual(wrapped["record"]["fields"]["project"], "")
            self.assertEqual(wrapped["record"]["fields"]["opportunities"], "")
            self.assertEqual(wrapped["record"]["fields"]["interactions"], "")
            self.assertEqual(action["inbound_links"], [])
            self.assertEqual(action["outbound_links"], [])
            self.assertEqual(rehearsal.store.count(action["source_id"]), 1)
            self.assertIs(pilot["stage"](rehearsal.store, action), action["staged"])
        restored = rehearsal.restore_all()
        self.assertEqual(len(restored), PILOT_COUNT)
        for source_id, row in restored.items():
            self.assertTrue(field_values_equal(rehearsal, source_id))
            self.assertNotEqual(row["destination_id"], row["original_id"])
            self.assertFalse(row["comments_restored"])
            self.assertFalse(row["attachments_restored"])
            self.assertFalse(full_source_restored(row))
            self.assertEqual(rehearsal.resolve(row["destination_id"]), source_id)
            self.assertEqual(rehearsal.resolve(source_id), source_id)
            self.assertEqual(rehearsal.store.count(source_id), 1)
        self.assertEqual({action["source_id"]: adapter["checksum"](rehearsal.store.copies[action["source_id"]]) for action in actions}, before)
        rehearsal.rollback()
        self.assertEqual(rehearsal.destinations, {})
        self.assertEqual(sum(rehearsal.store.count(action["source_id"]) for action in actions), PILOT_COUNT)
        self.assertEqual(rehearsal.historical(original_id(0))["id"], original_id(0))
        with self.assertRaises(pilot["Refusal"]):
            pilot["remove"](rehearsal.store)
        with self.assertRaises(ValueError):
            v2["validate"](actions[0]["staged"])

    def test_consumers_and_flag_screen_stay_unchanged(self):
        actions = pilot_actions()
        rehearsal = Rehearsal(actions)
        reasons = {action["source_id"]: flag_reasons(json.loads(action["staged"]["payload_json"])) for action in actions}
        passed = [source_id for source_id, found in reasons.items() if not found]
        retained = [source_id for source_id, found in reasons.items() if found]
        self.assertEqual(len(passed), PASS_COUNT)
        self.assertEqual(len(retained), RETAIN_COUNT)
        self.assertEqual(sum(1 for found in reasons.values() if "follow_up" in found), 4)
        self.assertEqual(sum(1 for found in reasons.values() if "waiting" in found), 4)
        self.assertEqual(sum(1 for found in reasons.values() if "inconsistent_state" in found), 3)
        live_actions = [{"source_id": action["source_id"], "status": "done"} for action in actions]
        live_actions.append({"source_id": "syn-live-open", "status": "open"})
        references = live_references()
        wip = queue("wip")
        execution = queue("exec")
        pilot_ids = {action["source_id"] for action in actions}
        self.assertEqual(len(set(wip)), QUEUE_COUNT)
        self.assertEqual(len(set(execution)), QUEUE_COUNT)
        self.assertFalse(pilot_ids & (set(wip) | set(execution)))
        before = observe(rehearsal, live_actions, references, wip, execution)
        rehearsal.restore_all()
        after = observe(rehearsal, live_actions, references, wip, execution)
        self.assertEqual(after, before)
        destination_ids = {row["destination_id"] for row in rehearsal.destinations.values()}
        self.assertFalse(destination_ids & (set(wip) | set(execution)))
        for group in references.values():
            for row in group:
                self.assertFalse(destination_ids & set(row["action_ids"]))
                self.assertFalse(pilot_ids & set(row["action_ids"]))
        self.assertEqual(after["active"], ["syn-live-open"])
        self.assertNotIn(original_id(0), after["active"])
        self.assertEqual(rehearsal.historical(original_id(0))["fields"]["status"], "done")
        for source_id in passed:
            self.assertFalse(full_source_restored(rehearsal.destinations[source_id]))
        rehearsal.rollback()
        self.assertEqual(observe(rehearsal, live_actions, references, wip, execution), before)
        with self.assertRaises(pilot["Refusal"]):
            pilot["remove"](rehearsal.store)

    def test_current_row_precedes_archived_evidence(self):
        actions = pilot_actions()
        rehearsal = Rehearsal(actions)
        source = original_id(0)
        evidence = rehearsal.historical(source)
        self.assertEqual(evidence["id"], source)
        self.assertEqual(evidence["createdTime"], CREATED)
        self.assertEqual(evidence["fields"]["status"], "done")
        self.assertEqual(active_lookup([{"source_id": source, "status": "open"}]), [source])
        self.assertEqual(active_lookup([{"source_id": source, "status": "done"}]), [])
        self.assertEqual(rehearsal.store.copies[source]["status_at_archive"], "done")
        with self.assertRaises(local_pilot["Stop"]):
            local_pilot["load_frozen"](ROOT / "scripts/dcc/b01-local-pilot.py")


if __name__ == "__main__":
    unittest.main(verbosity=2)
