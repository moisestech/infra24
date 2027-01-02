#!/usr/bin/env bash
# Isolated local Passport Postgres. Never points at hosted Supabase.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DATA="$ROOT/.data/pg-passport"
PORT=55434
DB=dcc_passport_rehearse

mkdir -p "$ROOT/.data"
if [[ ! -f "$DATA/PG_VERSION" ]]; then
  initdb -D "$DATA" --auth-local=trust --auth-host=trust --username=postgres >/dev/null
fi

if ! pg_isready -h 127.0.0.1 -p "$PORT" >/dev/null 2>&1; then
  pg_ctl -D "$DATA" -o "-p $PORT -k $ROOT/.data -h 127.0.0.1" -l "$ROOT/.data/pg-passport.log" start
  sleep 1
fi

psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;
select 'ok';
SQL

if ! psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -tAc "select 1 from pg_database where datname='$DB'" | grep -q 1; then
  createdb -h 127.0.0.1 -p "$PORT" -U postgres "$DB"
fi

psql -h 127.0.0.1 -p "$PORT" -U postgres -d "$DB" -v ON_ERROR_STOP=1 <<'SQL'
create extension if not exists pgcrypto;
grant usage on schema public to anon, authenticated, service_role;
SQL

for file in \
  20261124130727_dcc_platform_member_event_ledger_20261122220000.sql \
  20261124130801_dcc_private_profile_and_sculpture_snapshots_20261122233000.sql \
  20261124130802_dcc_member_reconciliation_queue_20261122235000.sql \
  20261124130804_dcc_member_entry_attribution_20261122235500.sql \
  20261125205617_dcc_steward_publication_grants_20261125214000.sql \
  20261126021500_dcc_owner_passport_revision_cas.sql \
  20261226180000_dcc_passport_pa06_durable_profile.sql \
  20261226190000_dcc_passport_pa09_tenant_enrollment.sql \
  20261227034338_dcc_passport_pa11_verified_enrollment.sql
do
  psql -h 127.0.0.1 -p "$PORT" -U postgres -d "$DB" -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/$file" >/dev/null
done

echo "local passport postgres ready on 127.0.0.1:$PORT/$DB"
