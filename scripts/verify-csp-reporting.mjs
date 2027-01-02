import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Read response headers only. Never log their contents or contact the receiver.
function fail(message) {
  throw new Error(message);
}

export function checkReceiver(expected) {
  if (!URL.canParse(expected) || !/^https:\/\/[^\s?#\\]+$/.test(expected)) {
    fail('Indica la URL HTTPS aprobada sin parámetros ni fragmento.');
  }
  const url = new URL(expected);
  if (url.username || url.password) fail('El receptor no admite credenciales en la URL.');
}

export function checkHeaders(headers, expected) {
  checkReceiver(expected);
  const response = headers
    .trim()
    .split(/\r?\n\r?\n/)
    .at(-1);
  const lines = response.split(/\r?\n/);
  if (!/^HTTP\/[\d.]+ [245]\d\d\b/.test(lines.shift())) fail('Falta la respuesta HTTP final.');
  const values = (name) =>
    lines
      .filter((line) => line.toLowerCase().startsWith(name + ':'))
      .map((line) => line.slice(name.length + 1).trim());

  // The proxy publishes a dictionary of quoted URLs. A URL can contain commas.
  const endpoints = values('reporting-endpoints').join(', ');
  if (endpoints.startsWith(',')) fail('Reporting-Endpoints contiene una entrada vacía.');
  const member = /(?:^|,)[ \t]*([a-z*][a-z0-9_.*-]*)="([^"\\]*)"[ \t]*/y;
  const destinations = new Map();
  while (member.lastIndex < endpoints.length) {
    const match = member.exec(endpoints);
    if (!match || destinations.has(match[1])) fail('Reporting-Endpoints inválido o duplicado.');
    destinations.set(match[1], match[2]);
  }

  const policies = values('content-security-policy-report-only').flatMap((value) => value.split(','));
  if (!policies.length) fail('Falta la política CSP de informes.');
  for (const policy of policies) {
    const groups = policy
      .split(';')
      .map((directive) => directive.trim().split(/[ \t]+/))
      .filter(([name]) => name.toLowerCase() === 'report-to');
    if (groups.length !== 1 || groups[0].length !== 2) fail('Se requiere un único grupo report-to.');
    if (destinations.get(groups[0][1]) !== expected) fail('El grupo no apunta al receptor aprobado.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    checkHeaders(readFileSync(0, 'utf8'), process.argv[2]);
    process.stdout.write('El grupo CSP coincide con el receptor aprobado.\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
