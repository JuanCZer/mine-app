import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('../verify-csp-reporting.mjs', import.meta.url));
const receiver = 'https://reports.example.test/csp';
const policy = "default-src 'self'; report-to csp";
const mapping = `csp="${receiver}"`;

function verify(headers, expected = receiver) {
  const result = spawnSync(process.execPath, [script, expected], {
    input: ['HTTP/2 401', 'Set-Cookie: session=synthetic-marker', ...headers, '', ''].join('\r\n'),
    encoding: 'utf8',
  });
  assert.ifError(result.error);
  assert.doesNotMatch(result.stdout + result.stderr, /synthetic-marker/);
  return result.status;
}

test('el verificador CSP comprueba el grupo de la respuesta final sin imprimir cabeceras', () => {
  assert.equal(
    verify([
      "content-security-policy-report-only: default-src 'self'; REPORT-TO  csp;",
      `Reporting-Endpoints: other="https://other.example.test/", ${mapping}`,
    ]),
    0,
  );
  assert.equal(
    verify([
      `Content-Security-Policy-Report-Only: ${policy}, worker-src 'self'; report-to csp`,
      `Reporting-Endpoints: ${mapping}`,
    ]),
    0,
  );
  assert.equal(
    verify([
      `Content-Security-Policy-Report-Only: ${policy}`,
      `Reporting-Endpoints: ${mapping}`,
      '',
      'HTTP/2 200',
      'Content-Type: text/html',
    ]),
    1,
  );
});

test('no se acepta un informe CSP sin grupo, con duplicados o con un receptor distinto', () => {
  const csp = `Content-Security-Policy-Report-Only: ${policy}`;
  const endpoint = `Reporting-Endpoints: ${mapping}`;
  for (const headers of [
    [csp],
    [endpoint],
    [`${csp}; report-to other`, endpoint],
    [`${csp}, default-src 'self'`, endpoint],
    [csp, `Reporting-Endpoints: other="${receiver}"`],
    [csp, endpoint, endpoint],
    [csp, `Reporting-Endpoints: ,${mapping}`],
    [csp, 'Reporting-Endpoints: csp="https://other.example.test/"'],
    [csp, `Reporting-Endpoints: csp="${receiver}?secret=synthetic-marker"`],
  ]) {
    assert.equal(verify(headers), 1);
  }
});

test('el receptor aprobado debe usar HTTPS sin credenciales, parámetros ni fragmento', () => {
  for (const url of [
    'http://reports.example.test/csp',
    'https://synthetic-marker@reports.example.test/csp',
    `${receiver}?key=synthetic-marker`,
    `${receiver}#synthetic-marker`,
  ]) {
    assert.equal(
      verify(
        [`Content-Security-Policy-Report-Only: ${policy}`, `Reporting-Endpoints: csp="${url}"`],
        url,
      ),
      1,
    );
  }
});

test('comprueba las tres respuestas de entrega y rechaza páginas de acceso, redirecciones y workers HTML', async () => {
  const { verifySite } = await import('../verify-csp-site.mjs');
  const origin = 'https://staging.example.test';
  const routes = [];
  let broken = '';
  const request = async (url, options) => {
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    const { origin: host, pathname } = new URL(url);
    assert.equal(host, origin);
    routes.push(pathname);
    const headers = {
      'Content-Security-Policy-Report-Only': policy, 'Reporting-Endpoints': mapping,
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
      'Content-Type': pathname.endsWith('.js') ? 'text/javascript' : 'text/html',
      'Set-Cookie': 'never-print-this',
    };
    if (broken === 'mime') headers['Content-Type'] = 'text/html';
    if (broken === 'no-enforcement' && pathname === '/') delete headers['Content-Security-Policy'];
    if (broken === 'embedding' && pathname.endsWith('.js')) headers['Content-Security-Policy'] = "frame-ancestors *";
    if (broken === 'duplicate' && pathname === '/api/notes') {
      headers['Content-Security-Policy'] = "frame-ancestors 'self'; frame-ancestors 'none'";
    }
    if (broken === 'group') headers['Reporting-Endpoints'] = 'bad="https://reports.example.test/csp"';
    if (broken === 'network') throw new Error('never-print-this');
    return new Response('', {
      headers, status: broken === 'redirect' ? 302 : pathname === '/api/notes' && broken !== 'login' ? 401 : 200,
    });
  };
  await verifySite(origin, receiver, request);
  assert.deepEqual(routes, ['/', '/assets/mapbox/mapbox-gl-csp-worker.js', '/api/notes']);
  for (broken of ['login', 'redirect', 'mime', 'group', 'network', 'no-enforcement', 'embedding', 'duplicate']) {
    await assert.rejects(verifySite(origin, receiver, request), error => !error.message.includes('never-print-this'));
  }
  const calls = routes.length;
  for (const invalid of ['http://test', 'https://user:secret@example.org', origin + '/login', origin + '?x=1']) {
    await assert.rejects(verifySite(invalid, receiver, request));
    await assert.rejects(verifySite(origin, invalid + '?x=1', request));
  }
  assert.equal(routes.length, calls);
});
