"""Synthetic Maker Atlas relational rehearsal. No live records or export."""
import copy
import unittest

MAKER = "syn-maker-01"
APPEARANCE = "syn-appearance-01"
EVIDENCE = "syn-evidence-01"
OBSERVATION = "syn-observation-01"
EDITION = "syn-edition-2025"
DENIED_ROLES = ("anon", "authenticated", "service_role")
PAIRS = (
    (MAKER, APPEARANCE),
    (APPEARANCE, EVIDENCE),
    (MAKER, EVIDENCE),
    (MAKER, OBSERVATION),
    (APPEARANCE, OBSERVATION),
)


class RelationalStop(Exception):
    pass


def source_graph():
    records = {
        MAKER: {"edition": EDITION, "kind": "maker"},
        APPEARANCE: {"edition": EDITION, "kind": "appearance"},
        EVIDENCE: {"edition": EDITION, "kind": "evidence"},
        OBSERVATION: {"edition": EDITION, "kind": "capability_observation"},
    }
    edges = []
    for left, right in PAIRS:
        edges.append((left, right))
        edges.append((right, left))
    return {
        "edition_anchor": EDITION,
        "edition_year": 2025,
        "edges": edges,
        "records": records,
    }


def mapping_for(graph):
    return {source_id: "syn-archive-" + source_id for source_id in graph["records"]}


def reverse_mapping(mapping):
    reversed_ids = {archive_id: source_id for source_id, archive_id in mapping.items()}
    if len(reversed_ids) != len(mapping):
        raise RelationalStop("source mapping is not reversible")
    for source_id, archive_id in mapping.items():
        if reversed_ids[archive_id] != source_id:
            raise RelationalStop("source mapping is not reversible")
    return reversed_ids


def normalized_edges(edges):
    return sorted(edges)


class Archive:
    def __init__(self):
        self.edges = []
        self.edition_anchor = None
        self.mapping = {}
        self.rows = {}

    def import_graph(self, graph):
        if self.rows:
            return 0
        self.mapping = mapping_for(graph)
        self.rows = {
            self.mapping[source_id]: {"edition": record["edition"], "kind": record["kind"], "source_id": source_id}
            for source_id, record in graph["records"].items()
        }
        self.edges = [(self.mapping[left], self.mapping[right]) for left, right in graph["edges"]]
        self.edition_anchor = graph["edition_anchor"]
        return len(self.rows)

    def restore(self, role="owner"):
        if role != "owner":
            raise RelationalStop("access denied")
        reverse = reverse_mapping(self.mapping)
        records = {
            reverse[archive_id]: {"edition": row["edition"], "kind": row["kind"]}
            for archive_id, row in self.rows.items()
        }
        edges = [(reverse[left], reverse[right]) for left, right in self.edges]
        return {
            "edition_anchor": self.edition_anchor,
            "edition_year": 2025,
            "edges": edges,
            "records": records,
        }

    def rollback(self):
        self.edges = []
        self.mapping = {}
        self.rows = {}
        self.edition_anchor = None


def graphs_equal(left, right):
    return (
        left["records"] == right["records"]
        and normalized_edges(left["edges"]) == normalized_edges(right["edges"])
        and left["edition_anchor"] == right["edition_anchor"]
        and left["edition_year"] == right["edition_year"]
    )


class RelationalTests(unittest.TestCase):
    def test_topology_maps_reversibly_and_restores_the_same_graph(self):
        source = source_graph()
        before = copy.deepcopy(source)
        self.assertEqual(len(source["records"]), 4)
        self.assertEqual(sorted(record["kind"] for record in source["records"].values()), [
            "appearance", "capability_observation", "evidence", "maker",
        ])
        self.assertEqual(len(PAIRS), 5)
        self.assertEqual(len(source["edges"]), 10)
        self.assertEqual(source["edition_anchor"], EDITION)
        self.assertEqual(source["edition_year"], 2025)
        self.assertNotIn(EDITION, source["records"])
        mapping = mapping_for(source)
        reverse = reverse_mapping(mapping)
        self.assertEqual({reverse[mapping[source_id]] for source_id in source["records"]}, set(source["records"]))
        store = Archive()
        self.assertEqual(store.import_graph(source), 4)
        self.assertEqual(store.import_graph(source), 0)
        restored = store.restore()
        self.assertTrue(graphs_equal(restored, source))
        self.assertEqual(store.edition_anchor, EDITION)
        self.assertNotIn("syn-archive-" + EDITION, store.rows)
        for role in DENIED_ROLES:
            with self.assertRaises(RelationalStop) as denied:
                store.restore(role)
            self.assertEqual(str(denied.exception), "access denied")
        store.rollback()
        self.assertEqual(store.rows, {})
        self.assertEqual(store.edges, [])
        self.assertEqual(source, before)
        self.assertEqual(source["edition_anchor"], EDITION)
        self.assertEqual(store.import_graph(source), 4)
        self.assertTrue(graphs_equal(store.restore(), before))
        self.assertEqual(store.import_graph(source), 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
