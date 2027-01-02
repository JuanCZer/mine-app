import { pathToFileURL } from 'node:url';
import { checkHeaders, checkReceiver } from './verify-csp-reporting.mjs';

// Each enforced policy is independent. A Report-Only rule cannot protect a response.
function deniesEmbedding(headers) {
  const enforced = headers.get('content-security-policy') ?? '';
  return enforced.split(',').some((policy) => {
    const rules = policy.split(';').map((item) => item.trim())
      .filter((item) => /^frame-ancestors(?:\s|$)/i.test(item));
    return rules.length === 1 && /^frame-ancestors\s+'none'$/i.test(rules[0]);
  });
}

export async function verifySite(origin, receiver, request = fetch) {
  checkReceiver(receiver);
  if (!URL.canParse(origin) || !origin.startsWith('https://') || new URL(origin).origin !== origin) {
    throw new Error('Se requiere el origen HTTPS aprobado sin ruta ni credenciales.');
  }
  for (const [path, status, media] of [
    ['/', 200, /^text\/html\b/i],
    ['/assets/mapbox/mapbox-gl-csp-worker.js', 200, /^(?:text|application)\/javascript\b/i],
    ['/api/notes', 401, null],
  ]) {
    try {
      const response = await request(origin + path, {
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      await response.body?.cancel();
      if (response.status !== status || !deniesEmbedding(response.headers)
          || (media && !media.test(response.headers.get('content-type') ?? ''))) {
        throw new Error();
      }
      const fields = ['content-security-policy-report-only', 'reporting-endpoints'];
      const headers = fields.map(name => name + ': ' + (response.headers.get(name) ?? ''));
      checkHeaders(['HTTP/1.1 ' + status, ...headers].join('\r\n'), receiver);
    } catch {
      throw new Error('No se pudo verificar la respuesta y la política CSP en ' + path);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await verifySite(process.env.CSP_CHECK_ORIGIN, process.env.CSP_REPORT_ENDPOINT);
    console.log('Cabeceras verificadas en SPA, worker y 401. La recepción del informe requiere evidencia separada.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
