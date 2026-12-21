-- STAGED ONLY. Not under supabase/migrations.
-- Hosted remaining tables installed and imported 2026-12-21.
-- Keep unexposed. Do not cut the app over without a later approval.
-- Does not recreate dcc_crm_private or rewrite operating-core tables.

BEGIN;

CREATE TABLE dcc_crm_private.transactions (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.credits (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.decisions (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.network_signals (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.introductions (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.career_pipeline (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.income_offers (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.income_scenarios (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.campaigns_promotions (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.ai_startup_buyers (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.discovery_cohorts (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.capacity_nodes (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.crm_audit_snapshots (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.crm_integrity_queue (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.network_verticals (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.community_weekly_pulse (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.editorial_pipeline (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.whatsapp_export_registry (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.maker_faire_miami_exhibitor_map (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.maker_faire_miami_maker_directory (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.maker_faire_miami_edition_coverage (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.dcc_ecosystem_nodes_programs (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.dcc_commons_monthly_convenings (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.dcc_network_atlas_progress_snapshots (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.maker_faire_migration_invitation_tasks (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.maker_atlas_source_evidence (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.maker_atlas_capability_observations (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.maker_atlas_historical_relationships (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.dcc_community_experience_build_backlog (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.atlas_intake_submissions (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);
CREATE TABLE dcc_crm_private.dcc_community_poll_results (
  source_record_id text PRIMARY KEY CHECK (source_record_id ~ '^rec[A-Za-z0-9]{14}$'),
  linked_record_ids text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

ALTER TABLE dcc_crm_private.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.network_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.introductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.career_pipeline ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.income_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.income_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.campaigns_promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.ai_startup_buyers ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.discovery_cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.capacity_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.crm_audit_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.crm_integrity_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.network_verticals ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.community_weekly_pulse ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.editorial_pipeline ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.whatsapp_export_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_faire_miami_exhibitor_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_faire_miami_maker_directory ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_faire_miami_edition_coverage ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_ecosystem_nodes_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_commons_monthly_convenings ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_network_atlas_progress_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_faire_migration_invitation_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_atlas_source_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_atlas_capability_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_atlas_historical_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_community_experience_build_backlog ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.atlas_intake_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_community_poll_results ENABLE ROW LEVEL SECURITY;

ALTER TABLE dcc_crm_private.transactions FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.credits FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.decisions FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.network_signals FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.introductions FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.career_pipeline FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.income_offers FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.income_scenarios FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.campaigns_promotions FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.ai_startup_buyers FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.discovery_cohorts FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.capacity_nodes FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.crm_audit_snapshots FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.crm_integrity_queue FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.network_verticals FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.community_weekly_pulse FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.editorial_pipeline FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.whatsapp_export_registry FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_faire_miami_exhibitor_map FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_faire_miami_maker_directory FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_faire_miami_edition_coverage FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_ecosystem_nodes_programs FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_commons_monthly_convenings FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_network_atlas_progress_snapshots FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_faire_migration_invitation_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_atlas_source_evidence FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_atlas_capability_observations FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.maker_atlas_historical_relationships FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_community_experience_build_backlog FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.atlas_intake_submissions FORCE ROW LEVEL SECURITY;
ALTER TABLE dcc_crm_private.dcc_community_poll_results FORCE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA dcc_crm_private FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA dcc_crm_private REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SCHEMA dcc_crm_private FROM PUBLIC, anon, authenticated, service_role;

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
      'public_people','public_prospects','public_jobs','public_roster',
      'transactions','credits','decisions','network_signals','introductions',
      'career_pipeline','income_offers','income_scenarios','campaigns_promotions',
      'ai_startup_buyers','discovery_cohorts','capacity_nodes','crm_audit_snapshots',
      'crm_integrity_queue','network_verticals','community_weekly_pulse',
      'editorial_pipeline','whatsapp_export_registry',
      'maker_faire_miami_exhibitor_map','maker_faire_miami_maker_directory',
      'maker_faire_miami_edition_coverage','dcc_ecosystem_nodes_programs',
      'dcc_commons_monthly_convenings','dcc_network_atlas_progress_snapshots',
      'maker_faire_migration_invitation_tasks','maker_atlas_source_evidence',
      'maker_atlas_capability_observations','maker_atlas_historical_relationships',
      'dcc_community_experience_build_backlog','atlas_intake_submissions',
      'dcc_community_poll_results'
    ] LOOP
      IF has_table_privilege(r, 'dcc_crm_private.' || t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
        RAISE EXCEPTION 'unexpected crm table privilege';
      END IF;
    END LOOP;
  END LOOP;
END $$;

COMMIT;
