-- OPS-06E local application login. Not under supabase/migrations.
-- Do not apply this file to the hosted project without a separate approval.
-- No password is created. Local connections use trust on 127.0.0.1.
-- ops_app stays NOLOGIN. The application connects as ops_runtime and switches role per transaction.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_runtime') THEN
    CREATE ROLE ops_runtime LOGIN NOINHERIT;
  END IF;
END $$;

ALTER ROLE ops_runtime NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_app') THEN
    GRANT ops_app TO ops_runtime;
  END IF;
END $$;

COMMIT;
