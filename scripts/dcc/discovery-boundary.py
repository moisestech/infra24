"""Synthetic discovery boundary. No live records, outreach, or promotion."""
import json
import re
import unittest
from pathlib import Path
import runpy

V2 = runpy.run_path(str(Path(__file__).with_name("private-archive-v2.py")))
ROSTER_URL = "https://example.test/roster/syn-institution"
OCTOBER = "2026-10-19T12:28:00Z"
DESTINATIONS = ("people", "passport_member", "public_atlas")
IDENTIFIER = re.compile(r"rec[A-Za-z0-9]{14}")


class BoundaryStop(Exception):
    pass


def discovery_row(index, **extra):
    row = {
        "ambiguous_name": False,
        "b01_overlap": False,
        "cohort_id": None,
        "display_name": None,
        "draft": None,
        "hold": False,
        "identity_key": None,
        "kind": "discovery",
        "qualification": None,
        "roster_url": None,
        "snapshot": None,
        "source_id": "syn-prospect-%03d" % index,
    }
    row.update(extra)
    return row


def inventory():
    prospects = []
    index = 1
    for cohort_number, size in enumerate((9, 9, 9, 9, 9, 9, 8, 8, 8, 8), start=1):
        for _ in range(size):
            prospects.append(discovery_row(
                index,
                cohort_id="syn-cohort-%02d" % cohort_number,
                qualification="research_candidate",
                roster_url=ROSTER_URL,
            ))
            index += 1
    for _ in range(7):
        prospects.append(discovery_row(
            index,
            cohort_id="syn-cohort-11",
            qualification="research_candidate",
            roster_url=ROSTER_URL,
        ))
        index += 1
    anchor = {
        "cohort_anchor": True,
        "cohort_id": "syn-cohort-11",
        "kind": "operational_relationship",
        "live": True,
        "roster_url": ROSTER_URL,
        "source_id": "syn-relationship-01",
    }
    for held_index in range(12):
        prepared = held_index < 8
        prospects.append(discovery_row(
            index,
            ambiguous_name=held_index == 0,
            display_name="synthetic-name" if held_index == 0 else None,
            draft="instagram" if prepared else None,
            hold=True,
            identity_key=("syn-identity-%03d" % index) if prepared else None,
            qualification="research_candidate" if prepared else None,
        ))
        index += 1
    for row in prospects[:96]:
        row["snapshot"] = {
            "captured_at": V2["canonical_timestamp"](OCTOBER),
            "kind": "historical_version",
            "source_id": row["source_id"],
        }
    pilot = [prospects[0]["source_id"], prospects[1]["source_id"]] + ["syn-pilot-%02d" % number for number in range(8)]
    for row in prospects:
        row["b01_overlap"] = row["source_id"] in pilot
    atlas_ids = ["syn-atlas-%03d" % number for number in range(1, 113)]
    sizes = (4,) * 20 + (7,) * 4
    components = []
    cursor = 0
    for number, size in enumerate(sizes, start=1):
        components.append({
            "component_id": "syn-component-%02d" % number,
            "name_only_match": False,
            "records": atlas_ids[cursor:cursor + size],
            "review": None,
        })
        cursor += size
    excluded = {
        "component_id": "syn-component-excluded",
        "display_name": "synthetic-name",
        "name_only_match": True,
        "records": atlas_ids[108:],
        "review": "identity_and_relationship",
    }
    return prospects, [anchor], pilot, components, excluded


def individual_identity(roster_url, _rows):
    if not isinstance(roster_url, str) or not roster_url:
        raise BoundaryStop("missing identity or qualification")
    return None


def dedupe(rows):
    found = {}
    for row in rows:
        current = found.get(row["source_id"])
        if current is not None and current != row:
            raise BoundaryStop("conflicting source")
        found[row["source_id"]] = row
    return list(found.values())


def actors(rows):
    return [row["source_id"] for row in rows if row["kind"] == "discovery"]


def historical_versions(rows):
    actor_ids = set(actors(rows))
    versions = []
    for row in rows:
        snapshot = row.get("snapshot")
        if not snapshot:
            continue
        captured = V2["canonical_timestamp"](snapshot.get("captured_at"))
        if snapshot.get("kind") != "historical_version" or snapshot.get("source_id") != row["source_id"]:
            raise BoundaryStop("snapshot is not a dated source version")
        if snapshot["source_id"] not in actor_ids or captured != snapshot["captured_at"]:
            raise BoundaryStop("snapshot is not a dated source version")
        versions.append(snapshot)
    return versions


def as_prospect(_snapshot):
    raise BoundaryStop("snapshot is not a prospect")


def preserve(rows, anchors):
    anchor_cohorts = {anchor["cohort_id"] for anchor in anchors}
    shared = [row for row in rows if row["cohort_id"] in anchor_cohorts]
    if not shared or not all(row.get("snapshot") for row in shared):
        raise BoundaryStop("shared cohort lost its historical candidates")
    if any(anchor["kind"] != "operational_relationship" or not anchor["live"] or not anchor["cohort_anchor"] for anchor in anchors):
        raise BoundaryStop("live relationship was not preserved")
    return {
        "anchors": [anchor["source_id"] for anchor in anchors],
        "historical_in_shared_cohort": len(shared),
        "live": [anchor["source_id"] for anchor in anchors if anchor["live"]],
    }


def automatic_outreach(row):
    if not row.get("identity_key") or not row.get("qualification"):
        raise BoundaryStop("missing identity or qualification")
    if row.get("hold") or row.get("draft") or row.get("ambiguous_name"):
        return False
    return False


def promote(row, destination):
    if row.get("kind") != "discovery" or destination not in DESTINATIONS:
        raise BoundaryStop("discovery stays in discovery")
    raise BoundaryStop("discovery stays in discovery")


def research_pool(components, excluded):
    if excluded.get("review") != "identity_and_relationship" or len(excluded.get("records", [])) != 4:
        raise BoundaryStop("excluded component must stay in review")
    kept = [record for component in components for record in component["records"]]
    if set(kept) & set(excluded["records"]) or any(component["name_only_match"] for component in components):
        raise BoundaryStop("excluded component entered the pool")
    return {
        "components": len(components),
        "excluded_records": len(excluded["records"]),
        "excluded_review": excluded["review"],
        "records": len(kept),
    }


def name_match(rows, excluded):
    same_name = [row["source_id"] for row in rows if row.get("display_name") == excluded["display_name"]]
    return {"component_records": list(excluded["records"]), "discovery_ids": same_name, "merged": False}


def aggregate(prospects, anchors, pilot, components, excluded):
    versions = historical_versions(prospects)
    pool = research_pool(components, excluded)
    preserved = preserve(prospects, anchors)
    anchor_cohorts = {anchor["cohort_id"] for anchor in anchors}
    outreach = 0
    for row in prospects:
        try:
            if automatic_outreach(row):
                outreach += 1
        except BoundaryStop:
            continue
    return {
        "anchors_preserved": len(preserved["anchors"]),
        "b01_overlap": len(set(actors(prospects)) & set(pilot)),
        "closed_cohort_candidates": sum(1 for row in prospects if row["cohort_id"] and row["cohort_id"] not in anchor_cohorts),
        "cohorts": len({row["cohort_id"] for row in prospects if row["cohort_id"]} | anchor_cohorts),
        "discovery_prospects": len(set(actors(prospects))),
        "excluded_component_records": pool["excluded_records"],
        "held_non_cohort": sum(1 for row in prospects if row["hold"] and not row["cohort_id"]),
        "held_with_drafts": sum(1 for row in prospects if row["draft"] == "instagram"),
        "hosted_import": False,
        "institutional_candidates": sum(1 for row in prospects if row["cohort_id"]),
        "live_relationships_preserved": len(preserved["live"]),
        "name_only_components": 1 if excluded["name_only_match"] and not name_match(prospects, excluded)["merged"] else 0,
        "october_snapshots": len(versions),
        "outreach_authorized": outreach,
        "passport_promotions": 0,
        "people_promotions": 0,
        "public_atlas_promotions": 0,
        "research_pool_components": pool["components"],
        "research_pool_records": pool["records"],
        "shared_cohort_candidates": preserved["historical_in_shared_cohort"],
        "source_deletion": False,
    }


class DiscoveryBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.prospects, self.anchors, self.pilot, self.components, self.excluded = inventory()

    def test_shared_roster_url_does_not_identify_or_dedupe(self):
        institutional = [row for row in self.prospects if row["cohort_id"]]
        self.assertEqual(len({row["roster_url"] for row in institutional}), 1)
        self.assertIsNone(individual_identity(ROSTER_URL, institutional))
        self.assertEqual(len(dedupe(institutional)), 93)
        self.assertEqual(len({row["source_id"] for row in institutional}), 93)

    def test_snapshot_is_a_dated_source_version(self):
        self.assertEqual(len(set(actors(self.prospects))), 105)
        versions = historical_versions(self.prospects)
        self.assertEqual(len(versions), 96)
        self.assertTrue(all(version["captured_at"].startswith("2026-10-") for version in versions))
        self.assertEqual({version["source_id"] for version in versions} <= set(actors(self.prospects)), True)
        with self.assertRaises(BoundaryStop) as refused:
            as_prospect(versions[0])
        self.assertEqual(str(refused.exception), "snapshot is not a prospect")

    def test_shared_cohort_preserves_history_and_the_live_relationship(self):
        preserved = preserve(self.prospects, self.anchors)
        self.assertEqual(preserved["historical_in_shared_cohort"], 7)
        self.assertEqual(preserved["anchors"], ["syn-relationship-01"])
        self.assertEqual(preserved["live"], ["syn-relationship-01"])
        self.assertEqual(self.anchors[0]["kind"], "operational_relationship")
        self.assertEqual(len(self.pilot), 10)
        self.assertEqual(len(set(actors(self.prospects)) & set(self.pilot)), 2)

    def test_drafts_ambiguity_and_holds_block_outreach_and_missing_keys_fail_closed(self):
        blocked = [row for row in self.prospects if row["draft"] or row["ambiguous_name"] or (row["hold"] and row["identity_key"])]
        self.assertEqual(len([row for row in self.prospects if row["draft"] == "instagram"]), 8)
        self.assertTrue(all(automatic_outreach(row) is False for row in blocked))
        missing = [row for row in self.prospects if not row["identity_key"] or not row["qualification"]]
        self.assertGreaterEqual(len(missing), 4)
        for row in missing:
            with self.assertRaises(BoundaryStop) as refused:
                automatic_outreach(row)
            self.assertEqual(str(refused.exception), "missing identity or qualification")
        qualified = discovery_row(1, identity_key="syn-identity-qualified", qualification="research_candidate")
        self.assertFalse(automatic_outreach(qualified))
        with self.assertRaises(BoundaryStop):
            automatic_outreach(discovery_row(2, identity_key="syn-identity-only"))

    def test_discovery_records_do_not_promote_and_the_name_match_stays_in_review(self):
        for destination in DESTINATIONS:
            with self.assertRaises(BoundaryStop) as refused:
                promote(self.prospects[0], destination)
            self.assertEqual(str(refused.exception), "discovery stays in discovery")
        pool = research_pool(self.components, self.excluded)
        self.assertEqual(pool["records"], 108)
        self.assertEqual(pool["components"], 24)
        self.assertEqual(pool["excluded_records"], 4)
        self.assertEqual(pool["excluded_review"], "identity_and_relationship")
        matched = name_match(self.prospects, self.excluded)
        self.assertFalse(matched["merged"])
        self.assertEqual(len(matched["discovery_ids"]), 1)
        self.assertEqual(len(matched["component_records"]), 4)
        self.assertFalse(set(matched["discovery_ids"]) & set(matched["component_records"]))

    def test_reconciled_inventory_reports_counts_only(self):
        report = aggregate(self.prospects, self.anchors, self.pilot, self.components, self.excluded)
        self.assertEqual(report, {
            "anchors_preserved": 1,
            "b01_overlap": 2,
            "closed_cohort_candidates": 86,
            "cohorts": 11,
            "discovery_prospects": 105,
            "excluded_component_records": 4,
            "held_non_cohort": 12,
            "held_with_drafts": 8,
            "hosted_import": False,
            "institutional_candidates": 93,
            "live_relationships_preserved": 1,
            "name_only_components": 1,
            "october_snapshots": 96,
            "outreach_authorized": 0,
            "passport_promotions": 0,
            "people_promotions": 0,
            "public_atlas_promotions": 0,
            "research_pool_components": 24,
            "research_pool_records": 108,
            "shared_cohort_candidates": 7,
            "source_deletion": False,
        })
        rendered = json.dumps(report)
        self.assertIsNone(IDENTIFIER.search(rendered))
        self.assertNotIn("syn-", rendered)
        self.assertNotIn("http", rendered)


if __name__ == "__main__":
    unittest.main(verbosity=2)
