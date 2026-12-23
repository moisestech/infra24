-- OPS-06B staged schema. Not under supabase/migrations.
-- Do not apply this file to the hosted project without a separate approval.

BEGIN;

CREATE TABLE IF NOT EXISTS public.institutional_coverage_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  name text NOT NULL,
  time_zone text NOT NULL DEFAULT 'America/New_York'
);

ALTER TABLE public.institutional_rooms
  ADD COLUMN IF NOT EXISTS coverage_area_id uuid REFERENCES public.institutional_coverage_areas(id);

CREATE TABLE IF NOT EXISTS public.institutional_staffing_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  coverage_area_id uuid NOT NULL REFERENCES public.institutional_coverage_areas(id),
  effective_on date NOT NULL,
  required_staff integer NOT NULL CHECK (required_staff > 0),
  opens_at time,
  closes_at time,
  UNIQUE (coverage_area_id, effective_on)
);

CREATE TABLE IF NOT EXISTS public.institutional_staff_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  label text NOT NULL,
  clerk_user_id text,
  identity_state text NOT NULL DEFAULT 'pending' CHECK (identity_state IN ('pending', 'linked')),
  UNIQUE (org_id, label),
  CHECK (
    (identity_state = 'pending' AND clerk_user_id IS NULL)
    OR (identity_state = 'linked' AND clerk_user_id IS NOT NULL)
  )
);

ALTER TABLE public.institutional_shift_assignments
  ADD COLUMN IF NOT EXISTS staff_identity_id uuid REFERENCES public.institutional_staff_identities(id);

ALTER TABLE public.institutional_availability_submissions
  ADD COLUMN IF NOT EXISTS staff_identity_id uuid REFERENCES public.institutional_staff_identities(id);

ALTER TABLE public.institutional_working_hours
  ADD COLUMN IF NOT EXISTS staff_identity_id uuid REFERENCES public.institutional_staff_identities(id);

ALTER TABLE public.institutional_working_hours
  ALTER COLUMN clerk_user_id DROP NOT NULL;

DO $$
DECLARE
  target regclass;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'public.institutional_coverage_areas'::regclass,
    'public.institutional_staffing_requirements'::regclass,
    'public.institutional_staff_identities'::regclass
  ]
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
    EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC', target);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE %s FROM anon', target);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE %s FROM authenticated', target);
    END IF;
  END LOOP;
END $$;

COMMIT;
