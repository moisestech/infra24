-- OPS-06D tenant authorization. Staged for review. Not under supabase/migrations.
-- Do not apply this file to the hosted project without a separate approval.
-- No password is created. ops_app stays NOLOGIN.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_app') THEN
    CREATE ROLE ops_app NOLOGIN NOINHERIT;
  END IF;
END $$;

ALTER ROLE ops_app NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

CREATE OR REPLACE FUNCTION public.ops_same_org(parent_table regclass, parent_id uuid, expected_org uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  found uuid;
BEGIN
  IF parent_id IS NULL THEN
    RETURN true;
  END IF;
  EXECUTE format('SELECT org_id FROM %s WHERE id = $1', parent_table) INTO found USING parent_id;
  RETURN found IS NOT NULL AND found = expected_org;
END;
$$;

CREATE OR REPLACE FUNCTION public.ops_reject_cross_tenant()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'institutional_rooms' THEN
    IF NOT public.ops_same_org('public.institutional_venues'::regclass, NEW.venue_id, NEW.org_id) THEN
      RAISE EXCEPTION 'cross-tenant venue reference';
    END IF;
    IF NEW.coverage_area_id IS NOT NULL AND NOT public.ops_same_org('public.institutional_coverage_areas'::regclass, NEW.coverage_area_id, NEW.org_id) THEN
      RAISE EXCEPTION 'cross-tenant coverage reference';
    END IF;
  ELSIF TG_TABLE_NAME = 'institutional_staffing_requirements' THEN
    IF NOT public.ops_same_org('public.institutional_coverage_areas'::regclass, NEW.coverage_area_id, NEW.org_id) THEN
      RAISE EXCEPTION 'cross-tenant coverage reference';
    END IF;
  ELSIF TG_TABLE_NAME = 'institutional_change_requests' THEN
    IF NOT public.ops_same_org('public.institutional_shift_assignments'::regclass, NEW.assignment_id, NEW.org_id) THEN
      RAISE EXCEPTION 'cross-tenant assignment reference';
    END IF;
  ELSIF TG_TABLE_NAME IN (
    'institutional_operating_days',
    'institutional_shift_assignments',
    'institutional_attendance_events',
    'institutional_checklist_records',
    'institutional_incidents'
  ) THEN
    IF NOT public.ops_same_org('public.institutional_rooms'::regclass, NEW.room_id, NEW.org_id) THEN
      RAISE EXCEPTION 'cross-tenant room reference';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'institutional_shift_assignments' THEN
    IF NEW.staff_identity_id IS NOT NULL AND NOT public.ops_same_org('public.institutional_staff_identities'::regclass, NEW.staff_identity_id, NEW.org_id) THEN
      RAISE EXCEPTION 'cross-tenant staff reference';
    END IF;
  ELSIF TG_TABLE_NAME = 'institutional_availability_submissions' THEN
    IF NEW.staff_identity_id IS NOT NULL AND NOT public.ops_same_org('public.institutional_staff_identities'::regclass, NEW.staff_identity_id, NEW.org_id) THEN
      RAISE EXCEPTION 'cross-tenant staff reference';
    END IF;
  ELSIF TG_TABLE_NAME = 'institutional_working_hours' THEN
    IF NEW.staff_identity_id IS NOT NULL AND NOT public.ops_same_org('public.institutional_staff_identities'::regclass, NEW.staff_identity_id, NEW.org_id) THEN
      RAISE EXCEPTION 'cross-tenant staff reference';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  target regclass;
  target_name text;
  names text[] := ARRAY[
    'institutional_venues',
    'institutional_rooms',
    'institutional_operating_days',
    'institutional_availability_submissions',
    'institutional_shift_assignments',
    'institutional_change_requests',
    'institutional_attendance_events',
    'institutional_checklist_records',
    'institutional_incidents',
    'institutional_working_hours',
    'institutional_closures',
    'institutional_audit_events',
    'institutional_coverage_areas',
    'institutional_staffing_requirements',
    'institutional_staff_identities'
  ];
BEGIN
  FOREACH target_name IN ARRAY names LOOP
    target := format('public.%I', target_name)::regclass;
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', target);
    EXECUTE format('DROP POLICY IF EXISTS ops_tenant_isolation ON %s', target);
    EXECUTE format(
      'CREATE POLICY ops_tenant_isolation ON %s FOR ALL TO ops_app USING (org_id::text = current_setting(''ops.org_id'', true)) WITH CHECK (org_id::text = current_setting(''ops.org_id'', true))',
      target
    );
    IF target_name IN (
      'institutional_rooms',
      'institutional_operating_days',
      'institutional_shift_assignments',
      'institutional_change_requests',
      'institutional_attendance_events',
      'institutional_checklist_records',
      'institutional_incidents',
      'institutional_availability_submissions',
      'institutional_working_hours',
      'institutional_staffing_requirements'
    ) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS ops_reject_cross_tenant ON %s', target);
      EXECUTE format(
        'CREATE TRIGGER ops_reject_cross_tenant BEFORE INSERT OR UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION public.ops_reject_cross_tenant()',
        target
      );
    END IF;
  END LOOP;
END $$;

DROP POLICY IF EXISTS ops_tenant_isolation ON public.institutional_availability_rules;
CREATE POLICY ops_tenant_isolation ON public.institutional_availability_rules
  FOR ALL TO ops_app
  USING (
    EXISTS (
      SELECT 1 FROM public.institutional_availability_submissions parent
      WHERE parent.id = submission_id
        AND parent.org_id::text = current_setting('ops.org_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.institutional_availability_submissions parent
      WHERE parent.id = submission_id
        AND parent.org_id::text = current_setting('ops.org_id', true)
    )
  );

DROP POLICY IF EXISTS ops_tenant_isolation ON public.institutional_availability_exceptions;
CREATE POLICY ops_tenant_isolation ON public.institutional_availability_exceptions
  FOR ALL TO ops_app
  USING (
    EXISTS (
      SELECT 1 FROM public.institutional_availability_submissions parent
      WHERE parent.id = submission_id
        AND parent.org_id::text = current_setting('ops.org_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.institutional_availability_submissions parent
      WHERE parent.id = submission_id
        AND parent.org_id::text = current_setting('ops.org_id', true)
    )
  );

ALTER TABLE public.institutional_availability_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_availability_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_availability_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_availability_exceptions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ops_tenant_read ON public.org_memberships;
CREATE POLICY ops_tenant_read ON public.org_memberships
  FOR SELECT TO ops_app
  USING (org_id::text = current_setting('ops.org_id', true));

COMMIT;
