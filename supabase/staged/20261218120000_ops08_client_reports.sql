-- OPS-08 staged schema. Not under supabase/migrations.
-- Apply only to the disposable local operations database. Do not apply this file to the hosted project.

BEGIN;

ALTER TABLE public.institutional_attendance_events
  ADD COLUMN IF NOT EXISTS source_key text,
  ADD COLUMN IF NOT EXISTS window_starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS window_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS count_basis text,
  ADD COLUMN IF NOT EXISTS report_status text,
  ADD COLUMN IF NOT EXISTS lineage_key text,
  ADD COLUMN IF NOT EXISTS room_label text;

ALTER TABLE public.institutional_attendance_events
  DROP CONSTRAINT IF EXISTS institutional_attendance_events_entries_check;
ALTER TABLE public.institutional_attendance_events
  ALTER COLUMN entries DROP NOT NULL;
ALTER TABLE public.institutional_attendance_events
  DROP CONSTRAINT IF EXISTS institutional_attendance_events_entries_null_check;
ALTER TABLE public.institutional_attendance_events
  ADD CONSTRAINT institutional_attendance_events_entries_null_check
  CHECK (entries IS NULL OR entries >= 0);
ALTER TABLE public.institutional_attendance_events
  DROP CONSTRAINT IF EXISTS institutional_attendance_events_count_basis_check;
ALTER TABLE public.institutional_attendance_events
  ADD CONSTRAINT institutional_attendance_events_count_basis_check
  CHECK (count_basis IS NULL OR count_basis IN ('shift', 'cumulative', 'unknown'));
ALTER TABLE public.institutional_attendance_events
  DROP CONSTRAINT IF EXISTS institutional_attendance_events_report_status_check;
ALTER TABLE public.institutional_attendance_events
  ADD CONSTRAINT institutional_attendance_events_report_status_check
  CHECK (report_status IS NULL OR report_status IN ('interim', 'final'));

ALTER TABLE public.institutional_working_hours
  ADD COLUMN IF NOT EXISTS source_key text;

ALTER TABLE public.institutional_shift_assignments
  ADD COLUMN IF NOT EXISTS source_key text,
  ADD COLUMN IF NOT EXISTS actual_starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS actual_ends_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS institutional_attendance_source_key
  ON public.institutional_attendance_events (org_id, source_key)
  WHERE source_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS institutional_hours_source_key
  ON public.institutional_working_hours (org_id, source_key)
  WHERE source_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS institutional_assignment_source_key
  ON public.institutional_shift_assignments (org_id, source_key)
  WHERE source_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.institutional_report_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  approved_by text NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now(),
  freshness timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL,
  CHECK (ends_on >= starts_on)
);

CREATE TABLE IF NOT EXISTS public.institutional_report_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  token_hash text NOT NULL UNIQUE,
  audience text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  include_hours boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_by text NOT NULL,
  CHECK (ends_on >= starts_on)
);

CREATE INDEX IF NOT EXISTS institutional_report_grants_org
  ON public.institutional_report_grants (org_id, expires_at);

REVOKE ALL ON TABLE public.institutional_report_snapshots FROM PUBLIC;
REVOKE ALL ON TABLE public.institutional_report_grants FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.institutional_report_snapshots FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE public.institutional_report_grants FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.institutional_report_snapshots FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.institutional_report_grants FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_app') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.institutional_report_snapshots TO ops_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.institutional_report_grants TO ops_app';
  END IF;
END $$;

ALTER TABLE public.institutional_report_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_report_snapshots FORCE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_report_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_report_grants FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ops_tenant_isolation ON public.institutional_report_snapshots;
CREATE POLICY ops_tenant_isolation ON public.institutional_report_snapshots
  FOR ALL TO ops_app
  USING (org_id::text = current_setting('ops.org_id', true))
  WITH CHECK (org_id::text = current_setting('ops.org_id', true));

DROP POLICY IF EXISTS ops_tenant_isolation ON public.institutional_report_grants;
CREATE POLICY ops_tenant_isolation ON public.institutional_report_grants
  FOR ALL TO ops_app
  USING (org_id::text = current_setting('ops.org_id', true))
  WITH CHECK (org_id::text = current_setting('ops.org_id', true));

CREATE OR REPLACE FUNCTION public.ops_report_grant_by_hash(p_hash text)
RETURNS TABLE (
  id uuid,
  org_id uuid,
  audience text,
  starts_on date,
  ends_on date,
  include_hours boolean,
  expires_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, org_id, audience, starts_on, ends_on, include_hours, expires_at, revoked_at
  FROM public.institutional_report_grants
  WHERE token_hash = p_hash
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.ops_report_grant_by_id(p_id uuid)
RETURNS TABLE (
  id uuid,
  org_id uuid,
  audience text,
  starts_on date,
  ends_on date,
  include_hours boolean,
  expires_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, org_id, audience, starts_on, ends_on, include_hours, expires_at, revoked_at
  FROM public.institutional_report_grants
  WHERE id = p_id
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.ops_report_grant_by_hash(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ops_report_grant_by_id(uuid) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.ops_report_grant_by_hash(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.ops_report_grant_by_id(uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.ops_report_grant_by_hash(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.ops_report_grant_by_id(uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_app') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.ops_report_grant_by_hash(text) TO ops_app';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.ops_report_grant_by_id(uuid) TO ops_app';
  END IF;
END $$;

COMMIT;
