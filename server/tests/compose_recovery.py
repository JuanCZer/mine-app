"""Run two local CI builds against a throwaway PostgreSQL and test A -> B -> A."""
import base64
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

import objective4_postgres_runner as pg
import user_administration_postgres_runner as admin

ROOT = pg.ROOT
COMPOSE = ROOT / 'server/tests/fixtures/recovery.compose.yaml'


def check_headers(address):
    # Only the Report-Only policy comes from this API. Simulate the proxy's dictionary offline.
    receiver = 'https://reports.example.test/csp'
    for path, expected in [('/', 200), ('/assets/mapbox/mapbox-gl-csp-worker.js', 200), ('/api/notes', 401)]:
        try:
            response = urllib.request.urlopen('http://' + address + path, timeout=5)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            pg._expect(response.status, expected, 'CSP y recursos')
            if response.headers.get('Reporting-Endpoints') or (path.endswith('.js') and
                    response.headers.get_content_type() not in ('application/javascript', 'text/javascript')):
                raise pg.RunnerError('Recurso o emisor de CSP inesperado.')
            policies = response.headers.get_all('Content-Security-Policy-Report-Only', [])
            block = [f'HTTP/1.1 {expected}', f'Reporting-Endpoints: local-test="{receiver}"']
            block.extend(f'Content-Security-Policy-Report-Only: {policy}' for policy in policies)
            subprocess.run(['node', ROOT / 'scripts/verify-csp-reporting.mjs', receiver],
                           input='\r\n'.join(block), text=True, check=True, capture_output=True, timeout=10)


def verify_workflow(url, password, tag, expected):
    """Check what a validator can actually open after each replacement."""
    base, complete_data = pg._load_phase_factory()
    client = pg.HttpSession(url)
    pg._expect(client.login('test.owner', password)[0], 200, 'login en la versión activa')
    stages = ('indications', 'reconnaissance', 'surveillance', 'mitigation')
    for stage in stages:
        status, bundle, _ = client.request('GET', f'/api/catalogs?keys=sensors,soils&stage={stage}')
        pg._expect(status, 200, f'catálogos de {stage}')
        if not all(bundle['catalogs'].get(key) for key in ('sensors', 'soils')):
            raise pg.RunnerError('Catálogos de fase incompletos tras promover.')

    for note in expected:
        status, actual, _ = client.request('GET', '/api/notes/' + note['id'])
        pg._expect(status, 200, 'lectura tras promoción')
        if (any(actual[key] != note[key] for key in ('id', 'title', 'revision'))
                or actual['workflow']['status'] != note['workflow']['status']
                or [p['data']['evidence'] for p in actual['workflow']['phases']]
                != [p['data']['evidence'] for p in note['workflow']['phases']]):
            raise pg.RunnerError('Diferencias de incidencia o evidencias al cambiar de versión.')
    if len(expected) == 2:
        return

    status, note, _ = client.request('POST', '/api/notes', {**base, 'title': 'Rollback ' + tag}, csrf=True)
    pg._expect(status, 200, 'crear incidencia durante el ensayo')
    if tag == 'b':
        for stage in stages:
            path = f"/api/notes/{note['id']}/phases/{stage}"
            status, note, _ = client.request('PUT', path, {
                'expectedRevision': note['revision'], 'data': complete_data(stage),
            }, csrf=True)
            pg._expect(status, 200, f'guardar {stage} en la candidata')
            status, note, _ = client.request('POST', path + '/validate', {
                'expectedRevision': note['revision'],
            }, csrf=True)
            pg._expect(status, 200, f'validar {stage} en la candidata')
        if note['workflow']['status'] != 'closed':
            raise pg.RunnerError('La candidata no permitió cerrar las cuatro fases.')
    expected.append(note)


def check_audit_alert(db, url, password, compose):
    # Only the rehearsal network and the throwaway test role are used here.
    session = pg.HttpSession(url)
    db.psql('REVOKE INSERT ON app.audit_events FROM gds_app_runtime', db.superuser)
    try:
        pg._expect(session.login('test.owner', password)[0], 503, 'fallo de auditoría en Compose')
        trace = re.search(rb'(?i)X-Correlation-ID: ([^\r\n]+)', session.observed[-1])
        pg._expect(session.request('GET', '/api/auth/me')[0], 401, 'rechazo sin sesión en Compose')
    finally:
        db.psql('GRANT INSERT ON app.audit_events TO gds_app_runtime', db.superuser)
    pg._expect(session.login('test.owner', password)[0], 200, 'recuperación de auditoría en Compose')
    if not trace:
        raise pg.RunnerError('No llegó el identificador de correlación.')
    log = compose('logs', '--no-log-prefix', '--no-color', 'web').encode()
    evidence = pg._verify_audit_delivery(log, trace[1])
    pg.ensure_secrets_absent(evidence, [password.encode(), db.runtime_password.encode(), db.identity_password.encode()])


def run(db):
    db.apply_schema_twice()
    env = pg._base_environment(os.environ)
    subprocess.run(['dotnet', 'build', str(pg.BACKEND), '--nologo', '-p:RestoreLockedMode=true'],
                   cwd=ROOT, env=env, check=True, capture_output=True, timeout=180)
    bootstrap = dict(env, ASPNETCORE_ENVIRONMENT='Testing', POSTGRES_DEPLOY_URL=db.deployer_connection_string)
    pg._provision(bootstrap, 'test.admin', 'Test Admin', 'administrador', secrets.token_urlsafe(30), bootstrap=True)
    actor = db.psql('SELECT "Id" FROM public."AspNetUsers"', db.deployer)
    if not re.fullmatch('[a-f0-9-]{36}', actor):
        raise pg.RunnerError('No se pudo preparar el usuario sintético.')
    password = 'Test9!' + secrets.token_urlsafe(22)

    with tempfile.TemporaryDirectory() as directory:
        provision = pg.runtime_environment(env, db.deployer_connection_string + f';Options=-c app.actor_user_id={actor}',
                                           Path(directory) / 'keys')
        pg._provision(provision, 'test.owner', 'Test Owner', 'validador', password)
        network = 'rehearsal-' + secrets.token_hex(8)

        def connection(role, secret):
            return db._connection_string('5432', role, secret).replace('Host=127.0.0.1;', 'Host=db;')

        env.update(REHEARSAL_NETWORK=network,
                   REHEARSAL_RUNTIME=connection(db.runtime, db.runtime_password),
                   REHEARSAL_ADMIN=connection(db.identity, db.identity_password),
                   REHEARSAL_KEY=base64.b64encode(secrets.token_bytes(32)).decode())

        def docker(*args):
            return subprocess.run([db.docker, *args], env=env, cwd=directory, capture_output=True,
                                  text=True, timeout=90, check=True).stdout.strip()

        def compose(*args):
            return docker('compose', '-p', network, '-f', COMPOSE, *args)

        def promote(tag, expected):
            env['REHEARSAL_IMAGE'] = 'mineapp-check:' + tag
            image = docker('image', 'inspect', '--format', '{{.Id}}', env['REHEARSAL_IMAGE'])
            if len(expected) == 1:
                subprocess.run(['bash', ROOT / 'scripts/probe-candidate.sh', image, '-p', network, '-f', COMPOSE],
                               cwd=directory, env=env, check=True, timeout=100)
            compose('up', '-d', '--no-build', '--force-recreate', 'web')
            address = compose('port', 'web', '8080')
            subprocess.run([sys.executable, ROOT / 'scripts/verify-provisional.py', address, '--seconds', '25'],
                           check=True, timeout=30)
            subprocess.run([sys.executable, ROOT / 'scripts/verify-images.py', image, '--running', compose('ps', '-q', 'web')],
                           check=True, timeout=60, env=pg._base_environment(os.environ))
            check_headers(address)
            verify_workflow('http://' + address, password, tag, expected)
            return address

        docker('network', 'create', network)
        try:
            docker('network', 'connect', '--alias', 'db', network, db.container_id)
            try:
                notes = []
                promote('a', notes)
                address = promote('b', notes)
                check_audit_alert(db, 'http://' + address, password, compose)
                db.psql('REVOKE SELECT ON app.cat_soils FROM gds_app_runtime', db.superuser)
                try:
                    result = subprocess.run([sys.executable, ROOT / 'scripts/verify-provisional.py', address,
                                             '--seconds', '2'], capture_output=True, timeout=6)
                    if result.returncode != 1 or b'/api/health' not in result.stderr:
                        raise pg.RunnerError('El sondeo no detectó la pérdida de catálogos.')
                finally:
                    db.psql('GRANT SELECT ON app.cat_soils TO gds_app_runtime', db.superuser)
                promote('a', notes)
                if db.scalar('SELECT count(*) FROM app.phase_validations') != 4:
                    raise pg.RunnerError('No se conservaron las cuatro validaciones.')
                print('Compose A → B → A. Dos incidencias, cuatro validaciones y evidencias conservadas.')
            finally:
                try:
                    if 'REHEARSAL_IMAGE' in env:
                        compose('down', '--volumes')
                finally:
                    docker('network', 'disconnect', network, db.container_id)
        finally:
            docker('network', 'rm', network)


if __name__ == '__main__':
    pg.validate_cli_arguments(sys.argv)
    try:
        # All subprocesses use the sanitized default context. Require that same local Unix socket.
        inherited = {key: value for key, value in os.environ.items() if not key.startswith('DOCKER_')}
        admin.preflight(inherited)
        pg.with_disposable_container(pg.DisposablePostgres(pg.preflight(os.environ)), run)
    except subprocess.CalledProcessError as error:
        sys.exit(f'Falló un paso del ensayo ({error.returncode}). No se publican argumentos ni respuestas.')
    except (subprocess.TimeoutExpired, OSError, pg.RunnerError, admin.RunnerError, ValueError) as error:
        sys.exit(f'Ensayo incompleto ({type(error).__name__}).')
