"""Opt-in tests on a private Unix-socket cluster. Never accepts a connection string."""
import json
import re
import sys
import subprocess
import time
import unittest
import urllib.error
from urllib.parse import urlencode

from auth_http import TEST_USER, authenticated_request
from incidencias.test_note_phases import BASE, IDENTITY_TEST_SECRET, ROOT, STAGES, complete_data
from native_postgres import private_postgres
from objective4_postgres_runner import validate_cli_arguments


class NativeIncidents(unittest.TestCase):
    @classmethod
    def sql(cls, text):
        return cls.run_tool('psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', input=text)

    @classmethod
    def setUpClass(cls):
        cluster = cls.enterClassContext(private_postgres(count_statements=True))
        folder = cluster.folder
        cls.run_tool = staticmethod(cluster.run)
        cls.pg_log = folder/'pg.log'
        for _ in range(2):
            cls.sql((ROOT/'server/Database/apply.sql').read_text())
        cls.sql(f"""
            CREATE ROLE synthetic_runtime LOGIN IN ROLE gds_app_runtime;
            CREATE ROLE synthetic_catalog LOGIN;
            GRANT USAGE ON SCHEMA app TO synthetic_catalog;
            GRANT SELECT ON app.catalog_options TO synthetic_catalog;
            DO $$ DECLARE partition_name regclass; BEGIN
              FOR partition_name IN SELECT inhrelid FROM pg_inherits WHERE inhparent='app.catalog_options'::regclass LOOP
                EXECUTE format('GRANT SELECT ON %s TO synthetic_catalog', partition_name);
              END LOOP;
            END $$;
            CREATE ROLE synthetic_admin LOGIN NOINHERIT IN ROLE gds_identity_admin;
            BEGIN;
            SET LOCAL app.bootstrap_mode='on';
            INSERT INTO public."AspNetUsers" ("Id","DisplayName","UserName","NormalizedUserName",
                "MustChangePassword","PasswordChangedAt","ManagementVersion")
            VALUES ('{TEST_USER}','test','synthetic','SYNTHETIC',false,now(),1);
            INSERT INTO public."AspNetUserRoles" ("UserId","RoleId")
                SELECT '{TEST_USER}',"Id" FROM public."AspNetRoles" WHERE "Name"='administrador';
            COMMIT;
        """)
        connection = f'Host={folder};Port={cluster.port};Database=postgres;Ssl Mode=Disable;Timeout=5;Username='
        env = dict(cluster.env, ASPNETCORE_ENVIRONMENT='Testing', Authentication__EnableTestHeaders='true',
                   DataProtection__KeyRingPath=str(folder/'keys'),
                   Notes__Provider='PostgreSql', Catalogs__Provider='PostgreSql',
                   ConnectionStrings__Postgres=connection+'synthetic_runtime',
                   ConnectionStrings__Catalogs=connection+'synthetic_catalog',
                   ConnectionStrings__IdentityAdmin=connection+'synthetic_admin',
                   IdentitySecurity__RateLimitHmacKeys__0__KeyId='rate-limit-v1',
                   IdentitySecurity__RateLimitHmacKeys__0__SecretBase64=IDENTITY_TEST_SECRET)
        log = folder/'api.log'
        with log.open('w') as handle:
            api = subprocess.Popen(['dotnet', 'server/bin/Release/net10.0/MineApp.Api.dll',
                                    '--urls', 'http://127.0.0.1:0'], cwd=ROOT, env=env,
                                   stdout=handle, stderr=handle)
        cls.addClassCleanup(cls.stop_api, api)
        for _ in range(150):
            match = re.search(r'Now listening on: (http://127\.0\.0\.1:\d+)', log.read_text())
            if match and api.poll() is None:
                cls.url = match[1]
                return
            if api.poll() is not None:
                break
            time.sleep(.1)
        raise RuntimeError('No arrancó la API de prueba sobre PostgreSQL local.')

    @staticmethod
    def stop_api(api):
        api.terminate()
        try:
            api.wait(timeout=10)
        except subprocess.TimeoutExpired:
            api.kill()
            api.wait()

    def request(self, method, path, body=None, status=200):
        try:
            response = authenticated_request(self.url, method, path, body)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            raw = response.read()
            self.assertEqual(response.status, status, (method, path, raw))
            return json.loads(raw) if raw else None, response.headers.get('X-Correlation-ID')

    def assert_audited(self, trace, public_id, action, revision, stage=None):
        self.assertRegex(trace, r'^[A-Za-z0-9:._-]{1,128}$')
        self.assertRegex(public_id, r'^[a-f0-9]{32}$')
        events = self.sql(f"""SELECT a.action, a.changes FROM app.audit_events a
            JOIN app.incidents i ON i.id::text=a.entity_id
            WHERE a.actor_user_id='{TEST_USER}' AND a.correlation_id='{trace}'
                AND a.entity_type='incident' AND i.public_id='{public_id}'
                AND a.outcome='succeeded' AND a.occurred_at IS NOT NULL""").splitlines()
        self.assertEqual(len(events), 1)
        actual_action, changes = events[0].split('|')
        self.assertEqual(actual_action, action)
        self.assertEqual(json.loads(changes), dict(revision=revision, stage=stage))

    def test_coordinate_pair(self):
        for index, pair in enumerate(['NULL, NULL', '90, -180', '-90, 180', 'NULL, 5', '5, NULL']):
            statement = f"""BEGIN;
                INSERT INTO app.incidents(public_id,owner_user_id,title,latitude,longitude)
                VALUES ('coordinate-{index}','{TEST_USER}','Coordinates',{pair});
                ROLLBACK;"""
            if index < 3:
                self.sql(statement)
            else:
                with self.assertRaises(subprocess.CalledProcessError) as error:
                    self.sql(statement)
                self.assertIn('ck_incident_coordinates', error.exception.stderr)

    def test_catalog_readiness_uses_the_configured_reader_and_recovers(self):
        self.request('GET', '/api/health')
        note, _ = self.request('POST', '/api/notes', BASE)
        self.sql('REVOKE SELECT ON app.cat_soils FROM synthetic_catalog')
        try:
            body, _ = self.request('GET', '/api/health', status=503)
            self.assertEqual(body, {'status': 'unavailable', 'code': 'catalog_unavailable'})
        finally:
            self.sql('GRANT SELECT ON app.cat_soils TO synthetic_catalog')
        self.assertEqual(self.request('GET', '/api/health')[0], {'status': 'ok'})
        self.assertEqual(self.request('GET', '/api/notes/' + note['id'])[0]['id'], note['id'])

    def release_diagnostics(self):
        script = (ROOT/'docs/runbooks/incident-release-check.sql').read_text()
        result = self.run_tool('psql', '-XAtqw', '-v', 'ON_ERROR_STOP=1', '-U', 'synthetic_runtime',
                               input='SET default_transaction_read_only = on;\n' + script)
        return dict(line.split('|', 1) for line in result.splitlines())

    def test_release_diagnostics(self):
        checks = self.release_diagnostics()
        self.assertEqual(checks['catalog_lock'], 't|t|0')
        self.assertEqual(checks['coordinate_errors'], '0|0')
        self.assertIn('latitude IS NOT NULL', checks['coordinate_constraint'])
        self.assertIn('longitude IS NOT NULL', checks['coordinate_constraint'])
        self.assertEqual(checks['event_time_zones'], '2')
        self.assertEqual(checks['numeric_columns'], '12')

        # An installation predating DB-06 has no routine, unlike a missing grant.
        self.sql('DROP FUNCTION app.lock_catalog_option(text,text,text)')
        try:
            self.assertEqual(self.release_diagnostics()['catalog_lock'], 'f|f|0')
            self.request('GET', '/api/health', status=503)
        finally:
            self.sql((ROOT/'docs/runbooks/catalog-option-lock-fix.sql').read_text())
        self.request('GET', '/api/health')

    def test_readiness_and_upgrade(self):
        self.assertEqual(self.request('GET', '/api/health')[0], {'status': 'ok'})
        scripts = [ROOT/'docs/runbooks'/file for file in
                   ['catalog-option-lock-fix.sql', 'incident-coordinate-pair.sql', 'incident-event-time.sql']]
        self.sql('REVOKE EXECUTE ON FUNCTION app.lock_catalog_option(text,text,text) FROM gds_app_runtime')
        try:
            self.request('GET', '/api/health', status=503)
            self.assertEqual(self.release_diagnostics()['catalog_lock'], 't|f|0')
        finally:
            self.sql(scripts[0].read_text())
        note, _ = self.request('POST', '/api/notes', BASE)
        self.sql('''ALTER TABLE app.phase_indications DROP COLUMN event_time_zone;
                    ALTER TABLE app.phase_surveillance DROP COLUMN event_time_zone;''')
        try:
            body, _ = self.request('GET', '/api/health', status=503)
            self.assertEqual(body, {'status': 'unavailable', 'code': 'incident_schema_unavailable'})
            self.assertEqual(self.release_diagnostics()['event_time_zones'], '0')
            # Pre-migration installations must still allow opening existing reports.
            row = self.request('GET', '/api/notes/summaries/page?limit=1')[0]['items'][0]
            self.assertEqual(row['id'], note['id'])
            detail, _ = self.request('GET', '/api/notes/' + row['id'])
            phases = detail['workflow']['phases']
            for index, stage in [(0, 'indications'), (2, 'surveillance')]:
                self.assertEqual(phases[index]['data'][stage]['eventTimeZone'], '')
        finally:
            for _ in range(2):
                for script in scripts:
                    self.sql(script.read_text())
        self.assertEqual(self.request('GET', '/api/health')[0], {'status': 'ok'})

    def test_legacy_scale_rejected_by_readiness(self):
        for table, field in [('phase_indications', 'surface_variation_mm'),
                             ('phase_reconnaissance', 'gpr_depth_cm'),
                             ('phase_mitigation', 'safety_margin_m')]:
            with self.subTest(table=table, field=field):
                self.sql(f'ALTER TABLE app.{table} ALTER COLUMN {field} TYPE numeric(12,3)')
                try:
                    self.request('GET', '/api/health', status=503)
                    self.assertEqual(self.release_diagnostics()['numeric_columns'], '11')
                finally:
                    self.sql((ROOT/'docs/runbooks/incident-event-time.sql').read_text())
                self.request('GET', '/api/health')

    def test_atomic_revision_and_audit(self):
        note, trace = self.request('POST', '/api/notes', BASE)
        self.assert_audited(trace, note['id'], 'incident.create', 0)
        path = '/api/notes/' + note['id']
        self.sql("""
            CREATE FUNCTION public.simulate_commit() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW.title='simulated-rollback' THEN RAISE EXCEPTION 'rollback-test'; END IF;
                IF NEW.title='revision-one' THEN
                    UPDATE app.incidents SET title='second-writer', revision=revision+1 WHERE id=NEW.id;
                END IF;
                RETURN NEW;
            END $$;
            CREATE CONSTRAINT TRIGGER simulated_commit AFTER UPDATE ON app.incidents
                DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.simulate_commit();
        """)
        self.addCleanup(self.sql, 'DROP TRIGGER simulated_commit ON app.incidents; DROP FUNCTION public.simulate_commit()')
        _, rejected = self.request('PUT', path, dict(BASE, expectedRevision=0, title='simulated-rollback'), 503)
        self.assertRegex(rejected, r'^[A-Za-z0-9:._-]{1,128}$')
        self.assertEqual(self.sql(f"SELECT count(*) FROM app.audit_events WHERE correlation_id='{rejected}'"), '0')
        self.assertEqual(self.request('GET', path)[0]['revision'], 0)
        saved, trace = self.request('PUT', path, dict(BASE, expectedRevision=0, title='revision-one'))
        self.assert_audited(trace, note['id'], 'incident.update', 1)
        self.assertEqual((saved['revision'], saved['title']), (1, 'revision-one'))
        self.assertEqual(self.request('GET', path)[0]['revision'], 2)
        self.request('PUT', path, dict(BASE, expectedRevision=0), 409)
        _, trace = self.request('DELETE', path+'?expectedRevision=2', status=204)
        self.assert_audited(trace, note['id'], 'incident.delete', 3)

    def test_phase_roundtrip(self):
        note, trace = self.request('POST', '/api/notes', BASE)
        self.assert_audited(trace, note['id'], 'incident.create', 0)
        path = '/api/notes/' + note['id']
        for index, stage in enumerate(STAGES):
            data = complete_data(stage)
            if index == 0:
                data[stage].update(flightDurationMin=0.05, payloadLb=1e-30, missionSpeedMph=0.0001)
            measurements = {
                'indications': dict(lidarPointRate=640000.0001, windKnots=0.0001,
                                    surfaceVariationMm=1e-30, depressionDepthCm=5.0001),
                'reconnaissance': dict(magneticReadingNt=10.0001, gprDepthCm=1e-30,
                                        rtkAccuracyCm=1.0001, localizationAccuracyCm=0.0001),
                'mitigation': dict(safetyMarginM=1e-30),
            }.get(stage, {})
            data[stage].update(measurements)
            if index == 2:
                data[stage]['observationStartedAt'] = '2026-09-20T17:00Z'
            endpoint = path+'/phases/'+stage
            note, trace = self.request('PUT', endpoint, dict(expectedRevision=note['revision'], data=data))
            self.assert_audited(trace, note['id'], 'phase.save', note['revision'], stage)
            saved = self.request('GET', path)[0]['workflow']['phases'][index]['data']
            for field, expected_value in measurements.items():
                self.assertEqual(saved[stage][field], expected_value, field)
            if index in (0, 2):
                self.assertEqual(saved[stage]['eventTimeZone'], 'America/Monterrey')
                phase = f"""SELECT p.id FROM app.incident_phases p JOIN app.incidents i ON i.id=p.incident_id
                    WHERE i.public_id='{note['id']}' AND p.stage_code='{stage}'"""
                expected = ("observed_at='2026-09-20 16:30Z'" if index == 0 else
                            "observation_started_at='2026-09-20 17:00Z' AND observation_ended_at='2026-09-20 17:45Z'")
                check = f'SELECT count(*) FROM app.phase_{stage} WHERE phase_id IN ({phase}) AND {expected}'
                self.assertEqual(self.sql(check), '1')
                if index == 0:
                    self.assertEqual(saved[stage]['payloadLb'], 1e-30)
                    self.assertEqual(saved[stage]['missionSpeedMph'], 0.0001)
                    self.assertEqual(saved[stage]['flightDurationMin'], 0.05)
                # Legacy rows can already have a UTC instant but no IANA zone.
                self.sql(f'UPDATE app.phase_{stage} SET event_time_zone=NULL WHERE phase_id IN ({phase})')
                legacy = self.request('GET', path)[0]['workflow']['phases'][index]['data']
                legacy['terrainNotes'] = 'Otra observación'
                note, trace = self.request('PUT', endpoint, dict(expectedRevision=note['revision'], data=legacy))
                self.assert_audited(trace, note['id'], 'phase.save', note['revision'], stage)
                self.assertEqual(self.sql(check), '1')
                note, trace = self.request('PUT', endpoint, dict(expectedRevision=note['revision'], data=saved))
                self.assert_audited(trace, note['id'], 'phase.save', note['revision'], stage)
            note, trace = self.request('POST', endpoint+'/validate', dict(expectedRevision=note['revision']))
            self.assert_audited(trace, note['id'], 'phase.validate', note['revision'], stage)
            summary = self.request('GET', '/api/notes/summaries/page?limit=1')[0]['items'][0]
            self.assertEqual(summary['id'], note['id'])
            for key in ('currentStage', 'status'):
                self.assertEqual(summary[key], note['workflow'][key])

    def test_summary_queries_and_scope(self):
        self.sql(f"""
            INSERT INTO app.incidents (public_id,owner_user_id,title,content,area_of_interest,updated_at)
            SELECT 'case-'||n,'{TEST_USER}','sample-group','100%_ok',
                CASE WHEN n=101 THEN 'last-site' ELSE 'else' END,
                CASE WHEN n=101 THEN now()-interval '10 days' ELSE now() END FROM generate_series(1,101) n;
            INSERT INTO app.incidents(public_id,legacy_user_id,title)
                VALUES ('hidden','foreign','sample-group'),('dead','{TEST_USER}','sample-group');
            UPDATE app.incidents SET deleted_at=now(),deleted_by_user_id='{TEST_USER}',revision=revision+1
                WHERE public_id='dead';
        """)

        def measured_get(url):
            offset = self.pg_log.stat().st_size
            result = self.request('GET', url)[0]
            with self.pg_log.open('rb') as log:
                log.seek(offset)
                queries = re.findall(rb'LOG:  execute [^:]+: (?:WITH|SELECT) ', log.read())
            return result, len(queries)

        legacy, count = measured_get('/api/notes')
        self.assertEqual(len(legacy), 100)
        print(f'Listado completo de 100 incidencias con {count} consultas de lectura.', flush=True)

        def page(**params):
            value, count = measured_get('/api/notes/summaries/page?'+urlencode(params))
            self.assertEqual(count, 1, params)
            return value

        for limit in [1, 10, 100]:
            first = page(q='sample-group', limit=limit)
            self.assertEqual(len(first['items']), limit)
            self.assertNotIn('workflow', first['items'][0])
        last = page(q='sample-group', limit=100, after=first['nextCursor'])
        self.assertIsNone(last['nextCursor'])
        self.assertEqual([item['id'] for item in last['items']], ['case-101'])
        self.assertEqual({i['id'] for i in first['items']+last['items']}, {f'case-{n}' for n in range(1,102)})
        self.assertEqual(page(q='last-site')['items'][0]['id'], 'case-101')
        self.assertEqual(self.request('GET', '/api/notes/case-101')[0]['id'], 'case-101')

    def assert_append_only(self, database):
        # Use the application login directly. Never depend on owner privileges for this check.
        for sql in ['SELECT * FROM app.audit_events LIMIT 0',
                    "UPDATE app.audit_events SET outcome='failed' WHERE false",
                    'DELETE FROM app.audit_events WHERE false',
                    'TRUNCATE app.audit_events']:
            with self.subTest(database=database, operation=sql.split()[0]):
                with self.assertRaises(subprocess.CalledProcessError) as error:
                    self.run_tool('psql', '-XAtqw', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate',
                                  '-U', 'synthetic_runtime', '-d', database,
                                  input=f'BEGIN; {sql}; ROLLBACK;')
                self.assertIn('42501', error.exception.stderr)

    def test_audit_access(self):
        note, trace = self.request('POST', '/api/notes', BASE)
        self.assert_audited(trace, note['id'], 'incident.create', 0)
        self.assert_append_only('postgres')
        # Independent of grants, the trigger must reject edits to an existing event.
        for sql in ["UPDATE app.audit_events SET outcome='failed'", 'DELETE FROM app.audit_events']:
            with self.assertRaises(subprocess.CalledProcessError) as error:
                self.sql(f'BEGIN; {sql}; ROLLBACK;')
            self.assertIn('append-only', error.exception.stderr)

    def incident_rows(self, database):
        tables = ('incidents', 'incident_phases', 'phase_reviews', 'phase_indications',
                  'phase_reconnaissance', 'phase_surveillance', 'phase_mitigation',
                  'phase_indication_signatures', 'phase_radio_technologies', 'phase_surveillance_methods',
                  'phase_evidence', 'phase_validations', 'incident_events', 'audit_events', 'catalog_options')
        return {
            table: self.run_tool('psql', '-XAtqw', '-v', 'ON_ERROR_STOP=1', '-d', database,
                                 '-c', f'SELECT row_to_json(t)::text FROM app.{table} t ORDER BY 1')
            for table in tables
        }

    def test_restore(self):
        check = '''SELECT count(*), sum(revision),
                   (SELECT count(*) FROM app.incident_phases),
                   (SELECT count(*) FROM app.phase_validations),
                   (SELECT count(*) FROM app.audit_events) FROM app.incidents'''
        # Restore must be meaningful even when run on its own.
        self.request('POST', '/api/notes', BASE)
        note, _ = self.request('POST', '/api/notes', BASE)
        for stage in STAGES:
            path = '/api/notes/' + note['id'] + '/phases/' + stage
            note, _ = self.request('PUT', path, dict(expectedRevision=note['revision'], data=complete_data(stage)))
            note, _ = self.request('POST', path+'/validate', dict(expectedRevision=note['revision']))
        before = self.sql(check)
        rows = self.incident_rows('postgres')
        archive = self.pg_log.parent / 'snapshot.dump'
        self.run_tool('pg_dump', '-Fc', '-f', archive)
        self.run_tool('createdb', 'restored')
        started = time.monotonic()
        self.run_tool('pg_restore', '--exit-on-error', '-d', 'restored', archive)
        elapsed = time.monotonic() - started
        after = self.run_tool('psql', '-XAtq', '-d', 'restored', '-c', check)
        self.assertEqual(after, before)
        for table, restored in self.incident_rows('restored').items():
            self.assertTrue(restored == rows[table], f'Diferencias de contenido en app.{table}')
        self.assert_append_only('restored')
        print(f'Contenido idéntico en {len(rows)} tablas. Permisos de auditoría comprobados.', flush=True)
        print(f'Restauración en {elapsed:.3f} s. Recuentos y suma de revisiones {after}.', flush=True)


if __name__ == '__main__':
    validate_cli_arguments(sys.argv)
    unittest.main(verbosity=2)
