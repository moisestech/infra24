"""Synthetic migration manifest. Live reads and removal stay refused."""
import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
import runpy

V2 = runpy.run_path(str(Path(__file__).with_name("private-archive-v2.py")))
DISPOSITIONS = {"KEEP", "HOLD", "ARCHIVE", "RECONCILE", "ISSUE", "DATASET"}
LIFECYCLE = [
    "inventoried", "classified", "dependency_cleared", "staged", "verified",
    "approved_for_removal", "removed", "reconciled",
]
EVIDENCE = {"missing", "attached", "verified"}
BASIS = {"none", "github_scope", "independent"}
DEPENDENCY = {"unknown", "clear", "blocked"}
APPROVAL = {"unapproved", "approved"}
NEEDS_DESTINATION = {"ARCHIVE", "RECONCILE", "ISSUE", "DATASET"}
REMOVAL_DISPOSITIONS = {"ARCHIVE", "DATASET"}
ENTRY_FIELDS = {
    "approval_state", "batch_id", "dependency_status", "destination_ref", "destination_sha256",
    "disposition", "evidence_basis", "evidence_state", "lifecycle", "rollback_ref",
    "source_key", "source_sha256", "source_status_stale",
}
INPUT_FIELDS = ENTRY_FIELDS - {"batch_id"}
SOURCE_KEY = re.compile(r"^app[A-Za-z0-9]{14}/tbl[A-Za-z0-9]{14}/rec[A-Za-z0-9]{14}\Z")
BATCH_ID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\Z")
SHA = re.compile(r"^[0-9a-f]{64}\Z")
REF = re.compile(r"^[A-Za-z0-9_.:/-]{1,200}\Z")
COMMANDS = {"inventory", "validate", "dry-run", "export", "verify-restore", "report", "remove", "pilot-check"}
PILOT_COUNT = 10


class Refusal(Exception):
    pass


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False).encode("ascii")


def lifecycle_index(name):
    if name not in LIFECYCLE:
        raise ValueError("invalid lifecycle")
    return LIFECYCLE.index(name)


def checksum(value):
    return value is None or (isinstance(value, str) and SHA.fullmatch(value) is not None)


def reference(value):
    return isinstance(value, str) and REF.fullmatch(value) is not None


def validate_entry(entry, batch_id):
    if not isinstance(entry, dict) or set(entry) != ENTRY_FIELDS:
        raise ValueError("invalid entry")
    if entry["batch_id"] != batch_id or not isinstance(batch_id, str) or BATCH_ID.fullmatch(batch_id) is None:
        raise ValueError("invalid batch id")
    if not isinstance(entry["source_key"], str) or SOURCE_KEY.fullmatch(entry["source_key"]) is None:
        raise ValueError("invalid source identity")
    if entry["disposition"] not in DISPOSITIONS:
        raise ValueError("invalid disposition")
    if entry["evidence_state"] not in EVIDENCE or entry["evidence_basis"] not in BASIS:
        raise ValueError("invalid evidence")
    if entry["dependency_status"] not in DEPENDENCY or entry["approval_state"] not in APPROVAL:
        raise ValueError("invalid status")
    if not isinstance(entry["source_status_stale"], bool):
        raise ValueError("invalid stale flag")
    if not checksum(entry["source_sha256"]) or not checksum(entry["destination_sha256"]):
        raise ValueError("invalid checksum")
    for key in ("destination_ref", "rollback_ref"):
        if entry[key] is not None and not reference(entry[key]):
            raise ValueError("invalid reference")
    if entry["lifecycle"] in ("removed", "reconciled"):
        raise ValueError("unreachable lifecycle")
    if entry["evidence_basis"] == "github_scope" and (
        entry["evidence_state"] == "verified" or lifecycle_index(entry["lifecycle"]) >= lifecycle_index("verified")
    ):
        raise ValueError("github scope is not verification")
    if entry["source_status_stale"] and (
        entry["approval_state"] != "unapproved" or lifecycle_index(entry["lifecycle"]) >= lifecycle_index("approved_for_removal")
    ):
        raise ValueError("stale status cannot approve")
    if entry["approval_state"] == "approved" and entry["lifecycle"] != "approved_for_removal":
        raise ValueError("approval is independent of classification")
    if lifecycle_index(entry["lifecycle"]) >= lifecycle_index("dependency_cleared") and entry["dependency_status"] != "clear":
        raise ValueError("dependency not clear")
    if lifecycle_index(entry["lifecycle"]) >= lifecycle_index("staged") and entry["disposition"] in NEEDS_DESTINATION:
        if entry["source_sha256"] is None:
            raise ValueError("source checksum missing")
        if not reference(entry["destination_ref"]):
            raise ValueError("destination missing")
    if lifecycle_index(entry["lifecycle"]) >= lifecycle_index("verified"):
        if entry["evidence_state"] != "verified" or entry["evidence_basis"] != "independent":
            raise ValueError("evidence not independently verified")
        if entry["disposition"] in NEEDS_DESTINATION and entry["destination_sha256"] is None:
            raise ValueError("destination checksum missing")
    if entry["lifecycle"] == "approved_for_removal":
        if entry["disposition"] not in REMOVAL_DISPOSITIONS:
            raise ValueError("disposition cannot be removed")
        if entry["approval_state"] != "approved" or not reference(entry["rollback_ref"]):
            raise ValueError("removal approval missing")
    return entry["source_key"]


def body(batch_id, entries):
    return {"batch_id": batch_id, "entries": entries, "manifest_version": 1}


def digest_for(batch_id, entries):
    return hashlib.sha256(canonical(body(batch_id, entries))).hexdigest()


def build_manifest(batch_id, entries):
    if not isinstance(batch_id, str) or BATCH_ID.fullmatch(batch_id) is None:
        raise ValueError("invalid batch id")
    if not entries:
        raise ValueError("empty batch")
    ordered = sorted(entries, key=lambda entry: entry["source_key"])
    keys = [validate_entry(entry, batch_id) for entry in ordered]
    if len(keys) != len(set(keys)):
        raise ValueError("duplicate source record")
    document = body(batch_id, ordered)
    document["digest"] = digest_for(batch_id, ordered)
    return document


def validate_manifest(manifest):
    if not isinstance(manifest, dict) or set(manifest) != {"batch_id", "digest", "entries", "manifest_version"}:
        raise ValueError("invalid manifest")
    if manifest["manifest_version"] != 1 or not isinstance(manifest["entries"], list):
        raise ValueError("invalid manifest")
    if manifest["entries"] != sorted(manifest["entries"], key=lambda entry: entry["source_key"]):
        raise ValueError("manifest not sorted")
    keys = [validate_entry(entry, manifest["batch_id"]) for entry in manifest["entries"]]
    if len(keys) != len(set(keys)):
        raise ValueError("duplicate source record")
    if manifest["digest"] != digest_for(manifest["batch_id"], manifest["entries"]):
        raise ValueError("manifest digest mismatch")
    return manifest


def defaults(source, batch_id):
    if not isinstance(source, dict) or set(source) - INPUT_FIELDS:
        raise ValueError("unknown source field")
    if "source_key" not in source or "disposition" not in source:
        raise ValueError("incomplete source")
    entry = {
        "approval_state": "unapproved",
        "batch_id": batch_id,
        "dependency_status": "unknown",
        "destination_ref": None,
        "destination_sha256": None,
        "evidence_basis": "none",
        "evidence_state": "missing",
        "lifecycle": "inventoried",
        "rollback_ref": None,
        "source_sha256": None,
        "source_status_stale": False,
    }
    entry.update(source)
    entry["batch_id"] = batch_id
    validate_entry(entry, batch_id)
    return entry


def inventory(batch_id, sources):
    if not isinstance(sources, list):
        raise ValueError("invalid inventory")
    return build_manifest(batch_id, [defaults(source, batch_id) for source in sources])


def resume(prior, additions):
    saved = validate_manifest(json.loads(json.dumps(prior)))
    if not isinstance(additions, list):
        raise ValueError("invalid inventory")
    existing = {entry["source_key"] for entry in saved["entries"]}
    extra = []
    for source in additions:
        entry = defaults(source, saved["batch_id"])
        if entry["source_key"] in existing:
            raise ValueError("duplicate source record")
        existing.add(entry["source_key"])
        extra.append(entry)
    rebuilt = build_manifest(saved["batch_id"], [dict(entry) for entry in saved["entries"]] + extra)
    if prior != saved:
        raise ValueError("manifest mutated")
    return rebuilt


def dry_run(manifest, target):
    saved = json.loads(json.dumps(manifest))
    validate_manifest(manifest)
    if target in ("removed", "reconciled"):
        raise Refusal("unreachable lifecycle")
    if target not in LIFECYCLE:
        raise ValueError("invalid lifecycle")
    report_rows = []
    for entry in manifest["entries"]:
        current = entry["lifecycle"]
        if lifecycle_index(current) == lifecycle_index(target):
            reason, allowed = "already there", True
        elif lifecycle_index(current) > lifecycle_index(target):
            reason, allowed = "would move backward", False
        else:
            trial = dict(entry)
            trial["lifecycle"] = target
            try:
                validate_entry(trial, manifest["batch_id"])
                reason, allowed = "ready", True
            except ValueError as exc:
                reason, allowed = str(exc), False
        report_rows.append({"allowed": allowed, "from": current, "reason": reason, "source_key": entry["source_key"], "to": target})
    if manifest != saved:
        raise ValueError("dry run wrote state")
    return report_rows


def verify_restore(manifest, restore_map):
    validate_manifest(manifest)
    if not isinstance(restore_map, list):
        raise ValueError("invalid restore map")
    indexed = {}
    for item in restore_map:
        if not isinstance(item, dict) or set(item) != {"destination_sha256", "source_key"}:
            raise ValueError("invalid restore map")
        if item["source_key"] in indexed:
            raise ValueError("duplicate source record")
        if not checksum(item["destination_sha256"]) or item["destination_sha256"] is None:
            raise ValueError("invalid checksum")
        indexed[item["source_key"]] = item["destination_sha256"]
    for entry in manifest["entries"]:
        if entry["destination_sha256"] is None:
            continue
        if indexed.get(entry["source_key"]) != entry["destination_sha256"]:
            raise ValueError("restore checksum mismatch")
    return True


def summarize(manifest):
    validate_manifest(manifest)
    dispositions, lifecycles = {}, {}
    for entry in manifest["entries"]:
        dispositions[entry["disposition"]] = dispositions.get(entry["disposition"], 0) + 1
        lifecycles[entry["lifecycle"]] = lifecycles.get(entry["lifecycle"], 0) + 1
    return {"dispositions": dispositions, "entry_count": len(manifest["entries"]), "lifecycles": lifecycles}


def pilot_check(manifest, expect_digest):
    saved = validate_manifest(manifest)
    if len(saved["entries"]) != PILOT_COUNT:
        raise Refusal("pilot count mismatch")
    if any(entry["disposition"] != "ARCHIVE" for entry in saved["entries"]):
        raise Refusal("pilot disposition mismatch")
    if not isinstance(expect_digest, str) or SHA.fullmatch(expect_digest) is None or expect_digest != saved["digest"]:
        raise Refusal("pilot digest mismatch")
    return {"count": PILOT_COUNT, "digest": saved["digest"]}


def remove(manifest, approval_digest, source_ids):
    validate_manifest(manifest)
    if approval_digest != manifest["digest"]:
        raise Refusal("approval digest mismatch")
    if list(source_ids) != [entry["source_key"] for entry in manifest["entries"]]:
        raise Refusal("approval source id mismatch")
    raise Refusal("removal executor disabled")


def emit(payload, out_path):
    data = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True) + "\n"
    if out_path is None:
        sys.stdout.write(data)
        return
    path = Path(out_path)
    descriptor, temporary = tempfile.mkstemp(dir=str(path.parent), prefix=path.name + ".", suffix=".tmp")
    try:
        with os.fdopen(descriptor, "w", encoding="ascii") as handle:
            handle.write(data)
        os.replace(temporary, path)
    except Exception:
        if os.path.exists(temporary):
            os.unlink(temporary)
        raise


def load_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def refuse_live(args):
    if args.enable_live_read:
        raise Refusal("live read is not authorized; no request was sent")
    if args.live:
        raise Refusal("live Airtable export is disabled")


def command_inventory(args):
    refuse_live(args)
    sources = load_json(args.input)
    if args.resume:
        manifest = resume(load_json(args.resume), sources)
    else:
        manifest = inventory(args.batch, sources)
    emit(manifest, args.out)


def command_validate(args):
    validate_manifest(load_json(args.manifest))
    print("valid")


def command_dry_run(args):
    rows = dry_run(load_json(args.manifest), args.target)
    emit(rows, None)


def command_export(args):
    refuse_live(args)
    envelopes = []
    for row in load_json(args.input):
        V2["validate"](row)
        envelopes.append(V2["canonical"](row).decode("ascii"))
    emit(envelopes, None)


def command_verify_restore(args):
    verify_restore(load_json(args.manifest), load_json(args.restore_map))
    print("verified")


def command_report(args):
    emit(summarize(load_json(args.manifest)), None)


def command_pilot_check(args):
    refuse_live(args)
    result = pilot_check(load_json(args.manifest), args.expect_digest)
    print("count=%d digest=%s" % (result["count"], result["digest"]))


def command_remove(args):
    remove(load_json(args.manifest), args.approval_digest, load_json(args.source_ids))


def parser():
    program = argparse.ArgumentParser(description="Synthetic migration manifest")
    shared = argparse.ArgumentParser(add_help=False)
    shared.add_argument("--live", action="store_true")
    shared.add_argument("--enable-live-read", action="store_true")
    commands = program.add_subparsers(dest="command", required=True)
    inventory_command = commands.add_parser("inventory", parents=[shared])
    inventory_command.add_argument("--batch")
    inventory_command.add_argument("--input", required=True)
    inventory_command.add_argument("--resume")
    inventory_command.add_argument("--out")
    inventory_command.set_defaults(func=command_inventory)
    validate_command = commands.add_parser("validate")
    validate_command.add_argument("--manifest", required=True)
    validate_command.set_defaults(func=command_validate)
    dry_command = commands.add_parser("dry-run")
    dry_command.add_argument("--manifest", required=True)
    dry_command.add_argument("--target", required=True)
    dry_command.set_defaults(func=command_dry_run)
    export_command = commands.add_parser("export", parents=[shared])
    export_command.add_argument("--input", required=True)
    export_command.set_defaults(func=command_export)
    verify_command = commands.add_parser("verify-restore")
    verify_command.add_argument("--manifest", required=True)
    verify_command.add_argument("--restore-map", required=True)
    verify_command.set_defaults(func=command_verify_restore)
    report_command = commands.add_parser("report")
    report_command.add_argument("--manifest", required=True)
    report_command.set_defaults(func=command_report)
    pilot_command = commands.add_parser("pilot-check", parents=[shared])
    pilot_command.add_argument("--manifest", required=True)
    pilot_command.add_argument("--expect-digest", required=True)
    pilot_command.set_defaults(func=command_pilot_check)
    remove_command = commands.add_parser("remove")
    remove_command.add_argument("--manifest", required=True)
    remove_command.add_argument("--approval-digest", required=True)
    remove_command.add_argument("--source-ids", required=True)
    remove_command.set_defaults(func=command_remove)
    return program


def main(argv):
    args = parser().parse_args(argv)
    if getattr(args, "enable_live_read", False):
        raise Refusal("live read is not authorized; no request was sent")
    if getattr(args, "live", False):
        raise Refusal("live Airtable export is disabled")
    if args.command == "inventory" and not args.resume and not args.batch:
        raise Refusal("batch id required")
    args.func(args)


BATCH = "00000000-0000-4000-8000-000000000001"
KEY_A = "app" + "S" * 14 + "/tbl" + "S" * 14 + "/rec" + f"{1:014d}"
KEY_B = "app" + "S" * 14 + "/tbl" + "S" * 14 + "/rec" + f"{2:014d}"


def source(key, disposition="ARCHIVE", **extra):
    row = {"disposition": disposition, "source_key": key}
    row.update(extra)
    return row


class ManifestTests(unittest.TestCase):
    def test_inventory_is_deterministic_and_unapproved(self):
        first = inventory(BATCH, [source(KEY_B, "HOLD"), source(KEY_A, "ARCHIVE")])
        second = inventory(BATCH, [source(KEY_A, "ARCHIVE"), source(KEY_B, "HOLD")])
        self.assertEqual(first, second)
        self.assertEqual(first["entries"][0]["source_key"], KEY_A)
        self.assertEqual(first["entries"][0]["approval_state"], "unapproved")
        self.assertEqual(first["entries"][0]["lifecycle"], "inventoried")
        validate_manifest(first)
        validate_manifest(first)
        self.assertEqual(resume(first, []), first)
        changed = json.loads(json.dumps(first))
        changed["entries"][0]["disposition"] = "KEEP"
        with self.assertRaises(ValueError):
            validate_manifest(changed)

    def test_classification_does_not_authorize_removal(self):
        manifest = inventory(BATCH, [source(KEY_A, "ARCHIVE", evidence_basis="github_scope", evidence_state="attached", lifecycle="classified")])
        self.assertEqual(manifest["entries"][0]["approval_state"], "unapproved")
        with self.assertRaises(ValueError):
            inventory(BATCH, [source(KEY_A, evidence_basis="github_scope", evidence_state="verified")])
        with self.assertRaises(ValueError):
            inventory(BATCH, [source(KEY_A, source_status_stale=True, approval_state="approved", lifecycle="classified")])
        with self.assertRaises(ValueError):
            inventory(BATCH, [source(KEY_A, lifecycle="removed")])
        approved = source(
            KEY_A, "ARCHIVE", approval_state="approved", dependency_status="clear",
            destination_ref="archive://synthetic/batch", destination_sha256="ab" * 32,
            evidence_basis="independent", evidence_state="verified", lifecycle="approved_for_removal",
            rollback_ref="rollback://synthetic/batch", source_sha256="cd" * 32,
        )
        ready = inventory(BATCH, [approved])
        with self.assertRaises(Refusal) as mismatch:
            remove(ready, "0" * 64, [KEY_A])
        self.assertEqual(str(mismatch.exception), "approval digest mismatch")
        with self.assertRaises(Refusal) as identifiers:
            remove(ready, ready["digest"], [KEY_B])
        self.assertEqual(str(identifiers.exception), "approval source id mismatch")
        with self.assertRaises(Refusal) as disabled:
            remove(ready, ready["digest"], [KEY_A])
        self.assertEqual(str(disabled.exception), "removal executor disabled")

    def test_dry_run_writes_nothing_and_resume_rejects_partial_duplicates(self):
        manifest = inventory(BATCH, [source(KEY_A), source(KEY_B, "KEEP")])
        before = json.loads(json.dumps(manifest))
        report_rows = dry_run(manifest, "classified")
        self.assertEqual(manifest, before)
        self.assertTrue(all(row["allowed"] for row in report_rows))
        blocked = dry_run(manifest, "dependency_cleared")
        self.assertTrue(all(not row["allowed"] for row in blocked))
        with self.assertRaises(Refusal):
            dry_run(manifest, "removed")
        self.assertEqual(manifest, before)
        with self.assertRaises(ValueError):
            resume(manifest, [source(KEY_A, "HOLD"), source(KEY_B, "DATASET")])
        self.assertEqual(manifest, before)
        resumed = resume(manifest, [source("app" + "S" * 14 + "/tbl" + "S" * 14 + "/rec" + f"{3:014d}", "DATASET")])
        self.assertEqual(len(resumed["entries"]), 3)
        self.assertNotEqual(resumed["digest"], manifest["digest"])

    def test_restore_and_report_are_idempotent(self):
        manifest = inventory(BATCH, [source(
            KEY_A, "ARCHIVE", destination_sha256="ab" * 32, lifecycle="classified",
        )])
        restore_map = [{"destination_sha256": "ab" * 32, "source_key": KEY_A}]
        self.assertTrue(verify_restore(manifest, restore_map))
        self.assertTrue(verify_restore(manifest, restore_map))
        with self.assertRaises(ValueError):
            verify_restore(manifest, [{"destination_sha256": "cd" * 32, "source_key": KEY_A}])
        summary = summarize(manifest)
        self.assertEqual(summary["entry_count"], 1)
        self.assertNotIn("source_key", json.dumps(summary))
        self.assertEqual(summarize(manifest), summary)

    def test_cli_refuses_live_paths_and_failed_resume_writes_nothing(self):
        script = str(Path(__file__).resolve())
        live = __import__("subprocess").run([sys.executable, script, "export", "--live", "--input", "unused.json"],
                                             capture_output=True, text=True)
        self.assertEqual(live.returncode, 2)
        self.assertIn("live Airtable export is disabled", live.stderr)
        enabled = __import__("subprocess").run([sys.executable, script, "inventory", "--enable-live-read", "--input", "unused.json"],
                                                capture_output=True, text=True)
        self.assertEqual(enabled.returncode, 2)
        self.assertIn("no request was sent", enabled.stderr)
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        prior_path = root / "prior.json"
        addition_path = root / "add.json"
        output_path = root / "out.json"
        prior = inventory(BATCH, [source(KEY_A)])
        prior_path.write_text(json.dumps(prior), encoding="utf-8")
        addition_path.write_text(json.dumps([source(KEY_A, "HOLD")]), encoding="utf-8")
        failed = __import__("subprocess").run(
            [sys.executable, script, "inventory", "--resume", str(prior_path), "--input", str(addition_path), "--out", str(output_path)],
            capture_output=True, text=True)
        self.assertNotEqual(failed.returncode, 0)
        self.assertFalse(output_path.exists())
        self.assertEqual(json.loads(prior_path.read_text(encoding="utf-8")), prior)

    def test_pilot_check_accepts_only_ten_archive_rows(self):
        def pilot_key(index):
            return "app" + "P" * 14 + "/tbl" + "P" * 14 + "/rec" + f"{index:014d}"
        manifest = inventory(BATCH, [source(pilot_key(index), "ARCHIVE") for index in range(1, 11)])
        self.assertEqual(pilot_check(manifest, manifest["digest"]), {"count": 10, "digest": manifest["digest"]})
        self.assertNotIn("source_key", json.dumps(pilot_check(manifest, manifest["digest"])))
        with self.assertRaises(Refusal) as short:
            pilot_check(inventory(BATCH, [source(pilot_key(index), "ARCHIVE") for index in range(1, 10)]), manifest["digest"])
        self.assertEqual(str(short.exception), "pilot count mismatch")
        with self.assertRaises(Refusal) as long:
            pilot_check(inventory(BATCH, [source(pilot_key(index), "ARCHIVE") for index in range(1, 12)]), manifest["digest"])
        self.assertEqual(str(long.exception), "pilot count mismatch")
        mixed = [source(pilot_key(index), "ARCHIVE") for index in range(1, 10)]
        mixed.append(source(pilot_key(10), "KEEP"))
        with self.assertRaises(Refusal) as disposition:
            pilot_check(inventory(BATCH, mixed), "ab" * 32)
        self.assertEqual(str(disposition.exception), "pilot disposition mismatch")
        with self.assertRaises(Refusal) as digest:
            pilot_check(manifest, "ab" * 32)
        self.assertEqual(str(digest.exception), "pilot digest mismatch")
        allowlist = json.loads((Path(__file__).resolve().parents[2] / "docs/dcc/wave1-snapshot-allowlist.manifest.json").read_text(encoding="utf-8"))
        with self.assertRaises(Refusal) as one_row:
            pilot_check(allowlist, allowlist["digest"])
        self.assertEqual(str(one_row.exception), "pilot count mismatch")
        script = str(Path(__file__).resolve())
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "pilot.json"
        path.write_text(json.dumps(manifest), encoding="utf-8")
        refused = __import__("subprocess").run(
            [sys.executable, script, "pilot-check", "--enable-live-read", "--manifest", str(path), "--expect-digest", manifest["digest"]],
            capture_output=True, text=True)
        self.assertEqual(refused.returncode, 2)
        self.assertIn("no request was sent", refused.stderr)
        self.assertNotIn(pilot_key(1), refused.stdout)
        self.assertNotIn(pilot_key(1), refused.stderr)
        accepted = __import__("subprocess").run(
            [sys.executable, script, "pilot-check", "--manifest", str(path), "--expect-digest", manifest["digest"]],
            capture_output=True, text=True)
        self.assertEqual(accepted.returncode, 0)
        self.assertEqual(accepted.stdout, "count=10 digest=%s\n" % manifest["digest"])
        self.assertNotIn(pilot_key(1), accepted.stdout)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] in COMMANDS:
        try:
            main(sys.argv[1:])
        except (Refusal, ValueError) as exc:
            print(str(exc), file=sys.stderr)
            raise SystemExit(2)
    else:
        unittest.main(verbosity=2)
