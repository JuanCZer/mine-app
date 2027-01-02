import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBundles } from '../verify-bundles.mjs';

function fixture() {
  return {
    'main-HASH.js': {
      entryPoint: 'client/main.ts',
      bytes: 100,
      imports: [{ path: 'lazy-new.js', kind: 'dynamic-import' }],
    },
    'lazy-new.js': { entryPoint: 'client/app/pages/notes/notes.ts', bytes: 120000 },
    'dict.js': { inputs: { 'client/app/core/i18n/workflow-dictionary.ts': {} }, bytes: 108683 },
    'xyz.js': { inputs: { 'node_modules/mapbox-gl/dist/mapbox-gl-csp.js': {} }, bytes: 1763933 },
    'styles.css': { entryPoint: 'angular:styles/global:styles', bytes: 200 },
  };
}

test('measures independent lazy bundles by entry and rejects oversize or missing outputs', () => {
  assert.equal(checkBundles(fixture(), 1006368).initial, 300);
  for (const name of ['lazy-new.js', 'xyz.js', 'dict.js']) {
    const outputs = fixture();
    outputs[name].bytes *= 1.06;
    assert.throws(() => checkBundles(outputs, 1006368));
    delete outputs[name];
    assert.throws(() => checkBundles(outputs, 1006368));
  }
  assert.throws(() => checkBundles(fixture(), 0));
  assert.throws(() => checkBundles(fixture(), 1080000));
});

test('fails if an eager dependency pulls Mapbox into application startup or login', () => {
  for (const entryPoint of ['client/main.ts', 'client/app/pages/login/login.ts']) {
    const outputs = fixture();
    outputs['entry.js'] = {
      entryPoint,
      bytes: 80,
      imports: [{ path: 'dict.js', kind: 'import-statement' }],
    };
    outputs['dict.js'].imports = [{ path: 'xyz.js', kind: 'import-statement' }];
    assert.throws(() => checkBundles(outputs, 1006368), /Mapbox/);
  }
});
