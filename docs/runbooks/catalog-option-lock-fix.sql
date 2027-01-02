-- DB-06. Aplicar en una sesión administrativa exclusiva antes de actualizar la API.
-- No requiere repetir las semillas ni modificar los datos de las incidencias.
BEGIN;

-- A locking SELECT needs UPDATE on one column. Only the non-login owner
-- holds that privilege. The application may execute this fixed query only.
DO $catalog_lock_preflight$
DECLARE
    v_owner oid;
    v_function oid := pg_catalog.to_regprocedure('app.lock_catalog_option(text,text,text)');
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'gds_catalog_lock_owner') THEN
        CREATE ROLE gds_catalog_lock_owner NOLOGIN NOINHERIT;
    END IF;
    SELECT oid INTO STRICT v_owner FROM pg_catalog.pg_roles
    WHERE rolname = 'gds_catalog_lock_owner'
      AND NOT (rolcanlogin OR rolinherit OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls);
    IF EXISTS (SELECT FROM pg_catalog.pg_auth_members
               WHERE member = v_owner OR roleid = v_owner)
       OR pg_catalog.has_schema_privilege(v_owner, 'app', 'CREATE') THEN
        RAISE EXCEPTION 'catalog_lock_owner_not_isolated';
    END IF;
    IF v_function IS NOT NULL AND (
        (SELECT proowner FROM pg_catalog.pg_proc WHERE oid = v_function) <> v_owner
        OR EXISTS (
            SELECT FROM pg_catalog.pg_proc AS p
            CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS a
            WHERE p.oid = v_function AND a.grantee <> v_owner
              AND (a.grantee <> 'gds_app_runtime'::pg_catalog.regrole OR a.is_grantable)
        )) THEN
        RAISE EXCEPTION 'catalog_lock_existing_owner_or_acl_untrusted';
    END IF;
END;
$catalog_lock_preflight$;

GRANT USAGE ON SCHEMA app TO gds_catalog_lock_owner;
GRANT SELECT (catalog_key, id, code, label, sort_order, is_active, version, stage_codes),
    UPDATE (version) ON app.catalog_options TO gds_catalog_lock_owner;

CREATE OR REPLACE FUNCTION app.lock_catalog_option(p_key text, p_code text, p_stage text)
RETURNS TABLE (id uuid, code text, label text, sort_order integer, is_active boolean, version bigint, stage_codes text[])
LANGUAGE sql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $catalog_lock$
    SELECT c.id, c.code, c.label, c.sort_order, c.is_active, c.version, c.stage_codes
    FROM app.catalog_options AS c
    WHERE c.catalog_key = p_key AND c.code = p_code
      AND (cardinality(c.stage_codes) = 0 OR p_stage = ANY(c.stage_codes))
    FOR SHARE OF c
$catalog_lock$;

ALTER FUNCTION app.lock_catalog_option(text, text, text) OWNER TO gds_catalog_lock_owner;
REVOKE ALL ON FUNCTION app.lock_catalog_option(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.lock_catalog_option(text, text, text) TO gds_app_runtime;

DO $catalog_lock_verify$
DECLARE
    v_function oid := 'app.lock_catalog_option(text,text,text)'::pg_catalog.regprocedure;
BEGIN
    IF NOT pg_catalog.has_function_privilege('gds_app_runtime', v_function, 'EXECUTE')
       OR EXISTS (
           SELECT FROM pg_catalog.pg_proc AS p
           CROSS JOIN LATERAL pg_catalog.aclexplode(p.proacl) AS a
           WHERE p.oid = v_function AND a.grantee <> p.proowner
             AND (a.grantee <> 'gds_app_runtime'::pg_catalog.regrole OR a.is_grantable)
       ) OR EXISTS (
           SELECT FROM pg_catalog.pg_partition_tree('app.catalog_options') AS t
           WHERE pg_catalog.has_any_column_privilege('gds_app_runtime', t.relid, 'UPDATE,INSERT')
              OR pg_catalog.has_table_privilege('gds_app_runtime', t.relid, 'DELETE,TRUNCATE')
       ) THEN
        RAISE EXCEPTION 'catalog_lock_unexpected_privileges';
    END IF;
END;
$catalog_lock_verify$;

COMMIT;
