-- Ejecutar en una sesión nueva con el usuario de incidencias de la API.
-- Solo metadatos y totales. No ejecuta la función que toma bloqueos de fila.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog;

WITH catalog_lock AS (
    SELECT to_regprocedure('app.lock_catalog_option(text,text,text)') AS routine
)
SELECT 'catalog_lock' AS control, routine IS NOT NULL AS installed,
       COALESCE(has_function_privilege(current_user, routine, 'EXECUTE'), false) AS executable,
       (SELECT count(*) FROM pg_partition_tree('app.catalog_options') t
        WHERE has_any_column_privilege(current_user, t.relid, 'UPDATE,INSERT')
           OR has_table_privilege(current_user, t.relid, 'DELETE,TRUNCATE')) AS writable_tables
FROM catalog_lock;

SELECT 'coordinate_errors' AS control,
       count(*) FILTER (WHERE (latitude IS NULL) <> (longitude IS NULL)) AS incomplete_pairs,
       count(*) FILTER (WHERE latitude NOT BETWEEN -90 AND 90
                           OR longitude NOT BETWEEN -180 AND 180) AS out_of_range
FROM app.incidents;

SELECT 'coordinate_constraint' AS control,
       COALESCE((SELECT pg_get_constraintdef(oid) FROM pg_constraint
                 WHERE conrelid = 'app.incidents'::regclass AND conname = 'ck_incident_coordinates'
                   AND contype = 'c' AND convalidated), 'missing_or_unvalidated') AS definition;

SELECT 'event_time_zones' AS control, count(*) AS readable_and_updatable
FROM pg_attribute a
WHERE a.attrelid IN ('app.phase_indications'::regclass, 'app.phase_surveillance'::regclass)
  AND a.attname = 'event_time_zone' AND NOT a.attisdropped
  AND has_column_privilege(current_user, a.attrelid, a.attnum, 'SELECT')
  AND has_column_privilege(current_user, a.attrelid, a.attnum, 'UPDATE');

SELECT 'numeric_columns' AS control, count(*) AS unrestricted_numeric
FROM pg_attribute a
WHERE ((a.attrelid = 'app.phase_indications'::regclass
        AND a.attname IN ('flight_duration_min', 'payload_lb', 'mission_speed_mph', 'lidar_point_rate',
                          'wind_knots', 'surface_variation_mm', 'depression_depth_cm'))
    OR (a.attrelid = 'app.phase_reconnaissance'::regclass
        AND a.attname IN ('magnetic_reading_nt', 'gpr_depth_cm', 'rtk_accuracy_cm', 'localization_accuracy_cm'))
    OR (a.attrelid = 'app.phase_mitigation'::regclass AND a.attname = 'safety_margin_m'))
  AND a.atttypid = 'numeric'::regtype AND a.atttypmod = -1 AND NOT a.attisdropped;

ROLLBACK;
