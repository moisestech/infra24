-- OPS-06B role compatibility and restricted principal.
-- Staged for review. Do not apply to the hosted project without a separate approval.
-- Adding an enum label cannot be cheaply removed. Rollback is to leave the unused
-- label unused and not to grant coordinator memberships.

BEGIN;

DO $$
DECLARE
  enum_type regtype;
  enum_oid oid;
BEGIN
  SELECT a.atttypid INTO enum_oid
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_type t ON t.oid = a.atttypid
  WHERE n.nspname = 'public'
    AND c.relname = 'org_memberships'
    AND a.attname = 'role'
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND t.typtype = 'e';
  IF enum_oid IS NULL THEN
    RETURN;
  END IF;
  enum_type := enum_oid::regtype;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum
    WHERE enumtypid = enum_oid
      AND enumlabel = 'coordinator'
  ) THEN
    EXECUTE format('ALTER TYPE %s ADD VALUE %L', enum_type, 'coordinator');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_app') THEN
    CREATE ROLE ops_app NOLOGIN NOINHERIT;
  END IF;
END $$;

ALTER ROLE ops_app NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

GRANT USAGE ON SCHEMA public TO ops_app;
GRANT SELECT ON public.organizations, public.org_memberships TO ops_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.institutional_venues,
  public.institutional_rooms,
  public.institutional_operating_days,
  public.institutional_availability_submissions,
  public.institutional_availability_rules,
  public.institutional_availability_exceptions,
  public.institutional_shift_assignments,
  public.institutional_change_requests,
  public.institutional_attendance_events,
  public.institutional_checklist_records,
  public.institutional_incidents,
  public.institutional_working_hours,
  public.institutional_closures,
  public.institutional_audit_events,
  public.institutional_coverage_areas,
  public.institutional_staffing_requirements,
  public.institutional_staff_identities
TO ops_app;

COMMIT;
