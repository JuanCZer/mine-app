-- Aplicar antes de actualizar la API. Las horas históricas sin zona mantienen su valor original.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE app.phase_indications ADD COLUMN IF NOT EXISTS event_time_zone varchar(100);
ALTER TABLE app.phase_surveillance ADD COLUMN IF NOT EXISTS event_time_zone varchar(100);
-- Evita que un positivo menor de 0.0005 se redondee a 0.
ALTER TABLE app.phase_indications
    ALTER COLUMN flight_duration_min TYPE numeric,
    ALTER COLUMN payload_lb TYPE numeric,
    ALTER COLUMN mission_speed_mph TYPE numeric,
    ALTER COLUMN lidar_point_rate TYPE numeric,
    ALTER COLUMN wind_knots TYPE numeric,
    ALTER COLUMN surface_variation_mm TYPE numeric,
    ALTER COLUMN depression_depth_cm TYPE numeric;
ALTER TABLE app.phase_reconnaissance
    ALTER COLUMN magnetic_reading_nt TYPE numeric,
    ALTER COLUMN gpr_depth_cm TYPE numeric,
    ALTER COLUMN rtk_accuracy_cm TYPE numeric,
    ALTER COLUMN localization_accuracy_cm TYPE numeric;
ALTER TABLE app.phase_mitigation ALTER COLUMN safety_margin_m TYPE numeric;
COMMIT;

-- Reconciliar con el responsable del sitio. No inferir una zona de un instante conocido.
WITH times(stage, original, instant, zone) AS (
    SELECT 'indications', observed_at_original, observed_at, event_time_zone FROM app.phase_indications
    UNION ALL
    SELECT 'surveillance-start', observation_started_at_original, observation_started_at, event_time_zone
    FROM app.phase_surveillance
    UNION ALL
    SELECT 'surveillance-end', observation_ended_at_original, observation_ended_at, event_time_zone
    FROM app.phase_surveillance
)
SELECT stage,
       count(*) FILTER (WHERE original IS NOT NULL AND instant IS NULL) AS unresolved,
       count(*) FILTER (WHERE zone IS NULL AND instant IS NOT NULL AND original IS NOT NULL
                         AND original !~* '(Z|[+-][0-9]{2}:[0-9]{2})$') AS normalized_without_zone
FROM times GROUP BY stage ORDER BY stage;
