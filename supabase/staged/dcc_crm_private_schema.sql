-- STAGED ONLY. Not under supabase/migrations.
-- Hosted private schema installed 2026-12-21; operating-core rows imported the same day.
-- Remaining frozen-export tables imported later the same day.
-- Keep unexposed. Do not cut the app over without a later approval.

BEGIN;

CREATE SCHEMA dcc_crm_private;
REVOKE ALL ON SCHEMA dcc_crm_private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE dcc_crm_private.people (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  public_profile boolean NOT NULL DEFAULT false,
  directory_consent text,
  prospect_ids text[] NOT NULL DEFAULT '{}',
  job_ids text[] NOT NULL DEFAULT '{}',
  roster_ids text[] NOT NULL DEFAULT '{}',
  invite_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

CREATE TABLE dcc_crm_private.network_prospects (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  tier text,
  stage text,
  identity_key text,
  people_ids text[] NOT NULL DEFAULT '{}',
  invite_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

CREATE TABLE dcc_crm_private.jobs (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  status text,
  operator_ids text[] NOT NULL DEFAULT '{}',
  machine_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

CREATE TABLE dcc_crm_private.machines (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  public_machine boolean NOT NULL DEFAULT false,
  job_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

CREATE TABLE dcc_crm_private.services (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  public_service boolean NOT NULL DEFAULT false,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

CREATE TABLE dcc_crm_private.invitation_events (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  prospect_ids text[] NOT NULL DEFAULT '{}',
  people_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

CREATE TABLE dcc_crm_private.roster_audit (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  people_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

ALTER TABLE dcc_crm_private.people ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.network_prospects ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.invitation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.roster_audit ENABLE ROW LEVEL SECURITY;

ALTER TABLE dcc_crm_private.people FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.network_prospects FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.machines FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.services FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.invitation_events FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.roster_audit FORCE ROW LEVEL SECURITY;

CREATE VIEW dcc_crm_private.public_people
  WITH (security_invoker = true) AS
  SELECT source_record_id
  FROM dcc_crm_private.people
  WHERE false;

CREATE VIEW dcc_crm_private.public_prospects
  WITH (security_invoker = true) AS
  SELECT source_record_id
  FROM dcc_crm_private.network_prospects
  WHERE false;

CREATE VIEW dcc_crm_private.public_jobs
  WITH (security_invoker = true) AS
  SELECT source_record_id
  FROM dcc_crm_private.jobs
  WHERE false;

CREATE VIEW dcc_crm_private.public_roster
  WITH (security_invoker = true) AS
  SELECT source_record_id
  FROM dcc_crm_private.roster_audit
  WHERE false;

REVOKE ALL ON ALL TABLES IN SCHEMA dcc_crm_private FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA dcc_crm_private REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;

DO $$
DECLARE r text; t text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_schema_privilege(r, 'dcc_crm_private', 'USAGE') THEN
      RAISE EXCEPTION 'unexpected crm schema privilege';
    END IF;
    FOREACH t IN ARRAY ARRAY[
      'people','network_prospects','jobs','machines','services',
      'invitation_events','roster_audit',
      'public_people','public_prospects','public_jobs','public_roster'
    ] LOOP
      IF has_table_privilege(r, 'dcc_crm_private.' || t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
        RAISE EXCEPTION 'unexpected crm table privilege';
      END IF;
    END LOOP;
  END LOOP;
END $$;

COMMIT;
