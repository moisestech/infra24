#!/usr/bin/env bash
# Local Passport enrollment invariant check. Never points at hosted Supabase.
# Active institutional membership cannot belong to an unverified identity.
# Known PA10 leftovers may remain as diagnostic evidence.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HOST=127.0.0.1
PORT=55434
DB="${DCC_PASSPORT_INVARIANT_DB:-dcc_passport_rehearse}"
CHECK_SQL="$ROOT/scripts/sql/dcc-passport-local-invariant-check.sql"

if [[ "$HOST" != "127.0.0.1" && "$HOST" != "localhost" ]]; then
  echo "refusing non-local host: $HOST" >&2
  exit 2
fi

if [[ -n "${DCC_PASSPORT_DATABASE_URL:-}" ]]; then
  case "$DCC_PASSPORT_DATABASE_URL" in
    *127.0.0.1*|*localhost*) ;;
    *)
      echo "refusing non-local DCC_PASSPORT_DATABASE_URL" >&2
      exit 2
      ;;
  esac
fi

if ! pg_isready -h "$HOST" -p "$PORT" >/dev/null 2>&1; then
  echo "local postgres is not accepting connections on $HOST:$PORT" >&2
  exit 2
fi

KNOWN_LEFTOVERS=(
  'pa09_1798342089133_unverified'
  'pa09_1798342098015_unverified'
)

echo "checking local invariant on $HOST:$PORT/$DB"
VIOLATIONS="$(psql -h "$HOST" -p "$PORT" -U postgres -d "$DB" -v ON_ERROR_STOP=1 -At -F '|' -f "$CHECK_SQL")"

unexpected=0
historical=0

if [[ -z "$VIOLATIONS" ]]; then
  echo "invariant holds: no active membership belongs to an unverified identity"
  exit 0
fi

echo "unverified identities with active membership:"
while IFS='|' read -r binding_id clerk_instance clerk_user_id binding_state verified_at tenant membership_state binding_created membership_created; do
  known=0
  for leftover in "${KNOWN_LEFTOVERS[@]}"; do
    if [[ "$clerk_user_id" == "$leftover" ]]; then
      known=1
      break
    fi
  done
  if [[ "$known" -eq 1 ]]; then
    historical=$((historical + 1))
    echo "  diagnostic leftover: $clerk_user_id $tenant/$membership_state binding=$binding_state"
  else
    unexpected=$((unexpected + 1))
    echo "  unexpected violation: $clerk_user_id $tenant/$membership_state binding=$binding_state"
  fi
done <<< "$VIOLATIONS"

echo "historical diagnostic leftovers kept: $historical"
echo "unexpected violations: $unexpected"

if [[ "$unexpected" -ne 0 ]]; then
  echo "invariant failed: current enroll path or later writes created an unverified active membership" >&2
  exit 1
fi

echo "invariant holds for current writes; historical leftovers remain as diagnostic evidence"
exit 0
