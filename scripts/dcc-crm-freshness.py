#!/usr/bin/env python3
"""Totals-only live Airtable vs hosted private CRM freshness watch."""
from __future__ import annotations

import json
import os
import re
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

WORKDIR = Path(__file__).resolve().parents[1]
EXPORT = Path.home() / "Library/Application Support/dcc-airtable-export-2026-12-21"
PSQL = "/opt/homebrew/opt/postgresql@17/bin/psql"
CORE = {
    "People": "people",
    "Machines": "machines",
    "Services": "services",
    "Jobs & Quotes": "jobs",
    "Network Prospects": "network_prospects",
    "WhatsApp Member Roster Audit": "roster_audit",
    "Community Invitation Events": "invitation_events",
}


def ident(name: str) -> str:
    s = name.lower().replace("—", " ").replace("-", " ")
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_")


def load_env(path: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    if not path.exists():
        return env
    for line in path.read_text().splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        key, value = s.split("=", 1)
        env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def hosted_env() -> dict[str, str]:
    url = os.environ.get("DCC_CRM_DATABASE_URL", "").strip()
    env = os.environ.copy()
    if url:
        parsed = urllib.parse.urlparse(url)
        env["PGHOST"] = parsed.hostname or ""
        env["PGPORT"] = str(parsed.port or 5432)
        env["PGUSER"] = urllib.parse.unquote(parsed.username or "")
        env["PGPASSWORD"] = urllib.parse.unquote(parsed.password or "")
        env["PGDATABASE"] = (parsed.path or "/postgres").lstrip("/") or "postgres"
        env["PGSSLMODE"] = "require"
        env["PGCONNECT_TIMEOUT"] = "20"
        return env
    proc = subprocess.run(
        ["supabase", "db", "dump", "--workdir", str(WORKDIR), "--linked", "--yes", "--dry-run"],
        check=True,
        capture_output=True,
        text=True,
        timeout=30,
    )
    for line in proc.stdout.splitlines():
        trimmed = line.strip()
        if not trimmed.startswith("export PG") or "=" not in trimmed:
            continue
        assignment = trimmed[len("export ") :]
        key, raw = assignment.split("=", 1)
        env[key] = raw.strip().strip('"')
    env["PGSSLMODE"] = "require"
    env["PGCONNECT_TIMEOUT"] = "20"
    return env


def q(sql: str, env: dict[str, str]) -> str:
    proc = subprocess.run(
        [PSQL, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At", "-c", f"SET ROLE postgres; {sql}"],
        check=True,
        capture_output=True,
        text=True,
        timeout=30,
        env=env,
    )
    lines = [line.strip() for line in proc.stdout.splitlines() if line.strip()]
    return lines[-1] if lines else ""


def fetch_airtable(base_id: str, table_id: str, api_key: str) -> list[dict]:
    records: list[dict] = []
    offset = None
    while True:
        query = {"returnFieldsByFieldId": "true", "pageSize": "100"}
        if offset:
            query["offset"] = offset
        url = (
            f"https://api.airtable.com/v0/{urllib.parse.quote(base_id)}/"
            f"{urllib.parse.quote(table_id)}?{urllib.parse.urlencode(query)}"
        )
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {api_key}"})
        with urllib.request.urlopen(req, timeout=30) as res:
            payload = json.loads(res.read().decode("utf-8"))
        records.extend(payload.get("records") or [])
        offset = payload.get("offset")
        if not offset:
            break
    return records


def main() -> None:
    file_env = load_env(WORKDIR / ".env.local")
    api_key = file_env.get("AIRTABLE_API_KEY") or os.environ.get("AIRTABLE_API_KEY")
    base_id = file_env.get("AIRTABLE_BASE_ID_DCC_CRM") or os.environ.get("AIRTABLE_BASE_ID_DCC_CRM")
    if not api_key or not base_id:
        raise SystemExit("Airtable connection is unavailable")
    receipt = json.loads((EXPORT / "receipt.json").read_text())
    table_ids = {t["name"]: t["tableId"] for t in receipt["tables"]}
    db = hosted_env()
    live_total = 0
    hosted_total = 0
    drifted = 0
    for name, table_id in table_ids.items():
        rel = CORE.get(name) or ident(name)
        live_ids = {row["id"] for row in fetch_airtable(base_id, table_id, api_key)}
        hosted_json = q(
            "SELECT COALESCE(json_agg(source_record_id), '[]'::json)::text "
            f"FROM dcc_crm_private.{rel}",
            db,
        )
        hosted_ids = set(json.loads(hosted_json or "[]"))
        live_total += len(live_ids)
        hosted_total += len(hosted_ids)
        if live_ids != hosted_ids:
            drifted += 1
            print("drift_table", name, "live", len(live_ids), "hosted", len(hosted_ids))
    print("live_total", live_total)
    print("hosted_total", hosted_total)
    print("tables_with_id_drift", drifted)
    print("freshness_ok", drifted == 0 and live_total == hosted_total)


if __name__ == "__main__":
    main()
