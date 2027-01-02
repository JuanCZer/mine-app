-- Ejecutar el inventario primero. Resolver con el custodio cualquier par incompleto.
SELECT public_id, latitude IS NULL AS falta_latitud, longitude IS NULL AS falta_longitud
FROM app.incidents WHERE (latitude IS NULL) <> (longitude IS NULL);

BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM app.incidents WHERE (latitude IS NULL) <> (longitude IS NULL)) THEN
        RAISE EXCEPTION 'Hay coordenadas incompletas. Resolver antes de aplicar el cambio.';
    END IF;
END $$;

-- El CHECK anterior permitía UNKNOWN. La validación vuelve a comprobar escrituras concurrentes.
ALTER TABLE app.incidents DROP CONSTRAINT IF EXISTS ck_incident_coordinates,
    ADD CONSTRAINT ck_incident_coordinates CHECK (
        (latitude IS NULL AND longitude IS NULL)
        OR (latitude IS NOT NULL AND longitude IS NOT NULL
            AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
    );
COMMIT;
