"""Verify SPA hosting and API isolation through a local Kestrel instance."""
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request

ROOT = next(p for p in Path(__file__).resolve().parents if (p / 'server/MineApp.Api.csproj').is_file())

class SpaHostingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run(['dotnet', 'build', str(ROOT / 'server/MineApp.Api.csproj'), '--nologo'],
                       cwd=ROOT, check=True, capture_output=True, text=True)

    def test_spa_assets_and_api_boundaries(self):
        self.check_spa()

    def test_report_only_headers_on_spa_assets_and_api_errors(self):
        self.check_spa("default-src 'self'; worker-src 'self' blob:; REPORT-TO  csp.reports-1;")

    def test_report_only_requires_a_valid_group_before_startup(self):
        for policy in (
            None, "default-src 'self'", "default-src 'self'; report-to",
            "default-src report-to csp", "report-to csp extra", "report-to csp; REPORT-TO other",
            "report-to https://invalid.example/synthetic-marker", "report-to Upper",
            "default-src 'self'; report-to csp, default-src 'self'", "default-src 'self'\x7f; report-to csp",
            "report-to group\r\nX-Test: synthetic-marker", "report-to " + 'a' * 4096,
        ):
            with self.subTest(policy=policy and policy[:40]), tempfile.TemporaryDirectory() as directory:
                env = self.spa_environment(Path(directory))
                Path(env['ASPNETCORE_WEBROOT']).mkdir()
                env['HttpSecurity__EnableContentSecurityPolicyReportOnly'] = 'true'
                if policy is not None:
                    env['HttpSecurity__ContentSecurityPolicyReportOnly'] = policy
                result = subprocess.run(
                    ['dotnet', str(ROOT / 'server/bin/Debug/net10.0/MineApp.Api.dll'),
                     '--urls', 'http://127.0.0.1:0'],
                    cwd=ROOT, env=env, capture_output=True, text=True, timeout=6,
                )
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('OptionsValidationException', result.stderr)
                self.assertIn('report-to', result.stderr)
                self.assertNotIn('synthetic-marker', result.stdout + result.stderr)

    @staticmethod
    def spa_environment(temp):
        env = {key: value for key, value in os.environ.items()
               if not key.lower().startswith('httpsecurity__')}
        return {**env, 'ASPNETCORE_ENVIRONMENT': 'Development', 'Spa__Enabled': 'true',
                'ConnectionStrings__Postgres': 'Host=localhost;Database=unused;Username=unused;Password=unused;SSL Mode=VerifyFull',
                'ConnectionStrings__IdentityAdmin': 'Host=localhost;Database=unused;Username=identity;Password=unused;SSL Mode=VerifyFull',
                'IdentitySecurity__RateLimitHmacKeys__0__KeyId': 'rate-limit-v1',
                'IdentitySecurity__RateLimitHmacKeys__0__SecretBase64': 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
                'DataProtection__KeyRingPath': str(temp / 'keys'), 'ASPNETCORE_WEBROOT': str(temp / 'public')}

    def check_spa(self, report_policy=None):
        with tempfile.TemporaryDirectory(prefix='mineapp-spa-') as directory:
            temp = Path(directory)
            webroot = temp / 'public'
            webroot.mkdir()
            (webroot / 'index.html').write_text('<html>spa-test</html>')
            (webroot / 'app.js').write_text('window.spa = true;')
            worker = webroot / 'assets/mapbox/mapbox-gl-csp-worker.js'
            worker.parent.mkdir(parents=True)
            worker.write_text('self.onmessage = () => {};')
            (webroot / 'api').mkdir()
            (webroot / 'api' / 'private.js').write_text('private-asset')
            with socket.socket() as listener:
                listener.bind(('127.0.0.1', 0))
                port = listener.getsockname()[1]
            origin = f'http://127.0.0.1:{port}'
            env = self.spa_environment(temp)
            if report_policy is not None:
                env['HttpSecurity__EnableContentSecurityPolicyReportOnly'] = 'true'
                env['HttpSecurity__ContentSecurityPolicyReportOnly'] = report_policy
            process = subprocess.Popen(['dotnet', 'run', '--no-build', '--project', str(ROOT / 'server/MineApp.Api.csproj'),
                                        '--', '--urls', origin], cwd=ROOT, env=env,
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            def get(path, method='GET'):
                try:
                    request = urllib.request.Request(origin + path, method=method)
                    response = urllib.request.urlopen(request, timeout=1)
                except urllib.error.HTTPError as error:
                    response = error
                with response:
                    self.assertEqual(response.headers.get_all('Content-Security-Policy'), ["frame-ancestors 'none'"])
                    self.assertEqual(response.headers.get_all('Content-Security-Policy-Report-Only'),
                                     [report_policy] if report_policy else None)
                    self.assertNotIn('Reporting-Endpoints', response.headers)
                    return response.status, response.headers.get_content_type(), response.read()
            try:
                for _ in range(100):
                    try:
                        get('/api/health')
                        break
                    except (OSError, TimeoutError):
                        if process.poll() is not None: self.fail('La API terminó antes de iniciar')
                        time.sleep(.05)
                else: self.fail('La API no inició')
                self.assertEqual(get('/')[0], 200)
                self.assertIn(b'spa-test', get('/incidencias')[2])
                self.assertEqual(get('/incidencias', 'HEAD')[0], 200)
                self.assertIn(b'spa-test', get('/cuenta/perfil')[2])
                self.assertIn(b'window.spa', get('/app.js')[2])
                status, content_type, body = get('/assets/mapbox/mapbox-gl-csp-worker.js')
                self.assertEqual(status, 200)
                self.assertIn(content_type, ('application/javascript', 'text/javascript'))
                self.assertEqual(body, worker.read_bytes())
                for path in ['/missing.js', '/api', '/api/nonexistent', '/api/private.js', '/api/notes', '/swagger/nonexistent']:
                    status, content_type, body = get(path)
                    self.assertNotEqual(status, 200, path)
                    self.assertNotIn(b'spa-test', body, path)
                    self.assertNotIn(b'private-asset', body, path)
                self.assertEqual(get('/api/notes')[0], 401)
                status, _, body = get('/incidencias', 'POST')
                self.assertNotEqual(status, 200)
                self.assertNotIn(b'spa-test', body)
                self.assertEqual(get('/swagger/v1/swagger.json')[1], 'application/json')
            finally:
                process.terminate()
                try: process.wait(timeout=5)
                except subprocess.TimeoutExpired: process.kill(); process.wait(timeout=5)
