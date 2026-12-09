-- Local institutional operations candidate. Not under supabase/migrations.
-- Do not apply this file to the hosted project.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY,
  slug text UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS public.org_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  clerk_user_id text NOT NULL,
  role text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (org_id, clerk_user_id)
);

CREATE TABLE IF NOT EXISTS public.institutional_venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  name text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.institutional_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  venue_id uuid NOT NULL REFERENCES public.institutional_venues(id),
  name text NOT NULL,
  required_staff integer NOT NULL DEFAULT 1 CHECK (required_staff > 0)
);

CREATE TABLE IF NOT EXISTS public.institutional_operating_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  room_id uuid NOT NULL REFERENCES public.institutional_rooms(id),
  service_date date NOT NULL,
  opens_at time NOT NULL,
  closes_at time NOT NULL,
  UNIQUE (room_id, service_date)
);

CREATE TABLE IF NOT EXISTS public.institutional_availability_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  clerk_user_id text,
  source text NOT NULL CHECK (source IN ('self', 'coordinator')),
  recorded_by text,
  received_at timestamptz,
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'verified')),
  revision integer NOT NULL DEFAULT 1,
  source_key text,
  UNIQUE (org_id, source_key)
);

CREATE TABLE IF NOT EXISTS public.institutional_availability_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.institutional_availability_submissions(id),
  weekday smallint CHECK (weekday BETWEEN 0 AND 6),
  on_date date,
  starts_at time,
  ends_at time,
  availability_state text NOT NULL CHECK (availability_state IN ('unknown', 'tentative', 'confirmed', 'unavailable'))
);

CREATE TABLE IF NOT EXISTS public.institutional_availability_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.institutional_availability_submissions(id),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  availability_state text NOT NULL CHECK (availability_state IN ('unknown', 'tentative', 'confirmed', 'unavailable')),
  CHECK (ends_on >= starts_on)
);

CREATE TABLE IF NOT EXISTS public.institutional_shift_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  room_id uuid NOT NULL REFERENCES public.institutional_rooms(id),
  clerk_user_id text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  state text NOT NULL CHECK (state IN (
    'available', 'proposed', 'accepted', 'approved', 'published', 'completed',
    'declined', 'cancelled', 'replaced', 'disputed'
  )),
  revision integer NOT NULL DEFAULT 1,
  CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.institutional_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  assignment_id uuid NOT NULL REFERENCES public.institutional_shift_assignments(id),
  requested_by text NOT NULL,
  decision text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending', 'approved', 'rejected'))
);

CREATE TABLE IF NOT EXISTS public.institutional_attendance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  room_id uuid NOT NULL REFERENCES public.institutional_rooms(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  entries integer NOT NULL CHECK (entries > 0),
  reverses_event_id uuid REFERENCES public.institutional_attendance_events(id)
);

CREATE TABLE IF NOT EXISTS public.institutional_checklist_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  room_id uuid NOT NULL REFERENCES public.institutional_rooms(id),
  service_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('opening', 'closing')),
  completed_by text,
  UNIQUE (room_id, service_date, kind)
);

CREATE TABLE IF NOT EXISTS public.institutional_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  room_id uuid REFERENCES public.institutional_rooms(id),
  summary text NOT NULL,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'resolved'))
);

CREATE TABLE IF NOT EXISTS public.institutional_working_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  clerk_user_id text NOT NULL,
  activity text NOT NULL CHECK (activity IN ('opening', 'shift', 'break', 'technical', 'coordination')),
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  review_state text NOT NULL DEFAULT 'submitted'
    CHECK (review_state IN ('submitted', 'approved')),
  CHECK (ended_at > started_at)
);

CREATE TABLE IF NOT EXISTS public.institutional_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  CHECK (ends_on >= starts_on)
);

CREATE TABLE IF NOT EXISTS public.institutional_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  actor text NOT NULL,
  action text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

DO $$
DECLARE
  target regclass;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'public.institutional_venues'::regclass,
    'public.institutional_rooms'::regclass,
    'public.institutional_operating_days'::regclass,
    'public.institutional_availability_submissions'::regclass,
    'public.institutional_availability_rules'::regclass,
    'public.institutional_availability_exceptions'::regclass,
    'public.institutional_shift_assignments'::regclass,
    'public.institutional_change_requests'::regclass,
    'public.institutional_attendance_events'::regclass,
    'public.institutional_checklist_records'::regclass,
    'public.institutional_incidents'::regclass,
    'public.institutional_working_hours'::regclass,
    'public.institutional_closures'::regclass,
    'public.institutional_audit_events'::regclass,
    'public.org_memberships'::regclass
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
