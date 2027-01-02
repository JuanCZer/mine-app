import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Raw production bytes in QUALITY_GATES.md. Angular's initial/style budgets remain in force.
const baseline = { incidents: 120638, dictionaries: 108683, mapbox: 1763933, worker: 1006368 };

export function checkBundles(outputs, worker) {
  const entries = Object.entries(outputs);
  const hasInput = (output, pattern) =>
    Object.keys(output.inputs ?? {}).some((key) => pattern.test(key));
  const mapbox = new Set(
    entries
      .filter(([, o]) => hasInput(o, /mapbox-gl\/dist\/mapbox-gl-csp\.js$/))
      .map(([key]) => key),
  );
  const initial = new Set();
  const walk = (name, visited) => {
    if (visited.has(name)) return;
    if (mapbox.has(name)) throw new Error('Mapbox en el arranque o el login.');
    visited.add(name);
    for (const item of outputs[name]?.imports ?? []) {
      if (!item.external && item.kind !== 'dynamic-import') walk(item.path, visited);
    }
  };
  for (const [name, output] of entries) {
    if (
      output.entryPoint === 'client/main.ts' ||
      output.entryPoint?.startsWith('angular:styles/global:')
    )
      walk(name, initial);
    if (output.entryPoint === 'client/app/pages/login/login.ts') walk(name, new Set());
  }
  const bytes = (predicate) =>
    entries.reduce((sum, [name, o]) => (predicate(name, o) ? sum + o.bytes : sum), 0);
  const sizes = {
    initial: bytes((name) => initial.has(name)),
    incidents: bytes((_, o) => o.entryPoint === 'client/app/pages/notes/notes.ts'),
    dictionaries: bytes((_, o) => hasInput(o, /core\/i18n\/[^/]*dictionary\.ts$/)),
    mapbox: bytes((name) => mapbox.has(name)),
    worker,
  };
  if (!sizes.initial) throw new Error('No se identificó el arranque.');
  for (const [key, previous] of Object.entries(baseline)) {
    if (!sizes[key] || sizes[key] > previous * 1.05)
      throw new Error(`Revisar ${key} (${sizes[key]} bytes, referencia ${previous} + 5 %).`);
  }
  return sizes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = resolve(process.argv[2] ?? 'dist/mine-app');
  const stats = JSON.parse(await readFile(resolve(dir, 'browser-stats.json'), 'utf8'));
  const worker = await readFile(resolve(dir, 'browser/assets/mapbox/mapbox-gl-csp-worker.js'));
  const source = await readFile('node_modules/mapbox-gl/dist/mapbox-gl-csp-worker.js');
  if (!worker.equals(source)) throw new Error('El worker no corresponde al paquete instalado.');
  console.log(JSON.stringify(checkBundles(stats.outputs, worker.length)));
}
