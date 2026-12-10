-- STAGED ONLY. Run after phase 1 and phase 2 on a disposable DB.
-- Owner-only, SECURITY INVOKER. No runtime role grants or API exposure.
-- v1 import_batch is unchanged. Version 2 uses import_batch_v2 only.
BEGIN;

DO $$
DECLARE cname text;
BEGIN
  SELECT con.conname INTO cname
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'dcc_archive_private'
    AND rel.relname = 'import_batches'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) ILIKE '%manifest_version%';
  IF cname IS NULL THEN
    RAISE EXCEPTION 'manifest version check missing';
  END IF;
  EXECUTE format('ALTER TABLE dcc_archive_private.import_batches DROP CONSTRAINT %I', cname);
  ALTER TABLE dcc_archive_private.import_batches
    ADD CONSTRAINT import_batches_manifest_version_check
    CHECK (manifest_version IN (1, 2));
END $$;

CREATE OR REPLACE FUNCTION dcc_archive_private.canonical_timestamp(raw text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  fraction text;
  canonical_ts text;
  zone_name text;
  local_text text;
  parts text[];
  local_ts timestamp;
  utc_ts timestamptz;
  back_local timestamp;
BEGIN
  IF raw IS NULL THEN
    RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE = '22023';
  END IF;
  IF raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
    BEGIN
      fraction := substring(raw from '\.[0-9]+');
      canonical_ts := to_char((raw::timestamptz AT TIME ZONE 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS')
        || coalesce(fraction, '') || 'Z';
    EXCEPTION
      WHEN datetime_field_overflow OR invalid_datetime_format THEN
        RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE = '22023';
    END;
    IF canonical_ts !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
      RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE = '22023';
    END IF;
    RETURN canonical_ts;
  END IF;
  IF raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2} [A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)+$' THEN
    parts := regexp_match(raw, '^([0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}) ([A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)+)$');
    local_text := parts[1];
    zone_name := parts[2];
    IF zone_name IS NULL OR local_text IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = zone_name) THEN
      RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE = '22023';
    END IF;
    BEGIN
      local_ts := (local_text || ':00')::timestamp;
    EXCEPTION
      WHEN datetime_field_overflow OR invalid_datetime_format THEN
        RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE = '22023';
    END;
    utc_ts := local_ts AT TIME ZONE zone_name;
    back_local := utc_ts AT TIME ZONE zone_name;
    IF back_local IS DISTINCT FROM local_ts
       OR (utc_ts - interval '1 hour') AT TIME ZONE zone_name = local_ts
       OR (utc_ts + interval '1 hour') AT TIME ZONE zone_name = local_ts THEN
      RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE = '22023';
    END IF;
    canonical_ts := to_char(utc_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS') || 'Z';
    IF canonical_ts !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$' THEN
      RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE = '22023';
    END IF;
    RETURN canonical_ts;
  END IF;
  RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE = '22023';
END $$;

CREATE OR REPLACE FUNCTION dcc_archive_private.import_batch_v2(
  p_batch uuid, p_manifest text, p_expected_sha text, p_envelopes text[])
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  item text;
  row_json jsonb;
  fields text[] := ARRAY[
    'audit_batch','base','captured_at','captured_at_raw','created_time','created_time_raw',
    'field_catalog_json','original_field_json','original_field_json_sha256','original_name',
    'original_record_id','record','snapshot_key','source_record','source_table_label','table'];
  row_digest text;
  actual jsonb;
  existing dcc_archive_private.import_batches%ROWTYPE;
  inserted_count integer := 0;
BEGIN
  IF p_batch IS NULL OR p_manifest IS NULL OR p_expected_sha IS NULL OR
     p_expected_sha !~ '^[0-9a-f]{64}$' OR p_envelopes IS NULL OR
     array_ndims(p_envelopes) IS DISTINCT FROM 1 OR cardinality(p_envelopes) NOT BETWEEN 1 AND 10000
     OR encode(sha256(convert_to(p_manifest,'UTF8')),'hex') <> p_expected_sha THEN
    RAISE EXCEPTION 'invalid manifest' USING ERRCODE='22023';
  END IF;
  IF jsonb_typeof(p_manifest::jsonb) <> 'array' OR jsonb_array_length(p_manifest::jsonb) <> cardinality(p_envelopes) THEN
    RAISE EXCEPTION 'manifest count mismatch' USING ERRCODE='22023';
  END IF;

  -- Same lock as v1 so the two importers cannot race.
  PERFORM pg_advisory_xact_lock(684263091, 1);
  IF (SELECT count(DISTINCT (e::jsonb->>'base', e::jsonb->>'table', e::jsonb->>'record'))
      FROM unnest(p_envelopes) AS input(e)) <> cardinality(p_envelopes) THEN
    RAISE EXCEPTION 'duplicate source record' USING ERRCODE='22023';
  END IF;
  FOREACH item IN ARRAY p_envelopes LOOP
    IF item IS NULL THEN RAISE EXCEPTION 'null envelope' USING ERRCODE='22023'; END IF;
    row_json := item::jsonb;
    IF jsonb_typeof(row_json) <> 'object' OR NOT (row_json ?& fields)
      OR (SELECT count(*) FROM jsonb_object_keys(row_json)) <> cardinality(fields)
      OR EXISTS (SELECT 1 FROM jsonb_each(row_json) e WHERE jsonb_typeof(e.value) <> 'string')
      OR (row_json->>'base') !~ '^app[A-Za-z0-9]{14}$'
      OR (row_json->>'table') !~ '^tbl[A-Za-z0-9]{14}$'
      OR (row_json->>'record') !~ '^rec[A-Za-z0-9]{14}$'
      OR (row_json->>'source_record') !~ '^rec[A-Za-z0-9]{14}$'
      OR (row_json->>'original_record_id') IS DISTINCT FROM (row_json->>'source_record')
      OR btrim(row_json->>'snapshot_key') = '' OR btrim(row_json->>'source_table_label') = ''
      OR btrim(row_json->>'original_name') = '' OR btrim(row_json->>'audit_batch') = ''
      OR btrim(row_json->>'captured_at_raw') = '' OR btrim(row_json->>'created_time_raw') = ''
      OR (row_json->>'captured_at') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
      OR (row_json->>'created_time') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
      OR (
        (row_json->>'captured_at_raw') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
        AND (row_json->>'captured_at_raw') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2} [A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)+$'
      )
      OR (
        (row_json->>'created_time_raw') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
        AND (row_json->>'created_time_raw') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2} [A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+)+$'
      )
      OR (row_json->>'original_field_json_sha256') !~ '^[0-9a-f]{64}$'
      OR encode(sha256(convert_to(row_json->>'original_field_json','UTF8')),'hex')
         IS DISTINCT FROM (row_json->>'original_field_json_sha256') THEN
      RAISE EXCEPTION 'invalid archive envelope' USING ERRCODE='22023';
    END IF;
    IF json_typeof((row_json->>'original_field_json')::json) <> 'object'
      OR json_typeof((row_json->>'field_catalog_json')::json) <> 'array'
      OR json_array_length((row_json->>'field_catalog_json')::json) < 1 THEN
      RAISE EXCEPTION 'invalid archive envelope' USING ERRCODE='22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM json_array_elements((row_json->>'field_catalog_json')::json) AS catalog(elem)
      WHERE json_typeof(elem) <> 'object'
        OR (SELECT count(*) FROM json_object_keys(elem)) <> 3
        OR NOT (elem::jsonb ?& ARRAY['id','name','type'])
        OR EXISTS (SELECT 1 FROM jsonb_each(elem::jsonb) AS field(key, value) WHERE jsonb_typeof(value) <> 'string')
        OR (elem->>'id') !~ '^fld[A-Za-z0-9]{14}$'
        OR btrim(elem->>'name') = '' OR btrim(elem->>'type') = ''
    ) THEN
      RAISE EXCEPTION 'invalid field catalog' USING ERRCODE='22023';
    END IF;
    IF (row_json->>'captured_at') IS DISTINCT FROM dcc_archive_private.canonical_timestamp(row_json->>'captured_at_raw')
       OR (row_json->>'created_time') IS DISTINCT FROM dcc_archive_private.canonical_timestamp(row_json->>'created_time_raw') THEN
      RAISE EXCEPTION 'ambiguous timestamp' USING ERRCODE='22023';
    END IF;
  END LOOP;
  SELECT jsonb_agg(jsonb_build_array(e::jsonb->>'base',e::jsonb->>'table',e::jsonb->>'record',
       encode(sha256(convert_to(e,'UTF8')),'hex'))
       ORDER BY (e::jsonb->>'base') COLLATE "C",(e::jsonb->>'table') COLLATE "C",(e::jsonb->>'record') COLLATE "C")
    INTO actual FROM unnest(p_envelopes) AS input(e);
  IF actual IS DISTINCT FROM p_manifest::jsonb THEN
    RAISE EXCEPTION 'manifest membership mismatch' USING ERRCODE='22023';
  END IF;
  SELECT * INTO existing FROM dcc_archive_private.import_batches WHERE batch_id = p_batch;
  IF FOUND THEN
    IF existing.manifest_version IS DISTINCT FROM 2
      OR existing.manifest_text IS DISTINCT FROM p_manifest OR existing.manifest_sha256 IS DISTINCT FROM p_expected_sha
      OR existing.row_count <> cardinality(p_envelopes) THEN
      RAISE EXCEPTION 'immutable batch conflict' USING ERRCODE='23505';
    END IF;
    PERFORM dcc_archive_private.verify_batch(p_batch);
    RETURN 0;
  END IF;

  INSERT INTO dcc_archive_private.import_batches(batch_id,manifest_version,row_count,manifest_text,manifest_sha256)
    VALUES (p_batch,2,cardinality(p_envelopes),p_manifest,p_expected_sha);
  FOREACH item IN ARRAY p_envelopes LOOP
    row_json := item::jsonb;
    row_digest := encode(sha256(convert_to(item,'UTF8')),'hex');
    INSERT INTO dcc_archive_private.source_rows(source_base,source_table,source_record,envelope_text,row_sha256)
      VALUES (row_json->>'base',row_json->>'table',row_json->>'record',item,row_digest)
      ON CONFLICT (source_base, source_table, source_record) DO NOTHING;
    IF FOUND THEN inserted_count := inserted_count + 1; END IF;
    IF NOT EXISTS (SELECT 1 FROM dcc_archive_private.source_rows s
      WHERE s.source_base=row_json->>'base' AND s.source_table=row_json->>'table'
        AND s.source_record=row_json->>'record' AND s.envelope_text=item AND s.row_sha256=row_digest) THEN
      RAISE EXCEPTION 'immutable source conflict' USING ERRCODE='23505';
    END IF;
    INSERT INTO dcc_archive_private.batch_rows(batch_id,source_base,source_table,source_record)
      VALUES(p_batch,row_json->>'base',row_json->>'table',row_json->>'record');
  END LOOP;
  PERFORM dcc_archive_private.verify_batch(p_batch);
  RETURN inserted_count;
END $$;

CREATE OR REPLACE FUNCTION dcc_archive_private.restore_batch_v2(p_batch uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  saved dcc_archive_private.import_batches%ROWTYPE;
  result jsonb;
BEGIN
  SELECT * INTO STRICT saved FROM dcc_archive_private.import_batches WHERE batch_id = p_batch;
  IF saved.manifest_version <> 2 THEN
    RAISE EXCEPTION 'manifest version mismatch' USING ERRCODE='22023';
  END IF;
  PERFORM dcc_archive_private.verify_batch(p_batch);
  SELECT jsonb_agg(s.envelope_text ORDER BY s.source_base COLLATE "C", s.source_table COLLATE "C", s.source_record COLLATE "C")
    INTO result FROM dcc_archive_private.batch_rows b JOIN dcc_archive_private.source_rows s
    USING (source_base, source_table, source_record) WHERE b.batch_id = p_batch;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION dcc_archive_private.restore_id_map_v2(p_batch uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  saved dcc_archive_private.import_batches%ROWTYPE;
  result jsonb;
BEGIN
  SELECT * INTO STRICT saved FROM dcc_archive_private.import_batches WHERE batch_id = p_batch;
  IF saved.manifest_version <> 2 THEN
    RAISE EXCEPTION 'manifest version mismatch' USING ERRCODE='22023';
  END IF;
  PERFORM dcc_archive_private.verify_batch(p_batch);
  SELECT jsonb_agg(jsonb_build_object(
      'record', s.source_record,
      'original_record_id', s.envelope_text::jsonb->>'original_record_id',
      'snapshot_key', s.envelope_text::jsonb->>'snapshot_key',
      'envelope_sha256', s.row_sha256)
    ORDER BY s.source_base COLLATE "C", s.source_table COLLATE "C", s.source_record COLLATE "C")
    INTO result FROM dcc_archive_private.batch_rows b JOIN dcc_archive_private.source_rows s
    USING (source_base, source_table, source_record) WHERE b.batch_id = p_batch;
  RETURN result;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dcc_archive_private FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
