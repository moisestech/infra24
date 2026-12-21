-- STAGED ONLY. Not under supabase/migrations.
-- Private field-id maps so hosted CRM reads/writes do not need the local export files.
-- Keep unexposed. Do not cut the app over without a later approval.

BEGIN;

CREATE TABLE dcc_crm_private.field_maps (
  table_name text PRIMARY KEY,
  fields jsonb NOT NULL CHECK (jsonb_typeof(fields) = 'array')
);

ALTER TABLE dcc_crm_private.field_maps ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.field_maps FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE dcc_crm_private.field_maps FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SCHEMA dcc_crm_private FROM PUBLIC, anon, authenticated, service_role;

DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_schema_privilege(r, 'dcc_crm_private', 'USAGE') THEN
      RAISE EXCEPTION 'unexpected crm schema privilege';
    END IF;
    IF has_table_privilege(r, 'dcc_crm_private.field_maps', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
      RAISE EXCEPTION 'unexpected crm table privilege';
    END IF;
  END LOOP;
END $$;

COMMIT;
